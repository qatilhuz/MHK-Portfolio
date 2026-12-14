import { NextResponse } from "next/server";
import { isUnknownReply, replyFromKnowledge } from "@/lib/assistant/knowledge";
import { buildSystemPrompt } from "@/lib/assistant/prompt";
import {
  AVATAR_EMOTIONS,
  coerceEmotion,
  parseAssistantEnvelope,
  type AvatarEmotion,
} from "@/lib/assistant/emotion";
import {
  describeLlmChain,
  providerLabel,
  resolveLlmChain,
  type LlmProviderConfig,
} from "@/lib/assistant/env";
import {
  attemptBudget,
  classifyFailure,
  clearCooldown,
  cooldownReason,
  cooldownRemaining,
  discoverChatModel,
  getWorkingModel,
  isModelAvailabilityError,
  markCooldown,
  MIN_ATTEMPT_MS,
  rememberWorkingModel,
  type FailureKind,
} from "@/lib/assistant/models";
import type { AssistantLink } from "@/types";

/**
 * Portfolio assistant LLM endpoint.
 *
 * SECURITY: API keys are read only here, on the server, through the resolver
 * in lib/assistant/env.ts. None of them carries a NEXT_PUBLIC_ prefix, so Next
 * will never inline one into a client bundle, and no key is ever echoed back
 * in a response - upstream failures are collapsed into a generic fallback so
 * provider error bodies cannot leak either. The diagnostics below go to the
 * server log and mask every key.
 *
 * AVAILABILITY: the route runs an ORDERED CHAIN of providers. The first one
 * that returns a usable answer wins; a key that is out of quota or has been
 * revoked is parked in a cooldown and skipped on subsequent messages. When no
 * key is configured, or every provider in the chain fails, the route answers
 * from the local knowledge base instead of failing. The avatar always gets a
 * usable `{ text, emotion }` pair, and the site works with no key at all.
 *
 * RESPONSE CONTRACT: unchanged. Always `{ text, emotion, links, source }`,
 * with `emotion` validated against AVATAR_EMOTIONS and `links` grounded in the
 * local corpus, whichever provider in the chain happened to answer.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Must be at least as long as the total budget below or the platform kills the
 * function before our own abort can fire and serve the fallback. 60 is the
 * ceiling on Vercel's Hobby plan; raise it alongside the budget on Pro.
 */
export const maxDuration = 60;

const MAX_BYTES = 8_192;
const MAX_MESSAGE_CHARS = 1_000;
const MAX_HISTORY_TURNS = 8;
/** JSON mode spends tokens on syntax; too low a cap truncates mid-object. */
const MAX_OUTPUT_TOKENS = 800;

/**
 * Timing budget.
 *
 * The whole request must finish inside `maxDuration`, with headroom for the
 * local fallback to be composed and serialised, hence 52s rather than 60.
 *
 * A single configured provider gets a long leash, because there is nothing to
 * fail over to and a slow-but-successful answer beats the knowledge base. As
 * soon as there are backups, each attempt is capped hard: one stalled provider
 * must never eat the budget that providers #2, #3 and #4 need to answer
 * within the same user turn.
 */
const TOTAL_BUDGET_MS = 52_000;

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;
const hits = new Map<string, { count: number; reset: number }>();

const LOG = "[assistant]";

function rateLimit(key: string): boolean {
  const now = Date.now();
  const row = hits.get(key);

  if (!row || now > row.reset) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS });
    return true;
  }
  if (row.count >= MAX_PER_WINDOW) return false;

  row.count += 1;
  return true;
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const raw = forwarded?.split(",")[0]?.trim() || "unknown";
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return String(hash);
}

interface Turn {
  role: "visitor" | "assistant";
  text: string;
}

interface ChatBody {
  message: string;
  history: Turn[];
}

function parseBody(value: unknown): ChatBody | null {
  if (!value || typeof value !== "object") return null;

  const record = value as Record<string, unknown>;
  const message = typeof record.message === "string" ? record.message.trim() : "";
  if (message === "" || message.length > MAX_MESSAGE_CHARS) return null;

  const history: Turn[] = [];
  if (Array.isArray(record.history)) {
    for (const raw of record.history.slice(-MAX_HISTORY_TURNS)) {
      if (!raw || typeof raw !== "object") continue;
      const turn = raw as Record<string, unknown>;
      const role = turn.role === "assistant" ? "assistant" : "visitor";
      const text = typeof turn.text === "string" ? turn.text.slice(0, MAX_MESSAGE_CHARS) : "";
      if (text.trim() === "") continue;
      history.push({ role, text });
    }
  }

  return { message, history };
}

/**
 * Put the transcript into the one shape every adapter can consume.
 *
 * Done ONCE per request, before the failover loop, so that provider #2 is
 * handed byte-for-byte the same conversation provider #1 saw. If #1 runs out
 * of tokens on turn 12, #2 continues turn 12 - it does not restart, and it
 * does not see a subtly different history that would make it repeat itself.
 *
 * Three corrections happen here:
 *
 *   1. The client sends the current question as the last history entry AND as
 *      `message` (hooks/useAssistant.ts builds `[...messages, visitor]`). Both
 *      adapters then appended `message` again, so every model saw the live
 *      question twice. The duplicate is dropped here instead.
 *   2. A transcript may not open with an assistant turn - Gemini 400s on that.
 *   3. Runs of the same role are merged, so both adapters see strict
 *      user/assistant alternation rather than one seeing a merged view and
 *      the other a raw one.
 */
function normalizeHistory(raw: Turn[], message: string): Turn[] {
  const cleaned = raw
    .map((turn) => ({ role: turn.role, text: turn.text.trim() }))
    .filter((turn) => turn.text !== "");

  const last = cleaned[cleaned.length - 1];
  if (last && last.role === "visitor" && last.text === message) cleaned.pop();

  while (cleaned.length > 0 && cleaned[0].role === "assistant") cleaned.shift();

  const merged: Turn[] = [];
  for (const turn of cleaned) {
    const previous = merged[merged.length - 1];
    if (previous && previous.role === turn.role) {
      previous.text = `${previous.text}\n\n${turn.text}`;
      continue;
    }
    merged.push({ ...turn });
  }

  return merged;
}

/** Links come from the local corpus - the model is never asked to invent URLs. */
function groundedLinks(question: string): AssistantLink[] | undefined {
  const local = replyFromKnowledge(question);
  if (isUnknownReply(local.text)) return undefined;
  return local.links;
}

function localAnswer(question: string, emotion: AvatarEmotion = "neutral") {
  const local = replyFromKnowledge(question);
  // A roleplay performance picks its own face; otherwise use the caller's
  // default, and look sad only when we genuinely have nothing to offer.
  const resolved =
    local.emotion ?? (isUnknownReply(local.text) ? "sad" : emotion);

  return NextResponse.json({
    text: local.text,
    emotion: resolved,
    links: local.links,
    source: "local" as const,
  });
}

/**
 * Print the resolved chain once per process so a misconfiguration is visible
 * at the first request instead of looking like "the model is quiet".
 */
let chainLogged = false;
function logChainOnce(chain: LlmProviderConfig[]) {
  if (chainLogged) return;
  chainLogged = true;

  if (chain.length === 0) {
    console.warn(
      `${LOG} no LLM API key is configured - answering from the local knowledge base.`,
      "Set LLM_API_KEY (or GROQ_API_KEY / GEMINI_API_KEY / OPENROUTER_API_KEY / OPENAI_API_KEY) in .env.local to enable the model.",
    );
    return;
  }

  console.info(`${LOG} failover chain (${chain.length} provider(s)):\n${describeLlmChain(chain)}`);
  for (const entry of chain) {
    for (const note of entry.notes) console.warn(`${LOG} config: ${note}`);
  }
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }

  if (!rateLimit(clientKey(request))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let json: unknown;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) {
      return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
    }
    json = JSON.parse(raw) as unknown;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const body = parseBody(json);
  if (!body) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const chain = resolveLlmChain();
  logChainOnce(chain);

  if (chain.length === 0) {
    // No key configured: the knowledge base is the product, not an error.
    return localAnswer(body.message);
  }

  // Built once, shared by every provider: identical system prompt, identical
  // live Karachi context, identical bilingual rules, identical 7-emotion
  // contract. Switching provider mid-chat cannot change the assistant's
  // persona, its language mirroring, or the faces the avatar is asked for.
  const system = buildSystemPrompt();
  const conversation: ChatBody = {
    message: body.message,
    history: normalizeHistory(body.history, body.message),
  };

  // Skip anything parked by a previous failure. If that empties the chain,
  // fall through to the primary anyway: a per-minute rate limit may well have
  // reset since, and one wasted call beats an unnecessary local answer.
  const healthy = chain.filter((entry) => cooldownRemaining(entry.fingerprint) === 0);
  const attempts = healthy.length > 0 ? healthy : [chain[0]];

  if (healthy.length === 0) {
    const reason = cooldownReason(chain[0].fingerprint) ?? "unknown";
    console.warn(
      `${LOG} every provider is in cooldown (#1 ${chain[0].provider}: ${reason});`,
      "trying #1 once anyway before falling back to the local knowledge base.",
    );
  } else if (healthy.length < chain.length) {
    const parked = chain
      .filter((entry) => cooldownRemaining(entry.fingerprint) > 0)
      .map(
        (entry) =>
          `#${entry.slot} ${entry.provider} (${Math.ceil(cooldownRemaining(entry.fingerprint) / 1000)}s left)`,
      )
      .join(", ");
    console.info(`${LOG} skipping provider(s) in cooldown: ${parked}`);
  }

  const deadline = Date.now() + TOTAL_BUDGET_MS;
  /** Usable prose from a provider that broke the JSON contract, kept as a
   *  last resort so a malformed-but-readable answer still beats the FAQ. */
  let salvaged: string | null = null;

  for (let index = 0; index < attempts.length; index += 1) {
    const config = attempts[index];
    const remainingMs = deadline - Date.now();

    if (remainingMs < MIN_ATTEMPT_MS) {
      console.warn(
        `${LOG} request budget exhausted before provider #${config.slot} (${config.provider});`,
        "serving the local knowledge base.",
      );
      break;
    }

    const budget = attemptBudget(attempts.length, attempts.length - index, remainingMs);
    const result = await attemptProvider(config, system, conversation, budget);

    if (result.ok) {
      // Whatever was wrong with this key is over.
      clearCooldown(config.fingerprint);
      if (index > 0) {
        console.info(
          `${LOG} provider #${config.slot} (${config.provider}) answered after ${index} failover(s).`,
        );
      }

      return NextResponse.json({
        text: result.envelope.text,
        emotion: result.envelope.emotion,
        links: groundedLinks(body.message),
        source: "llm" as const,
      });
    }

    if (result.salvage && !salvaged) salvaged = result.salvage;

    const parkedFor = markCooldown(config.fingerprint, result.kind, result.label);
    const cooling = parkedFor > 0 ? `, cooling down for ${Math.round(parkedFor / 1000)}s` : "";
    const next = attempts[index + 1];
    const nextLabel = next
      ? `, failing over to #${next.slot} (${next.provider})...`
      : " - no providers left in the chain.";

    console.warn(
      `${LOG} provider #${config.slot} (${config.provider}) failed [${result.label}]${cooling}${nextLabel}`,
    );
  }

  if (salvaged) {
    console.warn(
      `${LOG} every provider failed the JSON contract; using the best prose we got with a neutral expression.`,
    );
    return NextResponse.json({
      text: salvaged,
      emotion: coerceEmotion(undefined),
      links: groundedLinks(body.message),
      source: "llm" as const,
    });
  }

  return localAnswer(body.message);
}

/* -------------------------------------------------------------------------
 * One attempt against one provider
 * ---------------------------------------------------------------------- */

interface Envelope {
  text: string;
  emotion: AvatarEmotion;
}

type AttemptResult =
  | { ok: true; envelope: Envelope }
  | { ok: false; kind: FailureKind; label: string; salvage?: string };

/** Raw transport outcome, before the envelope is validated. */
type ProviderOutcome =
  | { ok: true; raw: string }
  | { ok: false; status: number; detail: string };

async function attemptProvider(
  config: LlmProviderConfig,
  system: string,
  body: ChatBody,
  budgetMs: number,
): Promise<AttemptResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);

  try {
    const outcome =
      config.provider === "gemini"
        ? await callGemini(config, system, body, controller.signal)
        : await callOpenAICompatible(config, system, body, controller.signal);

    if (!outcome.ok) {
      const kind = classifyFailure(outcome.status, outcome.detail);
      return { ok: false, kind, label: shortLabel(outcome.status, kind) };
    }

    const envelope = parseAssistantEnvelope(outcome.raw);
    if (envelope) return { ok: true, envelope };

    // Valid completion, unusable shape. Hand the chain a chance to do better,
    // but keep the prose: if every provider breaks the contract, readable text
    // with a neutral face still beats the canned FAQ answer.
    const text = outcome.raw.trim();
    if (text === "") {
      return { ok: false, kind: "invalid", label: "empty completion" };
    }

    return {
      ok: false,
      kind: "invalid",
      label: "malformed output (not the {text, emotion} envelope)",
      salvage: text,
    };
  } catch (cause) {
    // Swallow the upstream error on purpose: its body can echo request
    // headers. Only a shape-level description reaches the log.
    if (cause instanceof Error && cause.name === "AbortError") {
      return {
        ok: false,
        kind: "transient",
        label: `timeout after ${Math.round(budgetMs / 1000)}s`,
      };
    }
    const reason = cause instanceof Error ? cause.message : String(cause);
    return { ok: false, kind: "transient", label: `network error (${reason})` };
  } finally {
    clearTimeout(timer);
  }
}

/** Short, safe description of a failure. Never contains a key or a body. */
function shortLabel(status: number, kind: FailureKind): string {
  const code = status > 0 ? `HTTP ${status}` : "transport";
  return `${code} / ${kind}`;
}

/** Read an error body for the log without letting a huge page through. */
async function describeFailure(response: Response): Promise<string> {
  let detail = "";
  try {
    detail = (await response.text()).replace(/\s+/g, " ").slice(0, 400);
  } catch {
    detail = "<unreadable body>";
  }
  return `HTTP ${response.status} ${response.statusText} ${detail}`.trim();
}

/** Point at the most common cause of each status so the log is actionable. */
function hintForStatus(status: number, provider: string): string {
  if (status === 400) return "malformed request, or the model rejected a field";
  if (status === 401 || status === 403) {
    return provider === "gemini"
      ? "the API key was rejected - check the key is a Google AI Studio key and the Generative Language API is enabled"
      : "the API key was rejected - check the key for this slot";
  }
  if (status === 402) return "out of credit - top up or let the chain fail over";
  if (status === 404) {
    if (provider === "gemini") {
      return "model not found for this key - try gemini-2.0-flash (the 1.5 series is unavailable to newer keys)";
    }
    return "model not found - the configured model is stale and live discovery could not replace it";
  }
  if (status === 429) return "rate limited or out of quota";
  if (status >= 500) return "provider-side outage";
  return "unexpected status";
}

/* -------------------------------------------------------------------------
 * OpenAI-compatible adapter (OpenAI, Groq, OpenRouter, proxies)
 * ---------------------------------------------------------------------- */

function toOpenAiMessages(system: string, body: ChatBody) {
  return [
    { role: "system" as const, content: system },
    ...body.history.map((turn) => ({
      role: turn.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: turn.text,
    })),
    { role: "user" as const, content: body.message },
  ];
}

async function callOpenAICompatible(
  config: LlmProviderConfig,
  system: string,
  body: ChatBody,
  signal: AbortSignal,
): Promise<ProviderOutcome> {
  const post = (model: string) =>
    fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        // OpenRouter attribution. Empty for every other provider.
        ...config.headers,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Provider-level JSON mode. parseAssistantEnvelope still validates.
        response_format: { type: "json_object" },
        messages: toOpenAiMessages(system, body),
      }),
    });

  // Prefer an id already proven live for THIS key over the configured one, so
  // a decommissioned model costs one failed call, not one per request. The
  // cache is scoped per key, so a second Groq key cannot inherit - or
  // overwrite - what the first one discovered.
  const cached = getWorkingModel(config.scope);
  let model = cached ?? config.model;
  let response = await post(model);
  let detail = response.ok ? "" : await describeFailure(response);

  if (!response.ok && isModelAvailabilityError(response.status, detail)) {
    console.warn(`${LOG} #${config.slot} model "${model}" was rejected: ${detail}`);
    const discovered = await discoverChatModel(
      config.baseUrl,
      config.apiKey,
      signal,
      config.headers,
    );

    if (discovered && discovered !== model) {
      console.info(
        `${LOG} #${config.slot} fallback to active ${providerLabel(config.provider)} model: ${discovered}`,
      );
      model = discovered;
      response = await post(model);
      detail = response.ok ? "" : await describeFailure(response);
    } else if (!discovered) {
      console.error(
        `${LOG} #${config.slot} could not read a live model list from ${config.baseUrl}/models.`,
      );
    }
  }

  if (!response.ok) {
    console.error(
      `${LOG} #${config.slot} ${config.provider} ${detail} -`,
      hintForStatus(response.status, config.provider),
    );
    return { ok: false, status: response.status, detail };
  }

  // Only cache once a request has actually succeeded with this id.
  if (model !== cached) rememberWorkingModel(config.scope, model);

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return { ok: true, raw: data.choices?.[0]?.message?.content ?? "" };
}

/* -------------------------------------------------------------------------
 * Gemini adapter
 * ---------------------------------------------------------------------- */

interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

/**
 * Gemini rejects a `contents` array that does not begin with a user turn, and
 * it expects roles to alternate. `normalizeHistory` has already guaranteed
 * both, so this is a straight mapping plus the live question on the end.
 */
function toGeminiContents(body: ChatBody): GeminiContent[] {
  const turns: GeminiContent[] = body.history.map((turn) => ({
    role: turn.role === "assistant" ? ("model" as const) : ("user" as const),
    parts: [{ text: turn.text }],
  }));

  const last = turns[turns.length - 1];
  if (last && last.role === "user") {
    last.parts.push({ text: body.message });
  } else {
    turns.push({ role: "user", parts: [{ text: body.message }] });
  }

  return turns;
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
}

async function callGemini(
  config: LlmProviderConfig,
  system: string,
  body: ChatBody,
  signal: AbortSignal,
): Promise<ProviderOutcome> {
  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0.4,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // Structured output: Gemini guarantees raw JSON in this exact shape, with
    // no markdown fence to strip. parseAssistantEnvelope still validates.
    responseMimeType: "application/json",
    responseSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        emotion: { type: "string", enum: [...AVATAR_EMOTIONS] },
      },
      required: ["text", "emotion"],
    },
  };

  const request = (gen: Record<string, unknown>) =>
    fetch(url, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        // Header auth, so the key never lands in a URL or an access log.
        "x-goog-api-key": config.apiKey,
        ...config.headers,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: toGeminiContents(body),
        generationConfig: gen,
      }),
    });

  let response = await request(generationConfig);

  // Older or lighter models reject `responseSchema`. Retry once with plain
  // JSON mode rather than failing the provider over for a config quirk.
  if (response.status === 400) {
    const detail = await describeFailure(response);
    if (/responseSchema|response_schema|Unknown name/i.test(detail)) {
      console.warn(
        `${LOG} #${config.slot} gemini rejected responseSchema on ${config.model}; retrying with plain JSON mode.`,
      );
      const { responseSchema: _omit, ...withoutSchema } = generationConfig;
      void _omit;
      response = await request(withoutSchema);
    } else {
      console.error(`${LOG} #${config.slot} gemini ${detail} -`, hintForStatus(400, "gemini"));
      return { ok: false, status: 400, detail };
    }
  }

  if (!response.ok) {
    const detail = await describeFailure(response);
    console.error(
      `${LOG} #${config.slot} gemini ${detail} -`,
      hintForStatus(response.status, "gemini"),
    );
    return { ok: false, status: response.status, detail };
  }

  const data = (await response.json()) as GeminiResponse;

  if (data.promptFeedback?.blockReason) {
    const reason = data.promptFeedback.blockReason;
    console.warn(`${LOG} #${config.slot} gemini blocked the prompt (${reason}).`);
    return { ok: false, status: 200, detail: `blocked: ${reason}` };
  }

  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS") {
    console.warn(
      `${LOG} #${config.slot} gemini hit MAX_TOKENS (${MAX_OUTPUT_TOKENS}); the JSON may be truncated.`,
    );
  }

  // Join every part: structured output can arrive split across parts.
  const text = (candidate?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  return { ok: true, raw: text };
}
