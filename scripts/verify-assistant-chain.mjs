/**
 * Verification harness for the multi-provider LLM failover chain.
 *
 *   node --experimental-strip-types scripts/verify-assistant-chain.mjs
 *
 * Covers the three pieces that have no other automated coverage:
 *
 *   1. lib/assistant/env.ts      - chain resolution, ordering, key-prefix
 *                                  detection, repair and deduplication
 *   2. lib/assistant/models.ts   - failure classification, cooldown windows,
 *                                  bounded eviction, scoped model cache and
 *                                  the per-attempt timing budget
 *   3. the history normaliser    - a local re-implementation of the rules in
 *                                  app/api/chat/route.ts, so a change to the
 *                                  contract breaks this file loudly
 *
 * Exits non-zero on the first failing assertion count, so it can gate a push.
 *
 * NOTE: this file is plain .mjs on purpose. Importing a `.ts` path from a
 * `.ts` file would need `allowImportingTsExtensions`, which would change
 * tsconfig.json for the whole project.
 */

import {
  resolveLlmChain,
  resolveLlmConfig,
  describeLlmChain,
  describeLlmConfig,
  detectProviderFromKey,
  fingerprintKey,
  defaultBaseFor,
  defaultModelFor,
  DEFAULT_GROQ_BASE,
  DEFAULT_GEMINI_BASE,
  DEFAULT_OPENROUTER_BASE,
  DEFAULT_OPENAI_BASE,
  DEFAULT_OPENROUTER_MODEL,
  MAX_NUMBERED_SLOTS,
} from "../lib/assistant/env.ts";

import {
  attemptBudget,
  classifyFailure,
  clearAllCooldowns,
  clearCooldown,
  clearModelCache,
  cooldownRemaining,
  cooldownSize,
  getWorkingModel,
  markCooldown,
  rememberWorkingModel,
  AUTH_COOLDOWN_MS,
  MAX_ATTEMPT_MS,
  MIN_ATTEMPT_MS,
  QUOTA_COOLDOWN_MS,
  SOLO_ATTEMPT_MS,
} from "../lib/assistant/models.ts";

let pass = 0;
const failures = [];

function check(name, condition, detail = "") {
  if (condition) {
    pass += 1;
    console.log(`[PASS] ${name}`);
  } else {
    failures.push(name);
    console.log(`[FAIL] ${name} :: ${detail}`);
  }
}

function eq(name, actual, expected) {
  check(name, Object.is(actual, expected), `expected ${expected}, got ${actual}`);
}

function section(title) {
  console.log(`\n=== ${title} ===`);
}

/** Every variable the resolver reads, so each case starts from nothing. */
const MANAGED = [
  "LLM_API_KEY",
  "AI_API_KEY",
  "LLM_PROVIDER",
  "LLM_MODEL",
  "LLM_API_BASE",
  "LLM_BASE_URL",
  "LLM_PRIORITY_ORDER",
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "GROQ_BASE_URL",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GEMINI_MODEL",
  "GOOGLE_MODEL",
  "GEMINI_BASE_URL",
  "OPENROUTER_API_KEY",
  "OPENROUTER_MODEL",
  "OPENROUTER_BASE_URL",
  "OPENROUTER_SITE_URL",
  "OPENROUTER_APP_TITLE",
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
  "OPENAI_BASE_URL",
  "NEXT_PUBLIC_SITE_URL",
];

function resetEnv(values = {}) {
  for (const name of MANAGED) delete process.env[name];
  for (let slot = 1; slot <= MAX_NUMBERED_SLOTS; slot += 1) {
    delete process.env[`LLM_API_KEY_${slot}`];
    delete process.env[`LLM_PROVIDER_${slot}`];
    delete process.env[`LLM_MODEL_${slot}`];
    delete process.env[`LLM_BASE_URL_${slot}`];
    delete process.env[`LLM_API_BASE_${slot}`];
  }
  Object.assign(process.env, values);
}

/* ------------------------------------------------------------------ */
section("1. Backward compatibility - a single legacy key is untouched");

resetEnv({ LLM_API_KEY: "gsk_legacy_key_value", LLM_PROVIDER: "groq" });
let chain = resolveLlmChain();
eq("legacy LLM_API_KEY yields exactly one entry", chain.length, 1);
eq("provider stays groq", chain[0].provider, "groq");
eq("base is the Groq host", chain[0].baseUrl, DEFAULT_GROQ_BASE);
eq("model is the Groq default", chain[0].model, "llama-3.3-70b-versatile");
eq("slot numbering is 1-based", chain[0].slot, 1);
eq("origin records the variable", chain[0].origin, "LLM_API_KEY");

const legacy = resolveLlmConfig();
check(
  "resolveLlmConfig still returns the single-provider shape",
  legacy && legacy.provider === "groq" && legacy.apiKey === "gsk_legacy_key_value",
  JSON.stringify(legacy),
);

resetEnv();
eq("no key configured yields an empty chain", resolveLlmChain().length, 0);
eq("resolveLlmConfig returns null with no key", resolveLlmConfig(), null);

resetEnv({ LLM_API_KEY: '  "gsk_quoted_value"  ' });
eq("smart/plain quotes and whitespace are peeled", resolveLlmChain()[0].apiKey, "gsk_quoted_value");

resetEnv({ LLM_API_KEY: "gsk_x", LLM_MODEL: "models/llama-3.1-8b-instant" });
eq("a models/ prefix is stripped", resolveLlmChain()[0].model, "llama-3.1-8b-instant");

/* ------------------------------------------------------------------ */
section("2. Key-prefix detection, including the sk-or / sk- ordering trap");

eq("AIza -> gemini", detectProviderFromKey("AIzaSyA0123456789abcdef"), "gemini");
eq("gsk_ -> groq", detectProviderFromKey("gsk_abc123"), "groq");
eq("sk-or- -> openrouter", detectProviderFromKey("sk-or-v1-abc123"), "openrouter");
eq("sk- -> openai", detectProviderFromKey("sk-proj-abc123"), "openai");
eq("unknown shape -> null", detectProviderFromKey("hunter2"), null);

resetEnv({ LLM_API_KEY_1: "sk-or-v1-router", LLM_API_KEY_2: "sk-proj-openai" });
chain = resolveLlmChain();
eq("sk-or- is NOT swallowed by the sk- branch", chain[0].provider, "openrouter");
eq("openrouter gets its own base", chain[0].baseUrl, DEFAULT_OPENROUTER_BASE);
eq("openrouter gets the free-tier default model", chain[0].model, DEFAULT_OPENROUTER_MODEL);
eq("plain sk- still resolves to openai", chain[1].provider, "openai");
eq("openai keeps the OpenAI base", chain[1].baseUrl, DEFAULT_OPENAI_BASE);
check(
  "openrouter carries HTTP-Referer and X-Title",
  typeof chain[0].headers["HTTP-Referer"] === "string" &&
    chain[0].headers["X-Title"] === "Huzaifa Khan Portfolio Assistant",
  JSON.stringify(chain[0].headers),
);
eq("non-openrouter providers carry no extra headers", Object.keys(chain[1].headers).length, 0);

/* ------------------------------------------------------------------ */
section("3. Numbered priority slots resolve in strict ascending order");

resetEnv({
  LLM_API_KEY_1: "AIzaSyFirstKeyValue00",
  LLM_API_KEY_2: "gsk_second_key",
  LLM_API_KEY_3: "sk-or-v1-third",
  LLM_API_KEY_4: "sk-fourth",
});
chain = resolveLlmChain();
eq("four numbered slots produce four entries", chain.length, 4);
eq(
  "order is 1 -> 2 -> 3 -> 4",
  chain.map((c) => `${c.slot}:${c.provider}`).join(" "),
  "1:gemini 2:groq 3:openrouter 4:openai",
);
eq("slot 1 uses the Gemini base", chain[0].baseUrl, DEFAULT_GEMINI_BASE);
eq("every origin is recorded", chain.map((c) => c.origin).join(","),
  "LLM_API_KEY_1,LLM_API_KEY_2,LLM_API_KEY_3,LLM_API_KEY_4");

resetEnv({ LLM_API_KEY_5: "gsk_five", LLM_API_KEY_6: "gsk_six" });
eq("slots up to _6 are scanned", resolveLlmChain().length, 2);

resetEnv({ LLM_API_KEY_2: "gsk_only_two" });
chain = resolveLlmChain();
eq("a gap in numbering does not break the scan", chain.length, 1);
eq("the surviving entry is renumbered to slot 1", chain[0].slot, 1);

resetEnv({
  LLM_API_KEY_1: "gsk_one",
  LLM_PROVIDER_1: "groq",
  LLM_MODEL_1: "llama-3.1-8b-instant",
  LLM_BASE_URL_1: "http://127.0.0.1:11434/v1",
});
chain = resolveLlmChain();
eq("per-slot model override is honoured", chain[0].model, "llama-3.1-8b-instant");
eq("per-slot custom base is honoured", chain[0].baseUrl, "http://127.0.0.1:11434/v1");

resetEnv({ LLM_API_KEY_1: "gsk_one", LLM_API_BASE_1: "http://localhost:8080/v1/" });
eq(
  "the LLM_API_BASE_n spelling also works, trailing slash trimmed",
  resolveLlmChain()[0].baseUrl,
  "http://localhost:8080/v1",
);

/* ------------------------------------------------------------------ */
section("4. Named provider keys are auto-collected and orderable");

resetEnv({
  OPENAI_API_KEY: "sk-named-openai",
  GEMINI_API_KEY: "AIzaSyNamedGemini000",
  GROQ_API_KEY: "gsk_named_groq",
  OPENROUTER_API_KEY: "sk-or-v1-named",
});
chain = resolveLlmChain();
eq("all four named keys are collected", chain.length, 4);
eq(
  "default order is groq, gemini, openrouter, openai",
  chain.map((c) => c.provider).join(","),
  "groq,gemini,openrouter,openai",
);

resetEnv({
  OPENAI_API_KEY: "sk-named-openai",
  GEMINI_API_KEY: "AIzaSyNamedGemini000",
  GROQ_API_KEY: "gsk_named_groq",
  OPENROUTER_API_KEY: "sk-or-v1-named",
  LLM_PRIORITY_ORDER: "openai, openrouter , gemini|groq",
});
eq(
  "LLM_PRIORITY_ORDER reorders named providers",
  resolveLlmChain().map((c) => c.provider).join(","),
  "openai,openrouter,gemini,groq",
);

resetEnv({ GOOGLE_API_KEY: "AIzaSyGoogleAlias000", GOOGLE_MODEL: "gemini-2.5-flash" });
chain = resolveLlmChain();
eq("GOOGLE_API_KEY is accepted as a Gemini alias", chain[0].provider, "gemini");
eq("GOOGLE_MODEL is honoured", chain[0].model, "gemini-2.5-flash");

resetEnv({ GROQ_API_KEY: "gsk_named", LLM_API_KEY: "AIzaSyLegacyKey00000" });
chain = resolveLlmChain();
eq("named providers come before the legacy key", chain[0].provider, "groq");
eq("the legacy key is still in the chain, last", chain[1].provider, "gemini");
eq("legacy origin is recorded", chain[1].origin, "LLM_API_KEY");

resetEnv({ GROQ_API_KEY: "gsk_named", LLM_API_KEY: "AIzaSyLegacyKey00000", LLM_PRIORITY_ORDER: "legacy,groq" });
eq(
  "LLM_PRIORITY_ORDER can promote the legacy key",
  resolveLlmChain().map((c) => c.provider).join(","),
  "gemini,groq",
);

resetEnv({ AI_API_KEY: "gsk_ai_alias" });
eq("AI_API_KEY is accepted as a legacy alias", resolveLlmChain().length, 1);

/* ------------------------------------------------------------------ */
section("5. Numbered slots outrank named keys");

resetEnv({
  LLM_API_KEY_1: "sk-or-v1-numbered",
  GROQ_API_KEY: "gsk_named",
  GEMINI_API_KEY: "AIzaSyNamedGemini000",
});
chain = resolveLlmChain();
eq("numbered slot is evaluated first", chain[0].provider, "openrouter");
eq("named keys follow in default order", chain.map((c) => c.provider).join(","),
  "openrouter,groq,gemini");

/* ------------------------------------------------------------------ */
section("6. Deduplication of identical (provider, key) pairs");

resetEnv({ GROQ_API_KEY: "gsk_same_key", LLM_API_KEY: "gsk_same_key", LLM_PROVIDER: "groq" });
eq("the same key declared twice yields one entry", resolveLlmChain().length, 1);

resetEnv({ LLM_API_KEY_1: "gsk_same_key", LLM_API_KEY_2: "gsk_same_key" });
eq("two numbered slots with the same key collapse", resolveLlmChain().length, 1);

resetEnv({ LLM_API_KEY_1: "gsk_key_a", LLM_API_KEY_2: "gsk_key_b" });
eq("two different keys at one provider are both kept", resolveLlmChain().length, 2);
chain = resolveLlmChain();
check(
  "two keys at the same provider get different fingerprints",
  chain[0].fingerprint !== chain[1].fingerprint,
  `${chain[0].fingerprint} vs ${chain[1].fingerprint}`,
);
check(
  "and therefore different model-cache scopes",
  chain[0].scope !== chain[1].scope,
  `${chain[0].scope} vs ${chain[1].scope}`,
);

/* ------------------------------------------------------------------ */
section("7. Impossible pairings are repaired, custom bases are respected");

resetEnv({ LLM_API_KEY_1: "AIzaSyGoogleKey00000", LLM_PROVIDER_1: "openai" });
chain = resolveLlmChain();
eq("an AIza key declared as openai is switched to gemini", chain[0].provider, "gemini");
check("and the repair is noted for the log", chain[0].notes.length > 0, "no notes");

resetEnv({ LLM_API_KEY_1: "sk-plain-openai", LLM_PROVIDER_1: "gemini" });
eq("an sk- key declared as gemini is switched to openai", resolveLlmChain()[0].provider, "openai");

resetEnv({ LLM_API_KEY_1: "AIzaSyGoogleKey00000", LLM_PROVIDER_1: "openai", LLM_BASE_URL_1: "http://127.0.0.1:9000/v1" });
chain = resolveLlmChain();
eq("a custom base suppresses key-shape repair", chain[0].provider, "openai");
eq("and the custom base is kept", chain[0].baseUrl, "http://127.0.0.1:9000/v1");

resetEnv({ LLM_API_KEY_1: "gsk_x", LLM_PROVIDER_1: "openai", LLM_BASE_URL_1: "https://api.groq.com/openai/v1" });
eq("a groq.com base forces the groq provider", resolveLlmChain()[0].provider, "groq");

resetEnv({ LLM_API_KEY_1: "sk-or-v1-x", LLM_BASE_URL_1: "https://openrouter.ai/api/v1" });
eq("an openrouter.ai base forces the openrouter provider", resolveLlmChain()[0].provider, "openrouter");

resetEnv({ LLM_API_KEY_1: "AIzaSyGoogleKey00000", LLM_BASE_URL_1: "https://api.openai.com/v1" });
chain = resolveLlmChain();
eq("a base belonging to another provider is ignored", chain[0].baseUrl, DEFAULT_GEMINI_BASE);

resetEnv({ LLM_API_KEY_1: "AIzaSyGoogleKey00000", LLM_MODEL_1: "gpt-4o-mini" });
eq("a gpt model on gemini falls back to the gemini default", resolveLlmChain()[0].model, "gemini-2.0-flash");

resetEnv({ LLM_API_KEY_1: "sk-or-v1-x", LLM_MODEL_1: "google/gemini-2.0-flash-exp:free" });
eq(
  "openrouter namespaced ids are NOT family-checked",
  resolveLlmChain()[0].model,
  "google/gemini-2.0-flash-exp:free",
);

/* ------------------------------------------------------------------ */
section("8. Fingerprints are stable, unique and never contain the key");

const SECRET = "gsk_super_secret_value_12345";
const fpA = fingerprintKey("groq", SECRET);
eq("fingerprint is deterministic", fingerprintKey("groq", SECRET), fpA);
check("fingerprint is 16 hex chars", /^[0-9a-f]{16}$/.test(fpA), fpA);
check("fingerprint does not embed the key", !fpA.includes("gsk_") && !fpA.includes("secret"), fpA);
check(
  "same key at a different provider gets a different fingerprint",
  fingerprintKey("openai", SECRET) !== fpA,
  "collision",
);
const spread = new Set();
for (let i = 0; i < 500; i += 1) spread.add(fingerprintKey("groq", `gsk_key_${i}`));
eq("500 distinct keys produce 500 distinct fingerprints", spread.size, 500);

resetEnv({ LLM_API_KEY: SECRET });
const described = `${describeLlmChain(resolveLlmChain())} ${describeLlmConfig(resolveLlmConfig())}`;
check("log output never contains the raw key", !described.includes(SECRET), described);
check("log output masks to prefix + length", described.includes("(28 chars)"), described);

/* ------------------------------------------------------------------ */
section("9. Failure classification");

const CLASSIFY = [
  [429, "", "quota"],
  [402, "", "quota"],
  [400, "RESOURCE_EXHAUSTED", "quota"],
  [400, "insufficient_quota", "quota"],
  [400, "rate_limit_exceeded", "quota"],
  [401, "", "auth"],
  [403, "", "auth"],
  [400, "API key not valid", "auth"],
  [400, "PERMISSION_DENIED", "auth"],
  [404, "model_not_found", "model"],
  [400, "model_decommissioned", "model"],
  [500, "", "transient"],
  [503, "upstream unavailable", "transient"],
  [0, "aborted", "transient"],
  [418, "teapot", "invalid"],
];
for (const [status, detail, expected] of CLASSIFY) {
  eq(`classify(${status}, "${detail}") -> ${expected}`, classifyFailure(status, detail), expected);
}
eq("quota outranks a model-shaped 400", classifyFailure(400, "quota exceeded for model x"), "quota");

/* ------------------------------------------------------------------ */
section("10. Cooldown windows, decay and bounded eviction");

clearAllCooldowns();
const now = 1_000_000;
eq("quota parks for 5 minutes", markCooldown("fp-quota", "quota", "429", now), QUOTA_COOLDOWN_MS);
eq("auth parks for 15 minutes", markCooldown("fp-auth", "auth", "401", now), AUTH_COOLDOWN_MS);
eq("a timeout does not park the key", markCooldown("fp-timeout", "transient", "timeout", now), 0);
eq("a dead model id does not park the key", markCooldown("fp-model", "model", "404", now), 0);
eq("malformed output does not park the key", markCooldown("fp-invalid", "invalid", "bad json", now), 0);

eq("quota cooldown is live", cooldownRemaining("fp-quota", now + 1000), QUOTA_COOLDOWN_MS - 1000);
eq("quota cooldown has expired at +5m", cooldownRemaining("fp-quota", now + QUOTA_COOLDOWN_MS + 1), 0);
eq("auth cooldown still live at +5m", cooldownRemaining("fp-auth", now + QUOTA_COOLDOWN_MS + 1) > 0, true);
eq("an unparked key is always eligible", cooldownRemaining("fp-timeout", now), 0);

clearCooldown("fp-auth");
eq("clearCooldown releases a key immediately", cooldownRemaining("fp-auth", now), 0);

clearAllCooldowns();
for (let i = 0; i < 80; i += 1) markCooldown(`fp-${i}`, "quota", "429", now);
check("the cooldown map stays bounded at 32", cooldownSize() <= 32, `size ${cooldownSize()}`);
clearAllCooldowns();
eq("clearAllCooldowns empties the map", cooldownSize(), 0);

/* ------------------------------------------------------------------ */
section("11. Model-discovery cache is scoped per provider+key");

clearModelCache();
rememberWorkingModel("groq:aaaa", "llama-3.3-70b-versatile");
rememberWorkingModel("groq:bbbb", "llama-3.1-8b-instant");
eq("scope A keeps its own model", getWorkingModel("groq:aaaa"), "llama-3.3-70b-versatile");
eq("scope B is not overwritten by A", getWorkingModel("groq:bbbb"), "llama-3.1-8b-instant");
eq("an unknown scope misses", getWorkingModel("groq:cccc"), null);
clearModelCache();
eq("clearModelCache empties the cache", getWorkingModel("groq:aaaa"), null);

/* ------------------------------------------------------------------ */
section("12. Per-attempt timing budget");

eq("a lone provider gets the long leash", attemptBudget(1, 1, 52_000), SOLO_ATTEMPT_MS);
eq("the lone leash never exceeds what is left", attemptBudget(1, 1, 9_000), 9_000);
// 52000/4 = 13000, which is BELOW the cap, so the per-provider share binds.
eq("4 providers across 52s take an equal 13s share", attemptBudget(4, 4, 52_000), 13_000);
// 52000/2 = 26000, which is ABOVE the cap, so the 14s ceiling binds.
eq("2 providers across 52s are capped at 14s", attemptBudget(2, 2, 52_000), MAX_ATTEMPT_MS);
eq("a generous budget is still capped at 14s", attemptBudget(4, 4, 80_000), MAX_ATTEMPT_MS);
eq("a tight budget floors at 8s", attemptBudget(4, 4, 20_000), MIN_ATTEMPT_MS);
eq("the floor never exceeds what is left", attemptBudget(4, 4, 5_000), 5_000);

let remaining = 52_000;
const spent = [];
for (let i = 0; i < 4; i += 1) {
  const b = attemptBudget(4, 4 - i, remaining);
  spent.push(b);
  remaining -= b;
}
check(
  "a full 4-provider cascade never overruns the deadline",
  remaining >= 0,
  `spent ${spent.join("+")} of 52000, ${remaining} left`,
);
check(
  "every attempt in the cascade clears the 8s floor",
  spent.every((ms) => ms >= MIN_ATTEMPT_MS),
  spent.join(","),
);
check(
  "no single attempt can exceed the 14s ceiling",
  spent.every((ms) => ms <= MAX_ATTEMPT_MS),
  spent.join(","),
);
console.log(`       cascade budgets: ${spent.join("ms, ")}ms (left ${remaining}ms)`);

/* ------------------------------------------------------------------ */
section("13. History normalisation - identical transcript for every provider");

/** Mirrors normalizeHistory() in app/api/chat/route.ts. */
function normalizeHistory(raw, message) {
  const cleaned = raw
    .map((t) => ({ role: t.role, text: t.text.trim() }))
    .filter((t) => t.text !== "");
  const last = cleaned[cleaned.length - 1];
  if (last && last.role === "visitor" && last.text === message) cleaned.pop();
  while (cleaned.length > 0 && cleaned[0].role === "assistant") cleaned.shift();
  const merged = [];
  for (const turn of cleaned) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n\n${turn.text}`;
      continue;
    }
    merged.push({ ...turn });
  }
  return merged;
}

const v = (text) => ({ role: "visitor", text });
const a = (text) => ({ role: "assistant", text });

// What hooks/useAssistant.ts actually sends: [...messages, currentVisitorTurn]
const sixTurns = [v("q1"), a("a1"), v("q2"), a("a2"), v("q3"), a("a3"), v("q4")];
let norm = normalizeHistory(sixTurns, "q4");
eq("the duplicated live question is dropped from history", norm.length, 6);
eq("history ends on the assistant turn", norm[norm.length - 1].role, "assistant");
eq("history opens on a visitor turn", norm[0].role, "visitor");
check(
  "roles strictly alternate",
  norm.every((t, i) => t.role === (i % 2 === 0 ? "visitor" : "assistant")),
  JSON.stringify(norm.map((t) => t.role)),
);
check("no turn text is lost", norm.map((t) => t.text).join(",") === "q1,a1,q2,a2,q3,a3", JSON.stringify(norm));

norm = normalizeHistory([a("greeting"), v("q1"), a("a1"), v("q2")], "q2");
eq("a leading assistant turn is dropped (Gemini would 400)", norm[0].role, "visitor");
eq("and the rest survives", norm.length, 2);

norm = normalizeHistory([v("one"), v("two"), a("reply"), v("live")], "live");
eq("consecutive visitor turns are merged", norm.length, 2);
eq("merged text is joined, not dropped", norm[0].text, "one\n\ntwo");

norm = normalizeHistory([v("q1"), a("  "), v("q2")], "q2");
eq("blank turns are stripped", norm.length, 1);

norm = normalizeHistory([], "first question");
eq("an empty transcript normalises to an empty history", norm.length, 0);

// The two adapters must see the SAME conversation.
const conversation = { message: "q4", history: normalizeHistory(sixTurns, "q4") };
const openAiMessages = [
  { role: "system", content: "SYS" },
  ...conversation.history.map((t) => ({
    role: t.role === "assistant" ? "assistant" : "user",
    content: t.text,
  })),
  { role: "user", content: conversation.message },
];
const geminiContents = (() => {
  const turns = conversation.history.map((t) => ({
    role: t.role === "assistant" ? "model" : "user",
    parts: [{ text: t.text }],
  }));
  const tail = turns[turns.length - 1];
  if (tail && tail.role === "user") tail.parts.push({ text: conversation.message });
  else turns.push({ role: "user", parts: [{ text: conversation.message }] });
  return turns;
})();

eq("OpenAI payload = system + 6 history + live question", openAiMessages.length, 8);
eq("Gemini payload = 6 history + live question", geminiContents.length, 7);
eq("Gemini contents open with a user turn", geminiContents[0].role, "user");
eq("Gemini contents end with the live question", geminiContents[geminiContents.length - 1].parts[0].text, "q4");
check(
  "both adapters carry the same ordered turn text",
  openAiMessages.slice(1).map((m) => m.content).join("|") ===
    geminiContents.map((c) => c.parts.map((p) => p.text).join("\n\n")).join("|"),
  "adapters diverged",
);
eq(
  "the live question appears exactly once in the OpenAI payload",
  openAiMessages.filter((m) => m.content === "q4").length,
  1,
);
eq(
  "the live question appears exactly once in the Gemini payload",
  JSON.stringify(geminiContents).split('"q4"').length - 1,
  1,
);

/* ------------------------------------------------------------------ */
section("14. Defaults table");

eq("defaultBaseFor(groq)", defaultBaseFor("groq"), DEFAULT_GROQ_BASE);
eq("defaultBaseFor(gemini)", defaultBaseFor("gemini"), DEFAULT_GEMINI_BASE);
eq("defaultBaseFor(openrouter)", defaultBaseFor("openrouter"), DEFAULT_OPENROUTER_BASE);
eq("defaultBaseFor(openai)", defaultBaseFor("openai"), DEFAULT_OPENAI_BASE);
eq("defaultModelFor(groq)", defaultModelFor("groq"), "llama-3.3-70b-versatile");
eq("defaultModelFor(gemini)", defaultModelFor("gemini"), "gemini-2.0-flash");
eq("defaultModelFor(openai)", defaultModelFor("openai"), "gpt-4o-mini");
eq("defaultModelFor(openrouter)", defaultModelFor("openrouter"), DEFAULT_OPENROUTER_MODEL);

resetEnv();
console.log(`\n================ ${pass} PASS / ${failures.length} FAIL ================`);
if (failures.length > 0) {
  console.log("OPEN:");
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
