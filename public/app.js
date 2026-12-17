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

function renderUsage(usage) {
  const format = (value) => new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
  usageCount.textContent = `${format(usage.tokens)} / ${format(usage.limit)}`;
  usageBar.style.width = `${Math.min(100, (usage.tokens / usage.limit) * 100)}%`;
  document.querySelector("#inspector-token-used").textContent = format(usage.tokens);
  document.querySelector("#inspector-token-limit").textContent = format(usage.limit);
  document.querySelector("#inspector-usage-bar").style.width = `${Math.min(100, (usage.tokens / usage.limit) * 100)}%`;
  dailyLimit.value = usage.limit;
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
  if (decision.enabled === false && !decision.policy) {
    status.textContent = "Judge disabled — add your NVIDIA key in Settings. Hard rules still protect you.";
    return;
  }
  if (decision.model) {
    status.textContent = decision.enabled
      ? `Enabled · ${decision.model} recommends, you decide.`
      : "Judge disabled — add your NVIDIA key in Settings. Hard rules still protect you.";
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
  modelGlyph.textContent = providerId === "anthropic" ? "✦" : "✳";
  document.querySelector("#inspector-provider").textContent = provider.label;
  document.querySelector("#inspector-model").textContent = model;
  document.querySelector("#inspector-model-glyph").textContent = providerId === "anthropic" ? "✦" : "✳";
  providerStatus.textContent = provider.local ? "Local" : provider.available ? provider.label : "Key needed";
  providerStatus.classList.toggle("offline", !provider.available);
  const anyHostedProvider = Object.entries(config.providers)
    .some(([id, item]) => id !== "ollama" && item.available);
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
  document.querySelector("#sessions-nav").classList.toggle("active", !inGames);
  document.querySelector("#games-nav").classList.toggle("active", inGames);
  document.querySelector("#session-title").textContent = inGames ? "Game Studio" : "New session";
  promptInput.placeholder = inGames ? "Describe a game to create or fix..." : "Ask anything...";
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
    const label = document.createElement("span");
    label.textContent = provider.label;
    const state = document.createElement("span");
    state.className = "managed-state";
    state.textContent = provider.local
      ? "Local model · no key required"
      : provider.keyStored
        ? "Key saved"
        : provider.available
          ? "From environment"
          : "Not connected";
    row.append(label, state);
    if (provider.keyStored) {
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
      const label = document.createElement("span");
      label.textContent = `${provider.label} · ${model}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.removeModel = providerId;
      remove.dataset.model = model;
      remove.textContent = "Remove";
      row.append(label, remove);
      modelList.append(row);
    }
  }
}

function rebuildModelSelect() {
  const previous = modelSelect.value;
  modelSelect.replaceChildren();
  let firstAvailable;
  for (const [providerId, provider] of Object.entries(config.providers)) {
    for (const model of provider.models) {
      const option = document.createElement("option");
      option.value = `${providerId}::${model}`;
      option.textContent = `${provider.label} · ${model}`;
      option.disabled = !provider.available;
      modelSelect.append(option);
      if (provider.available && !firstAvailable) firstAvailable = option.value;
    }
  }
  const stillAvailable = [...modelSelect.options].some(
    (option) => option.value === previous && !option.disabled,
  );
  modelSelect.value = stillAvailable ? previous : firstAvailable || modelSelect.options[0]?.value || "";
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

async function sendPrompt(value) {
  const text = value.trim();
  if (!text || busy) return;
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
      if (response.status === 503) helpDialog.showModal();
      return;
    }
    responseMessage.text.textContent = result.text;
    activeHistory.push({ role: "assistant", content: result.text });
    renderUsage(result.usage);
    responseMessage.message.querySelector(".message-name").textContent = result.model;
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

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("Could not load configuration.");
    config = await response.json();
    rebuildModelSelect();
    renderUsage(config.usage);
    renderManager();
    renderDecision(config.decision);
    updateProvider();
  } catch {
    providerStatus.textContent = "Offline";
    providerStatus.classList.add("offline");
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
  sendPrompt(promptInput.value);
});

promptInput.addEventListener("input", resizePrompt);
promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

modelSelect.addEventListener("change", updateProvider);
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
  document.querySelector("#session-title").textContent = "New session";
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
document.querySelector("#rail-settings").addEventListener("click", () => helpDialog.showModal());
document.querySelector("#sessions-nav").addEventListener("click", () => setWorkspaceMode("chat"));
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

loadConfig();
loadBranding();
