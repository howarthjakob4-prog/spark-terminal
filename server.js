const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { DECISION_MODEL, askDecision, disabledDecision } = require("./decision");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
// Picker order/groups. Listing a model here does NOT grant access:
// the user's own key/account (or gateway) decides what actually runs.
const PROVIDERS = {
  // Ferrum's own model. PRIVATE and CONTAINED: no weights or adapter ship
  // with Spark Terminal, ever. This entry is server-side plumbing only; it
  // stays locked unless the operator configures a contained endpoint.
  "ferrum-apex": {
    label: "Ferrum Apex 6.1 · Private",
    group: "Ferrum",
    private: true,
    contained: true,
  },
  "ferrum-apex-mini": {
    label: "Ferrum Apex Mini 5.5 · Open Source",
    group: "Ferrum",
    // Jakob's model, server-side: runs on Ferrum's server and speaks
    // by itself (no Muse in the middle). Users install nothing — no
    // Ollama, no download. Early-access key for select users; $20/mo
    // subscription, token usage counted and billed end of year.
    // Warning: talk side is rough, not finished yet.
    private: true,
  },
  openai: {
    label: "OpenAI",
    group: "OpenAI GPT",
    endpoint: "https://api.openai.com/v1/chat/completions",
  },
  anthropic: {
    label: "Claude",
    group: "Claude",
    endpoint: "https://api.anthropic.com/v1/messages",
  },
  meta: {
    label: "Meta Muse",
    group: "Meta Muse",
    // Meta Model API, OpenAI-compatible. This is Meta's Muse
    // model family via API (Wonder/Spark/Ember) — NOT Muse the
    // personal agent: no memory or personality travels with it.
    // User's own META_API_KEY (docs name: MODEL_API_KEY) decides
    // access. Listing != access. Jakob's pricing rule
    // (2026-12-17): each Muse run adds +50,000 credits.
    endpoint: "https://api.meta.ai/v1/chat/completions",
  },
  "meta-media": {
    label: "Meta Muse Media",
    group: "Meta Muse Media",
    // Muse Image / Muse Video generation models. Listed honestly:
    // media generation needs the user's Meta key and is NOT wired
    // to chat (image/video use separate Meta endpoints). No fake
    // generation. Shares the Meta key — no separate key to save.
    media: true,
    sharedKeyWith: "meta",
  },
  "meta-glimmer": {
    label: "Meta Muse Glimmer (local)",
    group: "Meta Muse Glimmer (local)",
    // Muse Glimmer 1.5: Meta's 30B open-weights model (Apache 2.0)
    // running on the USER'S OWN computer via muse-inference
    // (OpenAI-compatible local server, default 127.0.0.1:8000).
    // No key, no provider bill. Listing != downloaded: the user
    // pulls it first (muse-inference pull glimmer_1_5) and needs
    // a 24/32GB-class GPU. Jakob's pricing rule (2026-12-18):
    // normal credit counting, explicitly NO Muse +50,000
    // surcharge, because it runs free on the user's hardware.
    local: true,
  },
  xai: {
    label: "xAI Grok",
    group: "xAI Grok",
    // xAI's OpenAI-compatible endpoint; user's own paid
    // XAI_API_KEY decides access. Listing != access.
    endpoint: "https://api.x.ai/v1/chat/completions",
  },
  gemini: {
    label: "Google Gemini",
    group: "Google Gemini",
    // Google's OpenAI-compatible Gemini endpoint; user's own
    // GEMINI_API_KEY (or GOOGLE_API_KEY) decides access.
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  },
  deepseek: {
    label: "DeepSeek",
    group: "DeepSeek",
    // DeepSeek's OpenAI-compatible endpoint; user's own paid
    // DEEPSEEK_API_KEY decides access. Listing != access.
    // No credit surcharge set by Jakob — normal counting.
    endpoint: "https://api.deepseek.com/chat/completions",
  },
  "gpt-oss": {
    label: "GPT-OSS",
    group: "GPT-OSS",
    // OpenAI's open-weight models, hosted route via OpenRouter
    // (paid ids; the old :free ids were retired in Nov 2026).
    // Shares the user's OpenRouter key — no separate key to save.
    // Local route: gpt-oss:20b / gpt-oss:120b under Ollama.
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    sharedKeyWith: "openrouter",
  },
  openrouter: {
    label: "OpenRouter",
    group: "OpenRouter",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
  },
  ollama: {
    label: "Ollama (local)",
    group: "Ollama local",
    local: true,
  },
  // User-configured OpenAI-compatible gateway (Settings: base URL + key).
  // Models are discovered from GET {base}/v1/models, so e.g. GPT-6.3
  // appears automatically only if that gateway key actually grants it.
  gateway: {
    label: "Custom Gateway",
    group: "Custom Gateway",
    gateway: true,
  },
};

// Provider identification for the picker/Settings: company name as a
// clean typographic badge (name only, subtle brand-ish color) plus a
// short honest description. No logo artwork — official or drawn —
// respectful identification by name only, no endorsement claimed.
// Model and company names belong to their owners; shown to identify
// whose model you are selecting. Ferrum is not affiliated with or
// endorsed by them.
const PROVIDER_INFO = {
  "ferrum-apex": { company: "Ferrum", color: "#d4a017", badge: "Ferrum",
    description: "Ferrum's own contained model — private and locked until r12 scoring + Jakob's verdict. Weights never ship; no user key." },
  "ferrum-apex-mini": { company: "Ferrum", color: "#d4a017", badge: "Ferrum",
    description: "Apex Mini 5.5 — Ferrum\'s model, runs on Ferrum\'s server and speaks by itself. Nothing to install, no Ollama. Early access for select users: $20/month subscription, token usage counted and billed at the end of the year. Warning: it might not talk well yet." },
  openai: { company: "OpenAI", color: "#10a37f", badge: "OpenAI",
    description: "OpenAI's GPT family — frontier reasoning, coding and agents (Astra/Sol/Terra/Luna). Normal credit counting; your own paid OpenAI key needed — listing is not access." },
  anthropic: { company: "Anthropic", color: "#d97757", badge: "Anthropic",
    description: "Anthropic's Claude family — long-form writing, analysis and coding (Fable/Opus/Sonnet/Haiku). Normal credit counting; your own paid Anthropic key needed." },
  meta: { company: "Meta", color: "#0082fb", badge: "Meta",
    description: "Meta's Muse model family via API (Wonder/Spark/Ember) — agentic reasoning and coding. Not Muse the personal agent. +50,000 credits per run; your own Meta key needed." },
  "meta-media": { company: "Meta", color: "#7b61ff", badge: "Meta",
    description: "Meta Muse Image/Video generation models. +50,000 credits per run; needs your Meta key and is not wired to chat — no fake generation." },
  "meta-glimmer": { company: "Meta", color: "#00a2ff", badge: "Meta",
    description: "Meta Muse Glimmer 1.5 — 30B open-weights model (Apache 2.0) running locally via muse-inference on your own GPU. Normal credit counting, no surcharge and no key; listing is not downloaded — pull it first, needs a 24/32GB-class GPU." },
  xai: { company: "xAI", color: "#e7e9ea", badge: "xAI",
    description: "xAI's Grok family — fast reasoning with huge context windows. +20,000 credits per use; your own paid xAI key needed." },
  gemini: { company: "Google", color: "#4796e3", badge: "Google",
    description: "Google's Gemini family — Carbon/Neon/Helium/Hydrogen (Antigravity models) plus Flash/Pro. API key required in Spark Terminal — add your own Google key, your key pays. +5,000 credits per use." },
  deepseek: { company: "DeepSeek", color: "#4d6bfe", badge: "DeepSeek",
    description: "DeepSeek's open-weight reasoning models (V4 Flash/Pro) — strong coding at low cost. Normal credit counting; your own paid DeepSeek key needed." },
  "gpt-oss": { company: "OpenAI (open weights)", color: "#74aa9c", badge: "OpenAI",
    description: "OpenAI's open-weight GPT-OSS models (120B/20B), hosted via your OpenRouter key or local under Ollama. +5,000 credits per use; key needed for the hosted route." },
  openrouter: { company: "OpenRouter", color: "#8b5cf6", badge: "OpenRouter",
    description: "OpenRouter — one key routing to many hosted open models. Normal credit counting (GPT-OSS/Grok/Muse surcharges still apply by model); your own OpenRouter key needed." },
  ollama: { company: "Ollama", color: "#c9d1d9", badge: "Ollama",
    description: "Ollama — open models running locally on this computer. No key or cloud account; listing is not downloaded — pull the model first." },
  gateway: { company: "Your gateway", color: "#38bdf8", badge: "Your gateway",
    description: "Your own OpenAI-compatible gateway — models are discovered from your key, so only models your account grants appear. Your gateway key decides access." },
};
const GATEWAY_PROVIDER = "gateway";
// Jakob's pricing rules (2026-12-17): each Gemini/GPT-OSS use
// costs a flat +5,000 credits, each xAI Grok use a flat
// +20,000 credits, and each Meta Muse run a flat +50,000
// credits, on top of normal Spark-token usage counting.
// Exception (Jakob, 2026-12-18): Muse Glimmer runs free on the
// user's own hardware, so it is normal counting with NO Muse
// surcharge — checked before the muse- model pattern below.
// Budget/credits only — not billing, no Embers conversion invented.
const MODEL_CREDIT_SURCHARGE = 5000;
const GROK_CREDIT_SURCHARGE = 20000;
const MUSE_CREDIT_SURCHARGE = 50000;
function creditSurchargeFor(provider, model) {
  if (provider === "meta-glimmer") return 0;
  if (typeof model === "string" && /glimmer/i.test(model)) return 0;
  if (provider === "meta" || provider === "meta-media") return MUSE_CREDIT_SURCHARGE;
  if (typeof model === "string" && /^muse-/i.test(model)) return MUSE_CREDIT_SURCHARGE;
  if (provider === "xai") return GROK_CREDIT_SURCHARGE;
  if (typeof model === "string" && /^grok-/i.test(model)) return GROK_CREDIT_SURCHARGE;
  if (provider === "gemini" || provider === "gpt-oss") return MODEL_CREDIT_SURCHARGE;
  if (typeof model === "string" && /gpt-oss/i.test(model)) return MODEL_CREDIT_SURCHARGE;
  return 0;
}
const APEX_PROVIDER = "ferrum-apex";
const APEX_MINI_PROVIDER = "ferrum-apex-mini";
// Early-access unlock: only SHA-256 hashes ship, never plain keys.
// Holder labels identify who a key was issued to for Jakob's review.
const EARLY_ACCESS_KEY_HASHES = {
  "0cc92367ba8b4f6cb82fcdb1c181ed4661041d0e686bf2c36fb2cef7308ca459": "Anir Darrazi",
};
function earlyAccessHolder(key) {
  if (typeof key !== "string") return "";
  const hash = crypto.createHash("sha256").update(key.trim()).digest("hex");
  return EARLY_ACCESS_KEY_HASHES[hash] || "";
}
const APEX_MINI_LOCKED_MESSAGE = "Apex Mini 5.5 model picker is early access. Enter your early-access key in Settings to unlock it. Everyone else keeps normal Spark Terminal access.";
const APEX_DISABLED_MESSAGE =
  "Ferrum Apex 6.1 is disabled by the owner (kill switch). It stays off until Jakob runs /apex enable.";
const APEX_LOCKED_MESSAGE =
  "Ferrum Apex 6.1 is private and contained on Ferrum Cloud — locked. " +
  "It unlocks only after r12 scoring and Jakob's verdict. No weights ship with Spark Terminal.";
const APEX_GLOBAL_DISABLED_MESSAGE =
  "Ferrum Apex 6.1 is GLOBAL DISABLED BY OWNER — Jakob's global kill switch is on, so Apex is off for everyone. It stays off until Jakob runs /apex enable.";
const APEX_GLOBAL_UNREACHABLE_MESSAGE =
  "Ferrum Apex 6.1 is unavailable: the global kill-switch check could not be verified, so Spark fails closed for Apex only. Other models are unaffected.";

// Global kill switch (apex-killswitch/ service on Ferrum Cloud). When
// FERRUM_APEX_KILLSWITCH_URL is configured, every terminal checks the
// central switch before Apex chat: Jakob's /apex disable affects
// EVERYONE. The owner token (Jakob's terminal only) is server-side env,
// never returned to the browser or logged.
function apexKillSwitchBase(env = process.env) {
  const raw = typeof env.FERRUM_APEX_KILLSWITCH_URL === "string" ? env.FERRUM_APEX_KILLSWITCH_URL.trim() : "";
  if (!raw) return "";
  let url;
  try { url = new URL(raw); } catch { return ""; }
  if (!["http:", "https:"].includes(url.protocol)) return "";
  return raw.replace(/\/+$/, "").replace(/\/apex\/status$/, "");
}
function apexOwnerToken(env = process.env) {
  const raw = env.FERRUM_APEX_OWNER_TOKEN || env.APEX_OWNER_TOKEN || "";
  return typeof raw === "string" ? raw.trim() : "";
}

function apexEndpoint(env = process.env) {
  const raw = typeof env.FERRUM_APEX_ENDPOINT === "string" ? env.FERRUM_APEX_ENDPOINT.trim() : "";
  if (!raw) return "";
  let url;
  try { url = new URL(raw); } catch { return ""; }
  if (!["http:", "https:"].includes(url.protocol)) return "";
  const base = raw.replace(/\/+$/, "");
  if (base.endsWith("/chat/completions")) return base;
  if (base.endsWith("/v1")) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}
// Default catalog (Dec 2026). Deliberately excluded as selectable:
// Mythos (vetted access only) and GPT-6 Cyber (approved access only).
// Gemini ids verified Dec 2026: 3.1 Pro ships as -preview; the 2.5
// ids are deprecated and Google routes them to newer models
// (2.5-pro -> 3.8-flash, 2.5-flash -> 3.5-flash-lite) from
// 2026-12-01, billed at the target model's rates.
const CATALOG_VERSION = 9;
// Models added in catalog v2. Existing v1 installs gain only these
// on migration, so earlier user removals keep sticking.
// Grok ids verified Dec 2026 (xAI models page via Dec 13-15 checks):
// 4.7/4.6/4.5 (500K), 4.3 and 4.20 reasoning/non-reasoning (1M).
// grok-4.20-multi-agent-0309 is Responses-API only, so it is not a
// chat-picker entry. Older grok-3/4-fast/4-0709 ids retired May 2026.
// Meta Muse ids verified Dec 2026 (dev.meta.ai models/media docs):
// chat muse-wonder-1.0, muse-spark-1.3/1.2/1.1, muse-ember-1.1/1.0
// via POST https://api.meta.ai/v1/chat/completions; media
// muse-image-2.0/1.0 (/v1/images/*) and muse-video-2.0 (/v1/videos,
// async job) — listed, not wired to chat.
// Muse Glimmer 1.5 verified Dec 2026 (Meta dev docs, Dec 18):
// dense 30B open-weights, Apache 2.0, 1,048,576 context;
// muse-inference serve is OpenAI-compatible at 127.0.0.1:8000.
// DeepSeek ids verified Dec 2026 (api-docs.deepseek.com): the
// current Flash id is deepseek-flash, served by
// DeepSeek-V4.1-Flash; the legacy deepseek-v4-flash name is
// still accepted but retired/forwarded to the same Flash model,
// so it is not listed twice. Sibling: deepseek-v4-pro.
// Antigravity/Gemini element models verified Dec 23 2026 (Google AI Studio):
// gemini-4-carbon $4/$20, gemini-4-neon $3/$15, gemini-helium $1.50/$7.50,
// gemini-4-hydrogen $1.50/$7.50. Mistral 5 Flash verified Dec 17 2026 public
// preview, mistralai/mistral-5-flash via OpenRouter, user key pays.
// GPT-Ada deliberately excluded: partner-only, cannot release to repo.
const CATALOG_V9_ADDITIONS = {
  "ferrum-apex-mini": ["ferrum-apex-mini-5.5"],
};
const CATALOG_V8_ADDITIONS = {
  gemini: ["gemini-4-carbon", "gemini-4-neon", "gemini-helium", "gemini-4-hydrogen"],
  openrouter: ["mistralai/mistral-5-flash"],
};
const CATALOG_V7_ADDITIONS = {
  anthropic: ["claude-opus-5-6", "claude-sonnet-5-6", "claude-fable-5", "claude-opus-4-8", "claude-opus-4-7", "claude-sonnet-4-6", "claude-opus-4-6", "claude-opus-4-5"],
  openrouter: ["anthropic/claude-opus-5.6", "anthropic/claude-sonnet-5.6", "anthropic/claude-fable-5.2", "anthropic/claude-haiku-5.5"],
};
const CATALOG_V6_ADDITIONS = {
  "meta-glimmer": ["meta-models/Muse-Glimmer-1.5-30B"],
};
const CATALOG_V5_ADDITIONS = {
  deepseek: ["deepseek-flash", "deepseek-v4-pro"],
};
const CATALOG_V4_ADDITIONS = {
  meta: [
    "muse-wonder-1.0",
    "muse-spark-1.3",
    "muse-spark-1.2",
    "muse-spark-1.1",
    "muse-ember-1.1",
    "muse-ember-1.0",
  ],
  "meta-media": ["muse-image-2.0", "muse-image-1.0", "muse-video-2.0"],
};
const CATALOG_V3_ADDITIONS = {
  xai: [
    "grok-4.7",
    "grok-4.6",
    "grok-4.5",
    "grok-4.3",
    "grok-4.20-0309-reasoning",
    "grok-4.20-0309-non-reasoning",
  ],
};
const CATALOG_V2_ADDITIONS = {
  gemini: [
    "gemini-3.8-flash",
    "gemini-3.1-pro-preview",
    "gemini-3.5-flash",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
  ],
  "gpt-oss": ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
  ollama: ["gpt-oss:20b", "gpt-oss:120b"],
};
const DEFAULT_MODELS = {
  "ferrum-apex": ["ferrum-apex-6.1-4b"],
  "ferrum-apex-mini": [...CATALOG_V9_ADDITIONS["ferrum-apex-mini"]],
  openai: [
    "gpt-6.3-astra",
    "gpt-6.2-astra",
    "gpt-6.2-sol",
    "gpt-6.1-sol",
    "gpt-6.1-terra",
    "gpt-6-astra",
    "gpt-6-sol",
    "gpt-6-luna",
    "gpt-4o-mini", // legacy
  ],
  anthropic: [
    "claude-opus-5-6",
    "claude-sonnet-5-6",
    "claude-fable-5-2",
    "claude-haiku-5-5",
    "claude-sonnet-5-5",
    "claude-opus-5-5",
    "claude-fable-5-1",
    "claude-opus-5",
    "claude-sonnet-5",
    "claude-fable-5",
    "claude-opus-4-8",
    "claude-opus-4-7",
    "claude-sonnet-4-6",
    "claude-opus-4-6",
    "claude-opus-4-5",
    "claude-haiku-4-5-20251001",
  ],
  meta: [...CATALOG_V4_ADDITIONS.meta],
  "meta-media": [...CATALOG_V4_ADDITIONS["meta-media"]],
  "meta-glimmer": [...CATALOG_V6_ADDITIONS["meta-glimmer"]],
  xai: [...CATALOG_V3_ADDITIONS.xai],
  gemini: [...CATALOG_V8_ADDITIONS.gemini, ...CATALOG_V2_ADDITIONS.gemini],
  deepseek: [...CATALOG_V5_ADDITIONS.deepseek],
  "gpt-oss": [...CATALOG_V2_ADDITIONS["gpt-oss"]],
  openrouter: ["openai/gpt-oss-20b:free", ...CATALOG_V7_ADDITIONS.openrouter, ...CATALOG_V8_ADDITIONS.openrouter],
  ollama: ["qwen2.5-coder:7b", ...CATALOG_V2_ADDITIONS.ollama],
  gateway: [], // filled by discovery from the user's gateway
};
const MAX_GATEWAY_MODELS = 200;
const MAX_GATEWAY_RESPONSE_BYTES = 1024 * 1024;
const MODEL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
// --- Custom Gateway SSRF guards -------------------------------------
// https only, except http to loopback for a local gateway. No embedded
// credentials, query, or fragment. Private/reserved IP literals and
// cloud-metadata hostnames are refused; redirects are never followed
// (fetch redirect:"error"), so a public URL cannot bounce the server
// into an internal address. (DNS-rebinding by a hostile hostname is
// still possible in principle — only add gateways you trust.)
function isLoopbackHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host.endsWith(".localhost") ||
    host === "127.0.0.1" || host === "::1";
}
function isPrivateIpLiteral(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host.includes(":")) { // IPv6 literal
    return host === "::" || host.startsWith("fc") || host.startsWith("fd") ||
      /^fe[89ab]/.test(host) || host.startsWith("ff") || host.startsWith("::ffff:");
  }
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return false;
  const [a, b] = parts.map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
function normalizeGatewayBase(raw) {
  if (typeof raw !== "string") return "";
  let url;
  try { url = new URL(raw.trim()); } catch { return ""; }
  if (url.username || url.password || url.search || url.hash) return "";
  const loopback = isLoopbackHost(url.hostname);
  if (url.protocol === "http:") {
    if (!loopback) return "";
  } else if (url.protocol !== "https:") {
    return "";
  }
  if (!loopback && isPrivateIpLiteral(url.hostname)) return "";
  if (["metadata.google.internal", "metadata.google"].includes(url.hostname.toLowerCase())) return "";
  let pathname = url.pathname.replace(/\/+$/, "");
  if (pathname.endsWith("/chat/completions")) pathname = pathname.slice(0, -"/chat/completions".length);
  if (pathname.endsWith("/models")) pathname = pathname.slice(0, -"/models".length);
  return `${url.origin}${pathname}`;
}
function gatewayUrl(base, suffix) {
  // suffix is "models" or "chat/completions"; base may already end /v1.
  return base.endsWith("/v1") ? `${base}/${suffix}` : `${base}/v1/${suffix}`;
}
async function readCappedJson(upstream, maxBytes) {
  let text;
  if (upstream.body && typeof upstream.body.getReader === "function") {
    const reader = upstream.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw Object.assign(new Error("The gateway response was too large."), { status: 502 });
      }
      chunks.push(Buffer.from(value));
    }
    text = Buffer.concat(chunks).toString("utf8");
  } else {
    text = await upstream.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw Object.assign(new Error("The gateway response was too large."), { status: 502 });
    }
  }
  try { return JSON.parse(text || "{}"); } catch { return null; }
}
async function discoverGatewayModels(base, apiKey, fetchImpl) {
  let upstream;
  try {
    upstream = await fetchImpl(gatewayUrl(base, "models"), {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw Object.assign(
      new Error(error.name === "TimeoutError"
        ? "The gateway took too long to list its models."
        : "Could not reach that gateway to list its models. Check the base URL."),
      { status: 502 },
    );
  }
  const data = await readCappedJson(upstream, MAX_GATEWAY_RESPONSE_BYTES);
  if (!upstream.ok) {
    throw Object.assign(
      new Error(`The gateway refused the model list (HTTP ${upstream.status}). Check the base URL and key.`),
      { status: 502 },
    );
  }
  const entries = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : null;
  if (!entries) {
    throw Object.assign(new Error("That gateway did not return a model list Spark can read."), { status: 502 });
  }
  const models = [];
  for (const entry of entries) {
    const id = typeof entry === "string" ? entry : entry?.id;
    if (typeof id === "string" && MODEL_ID_PATTERN.test(id) && !models.includes(id)) {
      models.push(id);
      if (models.length >= MAX_GATEWAY_MODELS) break;
    }
  }
  return models;
}
const API_KEY_ENV = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  gemini: "GEMINI_API_KEY",
  xai: "XAI_API_KEY",
  meta: "META_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
};
const MAX_BODY_BYTES = 64 * 1024;
const MAX_DAILY_LIMIT = 10_000_000;

function getDayKey(date) {
  return date.toISOString().slice(0, 10);
}

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(data));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let body = "";
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request is too large."), { status: 413 }));
        request.destroy();
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function extractText(provider, data) {
  if (provider === "ollama") {
    return typeof data.message?.content === "string" ? data.message.content : "";
  }
  if (provider !== "anthropic") {
    const content = data.choices?.[0]?.message?.content;
    return typeof content === "string" ? content : "";
  }
  return (data.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

async function callProvider(provider, model, messages, apiKey, maxOutputTokens, fetchImpl, env = process.env, gatewayBase = "") {
  const definition = PROVIDERS[provider];
  const headers = { "Content-Type": "application/json" };
  let payload;
  let endpoint = definition.endpoint;

  if (provider === APEX_PROVIDER) {
    endpoint = apexEndpoint(env);
    if (!endpoint) throw Object.assign(new Error(APEX_LOCKED_MESSAGE), { status: 503 });
    const token = typeof env.FERRUM_APEX_TOKEN === "string" ? env.FERRUM_APEX_TOKEN.trim() : "";
    if (token) headers.Authorization = `Bearer ${token}`;
    payload = { model, messages, temperature: 0.7, max_tokens: maxOutputTokens };
  } else if (provider === GATEWAY_PROVIDER) {
    if (!gatewayBase) throw Object.assign(new Error("Add your Custom Gateway base URL and key in Settings first."), { status: 503 });
    endpoint = gatewayUrl(gatewayBase, "chat/completions");
    headers.Authorization = `Bearer ${apiKey}`;
    payload = { model, messages, temperature: 0.7, max_tokens: maxOutputTokens };
  } else if (provider === "meta-glimmer") {
    // muse-inference on the user's own computer: OpenAI-compatible,
    // no key, so NO Authorization header is sent. Base URL may be
    // given with or without a trailing /v1 (like gatewayUrl).
    const baseUrl = (env.MUSE_INFERENCE_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
    endpoint = gatewayUrl(baseUrl, "chat/completions");
    payload = { model, messages, temperature: 0.7, max_tokens: maxOutputTokens };
  } else if (provider === APEX_MINI_PROVIDER) {
    // Ferrum server-side: model speaks by itself on Ferrum's server.
    // The user's early-access key is the credential; token usage is
    // counted server-side for the $20/mo subscription / year-end bill.
    const baseUrl = (env.FERRUM_APEX_MINI_URL || "http://127.0.0.1:8791").replace(/\/+$/, "");
    endpoint = `${baseUrl}/v1/chat/completions`;
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    payload = { model, messages, temperature: 0.7, max_tokens: maxOutputTokens };
  } else if (provider === "ollama") {
    const baseUrl = (env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
    endpoint = `${baseUrl}/api/chat`;
    payload = { model, messages, stream: false, options: { num_predict: maxOutputTokens } };
  } else if (provider === "anthropic") {
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    payload = {
      model,
      max_tokens: maxOutputTokens,
      messages: messages.filter((message) => message.role !== "system"),
      ...(messages.find((message) => message.role === "system")
        ? { system: messages.find((message) => message.role === "system").content }
        : {}),
    };
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
    if (provider === "openrouter" || provider === "gpt-oss") {
      headers["HTTP-Referer"] = "http://localhost";
      headers["X-Title"] = "Spark Terminal";
    }
    payload = provider === "openai"
      ? { model, messages, temperature: 0.7, max_completion_tokens: maxOutputTokens }
      : { model, messages, temperature: 0.7, max_tokens: maxOutputTokens };
  }

  let upstream;
  try {
    upstream = await fetchImpl(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    ...(provider === GATEWAY_PROVIDER ? { redirect: "error" } : {}),
      signal: AbortSignal.timeout(provider === APEX_MINI_PROVIDER ? 180_000 : 60_000),
    });
  } catch (error) {
    if (provider === APEX_MINI_PROVIDER && error.name !== "TimeoutError") {
      throw Object.assign(new Error("Apex Mini 5.5 server is not reachable right now. It runs on Ferrum's server — nothing to install on your side. Try again shortly."), { status: 503 });
    }
    throw error;
  }
  const data = provider === GATEWAY_PROVIDER
    ? (await readCappedJson(upstream, MAX_GATEWAY_RESPONSE_BYTES)) || {}
    : await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const message = data.error?.message || data.message || "The provider could not complete this request.";
    throw Object.assign(new Error(message), { status: upstream.status });
  }

  const text = extractText(provider, data);
  if (!text) {
    throw Object.assign(new Error("The provider returned an empty response."), { status: 502 });
  }
  // Spark-token metering: reported usage counts exactly; when a
  // provider reports none, count a labeled estimate instead of
  // failing or metering zero. This is budget metering only — not
  // billing, and no Embers conversion is invented.
  const reportedUsage = provider === "ollama"
    ? Number(data.prompt_eval_count) + Number(data.eval_count)
    : provider === "anthropic"
      ? Number(data.usage?.input_tokens) + Number(data.usage?.output_tokens)
      : Number.isSafeInteger(data.usage?.total_tokens)
        ? data.usage.total_tokens
        : Number.isSafeInteger(data.usage?.prompt_tokens) && Number.isSafeInteger(data.usage?.completion_tokens)
          ? data.usage.prompt_tokens + data.usage.completion_tokens
          : NaN;
  if (Number.isSafeInteger(reportedUsage) && reportedUsage >= 0) {
    return { text, tokens: reportedUsage, tokensEstimated: false };
  }
  const estimate = Math.max(1, Math.ceil(
    (messages.reduce((total, message) => total + message.content.length, 0) + text.length) / 4,
  ) + messages.length * 4);
  return { text, tokens: estimate, tokensEstimated: true };
}

function createSparkServer({
  env = process.env,
  fetchImpl = fetch,
  now = () => new Date(),
  configPath = env.SPARK_CONFIG_PATH || path.join(os.homedir(), ".spark-terminal", "config.json"),
} = {}) {
  const configuredLimit = Number.parseInt(env.SPARK_DAILY_TOKEN_LIMIT || "100000", 10);
  let dailyLimit = Number.isInteger(configuredLimit) && configuredLimit > 0
    ? Math.min(configuredLimit, MAX_DAILY_LIMIT)
    : 100000;
  let usageDay = getDayKey(now());
  let requestCount = 0;
  let tokensUsed = 0;
  let estimatedTokensUsed = 0;
  let surchargeCreditsUsed = 0;
  let tokensReserved = 0;
  const configDirectory = path.dirname(configPath);
  let storedConfig = {
    apiKeys: {},
    models: structuredClone(DEFAULT_MODELS),
    catalogVersion: CATALOG_VERSION,
    gateway: { baseUrl: "", discoveredAt: null },
    dailyLimit,
    usage: { day: usageDay, requests: 0, tokens: 0, estimatedTokens: 0, surchargeCredits: 0 },
    apexDisabled: false,
    earlyAccess: { unlocked: false, holder: "" },
  };

  try {
    if (fs.existsSync(configPath)) {
      const loaded = JSON.parse(fs.readFileSync(configPath, "utf8"));
      fs.chmodSync(configPath, 0o600);
      const savedLimit = Number(loaded.dailyLimit);
      if (Number.isInteger(savedLimit) && savedLimit > 0 && savedLimit <= MAX_DAILY_LIMIT) {
        dailyLimit = savedLimit;
      }
      const savedUsage = loaded.usage;
      if (savedUsage?.day === usageDay) {
        tokensUsed = Number.isSafeInteger(savedUsage.tokens) && savedUsage.tokens >= 0 ? savedUsage.tokens : 0;
        estimatedTokensUsed = Number.isSafeInteger(savedUsage.estimatedTokens) && savedUsage.estimatedTokens >= 0
          ? Math.min(savedUsage.estimatedTokens, tokensUsed) : 0;
        requestCount = Number.isSafeInteger(savedUsage.requests) && savedUsage.requests >= 0 ? savedUsage.requests : 0;
        surchargeCreditsUsed = Number.isSafeInteger(savedUsage.surchargeCredits) && savedUsage.surchargeCredits >= 0
          ? Math.min(savedUsage.surchargeCredits, tokensUsed) : 0;
      }
      // Catalog migration: pre-v1 installs gain the full catalog
      // once; v1 installs gain v2+v3+v4+v5+v6 additions, v2
      // installs gain v3+v4+v5+v6, v3 installs gain v4+v5+v6, v4
      // installs gain v5+v6, v5 installs gain only v6 (Muse
      // Glimmer local), keeping custom models and earlier
      // removals. After migration, user removals stick.
      const savedCatalogVersion = Number(loaded.catalogVersion) || 0;
      const migrateCatalog = savedCatalogVersion < 1;
      const catalogAdditions = {};
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 2) {
        for (const [p, m] of Object.entries(CATALOG_V2_ADDITIONS)) catalogAdditions[p] = [...m];
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 3) {
        for (const [p, m] of Object.entries(CATALOG_V3_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 4) {
        for (const [p, m] of Object.entries(CATALOG_V4_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 5) {
        for (const [p, m] of Object.entries(CATALOG_V5_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 6) {
        for (const [p, m] of Object.entries(CATALOG_V6_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 7) {
        for (const [p, m] of Object.entries(CATALOG_V7_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 8) {
        for (const [p, m] of Object.entries(CATALOG_V8_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      if (savedCatalogVersion >= 1 && savedCatalogVersion < 9) {
        for (const [p, m] of Object.entries(CATALOG_V9_ADDITIONS)) {
          catalogAdditions[p] = [...(catalogAdditions[p] || []), ...m];
        }
      }
      storedConfig = {
        apiKeys: loaded.apiKeys && typeof loaded.apiKeys === "object" ? loaded.apiKeys : {},
        models: Object.fromEntries(
          Object.keys(PROVIDERS).map((provider) => {
            if (provider === APEX_PROVIDER) return [provider, [...DEFAULT_MODELS[provider]]];
            const saved = Array.isArray(loaded.models?.[provider])
              ? [...new Set(loaded.models[provider].filter(
                  (model) => typeof model === "string" && MODEL_ID_PATTERN.test(model),
                ))]
              : null;
            if (provider === GATEWAY_PROVIDER) {
              return [provider, (saved || []).slice(0, MAX_GATEWAY_MODELS)];
            }
            if (!saved) return [provider, [...DEFAULT_MODELS[provider]]];
            if (migrateCatalog) {
              return [provider, [...new Set([...DEFAULT_MODELS[provider], ...saved])]];
            }
            if (catalogAdditions[provider]) {
              return [provider, [...new Set([...saved, ...catalogAdditions[provider]])]];
            }
            return [provider, saved];
          }),
        ),
        catalogVersion: CATALOG_VERSION,
        gateway: {
          baseUrl: normalizeGatewayBase(loaded.gateway?.baseUrl || ""),
          discoveredAt: typeof loaded.gateway?.discoveredAt === "string" ? loaded.gateway.discoveredAt : null,
        },
        dailyLimit,
        usage: { day: usageDay, requests: requestCount, tokens: tokensUsed, estimatedTokens: estimatedTokensUsed, surchargeCredits: surchargeCreditsUsed },
        apexDisabled: loaded.apexDisabled === true,
        earlyAccess: { unlocked: loaded.earlyAccess?.unlocked === true, holder: typeof loaded.earlyAccess?.holder === "string" ? loaded.earlyAccess.holder.slice(0,80) : "", key: typeof loaded.earlyAccess?.key === "string" ? loaded.earlyAccess.key : "" },
      };
      if (!storedConfig.gateway.baseUrl) storedConfig.models[GATEWAY_PROVIDER] = [];
    }
  } catch (error) {
    throw new Error(`Could not read Spark settings at ${configPath}: ${error.message}`);
  }

  function saveConfig() {
    storedConfig.dailyLimit = dailyLimit;
    storedConfig.usage = { day: usageDay, requests: requestCount, tokens: tokensUsed, estimatedTokens: estimatedTokensUsed, surchargeCredits: surchargeCreditsUsed };
    fs.mkdirSync(configDirectory, { recursive: true, mode: 0o700 });
    const temporaryPath = `${configPath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(storedConfig, null, 2), { mode: 0o600 });
    fs.chmodSync(temporaryPath, 0o600);
    fs.renameSync(temporaryPath, configPath);
    fs.chmodSync(configPath, 0o600);
  }

  function providerKey(provider) {
    if (provider === GATEWAY_PROVIDER) return storedConfig.apiKeys.gateway || "";
    const sharedWith = PROVIDERS[provider]?.sharedKeyWith;
    if (sharedWith) return providerKey(sharedWith);
    const environmentKey = API_KEY_ENV[provider];
    if (!environmentKey) return "";
    return storedConfig.apiKeys[provider] || env[environmentKey] ||
      (provider === "gemini" ? env.GOOGLE_API_KEY || "" :
        provider === "meta" ? env.MODEL_API_KEY || "" : "");
  }

  function getUsage() {
    const today = getDayKey(now());
    if (today !== usageDay) {
      usageDay = today;
      requestCount = 0;
      tokensUsed = 0;
      estimatedTokensUsed = 0;
      surchargeCreditsUsed = 0;
      tokensReserved = 0;
    }
    return { day: usageDay, requests: requestCount, tokens: tokensUsed, estimatedTokens: estimatedTokensUsed, surchargeCredits: surchargeCreditsUsed, limit: dailyLimit };
  }

  function logFeedback(entry) {
    // Local-only feedback for Jakob review: model, tokens, errors.
    // Never logs prompt/reply content, keys, or private user data.
    try {
      fs.mkdirSync(configDirectory, { recursive: true, mode: 0o700 });
      const logPath = path.join(configDirectory, "feedback.jsonl");
      fs.appendFileSync(logPath, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n", { mode: 0o600 });
      fs.chmodSync(logPath, 0o600);
    } catch { /* feedback must not break chat */ }
  }
  function earlyAccessStatus() {
    return { unlocked: storedConfig.earlyAccess?.unlocked === true, holder: storedConfig.earlyAccess?.holder || "", provider: APEX_MINI_PROVIDER };
  }
  function auditApex(command, result) {
    try {
      fs.mkdirSync(configDirectory, { recursive: true, mode: 0o700 });
      const logPath = path.join(configDirectory, "apex-audit.log");
      fs.appendFileSync(logPath, `${new Date().toISOString()} /apex ${command} -> ${result}\n`, { mode: 0o600 });
      fs.chmodSync(logPath, 0o600);
    } catch { /* audit failure must not break the kill switch */ }
  }

  // Global kill-switch cache: checked before every Apex chat, cached
  // at most 5 seconds. Unreachable/malformed when configured = fail
  // closed for Apex only.
  let globalCache = { fetchedAt: 0, value: null };
  function globalConfigured() { return Boolean(apexKillSwitchBase(env)); }
  async function refreshGlobalApex(force = false) {
    const base = apexKillSwitchBase(env);
    if (!base) {
      globalCache = { fetchedAt: Date.now(), value: { configured: false, reachable: false, disabled: false, failClosed: false, version: null, updatedAt: null, reason: "" } };
      return globalCache.value;
    }
    if (!force && globalCache.value && Date.now() - globalCache.fetchedAt < 5000) return globalCache.value;
    try {
      const upstream = await fetchImpl(`${base}/apex/status`, { signal: AbortSignal.timeout(3000) });
      const data = await upstream.json().catch(() => null);
      if (!upstream.ok || !data || typeof data.enabled !== "boolean" || typeof data.disabled !== "boolean" || data.enabled === data.disabled) {
        throw new Error("malformed");
      }
      globalCache = { fetchedAt: Date.now(), value: {
        configured: true, reachable: true, disabled: data.disabled, failClosed: false,
        version: Number.isSafeInteger(data.version) ? data.version : null,
        updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null,
        reason: typeof data.reason === "string" ? data.reason.slice(0, 200) : "",
      } };
    } catch {
      globalCache = { fetchedAt: Date.now(), value: { configured: true, reachable: false, disabled: true, failClosed: true, version: null, updatedAt: null, reason: "" } };
    }
    return globalCache.value;
  }
  function cachedGlobalApex() {
    if (!globalConfigured()) return { configured: false, reachable: false, disabled: false, failClosed: false, version: null, updatedAt: null, reason: "" };
    // Configured but not yet verified: fail closed until checked.
    return globalCache.value || { configured: true, reachable: false, disabled: true, failClosed: true, version: null, updatedAt: null, reason: "" };
  }
  async function flipGlobalApex(command) {
    const base = apexKillSwitchBase(env);
    const upstream = await fetchImpl(`${base}/apex/${command}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apexOwnerToken(env)}` },
      body: JSON.stringify({ reason: command === "disable" ? "Disabled by owner (global kill switch)." : "" }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok || !data || typeof data.disabled !== "boolean") {
      throw Object.assign(new Error("The global kill-switch service did not accept the owner command."), { status: 502 });
    }
    globalCache = { fetchedAt: Date.now(), value: {
      configured: true, reachable: true, disabled: data.disabled, failClosed: false,
      version: Number.isSafeInteger(data.version) ? data.version : null,
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null,
      reason: typeof data.reason === "string" ? data.reason.slice(0, 200) : "",
    } };
    return globalCache.value;
  }

  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "GET" && url.pathname === "/api/config") {
      await refreshGlobalApex();
      sendJson(response, 200, { providers: getProviderStatus(), usage: getUsage(), decision: decisionStatus(), earlyAccess: earlyAccessStatus() });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/early-access") {
      try {
        const body = await readJson(request);
        const holder = earlyAccessHolder(body.key);
        if (!holder) { sendJson(response, 403, { error: "That early-access key is not valid.", earlyAccess: earlyAccessStatus() }); return; }
        storedConfig.earlyAccess = { unlocked: true, holder, key: String(body.key).trim() };
        saveConfig();
        logFeedback({ type: "early_access_unlock", provider: APEX_MINI_PROVIDER, holder });
        sendJson(response, 200, { earlyAccess: earlyAccessStatus(), providers: getProviderStatus() });
      } catch (error) { sendJson(response, error.status || 400, { error: error.message }); }
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/settings") {
      try {
        const body = await readJson(request);
        const limit = Number(body.dailyLimit);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_DAILY_LIMIT) {
          sendJson(response, 400, { error: `Daily Spark-token limit must be a whole number from 1 to ${MAX_DAILY_LIMIT}.` });
          return;
        }
        dailyLimit = limit;
        saveConfig();
        sendJson(response, 200, { usage: getUsage() });
      } catch (error) {
        sendJson(response, error.status || 400, { error: error.message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/keys") {
      try {
        const body = await readJson(request);
        const { provider, apiKey } = body;
        if ((provider !== "nvidia" && (!Object.hasOwn(PROVIDERS, provider) || PROVIDERS[provider].local || PROVIDERS[provider].private || PROVIDERS[provider].gateway || PROVIDERS[provider].sharedKeyWith)) || typeof apiKey !== "string" || apiKey.trim().length < 8 || apiKey.length > 500) {
          sendJson(response, 400, { error: "Choose a provider and enter a valid API key." });
          return;
        }
        storedConfig.apiKeys[provider] = apiKey.trim();
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus(), decision: decisionStatus() });
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message });
      }
      return;
    }

    if (request.method === "DELETE" && url.pathname.startsWith("/api/keys/")) {
      const provider = url.pathname.slice("/api/keys/".length);
      if (provider !== "nvidia" && (!Object.hasOwn(PROVIDERS, provider) || PROVIDERS[provider].private || PROVIDERS[provider].gateway || PROVIDERS[provider].sharedKeyWith)) {
        sendJson(response, 400, { error: "Choose a supported provider." });
        return;
      }
      delete storedConfig.apiKeys[provider];
      try {
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus(), decision: decisionStatus() });
      } catch (error) {
        sendJson(response, 500, { error: error.message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/gateway") {
      try {
        const body = await readJson(request);
        const base = normalizeGatewayBase(body.baseUrl);
        if (!base) {
          sendJson(response, 400, { error: "Enter a valid gateway base URL: https, or http only for localhost, with no embedded credentials." });
          return;
        }
        const suppliedKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
        const apiKey = suppliedKey || storedConfig.apiKeys.gateway || "";
        if (apiKey.length < 8 || apiKey.length > 500) {
          sendJson(response, 400, { error: "Enter the gateway API key (it stays on this device and is never returned to the browser)." });
          return;
        }
        // Discover first; only save a gateway that actually answers.
        const models = await discoverGatewayModels(base, apiKey, fetchImpl);
        storedConfig.gateway = { baseUrl: base, discoveredAt: new Date().toISOString() };
        storedConfig.apiKeys.gateway = apiKey;
        storedConfig.models[GATEWAY_PROVIDER] = models;
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus(), discovered: models.length });
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/gateway/refresh") {
      try {
        const base = storedConfig.gateway.baseUrl;
        const apiKey = storedConfig.apiKeys.gateway || "";
        if (!base || !apiKey) {
          sendJson(response, 400, { error: "Add your Custom Gateway base URL and key in Settings first." });
          return;
        }
        const models = await discoverGatewayModels(base, apiKey, fetchImpl);
        storedConfig.models[GATEWAY_PROVIDER] = models;
        storedConfig.gateway.discoveredAt = new Date().toISOString();
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus(), discovered: models.length });
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message });
      }
      return;
    }

    if (request.method === "DELETE" && url.pathname === "/api/gateway") {
      storedConfig.gateway = { baseUrl: "", discoveredAt: null };
      delete storedConfig.apiKeys.gateway;
      storedConfig.models[GATEWAY_PROVIDER] = [];
      try {
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus() });
      } catch (error) {
        sendJson(response, 500, { error: error.message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/models") {
      try {
        const body = await readJson(request);
        const { provider, model } = body;
        if (
          !Object.hasOwn(PROVIDERS, provider) ||
          PROVIDERS[provider].private ||
          PROVIDERS[provider].gateway ||
          typeof model !== "string" ||
          !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/.test(model.trim())
        ) {
          sendJson(response, 400, { error: "Enter a valid model ID for a supported provider." });
          return;
        }
        const modelList = storedConfig.models[provider];
        if (!modelList.includes(model.trim())) modelList.push(model.trim());
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus() });
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message });
      }
      return;
    }

    if (request.method === "DELETE" && url.pathname.startsWith("/api/models/")) {
      try {
        const [, , , provider, ...modelParts] = url.pathname.split("/");
        const model = decodeURIComponent(modelParts.join("/"));
        if (!Object.hasOwn(PROVIDERS, provider) || PROVIDERS[provider].private || PROVIDERS[provider].gateway || !storedConfig.models[provider].includes(model)) {
          sendJson(response, 404, { error: "Model not found." });
          return;
        }
        storedConfig.models[provider] = storedConfig.models[provider].filter((item) => item !== model);
        saveConfig();
        sendJson(response, 200, { providers: getProviderStatus() });
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/decision") {
      try {
        const body = await readJson(request);
        const text = body.text;
        if (typeof text !== "string" || !text.trim() || text.length > 12_000) {
          sendJson(response, 400, { error: "Send the request text to judge (up to 12,000 characters)." });
          return;
        }
        const apiKey = decisionKey();
        if (!apiKey) {
          sendJson(response, 200, { decision: disabledDecision(text) });
          return;
        }
        const decision = await askDecision(text, apiKey, fetchImpl);
        sendJson(response, 200, { decision });
      } catch (error) {
        try { logFeedback({ type: "error", error: String(error.message || "failed").slice(0,200) }); } catch {}
        const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 502;
        sendJson(response, status, {
          error: status === 502 && error.name === "TimeoutError"
            ? "The decision model took too long to respond. Spark escalates instead of guessing."
            : error.message || "The decision request failed.",
        });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/apex/command") {
      try {
        const body = await readJson(request);
        const command = typeof body.command === "string" ? body.command.trim().toLowerCase() : "";
        if (!["status", "disable", "enable"].includes(command)) {
          sendJson(response, 400, { error: "Owner commands: /apex status, /apex disable, /apex enable." });
          return;
        }
        let scope = "local";
        let message = "";
        if (command === "status") {
          await refreshGlobalApex(true);
        } else if (globalConfigured() && apexOwnerToken(env)) {
          // Jakob's own terminal: flip the GLOBAL switch for everyone.
          if (command === "disable") {
            storedConfig.apexDisabled = true;
            saveConfig();
            try {
              await flipGlobalApex("disable");
              scope = "global";
              message = "GLOBAL DISABLED BY OWNER — Apex is off for everyone, effective now.";
            } catch {
              message = "Apex disabled on this terminal, but the GLOBAL switch could not be reached — it may still be on for everyone else. Try /apex disable again.";
            }
          } else {
            try {
              await flipGlobalApex("enable");
              storedConfig.apexDisabled = false;
              saveConfig();
              scope = "global";
              message = "Global switch re-enabled. Apex still stays locked until r12 scoring + Jakob's verdict.";
            } catch (error) {
              sendJson(response, 502, { error: "The global kill-switch service could not be reached, so Apex stays disabled (fail closed).", apex: getProviderStatus()[APEX_PROVIDER] });
              return;
            }
          }
        } else {
          // No global switch configured, or a regular user's terminal
          // without the owner token: local only. Regular users can
          // never flip the global switch.
          if (command === "disable") {
            storedConfig.apexDisabled = true;
            saveConfig();
            message = globalConfigured()
              ? "Apex disabled on this terminal only. The GLOBAL switch is owner-only — only Jakob can turn Apex off for everyone."
              : "Apex disabled on this terminal (kill switch).";
          } else {
            storedConfig.apexDisabled = false;
            saveConfig();
            message = globalConfigured()
              ? "Local door re-opened. The GLOBAL switch is owner-only and still decides for everyone; Apex also stays locked until scoring + verdict."
              : "Local door re-opened. Apex stays locked until scoring + verdict.";
          }
          await refreshGlobalApex(true);
        }
        const apex = getProviderStatus()[APEX_PROVIDER];
        if (!message) {
          const g = apex.global;
          message = `Apex local: ${apex.localDisabled ? "disabled" : "enabled"} · global: ${!g.configured ? "not configured" : g.failClosed ? "check failed — failing closed" : g.disabled ? "GLOBAL DISABLED BY OWNER" : "enabled"}${g.version != null ? ` (version ${g.version})` : ""}. ${apex.status}`;
        }
        auditApex(command, `${scope}:${apex.globalDisabled ? "global-disabled" : apex.disabled ? "disabled" : apex.locked ? "locked" : "contained-endpoint-configured"}`);
        sendJson(response, 200, { command, scope, message, apex });
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/chat") {
      let reservation = 0;
      let reservationDay;
      try {
        const body = await readJson(request);
        const provider = body.provider;
        const model = body.model;
        const messages = body.messages;
        if (!Object.hasOwn(PROVIDERS, provider)) {
          sendJson(response, 400, { error: "Choose a supported AI provider." });
          return;
        }
        if (typeof model !== "string" || !storedConfig.models[provider].includes(model)) {
          sendJson(response, 400, { error: "Choose a configured model." });
          return;
        }
        if (
          !Array.isArray(messages) ||
          messages.length < 1 ||
          messages.length > 20 ||
          messages.some(
            (message) =>
              !message ||
              !["user", "assistant", "system"].includes(message.role) ||
              typeof message.content !== "string" ||
              message.content.length > 12_000,
          )
        ) {
          sendJson(response, 400, { error: "Messages must contain up to 20 valid prompts or replies." });
          return;
        }

        if (provider === APEX_PROVIDER) {
          // Global switch first: Jakob's disable affects everyone.
          const global = await refreshGlobalApex();
          if (global.configured && global.disabled && !global.failClosed) {
            sendJson(response, 503, { error: APEX_GLOBAL_DISABLED_MESSAGE, usage: getUsage() });
            return;
          }
          if (global.configured && global.failClosed) {
            sendJson(response, 503, { error: APEX_GLOBAL_UNREACHABLE_MESSAGE, usage: getUsage() });
            return;
          }
          if (storedConfig.apexDisabled) {
            sendJson(response, 503, { error: APEX_DISABLED_MESSAGE, usage: getUsage() });
            return;
          }
        }
        if (provider === APEX_PROVIDER && !apexEndpoint(env)) {
          sendJson(response, 503, { error: APEX_LOCKED_MESSAGE, usage: getUsage() });
          return;
        }
        if (provider === APEX_MINI_PROVIDER && storedConfig.earlyAccess?.unlocked !== true) {
          logFeedback({ type: "early_access_blocked", provider, model });
          sendJson(response, 403, { error: APEX_MINI_LOCKED_MESSAGE, usage: getUsage(), earlyAccess: earlyAccessStatus() });
          return;
        }
        if (PROVIDERS[provider].media) {
          sendJson(response, 503, {
            error: "Media generation — needs your Meta key, not wired to chat. Muse Image/Video use separate Meta endpoints; Spark does not fake generation.",
            usage: getUsage(),
          });
          return;
        }
        if (provider === APEX_MINI_PROVIDER && !storedConfig.earlyAccess?.key) {
          sendJson(response, 403, { error: "Re-enter your early-access key once in Settings so Terminal can reach the Apex Mini server. Nothing to install — the model runs on Ferrum's server.", usage: getUsage(), earlyAccess: earlyAccessStatus() });
          return;
        }
        const apiKey = provider === APEX_MINI_PROVIDER
          ? storedConfig.earlyAccess.key
          : PROVIDERS[provider].local || PROVIDERS[provider].private ? "" : providerKey(provider);
        if (provider === GATEWAY_PROVIDER && (!storedConfig.gateway.baseUrl || !apiKey)) {
          sendJson(response, 503, { error: "Add your Custom Gateway base URL and key in Settings first." });
          return;
        }
        if (!PROVIDERS[provider].local && !PROVIDERS[provider].private && !apiKey) {
          sendJson(response, 503, { error: `Add your ${PROVIDERS[provider].label} API key in settings first.` });
          return;
        }
        const usage = getUsage();
        const estimatedInputTokens = messages.reduce(
          (total, message) => total + Buffer.byteLength(message.content, "utf8"),
          0,
        ) + messages.length * 8;
        const creditSurcharge = creditSurchargeFor(provider, model);
        const remainingTokens = dailyLimit - tokensUsed - tokensReserved;
        const maxOutputTokens = remainingTokens - estimatedInputTokens - creditSurcharge;
        if (maxOutputTokens < 1) {
          sendJson(response, 429, { error: "Not enough Spark tokens remain for this prompt. Increase your daily limit or try again tomorrow.", usage });
          return;
        }

        requestCount += 1;
        reservation = remainingTokens;
        reservationDay = usage.day;
        tokensReserved += reservation;
        const result = await callProvider(provider, model, messages, apiKey, maxOutputTokens, fetchImpl, env, storedConfig.gateway.baseUrl);
        const currentUsage = getUsage();
        if (reservationDay === currentUsage.day) {
          tokensReserved -= reservation;
          tokensUsed += result.tokens + creditSurcharge;
          surchargeCreditsUsed += creditSurcharge;
          if (result.tokensEstimated) estimatedTokensUsed += result.tokens;
          saveConfig();
        }
        reservation = 0;
        logFeedback({ type: "chat", provider, model, tokens: result.tokens, tokensEstimated: Boolean(result.tokensEstimated), holder: storedConfig.earlyAccess?.holder || "" });
        sendJson(response, 200, {
          text: result.text, model,
          tokens: result.tokens + creditSurcharge,
          usageTokens: result.tokens,
          creditSurcharge,
          tokensEstimated: Boolean(result.tokensEstimated),
          usage: getUsage(),
        });
      } catch (error) {
        if (reservation && reservationDay === getDayKey(now())) tokensReserved -= reservation;
        try { logFeedback({ type: "error", error: String(error.message || "failed").slice(0,200) }); } catch {}
        const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 502;
        sendJson(response, status, {
          error: status === 502 && error.name === "TimeoutError"
            ? "The provider took too long to respond. Please try again."
            : error.message || "The provider request failed.",
          usage: getUsage(),
        });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(fs.readFileSync(path.join(PUBLIC_DIR, "index.html")));
      return;
    }

    const assetPath = path.resolve(PUBLIC_DIR, `.${decodeURIComponent(url.pathname)}`);
    if (assetPath.startsWith(`${PUBLIC_DIR}${path.sep}`) && request.method === "GET") {
      try {
        const content = fs.readFileSync(assetPath);
        const contentType = assetPath.endsWith(".css")
          ? "text/css; charset=utf-8"
          : assetPath.endsWith(".js")
            ? "text/javascript; charset=utf-8"
            : "application/octet-stream";
        response.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        response.end(content);
      } catch {
        sendJson(response, 404, { error: "Not found." });
      }
      return;
    }

    sendJson(response, 404, { error: "Not found." });
  });

  function decisionKey() {
    return storedConfig.apiKeys.nvidia || env.NVIDIA_API_KEY || "";
  }

  function decisionStatus() {
    return {
      label: "Nemotron Decision judge/router",
      model: DECISION_MODEL,
      enabled: Boolean(decisionKey()),
      keyStored: Boolean(storedConfig.apiKeys.nvidia),
    };
  }

  function getProviderStatus() {
    return Object.fromEntries(
      Object.entries(PROVIDERS).map(([id, definition]) => {
        if (id === APEX_PROVIDER) {
          const configured = Boolean(apexEndpoint(env));
          const localDisabled = storedConfig.apexDisabled === true;
          const global = cachedGlobalApex();
          const globalDisabled = global.configured && global.disabled && !global.failClosed;
          const disabled = localDisabled || global.disabled;
          return [id, {
            label: definition.label,
            group: definition.group,
            company: PROVIDER_INFO[id]?.company || definition.label,
            description: PROVIDER_INFO[id]?.description || "",
            badge: PROVIDER_INFO[id] ? { label: PROVIDER_INFO[id].badge, color: PROVIDER_INFO[id].color } : null,
            models: [...DEFAULT_MODELS[id]],
            // Locked by default: r12 is saved but unscored, gates not
            // passed, nothing live. Only a deliberately configured
            // contained endpoint (server-side env) makes it reachable,
            // and the global kill switch overrides everyone.
            available: configured && !disabled,
            local: false,
            private: true,
            contained: true,
            disabled,
            localDisabled,
            globalDisabled,
            global: {
              configured: global.configured,
              reachable: global.reachable,
              disabled: globalDisabled,
              failClosed: global.failClosed,
              version: global.version,
              updatedAt: global.updatedAt,
              reason: global.reason,
              ownerCanFlip: Boolean(global.configured && apexOwnerToken(env)),
            },
            locked: disabled || !configured,
            status: globalDisabled
              ? "GLOBAL DISABLED BY OWNER — Apex is off for everyone until Jakob runs /apex enable."
              : global.configured && global.failClosed
                ? "Global kill-switch check failed — failing closed for Apex only. Other models unaffected."
                : localDisabled
                  ? "Disabled by owner — kill switch on. /apex enable re-opens the door only."
                  : configured
                    ? "Private · contained endpoint configured server-side. Weights never ship."
                    : "Contained on Ferrum Cloud — unlocks after r12 scoring + Jakob's verdict.",
            keyRequired: false,
            keyStored: false,
          }];
        }
        const isGateway = id === GATEWAY_PROVIDER;
        const gatewayConfigured = Boolean(isGateway && storedConfig.gateway.baseUrl && providerKey(id));
        return [id, {
          label: definition.label,
          group: definition.group,
          company: PROVIDER_INFO[id]?.company || definition.label,
          description: PROVIDER_INFO[id]?.description || "",
          badge: PROVIDER_INFO[id] ? { label: PROVIDER_INFO[id].badge, color: PROVIDER_INFO[id].color } : null,
          models: storedConfig.models[id],
          available: definition.media
            ? false // media generation is listed, not wired to chat
            : isGateway
              ? gatewayConfigured && storedConfig.models[id].length > 0
              : Boolean(definition.local || providerKey(id)),
          media: Boolean(definition.media),
          ...(definition.media ? {
            status: "Media generation — needs Meta key, not wired to chat",
          } : {}),
          local: Boolean(definition.local),
          private: false,
          contained: false,
          locked: false,
          gateway: isGateway,
          // Base URL is user-entered routing info shown back in Settings;
          // the gateway key itself is never returned to the browser.
          ...(isGateway ? {
            configured: gatewayConfigured,
            baseUrl: storedConfig.gateway.baseUrl,
            discoveredAt: storedConfig.gateway.discoveredAt,
          } : {}),
          creditSurcharge: creditSurchargeFor(id, ""),
          keyRequired: !definition.local,
          keyStored: definition.sharedKeyWith ? false : Boolean(storedConfig.apiKeys[id]),
          ...(definition.sharedKeyWith ? { keySharedWith: definition.sharedKeyWith } : {}),
        }];
      }),
    );
  }
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || "127.0.0.1";
  createSparkServer().listen(port, host, () => {
    console.log(`Spark Terminal is running at http://${host}:${port}`);
  });
}

module.exports = { createSparkServer, PROVIDERS, PROVIDER_INFO, DEFAULT_MODELS, normalizeGatewayBase, gatewayUrl, creditSurchargeFor, earlyAccessHolder, MODEL_CREDIT_SURCHARGE, GROK_CREDIT_SURCHARGE, MUSE_CREDIT_SURCHARGE };
