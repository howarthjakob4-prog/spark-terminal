const modelSelect = document.querySelector("#model-select");
const modelGlyph = document.querySelector("#model-glyph");
const promptInput = document.querySelector("#prompt");
const chatForm = document.querySelector("#chat-form");
const sendButton = document.querySelector("#send-button");
const messagesElement = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const usageCount = document.querySelector("#usage-count");
const usageBar = document.querySelector("#usage-bar");
const dailyLimit = document.querySelector("#daily-limit");
const setupNotice = document.querySelector("#setup-notice");
const providerStatus = document.querySelector("#provider-status");
const settingsStatus = document.querySelector("#settings-status");
const helpDialog = document.querySelector("#help-dialog");
const earlyAccessDialog = document.querySelector("#early-access-dialog");
const earlyAccessForm = document.querySelector("#early-access-form");
const earlyAccessKeyInput = document.querySelector("#early-access-key");
const earlyAccessStatus = document.querySelector("#early-access-status");
const keyList = document.querySelector("#key-list");
const modelList = document.querySelector("#model-list");
const managerStatus = document.querySelector("#manager-status");
const workspaceNameInput = document.querySelector("#workspace-name");
const brandLogoInput = document.querySelector("#brand-logo");
const brandMark = document.querySelector("#brand-mark");
const brandTitle = document.querySelector(".brand > span:last-child");
const gameStudio = document.querySelector("#game-studio");
const gameCode = document.querySelector("#game-code");
const gamePreview = document.querySelector("#game-preview");
const gameStatus = document.querySelector("#game-status");

let config;
let history = [];
let gameHistory = [];
let busy = false;
let workspaceMode = "chat";

const GAME_SYSTEM_PROMPT = [
  "You are Spark Game Studio, a helpful game-development assistant.",
  "When creating or fixing a browser game, return the complete standalone HTML file in one fenced html code block.",
  "Use inline CSS and JavaScript only; do not load scripts, fonts, images, or other resources from external URLs.",
  "Make the game playable, explain controls briefly, and preserve the user's intent when fixing existing code.",
].join(" ");


// Clean typographic company badge (name only, subtle brand-ish
// color) for respectful identification — no logo artwork.
function providerBadge(provider) {
  const badge = document.createElement("span");
  badge.className = "company-badge";
  badge.textContent = provider?.badge?.label || provider?.company || provider?.label || "Model";
  const color = provider?.badge?.color;
  if (color) { badge.style.color = color; badge.style.borderColor = color; }
  return badge;
}
function providerLabel(provider, text) {
  const label = document.createElement("span");
  label.className = "managed-label";
  const main = document.createElement("span");
  main.className = "managed-main";
  main.textContent = text;
  label.append(providerBadge(provider), main);
  if (provider?.description) {
    const desc = document.createElement("small");
    desc.className = "managed-desc";
    desc.textContent = provider.description;
    label.append(desc);
    label.title = provider.description;
  }
  return label;
}

// Apex Mini 5.5 is early access: locked until the server confirms an
// early-access key. The picker row shows a lock + "early access"
// badge while locked; selecting it (or a blocked send) opens the
// unlock modal instead of a browser prompt.
function earlyAccessLocked() {
  return config?.earlyAccess?.unlocked !== true;
}
function isApexMini(providerId) {
  return providerId === "ferrum-apex-mini";
}
function earlyAccessBadge() {
  const badge = document.createElement("span");
  badge.className = "early-access-badge";
  badge.textContent = "🔒 early access";
  return badge;
}
function openEarlyAccessDialog(message = "") {
  if (!earlyAccessDialog) return;
  if (earlyAccessStatus) {
    earlyAccessStatus.textContent = message;
    earlyAccessStatus.classList.toggle("error", Boolean(message));
  }
  if (earlyAccessKeyInput) earlyAccessKeyInput.value = "";
  if (!earlyAccessDialog.open) earlyAccessDialog.showModal();
  earlyAccessKeyInput?.focus();
}

function surchargeBadge(provider, model) {
  if (/glimmer/i.test(model || "")) return ""; // local, normal counting — no Muse surcharge
  const amount = provider.creditSurcharge
    || (/^muse-/i.test(model) ? 50000 : /^grok-/i.test(model) ? 20000 : /gpt-oss/i.test(model) ? 5000 : 0);
  return amount ? ` · +${amount.toLocaleString()} credits` : "";
}

function renderUsage(usage) {
  const format = (value) => new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
  usageCount.textContent = `${format(usage.tokens)} / ${format(usage.limit)}`;
  usageBar.style.width = `${Math.min(100, (usage.tokens / usage.limit) * 100)}%`;
  dailyLimit.value = usage.limit;
  const estimated = usage.estimatedTokens || 0;
  const surcharge = usage.surchargeCredits || 0;
  const estimateNote = document.querySelector("#usage-estimate");
  if (estimateNote) {
    estimateNote.textContent = (estimated > 0
      ? `${format(estimated)} of today's Spark tokens are estimates (provider reported no usage).`
      : "All of today's Spark tokens were provider-reported.")
      + (surcharge > 0 ? ` Includes ${surcharge.toLocaleString()} credits of model surcharge (Gemini/GPT-OSS +5,000, Grok +20,000, Muse +50,000 per use).` : "");
  }
  const settingsUsage = document.querySelector("#settings-usage");
  if (settingsUsage) {
    settingsUsage.textContent =
      `Spark tokens used today: ${usage.tokens.toLocaleString()} / ${usage.limit.toLocaleString()}` +
      (estimated > 0 ? ` (${estimated.toLocaleString()} estimated` : " (all provider-reported")
      + (surcharge > 0 ? `${estimated > 0 ? ", " : ", "}${surcharge.toLocaleString()} model surcharge credits).` : ").");
  }
}

function selectedModel() {
  const splitAt = modelSelect.value.indexOf("::");
  return {
    providerId: modelSelect.value.slice(0, splitAt),
    model: modelSelect.value.slice(splitAt + 2),
  };
}

function renderDecision(decision) {
  const status = document.querySelector("#decision-status");
  const last = document.querySelector("#decision-last");
  if (!status || !last) return;
  if (!decision) return;
  const autoStatus = document.querySelector("#auto-status");
  if (decision.enabled === false && !decision.policy) {
    status.textContent = "Judge disabled — add your NVIDIA key in Settings. Hard rules still protect you.";
    if (autoStatus) autoStatus.textContent = "HARD RULES";
    return;
  }
  if (decision.model) {
    status.textContent = decision.enabled
      ? `Enabled · ${decision.model} recommends, you decide.`
      : "Judge disabled — add your NVIDIA key in Settings. Hard rules still protect you.";
    if (autoStatus) autoStatus.textContent = decision.enabled ? "AUTO ON" : "HARD RULES";
    return;
  }
  const pct = (value) => value == null ? "—" : `${Math.round(value * 100)}%`;
  last.textContent =
    `Last decision: route ${decision.route || "—"} (${pct(decision.routeConfidence)}), ` +
    `policy ${decision.policy} (${pct(decision.policyConfidence)}), tool ${decision.tool || "—"}` +
    `${decision.escalated ? " · escalated to you" : ""}. ${decision.reason || ""}`;
}

function updateProvider() {
  const { providerId, model } = selectedModel();
  const provider = config?.providers?.[providerId];
  if (!provider) return;
  modelGlyph.replaceChildren(providerBadge(provider));
  const miniLocked = isApexMini(providerId) && earlyAccessLocked();
  providerStatus.textContent = miniLocked ? "🔒 Early access · Locked"
    : provider.private
    ? (provider.disabled ? "Disabled by owner" : provider.locked ? "Private · Locked" : "Private · Contained")
    : provider.gateway
      ? (provider.available ? "Custom Gateway" : provider.configured ? "Gateway · no models" : "Gateway · key needed")
      : provider.media ? "Media · not wired to chat"
      : provider.local ? "Local" : provider.available ? provider.label : "Key needed";
  if (config.offline) providerStatus.textContent += " · offline catalog";
  providerStatus.classList.toggle("offline", !provider.available || Boolean(config.offline));
  const info = document.querySelector("#model-info");
  if (info) {
    const credit = surchargeBadge(provider, model).replace(/^ · /, "");
    const access = miniLocked
      ? "Early access · Locked — enter your early-access key to unlock"
      : provider.private
      ? (provider.locked ? "Private · Locked" : "Private · Contained")
      : provider.media ? "Media generation · not wired to chat"
      : provider.local ? "Local · no key needed"
      : provider.available ? "Your API key connected — your key pays" : "API key required in Spark Terminal — add your own key; your key pays, listing is not access";
    const text = document.createElement("span");
    text.textContent = `${provider.company || provider.label} · ${isApexMini(providerId) ? "Apex Mini 5.5" : model} — ${provider.description || ""}${credit ? ` (${credit} per use)` : ""} · ${access}`;
    info.replaceChildren(providerBadge(provider), ...(miniLocked ? [earlyAccessBadge()] : []), text);
    info.title = "Ferrum is not affiliated with or endorsed by OpenAI, Anthropic, xAI, Google, DeepSeek, Meta, or other model providers. Company and model names belong to their owners and are shown only to identify whose model you are selecting.";
  }
  const anyHostedProvider = Object.entries(config.providers)
    .some(([id, item]) => !item.local && !item.private && item.available);
  setupNotice.hidden = anyHostedProvider;
}

function previewGame() {
  const source = gameCode.value.trim();
  if (!source) {
    gameStatus.textContent = "Add or generate a standalone HTML game first.";
    return;
  }
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; font-src data:">`;
  const head = /<head\b[^>]*>/i;
  gamePreview.srcdoc = head.test(source)
    ? source.replace(head, (match) => `${match}${policy}`)
    : `<!doctype html><html><head>${policy}</head><body>${source}</body></html>`;
  gameStatus.textContent = "Preview refreshed in an isolated sandbox.";
}

function showGeneratedGame(text) {
  const match = text.match(/```(?:html|htm)?\s*([\s\S]*?)```/i);
  const source = match?.[1]?.trim() || (/^\s*<!doctype html/i.test(text) ? text.trim() : "");
  if (!source) {
    gameStatus.textContent = "No complete HTML game was found in the reply. Ask Spark for a standalone HTML file.";
    return;
  }
  if (new TextEncoder().encode(source).length > 10_000) {
    gameStatus.textContent = "The generated game is over the 10 KB editor limit. Ask Spark for a smaller version.";
    return;
  }
  gameCode.value = source;
  previewGame();
}

function setWorkspaceMode(mode) {
  workspaceMode = mode;
  const inGames = mode === "games";
  gameStudio.hidden = !inGames;
  document.querySelector("#conversation").hidden = inGames;
  document.querySelector("#new-chat").classList.toggle("active", !inGames);
  document.querySelector("#games-nav").classList.toggle("active", inGames);
  document.querySelector("#session-title").textContent = inGames ? "Game Studio" : "New session";
  promptInput.placeholder = inGames ? "Describe a game to create or fix..." : "Ask Spark anything...";
  document.querySelector("#composer-hint").textContent = inGames
    ? "Spark returns a standalone HTML game you can edit and preview."
    : "AI can make mistakes. Check important information.";
  if (inGames) gameCode.focus();
}

function renderManager() {
  keyList.replaceChildren();
  for (const [providerId, provider] of Object.entries(config.providers)) {
    const row = document.createElement("div");
    row.className = "managed-row";
    const label = providerLabel(provider, `${provider.company || provider.label} · ${provider.label}`);
    const state = document.createElement("span");
    state.className = "managed-state";
    state.textContent = provider.private
      ? (provider.locked ? "Private · contained · locked" : "Private · contained")
      : provider.gateway
        ? (provider.configured ? `${provider.models.length} discovered model${provider.models.length === 1 ? "" : "s"}` : "Not connected")
        : provider.media
        ? (config.providers[provider.keySharedWith]?.available
          ? "Media generation — uses your Meta key · not wired to chat"
          : "Media generation — needs Meta key · not wired to chat")
        : provider.keySharedWith
        ? (provider.available
          ? `Uses your ${config.providers[provider.keySharedWith]?.label || "shared"} key`
          : `Needs ${config.providers[provider.keySharedWith]?.label || "shared"} key`)
      : provider.local
      ? "Local model · no key required"
      : provider.keyStored
        ? "Key saved"
        : provider.available
          ? "From environment"
          : "Not connected";
    row.append(label, state);
    if (provider.gateway && provider.configured) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.removeGateway = "true";
      remove.textContent = "Remove";
      row.append(remove);
    } else if (provider.keyStored) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.removeKey = providerId;
      remove.textContent = "Remove";
      row.append(remove);
    }
    keyList.append(row);
  }

  if (config.decision) {
    const row = document.createElement("div");
    row.className = "managed-row";
    const label = document.createElement("span");
    label.textContent = "NVIDIA (Decision judge)";
    const state = document.createElement("span");
    state.className = "managed-state";
    state.textContent = config.decision.keyStored
      ? "Key saved"
      : config.decision.enabled
        ? "From environment"
        : "Not connected";
    row.append(label, state);
    if (config.decision.keyStored) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.removeKey = "nvidia";
      remove.textContent = "Remove";
      row.append(remove);
    }
    keyList.append(row);
  }

  modelList.replaceChildren();
  for (const [providerId, provider] of Object.entries(config.providers)) {
    for (const model of provider.models) {
      const row = document.createElement("div");
      row.className = "managed-row";
      const label = providerLabel(provider, provider.private
        ? `${provider.label} · ${model}${provider.disabled ? " · Disabled" : provider.locked ? " · Locked" : ""}`
        : provider.gateway
          ? `${provider.label} · ${model} · discovered`
          : provider.media
            ? `${provider.label} · ${model} · media generation — needs Meta key, not wired to chat${surchargeBadge(provider, model)}`
            : `${provider.label} · ${model}${provider.available ? "" : " · key needed"}${surchargeBadge(provider, model)}`);
      if (provider.private || provider.gateway) { row.append(label); modelList.append(row); continue; }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.removeModel = providerId;
      remove.dataset.model = model;
      remove.textContent = "Remove";
      row.append(label, remove);
      modelList.append(row);
    }
    if (provider.gateway && provider.models.length === 0) {
      const row = document.createElement("div");
      row.className = "managed-row";
      const label = providerLabel(provider, "Custom Gateway · add base URL + key above to discover models");
      row.append(label);
      modelList.append(row);
    }
  }
  const gateway = config.providers.gateway;
  const baseInput = document.querySelector("#gateway-base-url");
  const gatewayStatus = document.querySelector("#gateway-status");
  if (gateway && baseInput && document.activeElement !== baseInput) {
    baseInput.value = gateway.baseUrl || "";
  }
  if (gateway && gatewayStatus && !gatewayStatus.dataset.sticky) {
    gatewayStatus.textContent = gateway.configured
      ? `${gateway.models.length} model${gateway.models.length === 1 ? "" : "s"} discovered from your gateway.`
      : "No custom gateway connected yet.";
  }
}

const PROVIDER_ORDER = ["ferrum-apex", "ferrum-apex-mini", "openai", "anthropic", "meta", "meta-media", "meta-glimmer", "xai", "gemini", "deepseek", "gpt-oss", "openrouter", "ollama", "gateway"];

// Full catalog fallback for the static website / Android shell, where
// there is no local Spark server answering /api/config. Without this,
// the picker kept only the one placeholder <option> in index.html and
// looked like OpenAI was the only provider. This mirrors the server's
// DEFAULT_MODELS (guarded by test/model-picker.test.js): every family
// is listed, hosted models stay "key needed" and disabled until the
// real server config replaces this fallback, Apex stays locked, and
// listing a model never grants access — the user's key decides.
function fallbackProvider({ label, group, company, badge = company, color, description, models,
  available = false, local = false, isPrivate = false, locked = false, media = false,
  gateway = false, keySharedWith, creditSurcharge = 0 }) {
  return {
    label, group, company, description, models: [...models],
    badge: { label: badge, color },
    available, local, private: isPrivate, contained: isPrivate, locked,
    media, gateway, configured: false, baseUrl: "",
    ...(keySharedWith ? { keySharedWith } : {}),
    creditSurcharge, keyRequired: !local && !isPrivate, keyStored: false,
  };
}
const FALLBACK_CONFIG = {
  offline: true,
  earlyAccess: { unlocked: false, holder: "", provider: "ferrum-apex-mini" },
  usage: { tokens: 0, limit: 100000, estimatedTokens: 0, surchargeCredits: 0 },
  decision: null,
  providers: {
    "ferrum-apex": fallbackProvider({
      label: "Ferrum Apex 6.1 · Private", group: "Ferrum", company: "Ferrum", color: "#d4a017",
      description: "Ferrum's own contained model — private and locked until r12 scoring + Jakob's verdict. Weights never ship; no user key.",
      models: ["ferrum-apex-6.1-4b"], isPrivate: true, locked: true,
    }),
    "ferrum-apex-mini": fallbackProvider({
      label: "Ferrum Apex Mini 5.5 · Open Source", group: "Ferrum", company: "Ferrum", color: "#d4a017",
      description: "Apex Mini 5.5 — Ferrum's model, runs on Ferrum's server and speaks by itself. Nothing to install, no Ollama. Early access for select users: $20/month subscription, token usage counted and billed at the end of the year. Warning: it might not talk well yet.",
      models: ["ferrum-apex-mini-5.5"], private: true, available: true,
    }),
    openai: fallbackProvider({
      label: "OpenAI", group: "OpenAI GPT", company: "OpenAI", color: "#10a37f",
      description: "OpenAI's GPT family — frontier reasoning, coding and agents (Astra/Sol/Terra/Luna). Normal credit counting; your own paid OpenAI key needed — listing is not access.",
      models: ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-sol", "gpt-6.1-terra",
        "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-4o-mini"],
    }),
    anthropic: fallbackProvider({
      label: "Claude", group: "Claude", company: "Anthropic", color: "#d97757",
      description: "Anthropic's Claude family — long-form writing, analysis and coding (Fable/Opus/Sonnet/Haiku). Normal credit counting; your own paid Anthropic key needed.",
      models: ["claude-opus-5-6", "claude-sonnet-5-6", "claude-fable-5-2", "claude-haiku-5-5",
        "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-1", "claude-opus-5",
        "claude-sonnet-5", "claude-fable-5", "claude-opus-4-8", "claude-opus-4-7",
        "claude-sonnet-4-6", "claude-opus-4-6", "claude-opus-4-5", "claude-haiku-4-5-20251001"],
    }),
    meta: fallbackProvider({
      label: "Meta Muse", group: "Meta Muse", company: "Meta", color: "#0082fb",
      description: "Meta's Muse model family via API (Wonder/Spark/Ember) — agentic reasoning and coding. Not Muse the personal agent. +50,000 credits per run; your own Meta key needed.",
      models: ["muse-wonder-1.0", "muse-spark-1.3", "muse-spark-1.2", "muse-spark-1.1",
        "muse-ember-1.1", "muse-ember-1.0"],
      creditSurcharge: 50000,
    }),
    "meta-media": fallbackProvider({
      label: "Meta Muse Media", group: "Meta Muse Media", company: "Meta", color: "#7b61ff",
      description: "Meta Muse Image/Video generation models. +50,000 credits per run; needs your Meta key and is not wired to chat — no fake generation.",
      models: ["muse-image-2.0", "muse-image-1.0", "muse-video-2.0"],
      media: true, keySharedWith: "meta", creditSurcharge: 50000,
    }),
    "meta-glimmer": fallbackProvider({
      label: "Meta Muse Glimmer (local)", group: "Meta Muse Glimmer (local)", company: "Meta", color: "#00a2ff",
      description: "Meta Muse Glimmer 1.5 — 30B open-weights model (Apache 2.0) running locally via muse-inference on your own GPU. Normal credit counting, no surcharge and no key; listing is not downloaded — pull it first, needs a 24/32GB-class GPU.",
      models: ["meta-models/Muse-Glimmer-1.5-30B"], local: true, available: true,
    }),
    xai: fallbackProvider({
      label: "xAI Grok", group: "xAI Grok", company: "xAI", color: "#e7e9ea",
      description: "xAI's Grok family — fast reasoning with huge context windows. +20,000 credits per use; your own paid xAI key needed.",
      models: ["grok-4.7", "grok-4.6", "grok-4.5", "grok-4.3",
        "grok-4.20-0309-reasoning", "grok-4.20-0309-non-reasoning"],
      creditSurcharge: 20000,
    }),
    gemini: fallbackProvider({
      label: "Google Gemini", group: "Google Gemini", company: "Google", color: "#4796e3",
      description: "Google's Gemini family — Carbon/Neon/Helium/Hydrogen (Antigravity models) plus Flash/Pro. API key required in Spark Terminal — add your own Google key, your key pays. +5,000 credits per use.",
      models: ["gemini-4-carbon", "gemini-4-neon", "gemini-helium", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.1-pro-preview", "gemini-3.5-flash",
        "gemini-2.5-pro", "gemini-2.5-flash"],
      creditSurcharge: 5000,
    }),
    deepseek: fallbackProvider({
      label: "DeepSeek", group: "DeepSeek", company: "DeepSeek", color: "#4d6bfe",
      description: "DeepSeek's open-weight reasoning models (V4 Flash/Pro) — strong coding at low cost. Normal credit counting; your own paid DeepSeek key needed.",
      models: ["deepseek-flash", "deepseek-v4-pro"],
    }),
    "gpt-oss": fallbackProvider({
      label: "GPT-OSS", group: "GPT-OSS", company: "OpenAI (open weights)", badge: "OpenAI", color: "#74aa9c",
      description: "OpenAI's open-weight GPT-OSS models (120B/20B), hosted via your OpenRouter key or local under Ollama. +5,000 credits per use; key needed for the hosted route.",
      models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
      keySharedWith: "openrouter", creditSurcharge: 5000,
    }),
    openrouter: fallbackProvider({
      label: "OpenRouter", group: "OpenRouter", company: "OpenRouter", color: "#8b5cf6",
      description: "OpenRouter — one key routing to many hosted open models. Normal credit counting (GPT-OSS/Grok/Muse surcharges still apply by model); your own OpenRouter key needed.",
      models: ["openai/gpt-oss-20b:free", "anthropic/claude-opus-5.6", "anthropic/claude-sonnet-5.6", "anthropic/claude-fable-5.2", "anthropic/claude-haiku-5.5", "mistralai/mistral-5-flash"],
    }),
    ollama: fallbackProvider({
      label: "Ollama (local)", group: "Ollama local", company: "Ollama", color: "#c9d1d9",
      description: "Ollama — open models running locally on this computer. No key or cloud account; listing is not downloaded — pull the model first.",
      models: ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"], local: true, available: true,
    }),
    gateway: fallbackProvider({
      label: "Custom Gateway", group: "Custom Gateway", company: "Your gateway", color: "#38bdf8",
      description: "Your own OpenAI-compatible gateway — models are discovered from your key, so only models your account grants appear. Your gateway key decides access.",
      models: [], gateway: true,
    }),
  },
};

function renderFallbackConfig() {
  config = FALLBACK_CONFIG;
  rebuildModelSelect();
  renderUsage(config.usage);
  renderManager();
  renderApex();
  updateProvider();
}

// Picker categories are by model FAMILY (Jakob, 2026-12-24) so people
// can tell which model is where: Opus models under Claude Opus, GPT
// models in the OpenAI GPT area, Gemini with Gemini, and so on —
// including the OpenRouter-routed copies, which keep a "via
// OpenRouter" label so the key that pays stays clear. This is
// display grouping only: the option value still carries the real
// provider, so routing and key-gating are unchanged. Local models
// stay in their existing local categories and are never moved into
// a hosted family group.
const MODEL_CATEGORY_ORDER = [
  "Ferrum",
  "Claude Opus", "Claude Sonnet", "Claude Fable", "Claude Haiku",
  "OpenAI GPT", "GPT-OSS",
  "Google Gemini",
  "Meta Muse", "Meta Muse Media",
  "xAI Grok", "DeepSeek", "Mistral",
  "Meta Muse Glimmer (local)", "Ollama local",
  "Custom Gateway",
];
function modelCategory(providerId, provider, model) {
  // Local models stay in their local categories, whatever their name.
  if (provider.local) return provider.group || provider.label;
  if (providerId === "ferrum-apex") return "Ferrum";
  if (providerId === "gateway") return "Custom Gateway";
  const name = String(model).toLowerCase().split("/").pop();
  if (name.includes("opus")) return "Claude Opus";
  if (name.includes("sonnet")) return "Claude Sonnet";
  if (name.includes("fable")) return "Claude Fable";
  if (name.includes("haiku")) return "Claude Haiku";
  if (name.includes("gpt-oss")) return "GPT-OSS";
  if (/^gpt[-.]/.test(name) || name.startsWith("gpt4")) return "OpenAI GPT";
  if (name.includes("gemini")) return "Google Gemini";
  if (name.startsWith("muse-image") || name.startsWith("muse-video")) return "Meta Muse Media";
  if (name.startsWith("muse-")) return "Meta Muse";
  if (name.startsWith("grok")) return "xAI Grok";
  if (name.includes("deepseek")) return "DeepSeek";
  if (name.includes("mistral")) return "Mistral";
  // Anything unrecognized (e.g. a model the user added by hand)
  // stays under its provider's group — nothing disappears.
  return provider.group || provider.label;
}

function rebuildModelSelect() {
  const previous = modelSelect.dataset.userSelected ? modelSelect.value : "";
  modelSelect.replaceChildren();
  let firstAvailable;
  const categories = new Map();
  const categoryGroup = (label) => {
    if (!categories.has(label)) {
      const group = document.createElement("optgroup");
      group.label = label;
      categories.set(label, group);
    }
    return categories.get(label);
  };
  for (const providerId of PROVIDER_ORDER) {
    const provider = config.providers[providerId];
    if (!provider) continue;
    if (provider.models.length === 0) {
      const group = categoryGroup(modelCategory(providerId, provider, ""));
      const option = document.createElement("option");
      option.value = `${providerId}::`;
      option.textContent = provider.gateway
        ? "Custom Gateway · add base URL + key in Settings"
        : `${provider.label} · no models`;
      option.disabled = true;
      group.append(option);
    }
    for (const model of provider.models) {
      const option = document.createElement("option");
      option.value = `${providerId}::${model}`;
      // Family grouping mixes routes, so name the route when the
      // model runs through OpenRouter instead of its home provider.
      const route = providerId === "openrouter" || providerId === "gpt-oss"
        ? " · via OpenRouter" : "";
      const miniLocked = isApexMini(providerId) && earlyAccessLocked();
      const displayModel = isApexMini(providerId) ? "Apex Mini 5.5" : model;
      option.textContent = miniLocked
        ? `🔒 ${displayModel} · early access`
        : isApexMini(providerId)
        ? `${displayModel} · early access unlocked`
        : provider.private && provider.disabled
        ? `${model} · Disabled by owner`
        : provider.private && provider.locked
          ? `${model} · Private · Locked`
          : provider.private
            ? `${model} · Private`
            : provider.media
              ? `${model} · media generation — needs Meta key, not wired to chat${surchargeBadge(provider, model)}`
              : !provider.available && !provider.local
                ? `${model}${route} · key needed${surchargeBadge(provider, model)}`
                : `${model}${route}${surchargeBadge(provider, model)}`;
      // Locked Apex Mini stays selectable so choosing it opens the
      // unlock modal; the server still blocks chat until unlocked.
      option.disabled = !provider.available && !miniLocked;
      if (miniLocked) option.dataset.earlyAccessLocked = "true";
      if (provider.description) option.title = `${provider.company || provider.label} — ${provider.description}`;
      categoryGroup(modelCategory(providerId, provider, model)).append(option);
      // Apex is private and never the default selection; Apex Mini
      // is early access and never auto-selected either.
      if (provider.available && !provider.private && !isApexMini(providerId) && !firstAvailable) firstAvailable = option.value;
    }
  }
  for (const label of MODEL_CATEGORY_ORDER) {
    if (categories.has(label)) modelSelect.append(categories.get(label));
  }
  // Any category outside the known order (hand-added models) follows.
  for (const [label, group] of categories) {
    if (!MODEL_CATEGORY_ORDER.includes(label)) modelSelect.append(group);
  }
  const stillAvailable = [...modelSelect.options].some(
    (option) => option.value === previous && !option.disabled,
  );
  modelSelect.value = stillAvailable ? previous : firstAvailable || "";
}

function addMessage(role, content, { error = false, typing = false } = {}) {
  const message = document.createElement("article");
  message.className = `message ${role}${error ? " error" : ""}`;
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "YOU" : "✳";
  const body = document.createElement("div");
  body.className = "message-body";
  const name = document.createElement("div");
  name.className = "message-name";
  name.textContent = role === "user" ? "You" : role === "assistant" ? "Spark" : "Spark";
  const text = document.createElement("div");
  text.className = "message-content";
  if (typing) {
    text.innerHTML = '<span class="typing-dots" aria-label="Thinking"><i></i><i></i><i></i></span>';
  } else {
    text.textContent = content;
  }
  body.append(name, text);
  message.append(avatar, body);
  messagesElement.append(message);
  return { message, text };
}

function showConversation() {
  welcome.hidden = true;
  document.querySelector(".conversation").style.justifyContent = "flex-start";
}

function scrollToBottom() {
  document.querySelector(".conversation").scrollTop = document.querySelector(".conversation").scrollHeight;
}

async function runApexCommand(command) {
  // Owner commands are intercepted locally and never sent to any model
  // or to the decision judge.
  showConversation();
  addMessage("user", `/apex ${command}`);
  promptInput.value = "";
  resizePrompt();
  if (command === "enable" && !window.confirm(
    "Re-enable the Apex door? This does NOT make Apex live — it stays locked until a contained endpoint is configured and r12 scoring + Jakob's verdict gates pass.",
  )) {
    addMessage("assistant", "Enable cancelled — Apex stays disabled by owner.");
    return;
  }
  try {
    const response = await fetch("/api/apex/command", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Command failed.");
    if (config?.providers) config.providers["ferrum-apex"] = result.apex;
    renderApex();
    rebuildModelSelect();
    updateProvider();
    const apex = result.apex;
    addMessage("assistant", result.message || apex.status);
  } catch (error) {
    addMessage("assistant", error.message || "Could not run that owner command.", { error: true });
  } finally {
    promptInput.focus();
    scrollToBottom();
  }
}

async function sendPrompt(value) {
  const text = value.trim();
  if (!text || busy) return;
  const apexCommand = text.match(/^\/apex\s+(status|disable|enable)$/i);
  if (apexCommand) { await runApexCommand(apexCommand[1].toLowerCase()); return; }
  if (/^\/apex\b/i.test(text)) {
    showConversation();
    addMessage("user", text);
    addMessage("assistant", "Owner commands: /apex status · /apex disable (instant kill switch) · /apex enable (re-opens the door only, still locked until scoring + verdict).");
    promptInput.value = ""; resizePrompt(); promptInput.focus();
    return;
  }
  const activeHistory = workspaceMode === "games" ? gameHistory : history;
  if (activeHistory.length === 0) {
    document.querySelector("#session-title").textContent = text.length > 28 ? `${text.slice(0, 27)}…` : text;
  }
  showConversation();
  addMessage("user", text);
  activeHistory.push({ role: "user", content: text });
  promptInput.value = "";
  resizePrompt();
  busy = true;
  sendButton.disabled = true;
  const responseMessage = addMessage("assistant", "", { typing: true });
  scrollToBottom();

  try {
    const decisionResponse = await fetch("/api/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const decisionResult = await decisionResponse.json().catch(() => ({}));
    if (!decisionResponse.ok) {
      const proceed = window.confirm(
        `The decision judge could not answer (${decisionResult.error || "unknown error"}). ` +
        "Spark escalates instead of guessing. Send this prompt anyway?",
      );
      if (!proceed) {
        responseMessage.message.remove();
        addMessage("assistant", "Held for your decision — prompt not sent.", { error: true });
        return;
      }
    } else {
      renderDecision(decisionResult.decision);
      const decision = decisionResult.decision;
      if (decision.policy === "refuse") {
        responseMessage.message.remove();
        addMessage("assistant", "Refused by Spark rules — this request was not sent to a model.", { error: true });
        return;
      }
      if (decision.policy === "approval" || decision.escalated) {
        const proceed = window.confirm(
          `Decision judge: route ${decision.route || "escalate"}, policy ${decision.policy}. ` +
          `${decision.reason || ""} Approve sending this prompt?`,
        );
        if (!proceed) {
          responseMessage.message.remove();
          addMessage("assistant", "Held for your approval — prompt not sent.", { error: true });
          return;
        }
      }
    }
    const selection = selectedModel();
    const messages = workspaceMode === "games"
      ? [{ role: "system", content: GAME_SYSTEM_PROMPT }, ...gameHistory]
      : history;
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: selection.providerId, model: selection.model, messages }),
    });
    const result = await response.json();
    if (!response.ok) {
      responseMessage.message.remove();
      addMessage("assistant", result.error || "Something went wrong.", { error: true });
      if (result.usage) renderUsage(result.usage);
      if (response.status === 403 && result.earlyAccess) {
        if (config) config.earlyAccess = result.earlyAccess;
        rebuildModelSelect();
        updateProvider();
        openEarlyAccessDialog(result.error || "Apex Mini 5.5 is early access. Enter your early-access key to unlock it.");
      }
      if (response.status === 503 && selection.providerId !== "ferrum-apex") helpDialog.showModal();
      return;
    }
    responseMessage.text.textContent = result.text;
    activeHistory.push({ role: "assistant", content: result.text });
    renderUsage(result.usage);
    responseMessage.message.querySelector(".message-name").textContent =
      `${result.model} · ${result.tokens.toLocaleString()} Spark tokens${result.creditSurcharge ? ` (incl. +${result.creditSurcharge.toLocaleString()} credits surcharge)` : ""}${result.tokensEstimated ? " (estimated)" : ""}`;
    if (workspaceMode === "games") showGeneratedGame(result.text);
  } catch {
    responseMessage.message.remove();
    addMessage("assistant", "Could not reach the local server. Check that Spark Terminal is running.", { error: true });
  } finally {
    busy = false;
    sendButton.disabled = false;
    promptInput.focus();
    scrollToBottom();
  }
}

function resizePrompt() {
  promptInput.style.height = "auto";
  promptInput.style.height = `${Math.min(promptInput.scrollHeight, 155)}px`;
}

function renderApex() {
  const apex = config?.providers?.["ferrum-apex"];
  const badge = document.querySelector("#apex-badge");
  const status = document.querySelector("#apex-status");
  const note = document.querySelector("#apex-settings-note");
  if (!apex || !badge || !status) return;
  badge.textContent = apex.globalDisabled
    ? "GLOBAL DISABLED BY OWNER"
    : apex.global?.failClosed
      ? "GLOBAL CHECK FAILED · FAIL CLOSED"
      : apex.disabled
        ? "DISABLED BY OWNER"
        : apex.locked ? "PRIVATE · LOCKED" : "PRIVATE · CONTAINED";
  status.textContent = apex.globalDisabled
    ? "GLOBAL DISABLED BY OWNER — Apex is off for everyone until Jakob runs /apex enable."
    : apex.global?.failClosed
      ? "Global kill-switch check failed — failing closed for Apex only. Other models unaffected."
      : apex.disabled
        ? "Disabled by owner — kill switch on. /apex enable re-opens the door only; Apex stays locked until scoring + verdict."
        : apex.locked
          ? "Contained on Ferrum Cloud — unlocks after r12 scoring + Jakob's verdict. Weights never ship. Owner: /apex disable"
          : "Private · contained endpoint configured server-side. Weights never ship. Owner: /apex disable";
  if (note) note.textContent = apex.locked
    ? "Ferrum Apex 6.1 · Private is Ferrum's own contained model — locked until r12 scoring + Jakob's verdict. It takes no user key and its weights never ship."
    : "Ferrum Apex 6.1 · Private is Ferrum's own contained model, reached only through a server-side contained endpoint. It takes no user key and its weights never ship.";
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("Could not load configuration.");
    config = await response.json();
    rebuildModelSelect();
    renderUsage(config.usage);
    renderManager();
    renderApex();
    renderDecision(config.decision);
    updateProvider();
  } catch {
    // Static website / Android shell: no /api/config to answer.
    // Keep the full fallback catalog in the picker (all providers,
    // key-gated) instead of collapsing to a single OpenAI option.
    renderFallbackConfig();
    setupNotice.hidden = false;
  }
}

function loadBranding() {
  const title = localStorage.getItem("spark-workspace-name") || "sparkterminal";
  const logo = localStorage.getItem("spark-workspace-logo");
  brandTitle.textContent = title;
  workspaceNameInput.value = title === "sparkterminal" ? "Spark Terminal" : title;
  brandMark.replaceChildren();
  if (logo) {
    const image = document.createElement("img");
    image.src = logo;
    image.alt = "";
    brandMark.append(image);
  } else {
    brandMark.textContent = "✳";
  }
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = promptInput.value;
  const planned = typeof sparkMode !== "undefined" && sparkMode === "plan" && raw.trim() && !raw.trim().startsWith("/")
    ? `Plan first, then do it step by step:\n\n${raw}`
    : raw;
  sendPrompt(planned);
});

promptInput.addEventListener("input", resizePrompt);
promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

modelSelect.addEventListener("change", () => {
  modelSelect.dataset.userSelected = "true";
  updateProvider();
  if (isApexMini(selectedModel().providerId) && earlyAccessLocked()) {
    openEarlyAccessDialog();
  }
});
document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => sendPrompt(button.dataset.prompt));
});

document.querySelector("#new-chat").addEventListener("click", () => {
  history = [];
  gameHistory = [];
  messagesElement.replaceChildren();
  gameCode.value = "";
  gamePreview.srcdoc = "<body style='background:#0d1117;color:#9aa8b5;font:14px sans-serif;display:grid;place-items:center;height:90vh'><p>Your game will appear here</p></body>";
  setWorkspaceMode("chat");
  document.querySelector("#session-title").textContent = "New Conversation";
  welcome.hidden = false;
  document.querySelector(".conversation").style.justifyContent = "center";
  promptInput.value = "";
  resizePrompt();
  promptInput.focus();
});

document.querySelector("#save-limit").addEventListener("click", async () => {
  settingsStatus.textContent = "";
  try {
    const response = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyLimit: Number(dailyLimit.value) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not save limit.");
    renderUsage(result.usage);
    settingsStatus.textContent = "Limit updated.";
  } catch (error) {
    settingsStatus.textContent = error.message || "Could not save limit.";
  }
});

document.querySelector("#help-button").addEventListener("click", () => helpDialog.showModal());
document.querySelector("#notice-help").addEventListener("click", () => helpDialog.showModal());
document.querySelector("#open-settings").addEventListener("click", () => helpDialog.showModal());
document.querySelector("#settings-nav").addEventListener("click", () => helpDialog.showModal());
document.querySelector("#sessions-nav").addEventListener("click", () => setWorkspaceMode("chat"));
document.querySelector("#mcp-nav").addEventListener("click", () => {
  setWorkspaceMode("games");
  promptInput.value = "Use the MCP game tools workflow: help me plan a game project in the local games folder.";
  resizePrompt();
  promptInput.focus();
});
document.querySelector("#games-nav").addEventListener("click", () => setWorkspaceMode("games"));
document.querySelector("#run-game").addEventListener("click", previewGame);
document.querySelector("#fix-game").addEventListener("click", () => {
  const source = gameCode.value.trim();
  if (!source) {
    gameStatus.textContent = "Paste or generate a game first, then Spark can review and fix it.";
    return;
  }
  promptInput.value = `Review this game, fix any bugs, and return a complete corrected standalone HTML file:\n\n${source}`;
  resizePrompt();
  chatForm.requestSubmit();
});
earlyAccessForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const key = earlyAccessKeyInput.value.trim();
  if (!key) {
    earlyAccessStatus.textContent = "Enter your early-access key first.";
    earlyAccessStatus.classList.add("error");
    earlyAccessKeyInput.focus();
    return;
  }
  const submit = earlyAccessForm.querySelector("button[type=submit]");
  submit.disabled = true;
  earlyAccessStatus.classList.remove("error");
  earlyAccessStatus.textContent = "Checking your key…";
  try {
    const unlock = await fetch("/api/early-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const unlockResult = await unlock.json().catch(() => ({}));
    if (!unlock.ok) {
      if (config && unlockResult.earlyAccess) config.earlyAccess = unlockResult.earlyAccess;
      earlyAccessStatus.textContent = unlockResult.error || "That key did not work.";
      earlyAccessStatus.classList.add("error");
      earlyAccessKeyInput.select();
      return;
    }
    if (config) {
      config.earlyAccess = unlockResult.earlyAccess;
      if (unlockResult.providers) config.providers = unlockResult.providers;
    }
    earlyAccessKeyInput.value = "";
    earlyAccessDialog.close();
    rebuildModelSelect();
    renderManager();
    updateProvider();
    showConversation();
    addMessage("assistant", `Early access unlocked for ${unlockResult.earlyAccess.holder}. Apex Mini 5.5 is ready — send your message again.`);
    scrollToBottom();
    promptInput.focus();
  } catch {
    earlyAccessStatus.textContent = "Could not reach the local server. Check that Spark Terminal is running, then try again.";
    earlyAccessStatus.classList.add("error");
  } finally {
    submit.disabled = false;
  }
});
document.querySelector("#close-early-access")?.addEventListener("click", () => earlyAccessDialog.close());
document.querySelector("#cancel-early-access")?.addEventListener("click", () => earlyAccessDialog.close());

document.querySelector("#close-help").addEventListener("click", () => helpDialog.close());
document.querySelector("#done-help").addEventListener("click", () => helpDialog.close());
helpDialog.addEventListener("close", () => {
  if (config) renderManager();
});

document.querySelector("#brand-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = workspaceNameInput.value.trim();
  if (!name) {
    managerStatus.textContent = "Workspace name cannot be empty.";
    return;
  }
  const file = brandLogoInput.files[0];
  if (file && (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size < 1 || file.size > 1_000_000)) {
    managerStatus.textContent = "Choose a PNG, JPEG or WebP logo smaller than 1 MB.";
    return;
  }
  localStorage.setItem("spark-workspace-name", name);
  if (!file) {
    loadBranding();
    managerStatus.textContent = "Workspace name saved.";
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    localStorage.setItem("spark-workspace-logo", reader.result);
    loadBranding();
    managerStatus.textContent = "Workspace branding saved on this device.";
    brandLogoInput.value = "";
  });
  reader.addEventListener("error", () => {
    managerStatus.textContent = "Could not read that logo file.";
  });
  reader.readAsDataURL(file);
});

document.querySelector("#clear-logo").addEventListener("click", () => {
  localStorage.removeItem("spark-workspace-logo");
  brandLogoInput.value = "";
  loadBranding();
  managerStatus.textContent = "Custom logo removed.";
});

document.querySelector("#key-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  managerStatus.textContent = "";
  const keyInput = document.querySelector("#api-key");
  try {
    const response = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: document.querySelector("#key-provider").value,
        apiKey: keyInput.value,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not save API key.");
    keyInput.value = "";
    managerStatus.textContent = "API key saved on this device.";
    await loadConfig();
  } catch (error) {
    managerStatus.textContent = error.message || "Could not save API key.";
  }
});

keyList.addEventListener("click", async (event) => {
  if (event.target.closest("[data-remove-gateway]")) {
    await removeGateway();
    return;
  }
  const button = event.target.closest("[data-remove-key]");
  if (!button) return;
  managerStatus.textContent = "";
  try {
    const response = await fetch(`/api/keys/${button.dataset.removeKey}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not remove API key.");
    await loadConfig();
    managerStatus.textContent = "Saved API key removed.";
  } catch (error) {
    managerStatus.textContent = error.message || "Could not remove API key.";
  }
});


async function gatewayRequest(path, options, successMessage) {
  const status = document.querySelector("#gateway-status");
  status.dataset.sticky = "true";
  status.textContent = "Contacting your gateway…";
  try {
    const response = await fetch(path, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Gateway request failed.");
    await loadConfig();
    status.dataset.sticky = "true";
    status.textContent = typeof successMessage === "function" ? successMessage(result) : successMessage;
    return result;
  } catch (error) {
    status.dataset.sticky = "true";
    status.textContent = error.message || "Gateway request failed.";
    return null;
  }
}

async function removeGateway() {
  const result = await gatewayRequest("/api/gateway", { method: "DELETE" }, "Custom gateway removed. Its key and discovered models are gone from this device.");
  if (result) document.querySelector("#gateway-api-key").value = "";
}

document.querySelector("#gateway-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const keyInput = document.querySelector("#gateway-api-key");
  const result = await gatewayRequest("/api/gateway", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      baseUrl: document.querySelector("#gateway-base-url").value.trim(),
      apiKey: keyInput.value,
    }),
  }, (data) => `Gateway saved — ${data.discovered} model${data.discovered === 1 ? "" : "s"} discovered and added to the picker.`);
  if (result) keyInput.value = "";
});

document.querySelector("#gateway-refresh").addEventListener("click", async () => {
  await gatewayRequest("/api/gateway/refresh", { method: "POST" },
    (data) => `Refreshed — ${data.discovered} model${data.discovered === 1 ? "" : "s"} now in the picker.`);
});

document.querySelector("#gateway-remove").addEventListener("click", removeGateway);

document.querySelector("#model-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  managerStatus.textContent = "";
  const modelInput = document.querySelector("#new-model");
  try {
    const response = await fetch("/api/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: document.querySelector("#model-provider").value,
        model: modelInput.value.trim(),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not add model.");
    modelInput.value = "";
    await loadConfig();
    managerStatus.textContent = "Model added.";
  } catch (error) {
    managerStatus.textContent = error.message || "Could not add model.";
  }
});

modelList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-model]");
  if (!button) return;
  managerStatus.textContent = "";
  try {
    const model = encodeURIComponent(button.dataset.model);
    const response = await fetch(`/api/models/${button.dataset.removeModel}/${model}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not remove model.");
    await loadConfig();
    managerStatus.textContent = "Model removed.";
  } catch (error) {
    managerStatus.textContent = error.message || "Could not remove model.";
  }
});
document.querySelector("#new-chat").addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#new-chat").click();
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#new-chat").click();
  }
});

// Show every provider/model immediately; the live server config
// (keys, custom models, gateway discovery) replaces this on load.
renderFallbackConfig();
loadConfig();
loadBranding();

/* Dual-surface shell (clean-room Antigravity pattern): Agent Manager ⇄ Editor,
   activity bar, Plan/Fast mode, execution dock, task search. */
let sparkSurface = "manager";
let sparkMode = "plan";
function setSurface(next) {
  sparkSurface = next === "editor" ? "editor" : "manager";
  const editor = document.querySelector("#editor-surface");
  const conversation = document.querySelector("#conversation");
  if (editor) editor.hidden = sparkSurface !== "editor";
  if (conversation && workspaceMode !== "games") conversation.hidden = sparkSurface === "editor";
  for (const [id, on] of [["#surface-manager", sparkSurface === "manager"], ["#surface-editor", sparkSurface === "editor"]]) {
    const btn = document.querySelector(id);
    if (btn) { btn.classList.toggle("active", on); btn.setAttribute("aria-selected", String(on)); }
  }
  document.querySelectorAll(".activity-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === sparkSurface));
}
document.querySelector("#surface-manager")?.addEventListener("click", () => setSurface("manager"));
document.querySelector("#surface-editor")?.addEventListener("click", () => setSurface("editor"));
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "m") {
    event.preventDefault();
    setSurface(sparkSurface === "editor" ? "manager" : "editor");
  }
});
document.querySelectorAll(".activity-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const view = btn.dataset.view;
    if (view === "editor" || view === "manager") setSurface(view);
    else if (view === "games") { setSurface("manager"); document.querySelector("#games-nav")?.click(); }
    else if (view === "settings") helpDialog.showModal();
    else if (view === "search") document.querySelector("#task-search")?.focus();
  });
});
document.querySelector("#playground-nav")?.addEventListener("click", () => {
  setSurface("manager");
  document.querySelector("#new-chat")?.click();
  promptInput.placeholder = "Playground — try an idea safely…";
  promptInput.focus();
});
function setMode(next) {
  sparkMode = next === "fast" ? "fast" : "plan";
  for (const [id, on] of [["#mode-plan", sparkMode === "plan"], ["#mode-fast", sparkMode === "fast"]]) {
    const btn = document.querySelector(id);
    if (btn) { btn.classList.toggle("active", on); btn.setAttribute("aria-pressed", String(on)); }
  }
}
document.querySelector("#mode-plan")?.addEventListener("click", () => setMode("plan"));
document.querySelector("#mode-fast")?.addEventListener("click", () => setMode("fast"));
const dockLines = {
  terminal: "Local server ready · keys stay on this device · Apex private/locked",
  output: "Agent output and run logs collect here as tasks run.",
  problems: "No problems reported. Blocked tasks surface in the Inbox for your input.",
};
document.querySelectorAll(".dock-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".dock-tab").forEach((t) => t.classList.toggle("active", t === tab));
    const body = document.querySelector("#dock-body");
    if (body) body.textContent = dockLines[tab.dataset.dock] || dockLines.terminal;
  });
});
for (const [id, label] of [["#diff-approve", "Approved — nothing was waiting"], ["#diff-sendback", "Sent back — nothing was waiting"]]) {
  document.querySelector(id)?.addEventListener("click", () => {
    const status = document.querySelector("#diff-status");
    if (status) status.textContent = label;
  });
}
document.querySelector("#task-search")?.addEventListener("input", (event) => {
  const q = event.target.value.trim().toLowerCase();
  document.querySelectorAll(".recent-row").forEach((row) => {
    row.style.display = !q || row.textContent.toLowerCase().includes(q) ? "" : "none";
  });
});
if (location.hash === "#editor") setSurface("editor");
