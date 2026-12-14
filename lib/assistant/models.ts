/**
 * Live model discovery, failure classification and provider cooldown.
 *
 * Groq decommissions model ids on a rolling basis, so a value pinned in
 * .env.local goes stale and every chat completion starts returning 400
 * `model_decommissioned` or 404 `model_not_found`. Rather than making the
 * operator chase release notes, we ask `GET /models` for the live list and
 * retry once with an id that actually exists.
 *
 * The cooldown half of this module supports the failover chain: once a key has
 * been refused for quota or for auth, retrying it on the next message only
 * burns latency, so it is parked for a few minutes and the chain skips
 * straight to the next provider.
 *
 * SECURITY: server-only. The key is used for the discovery request and is
 * never logged or returned - only the resolved model id is surfaced. Cooldown
 * state is keyed on the opaque fingerprint from env.ts, so no secret is ever
 * held in this module's maps.
 */

/**
 * Ids that answer `/models` but cannot serve a chat completion: speech to
 * text, text to speech, safety classifiers, embeddings, rerankers, image
 * models. Taking `data[0]` blindly tends to land on one of these - Groq lists
 * `whisper-large-v3` and `llama-guard-*` alongside the chat models.
 */
const NOT_CHAT =
  /whisper|tts|guard|embed|rerank|moderation|dall-?e|sora|transcribe|speech|playai|distil|vision-only|image/i;

/**
 * Preference order, best first. Favour a large instruct model, fall back to a
 * fast small one, then anything plausible. Without this the "first" id is
 * arbitrary and may be a tiny or preview model that handles JSON badly.
 */
const PREFERRED: RegExp[] = [
  /^llama-3\.3-70b-versatile$/i,
  /^llama-3\.1-8b-instant$/i,
  /^meta-llama\/llama-4-\w+/i,
  /llama-3\.3/i,
  /llama-3\.1/i,
  /llama-4/i,
  /^gpt-4o-mini$/i,
  /^gpt-4o$/i,
  /gpt-oss/i,
  /qwen/i,
  /kimi/i,
  /mixtral|mistral/i,
  /gemma/i,
  /llama/i,
];

export interface ModelListEntry {
  id?: unknown;
  active?: unknown;
  object?: unknown;
}

/**
 * Choose the best chat-capable id from a `/models` payload. Exported so the
 * selection rules can be tested without a network call.
 */
export function pickChatModel(entries: ModelListEntry[]): string | null {
  const ids = entries
    .filter((entry) => entry && entry.active !== false)
    .map((entry) => (typeof entry.id === "string" ? entry.id : ""))
    .filter((id) => id !== "" && !NOT_CHAT.test(id));

  if (ids.length === 0) return null;

  for (const pattern of PREFERRED) {
    const match = ids.find((id) => pattern.test(id));
    if (match) return match;
  }

  // Nothing recognised, but it is at least not a speech or guard model.
  return ids[0];
}

/* -------------------------------------------------------------------------
 * Discovered-model cache
 * ---------------------------------------------------------------------- */

interface CacheEntry {
  model: string;
  at: number;
}

const DISCOVERY_TTL_MS = 10 * 60 * 1000;

/**
 * Keyed by SCOPE (`provider:fingerprint`), not by base URL.
 *
 * Two chain entries can share a base URL - two OpenRouter keys, or a primary
 * and a backup Groq key - and they do not necessarily have access to the same
 * models. Keying on the base alone let the second key's discovery result
 * overwrite the first's, which is exactly the cross-contamination the chain
 * must not have.
 */
const cache = new Map<string, CacheEntry>();

/** A model id already proven to work for this scope, if still fresh. */
export function getWorkingModel(scope: string): string | null {
  const hit = cache.get(scope);
  if (!hit) return null;
  if (Date.now() - hit.at > DISCOVERY_TTL_MS) {
    cache.delete(scope);
    return null;
  }
  return hit.model;
}

export function rememberWorkingModel(scope: string, model: string): void {
  cache.set(scope, { model, at: Date.now() });
}

/** Test seam - discovery caches in module scope, which persists across calls. */
export function clearModelCache(): void {
  cache.clear();
}

/* -------------------------------------------------------------------------
 * Failure classification
 * ---------------------------------------------------------------------- */

export type FailureKind =
  /** Out of tokens, credit or requests. Worth retrying later, not now. */
  | "quota"
  /** Key rejected or lacking permission. Will not fix itself quickly. */
  | "auth"
  /** The model id is gone; discovery can repair this without failing over. */
  | "model"
  /** Timeout, network error or provider-side 5xx. Try the next provider. */
  | "transient"
  /** Anything else, including a reply we could not parse. */
  | "invalid";

/** 429 / 402: a per-minute or per-day limit. Short park. */
export const QUOTA_COOLDOWN_MS = 300_000;
/** 401 / 403: a bad or revoked key. Long park. */
export const AUTH_COOLDOWN_MS = 900_000;

const QUOTA_PATTERN =
  /insufficient[_\s-]?quota|rate[_\s-]?limit|resource[_\s-]?exhausted|quota|billing|credit|payment[_\s-]?required|too many requests/i;

const AUTH_PATTERN =
  /permission[_\s-]?denied|api[_\s-]?key[_\s-]?(not[_\s-]?valid|invalid|expired)|invalid[_\s-]?api[_\s-]?key|unauthorized|unauthenticated|forbidden|invalid[_\s-]?authentication/i;

/**
 * Does this upstream error mean "that model id is no longer valid"? Only
 * those are worth re-trying with a different model; an auth or quota failure
 * would just fail again.
 */
export function isModelAvailabilityError(status: number, detail: string): boolean {
  if (status !== 400 && status !== 404) return false;
  return /decommission|model_not_found|does not exist|no longer (available|supported)|unknown model|invalid model|not found/i.test(
    detail,
  );
}

/**
 * Bucket an upstream failure so the chain knows whether to park the key.
 *
 * Status is checked before the body text because a provider that returns 429
 * is rate limited whatever its prose says, while the patterns catch the
 * providers that bury `RESOURCE_EXHAUSTED` inside a 400.
 */
export function classifyFailure(status: number, detail: string): FailureKind {
  if (status === 429 || status === 402) return "quota";
  if (status === 401 || status === 403) return "auth";

  const text = detail ?? "";
  if (QUOTA_PATTERN.test(text)) return "quota";
  if (AUTH_PATTERN.test(text)) return "auth";

  if (isModelAvailabilityError(status, text)) return "model";
  // status 0 is our own abort (per-attempt timeout) or a transport error.
  if (status === 0 || status >= 500) return "transient";

  return "invalid";
}

/** How long this kind of failure should park a key, or 0 for "do not park". */
export function cooldownForKind(kind: FailureKind): number {
  if (kind === "quota") return QUOTA_COOLDOWN_MS;
  if (kind === "auth") return AUTH_COOLDOWN_MS;
  return 0;
}

/* -------------------------------------------------------------------------
 * Provider cooldown
 * ---------------------------------------------------------------------- */

export interface CooldownEntry {
  until: number;
  reason: string;
}

/**
 * Bounded so a long-lived server process cannot accumulate entries without
 * limit. 32 is far more than the six slots the resolver can produce, with
 * room for key rotation inside one process lifetime.
 */
const MAX_COOLDOWN_ENTRIES = 32;

const cooldowns = new Map<string, CooldownEntry>();

/** Drop expired rows, then the soonest-expiring one, until there is room. */
function evictIfFull(now: number): void {
  if (cooldowns.size < MAX_COOLDOWN_ENTRIES) return;

  for (const [key, entry] of cooldowns) {
    if (entry.until <= now) cooldowns.delete(key);
  }
  if (cooldowns.size < MAX_COOLDOWN_ENTRIES) return;

  let oldestKey: string | null = null;
  let oldestUntil = Infinity;
  for (const [key, entry] of cooldowns) {
    if (entry.until < oldestUntil) {
      oldestUntil = entry.until;
      oldestKey = key;
    }
  }
  if (oldestKey) cooldowns.delete(oldestKey);
}

/**
 * Park a provider. Returns the applied duration in ms, or 0 when this kind of
 * failure does not warrant a cooldown (a timeout or a dead model id says
 * nothing about the key's health, so the key stays eligible).
 */
export function markCooldown(
  fingerprint: string,
  kind: FailureKind,
  reason: string,
  now: number = Date.now(),
): number {
  const duration = cooldownForKind(kind);
  if (duration === 0) return 0;

  evictIfFull(now);
  cooldowns.set(fingerprint, { until: now + duration, reason });
  return duration;
}

/** Milliseconds left on a cooldown, or 0 when the provider is eligible. */
export function cooldownRemaining(fingerprint: string, now: number = Date.now()): number {
  const entry = cooldowns.get(fingerprint);
  if (!entry) return 0;
  if (entry.until <= now) {
    cooldowns.delete(fingerprint);
    return 0;
  }
  return entry.until - now;
}

/** Why this provider is parked, or null when it is not. */
export function cooldownReason(fingerprint: string, now: number = Date.now()): string | null {
  if (cooldownRemaining(fingerprint, now) === 0) return null;
  return cooldowns.get(fingerprint)?.reason ?? null;
}

/** A provider answered, so whatever was wrong with it is over. */
export function clearCooldown(fingerprint: string): void {
  cooldowns.delete(fingerprint);
}

/** Test seam - cooldown state lives in module scope. */
export function clearAllCooldowns(): void {
  cooldowns.clear();
}

/** Diagnostics only. */
export function cooldownSize(): number {
  return cooldowns.size;
}

/* -------------------------------------------------------------------------
 * Per-attempt timing budget
 * ---------------------------------------------------------------------- */

/** One provider configured: nothing to protect, so give it a long leash. */
export const SOLO_ATTEMPT_MS = 35_000;
/** Hard ceiling once backups exist, so a stall cannot starve the chain. */
export const MAX_ATTEMPT_MS = 14_000;
/** Floor: below this even a warm model cannot reliably answer. */
export const MIN_ATTEMPT_MS = 8_000;

/**
 * How long one attempt may take.
 *
 * With a single provider there is no one to fail over to, so a slow-but-
 * successful answer beats the knowledge base and the attempt gets 35s. As
 * soon as there are backups, each attempt takes an equal share of whatever
 * budget is left, clamped to [8s, 14s]: long enough for a cold model to
 * respond, short enough that three stalled providers still leave room for a
 * fourth inside the same user turn.
 */
export function attemptBudget(
  totalProviders: number,
  remainingProviders: number,
  remainingMs: number,
): number {
  if (totalProviders <= 1) return Math.min(SOLO_ATTEMPT_MS, remainingMs);

  const share = Math.floor(remainingMs / Math.max(1, remainingProviders));
  const clamped = Math.max(MIN_ATTEMPT_MS, Math.min(MAX_ATTEMPT_MS, share));
  return Math.min(clamped, remainingMs);
}

/* -------------------------------------------------------------------------
 * Discovery
 * ---------------------------------------------------------------------- */

/**
 * Ask the provider which models are live and return the best chat id.
 * Returns null when the list cannot be read, so the caller can fall back.
 */
export async function discoverChatModel(
  base: string,
  apiKey: string,
  signal: AbortSignal,
  headers: Record<string, string> = {},
): Promise<string | null> {
  const response = await fetch(`${base}/models`, {
    method: "GET",
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...headers,
    },
  });

  if (!response.ok) return null;

  const payload = (await response.json()) as { data?: unknown };
  if (!Array.isArray(payload.data)) return null;

  return pickChatModel(payload.data as ModelListEntry[]);
}
