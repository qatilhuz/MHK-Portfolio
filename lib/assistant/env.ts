/**
 * LLM configuration resolver.
 *
 * Reading `process.env` directly is how the assistant kept silently falling
 * back to the knowledge base: a trailing space in `LLM_PROVIDER=gemini ` does
 * not match `"gemini"`, so execution dropped into the OpenAI branch and the
 * Google key was rejected by api.openai.com. Everything here is defensive
 * normalisation of hand-edited `.env` files.
 *
 * This module now resolves an ORDERED CHAIN of providers rather than a single
 * one, so `/api/chat` can fail over from an exhausted key to the next without
 * the visitor noticing. The chain is assembled from three sources, in this
 * order of priority:
 *
 *   1. Numbered priority slots   LLM_API_KEY_1 .. LLM_API_KEY_6
 *   2. Named provider keys       GROQ_API_KEY, GEMINI_API_KEY, GOOGLE_API_KEY,
 *                                OPENROUTER_API_KEY, OPENAI_API_KEY
 *   3. The legacy single key     LLM_API_KEY (or AI_API_KEY)
 *
 * BACKWARD COMPATIBILITY: an existing `.env` that sets only LLM_API_KEY (plus
 * optionally LLM_PROVIDER / LLM_MODEL / LLM_API_BASE) resolves to a chain of
 * exactly one entry, built by the same rules as before. Nothing about that
 * setup changes.
 *
 * SECURITY: this module is server-only by construction - it is imported by the
 * route handler, never by a client component, and no value it returns is ever
 * sent to the browser. `describeLlmConfig` masks the key for logging, and
 * `fingerprintKey` derives a non-reversible id so cooldown bookkeeping in
 * models.ts never has to hold a secret.
 */

export type LlmProvider = "openai" | "gemini" | "groq" | "openrouter";

const GEMINI_ALIASES = new Set([
  "gemini",
  "google",
  "googleai",
  "google-ai",
  "google_ai",
  "google-gemini",
  "googlegenerativeai",
  "generativelanguage",
  "aistudio",
  "google-ai-studio",
]);

const GROQ_ALIASES = new Set(["groq", "groqcloud", "groq-cloud"]);

/**
 * OpenRouter was previously folded into the OpenAI alias list. It is its own
 * provider now because it needs attribution headers that plain OpenAI does
 * not, and because its model ids are namespaced (`meta-llama/...`).
 */
const OPENROUTER_ALIASES = new Set([
  "openrouter",
  "open-router",
  "open_router",
  "openrouterai",
  "openrouter-ai",
]);

const OPENAI_ALIASES = new Set([
  "openai",
  "oai",
  "open-ai",
  "azure",
  "azureopenai",
  "azure-openai",
  "together",
  "deepseek",
  "mistral",
  "perplexity",
  "ollama",
  "llamacpp",
  "lmstudio",
  "local",
  "compatible",
  "openai-compatible",
]);

export const DEFAULT_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_OPENAI_BASE = "https://api.openai.com/v1";
/** Groq speaks the OpenAI wire format, but from its own host. */
export const DEFAULT_GROQ_BASE = "https://api.groq.com/openai/v1";
/** OpenRouter also speaks the OpenAI wire format, from its own host. */
export const DEFAULT_OPENROUTER_BASE = "https://openrouter.ai/api/v1";

/**
 * Google retired the 1.5 series for keys created from mid-2025 onward, so a
 * brand-new AI Studio key 404s on `gemini-1.5-flash`. 2.0-flash is the current
 * free-tier default and is what a fresh key can actually reach.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-2.0-flash";
export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
/**
 * Groq retires models aggressively, so treat this only as a starting guess -
 * lib/assistant/models.ts discovers a live id when this one is rejected.
 */
export const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
/** A free-tier id, so an OpenRouter key with no credit still answers. */
export const DEFAULT_OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

/** How many `LLM_API_KEY_n` slots are scanned. */
export const MAX_NUMBERED_SLOTS = 6;

/** Quote characters people paste in from docs, including smart quotes. */
const QUOTES = ['"', "'", "`", "\u201C", "\u201D", "\u2018", "\u2019"];

/**
 * Read one variable the way a tolerant `.env` parser should: strip stray CR
 * (Windows-edited files), tabs, zero-width characters and a BOM, then peel any
 * surrounding quotes. Returns undefined for anything that ends up empty, so
 * `LLM_API_KEY=` and `LLM_API_KEY=""` both read as "not configured".
 */
export function readEnv(name: string): string | undefined {
  const raw = process.env[name];
  if (typeof raw !== "string") return undefined;

  let value = raw.replace(/[\r\n\t\u200B-\u200D\uFEFF]/g, "").trim();

  // Peel repeatedly: a value can arrive as '"sk-..."' once dotenv has had a go.
  for (let guard = 0; guard < 4; guard += 1) {
    const first = value.charAt(0);
    const last = value.charAt(value.length - 1);
    if (value.length < 2 || !QUOTES.includes(first) || !QUOTES.includes(last)) break;
    value = value.slice(1, -1).trim();
  }

  return value === "" ? undefined : value;
}

/** First variable in the list that holds a usable value. */
function readFirstEnv(names: string[]): { name: string; value: string } | null {
  for (const name of names) {
    const value = readEnv(name);
    if (value) return { name, value };
  }
  return null;
}

/** Google AI Studio keys are unambiguous: 39 chars beginning `AIza`. */
function looksLikeGoogleKey(key: string): boolean {
  return /^AIza[\w-]{10,}$/.test(key);
}

/** OpenAI and most compatible proxies issue `sk-` / `sk-proj-` keys. */
function looksLikeOpenAiKey(key: string): boolean {
  return /^sk-/i.test(key);
}

/** Groq issues `gsk_...` keys, which are not valid at any other provider. */
function looksLikeGroqKey(key: string): boolean {
  return /^gsk_/i.test(key);
}

/** OpenRouter issues `sk-or-v1-...`. Must be tested BEFORE the plain `sk-`. */
function looksLikeOpenRouterKey(key: string): boolean {
  return /^sk-or-/i.test(key);
}

/**
 * Infer the provider from the key's shape, or null when the shape says
 * nothing. Order matters: `sk-or-` is also an `sk-`, so OpenRouter has to be
 * ruled out before OpenAI or every OpenRouter key would be sent to
 * api.openai.com and rejected.
 */
export function detectProviderFromKey(key: string): LlmProvider | null {
  if (looksLikeGoogleKey(key)) return "gemini";
  if (looksLikeGroqKey(key)) return "groq";
  if (looksLikeOpenRouterKey(key)) return "openrouter";
  if (looksLikeOpenAiKey(key)) return "openai";
  return null;
}

/** Human-readable shape, for a log note. Never includes the key itself. */
function keyShapeLabel(provider: LlmProvider): string {
  if (provider === "gemini") return "AIza...";
  if (provider === "groq") return "gsk_...";
  if (provider === "openrouter") return "sk-or-...";
  return "sk-...";
}

/** Every provider except Gemini is driven through the OpenAI wire format. */
export function isOpenAiCompatible(provider: LlmProvider): boolean {
  return provider !== "gemini";
}

function normaliseProvider(declared: string | undefined): LlmProvider | null {
  if (!declared) return null;
  const key = declared.toLowerCase().replace(/\s+/g, "");
  if (GEMINI_ALIASES.has(key)) return "gemini";
  if (GROQ_ALIASES.has(key)) return "groq";
  if (OPENROUTER_ALIASES.has(key)) return "openrouter";
  if (OPENAI_ALIASES.has(key)) return "openai";
  // Unknown but clearly flavoured, e.g. "gemini-pro" in the wrong slot.
  if (key.includes("openrouter")) return "openrouter";
  if (key.includes("gemini") || key.includes("google")) return "gemini";
  if (key.includes("groq")) return "groq";
  if (key.includes("openai")) return "openai";
  return null;
}

export function defaultBaseFor(provider: LlmProvider): string {
  if (provider === "gemini") return DEFAULT_GEMINI_BASE;
  if (provider === "groq") return DEFAULT_GROQ_BASE;
  if (provider === "openrouter") return DEFAULT_OPENROUTER_BASE;
  return DEFAULT_OPENAI_BASE;
}

export function defaultModelFor(provider: LlmProvider): string {
  if (provider === "gemini") return DEFAULT_GEMINI_MODEL;
  if (provider === "groq") return DEFAULT_GROQ_MODEL;
  if (provider === "openrouter") return DEFAULT_OPENROUTER_MODEL;
  return DEFAULT_OPENAI_MODEL;
}

/** Hostname fragments that prove a base URL belongs to a specific provider. */
const BASE_URL_SIGNALS: ReadonlyArray<readonly [RegExp, LlmProvider]> = [
  [/openrouter\.ai/i, "openrouter"],
  [/groq\.com/i, "groq"],
  [/googleapis\.com/i, "gemini"],
  [/api\.openai\.com/i, "openai"],
];

function providerFromBase(base: string): LlmProvider | null {
  for (const [pattern, provider] of BASE_URL_SIGNALS) {
    if (pattern.test(base)) return provider;
  }
  return null;
}

/**
 * Stable, non-reversible id for one (provider, key) pair.
 *
 * Used as the cooldown key and the model-discovery cache scope. A plain hash
 * is deliberate: cooldown state has to survive inside a module-level Map, and
 * nothing in that Map should ever be a secret. Two 32-bit hashes are combined
 * so the 16-hex-char result does not collide across the handful of keys a
 * deployment realistically configures.
 */
export function fingerprintKey(provider: string, apiKey: string): string {
  const input = `${provider}\u0000${apiKey}`;
  let fnv = 0x811c9dc5;
  let djb = 5381;

  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    fnv = Math.imul(fnv ^ code, 0x01000193) >>> 0;
    djb = (Math.imul(djb, 33) + code) >>> 0;
  }

  return `${fnv.toString(16).padStart(8, "0")}${djb.toString(16).padStart(8, "0")}`;
}

/**
 * OpenRouter asks callers to identify themselves. Both headers are optional to
 * the API but they are what keeps a key off the anonymous rate-limit tier, so
 * they are always sent. Neither value is a secret.
 */
function openRouterHeaders(): Record<string, string> {
  const referer =
    readEnv("OPENROUTER_SITE_URL") ??
    readEnv("NEXT_PUBLIC_SITE_URL") ??
    "https://github.com/qatilhuz/MHK-Portfolio";
  const title = readEnv("OPENROUTER_APP_TITLE") ?? "Huzaifa Khan Portfolio Assistant";
  return { "HTTP-Referer": referer, "X-Title": title };
}

/** The original single-provider shape, kept for backward compatibility. */
export interface LlmConfig {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  /** Human-readable notes about anything that was corrected, for the log. */
  notes: string[];
}

/** One link in the failover chain. */
export interface LlmProviderConfig extends LlmConfig {
  /** 1-based position in the chain. Only used for logging. */
  slot: number;
  /** Which environment variable supplied the key, e.g. "LLM_API_KEY_2". */
  origin: string;
  /** Extra request headers this provider requires. Never secret. */
  headers: Record<string, string>;
  /** Non-secret id for cooldown bookkeeping. */
  fingerprint: string;
  /** Cache scope for discovered model ids: provider + fingerprint. */
  scope: string;
}

interface EntryInput {
  origin: string;
  apiKey: string;
  declaredProvider?: string;
  declaredModel?: string;
  declaredBase?: string;
  /** Provider implied by the variable name, e.g. GROQ_API_KEY -> groq. */
  assumedProvider?: LlmProvider;
}

/**
 * Resolve one chain entry, repairing the mismatches that make a Gemini key
 * fail against an OpenAI endpoint. This is the logic that used to live inline
 * in `resolveLlmConfig`, lifted out so every slot in the chain gets exactly
 * the same treatment.
 */
function buildEntry(input: EntryInput): Omit<LlmProviderConfig, "slot"> | null {
  const apiKey = input.apiKey;
  if (!apiKey) return null;

  const notes: string[] = [];

  let provider =
    normaliseProvider(input.declaredProvider) ??
    input.assumedProvider ??
    detectProviderFromKey(apiKey) ??
    "openai";

  if (input.declaredProvider && !normaliseProvider(input.declaredProvider)) {
    notes.push(
      `${input.origin}: provider "${input.declaredProvider}" is not recognised; using "${provider}"`,
    );
  }

  const configuredBase = input.declaredBase;
  const keyShape = detectProviderFromKey(apiKey);
  const baseOwner = configuredBase ? providerFromBase(configuredBase) : null;
  /** Trailing `/models` or slash dropped so URL building stays predictable. */
  const cleanBase = (value: string) => value.replace(/\/+$/, "").replace(/\/models$/i, "");

  let baseUrl: string;

  if (!configuredBase) {
    // A Google key can never authenticate against OpenAI. Correct an
    // impossible pairing whenever the operator has not overridden the host.
    if (keyShape && keyShape !== provider) {
      notes.push(
        `${input.origin} looks like a ${keyShape} key (${keyShapeLabel(keyShape)}); switched from "${provider}" to the ${keyShape} endpoint`,
      );
      provider = keyShape;
    }
    baseUrl = defaultBaseFor(provider);
  } else if (!baseOwner) {
    // An unrecognised host is a proxy, a gateway or a local server. Those are
    // allowed to accept any key format, so the declared provider stands and
    // no key-shape repair is attempted.
    baseUrl = cleanBase(configuredBase);
  } else if (keyShape && keyShape !== baseOwner) {
    // The host and the key disagree, and both are recognisable. The KEY wins:
    // its prefix is a hard fact about where it can authenticate, while the
    // base URL is a hand-edited string and the likelier copy-paste mistake.
    // An AIza key posted to api.openai.com cannot work under any config.
    notes.push(
      `${input.origin}: base URL "${configuredBase}" belongs to ${baseOwner} but the key is a ${keyShape} key (${keyShapeLabel(keyShape)}); ignoring the base and using ${defaultBaseFor(keyShape)}`,
    );
    provider = keyShape;
    baseUrl = defaultBaseFor(provider);
  } else {
    // The host is recognised and nothing contradicts it, so it is the
    // strongest signal available: a request to api.groq.com needs Groq's
    // defaults, whatever LLM_PROVIDER_n happens to say.
    if (baseOwner !== provider) {
      notes.push(
        `${input.origin}: base URL points at ${baseOwner}; treating the provider as "${baseOwner}"`,
      );
      provider = baseOwner;
    }
    baseUrl = cleanBase(configuredBase);
  }

  const defaultModel = defaultModelFor(provider);
  let model = defaultModel;

  if (input.declaredModel) {
    // `models/gemini-2.0-flash` is the full resource name; the path adds that.
    const bare = input.declaredModel.replace(/^models\//i, "");
    // Deliberately no family check for Groq or OpenRouter: Groq serves llama,
    // qwen, kimi and openai/gpt-oss ids, OpenRouter namespaces everything
    // (`google/gemini-2.0-flash-exp:free`), and a decommissioned id is
    // repaired at runtime by models.ts.
    const wrongFamily =
      (provider === "gemini" && /^(gpt|o[13]|text-|davinci|chatgpt)/i.test(bare)) ||
      (provider === "openai" && /^gemini/i.test(bare));

    if (wrongFamily) {
      notes.push(
        `${input.origin}: model "${input.declaredModel}" is not a ${provider} model; falling back to ${defaultModel}`,
      );
    } else {
      model = bare;
    }
  }

  const fingerprint = fingerprintKey(provider, apiKey);

  return {
    origin: input.origin,
    provider,
    apiKey,
    model,
    baseUrl,
    headers: provider === "openrouter" ? openRouterHeaders() : {},
    fingerprint,
    scope: `${provider}:${fingerprint}`,
    notes,
  };
}

/** Named provider keys, collected automatically when present. */
const NAMED_SOURCES: ReadonlyArray<{
  name: string;
  provider: LlmProvider;
  keyVars: string[];
  modelVars: string[];
  baseVars: string[];
}> = [
  {
    name: "groq",
    provider: "groq",
    keyVars: ["GROQ_API_KEY"],
    modelVars: ["GROQ_MODEL"],
    baseVars: ["GROQ_BASE_URL"],
  },
  {
    name: "gemini",
    provider: "gemini",
    keyVars: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    modelVars: ["GEMINI_MODEL", "GOOGLE_MODEL"],
    baseVars: ["GEMINI_BASE_URL"],
  },
  {
    name: "openrouter",
    provider: "openrouter",
    keyVars: ["OPENROUTER_API_KEY"],
    modelVars: ["OPENROUTER_MODEL"],
    baseVars: ["OPENROUTER_BASE_URL"],
  },
  {
    name: "openai",
    provider: "openai",
    keyVars: ["OPENAI_API_KEY"],
    modelVars: ["OPENAI_MODEL"],
    baseVars: ["OPENAI_BASE_URL"],
  },
];

/** Tokens accepted in LLM_PRIORITY_ORDER, mapped to an internal group name. */
const ORDER_ALIASES: Record<string, string> = {
  groq: "groq",
  gemini: "gemini",
  google: "gemini",
  googleai: "gemini",
  openrouter: "openrouter",
  openai: "openai",
  llm: "llm",
  legacy: "llm",
  default: "llm",
};

function parsePriorityOrder(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,\s|>]+/)
    .map((token) => token.trim().toLowerCase().replace(/[^a-z]/g, ""))
    .filter((token) => token !== "")
    .map((token) => ORDER_ALIASES[token])
    .filter((name): name is string => Boolean(name));
}

/** Every candidate the environment describes, before ordering or dedup. */
function collectInputs(): { numbered: EntryInput[]; groups: Map<string, EntryInput> } {
  const numbered: EntryInput[] = [];

  for (let slot = 1; slot <= MAX_NUMBERED_SLOTS; slot += 1) {
    const apiKey = readEnv(`LLM_API_KEY_${slot}`);
    if (!apiKey) continue;

    numbered.push({
      origin: `LLM_API_KEY_${slot}`,
      apiKey,
      declaredProvider: readEnv(`LLM_PROVIDER_${slot}`),
      declaredModel: readEnv(`LLM_MODEL_${slot}`),
      // Both spellings accepted: _BASE_URL_n is the documented one, and
      // _API_BASE_n mirrors the legacy LLM_API_BASE.
      declaredBase: readEnv(`LLM_BASE_URL_${slot}`) ?? readEnv(`LLM_API_BASE_${slot}`),
    });
  }

  const groups = new Map<string, EntryInput>();

  for (const source of NAMED_SOURCES) {
    const found = readFirstEnv(source.keyVars);
    if (!found) continue;

    groups.set(source.name, {
      origin: found.name,
      apiKey: found.value,
      declaredModel: readFirstEnv(source.modelVars)?.value,
      declaredBase: readFirstEnv(source.baseVars)?.value,
      assumedProvider: source.provider,
    });
  }

  // The legacy single key, last by default - LLM_PRIORITY_ORDER can move it.
  const legacy = readFirstEnv(["LLM_API_KEY", "AI_API_KEY"]);
  if (legacy) {
    groups.set("llm", {
      origin: legacy.name,
      apiKey: legacy.value,
      declaredProvider: readEnv("LLM_PROVIDER"),
      declaredModel: readEnv("LLM_MODEL"),
      declaredBase: readEnv("LLM_API_BASE") ?? readEnv("LLM_BASE_URL"),
    });
  }

  return { numbered, groups };
}

/**
 * Resolve the ordered failover chain.
 *
 * Numbered slots always come first, in strict ascending order, because an
 * operator who numbered them has stated a preference explicitly. Named
 * provider keys follow, ordered by LLM_PRIORITY_ORDER when it is set and by
 * the built-in order (groq, gemini, openrouter, openai, then the legacy key)
 * when it is not.
 *
 * Identical (provider, key) pairs are collapsed so the same exhausted key is
 * never attempted twice inside one request - a deployment that sets both
 * GROQ_API_KEY and LLM_API_KEY to the same value gets one chain entry, not two.
 */
export function resolveLlmChain(): LlmProviderConfig[] {
  const { numbered, groups } = collectInputs();

  const ordered: EntryInput[] = [...numbered];
  const taken = new Set<string>();

  for (const name of parsePriorityOrder(readEnv("LLM_PRIORITY_ORDER"))) {
    const input = groups.get(name);
    if (input && !taken.has(name)) {
      taken.add(name);
      ordered.push(input);
    }
  }

  // Anything the order did not mention keeps its declaration order, which is
  // the NAMED_SOURCES order with the legacy key appended last.
  for (const [name, input] of groups) {
    if (!taken.has(name)) {
      taken.add(name);
      ordered.push(input);
    }
  }

  const chain: LlmProviderConfig[] = [];
  const seen = new Set<string>();

  for (const input of ordered) {
    const entry = buildEntry(input);
    if (!entry) continue;

    // Dedup on the resolved pair, not the declared one: two variables can
    // name different providers and still land on the same endpoint and key.
    const identity = `${entry.provider}:${entry.apiKey}`;
    if (seen.has(identity)) continue;
    seen.add(identity);

    chain.push({ ...entry, slot: chain.length + 1 });
  }

  return chain;
}

/**
 * The first link in the chain, in the original single-provider shape.
 *
 * Kept so any caller that only ever wanted "the" provider still compiles and
 * behaves identically on a single-key deployment. Returns null when no key is
 * configured at all, which is a supported state, not an error.
 */
export function resolveLlmConfig(): LlmConfig | null {
  const [first] = resolveLlmChain();
  if (!first) return null;

  return {
    provider: first.provider,
    apiKey: first.apiKey,
    model: first.model,
    baseUrl: first.baseUrl,
    notes: first.notes,
  };
}

/** One-line, key-masked summary safe to print to the server log. */
export function describeLlmConfig(config: LlmConfig): string {
  const masked = `${config.apiKey.slice(0, 4)}...(${config.apiKey.length} chars)`;
  return `provider=${config.provider} model=${config.model} base=${config.baseUrl} key=${masked}`;
}

/** Friendly name for a log line. */
export function providerLabel(provider: LlmProvider): string {
  if (provider === "groq") return "Groq";
  if (provider === "gemini") return "Gemini";
  if (provider === "openrouter") return "OpenRouter";
  return "OpenAI";
}

/** Multi-line, key-masked summary of the whole chain, for the startup log. */
export function describeLlmChain(chain: LlmProviderConfig[]): string {
  if (chain.length === 0) return "no LLM providers configured";

  return chain
    .map(
      (entry) =>
        `  #${entry.slot} ${entry.origin} -> ${describeLlmConfig(entry)} fp=${entry.fingerprint}`,
    )
    .join("\n");
}
