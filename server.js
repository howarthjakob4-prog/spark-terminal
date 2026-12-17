const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { DECISION_MODEL, askDecision, disabledDecision } = require("./decision");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const PROVIDERS = {
  openai: {
    label: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions",
  },
  anthropic: {
    label: "Claude",
    endpoint: "https://api.anthropic.com/v1/messages",
  },
  openrouter: {
    label: "OpenRouter",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
  },
  ollama: {
    label: "Ollama (local)",
    local: true,
  },
};
const DEFAULT_MODELS = {
  openai: ["gpt-4o-mini"],
  anthropic: ["claude-3-5-haiku-latest"],
  openrouter: ["openai/gpt-oss-20b:free"],
  ollama: ["qwen2.5-coder:7b"],
};
const API_KEY_ENV = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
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

async function callProvider(provider, model, messages, apiKey, maxOutputTokens, fetchImpl, env = process.env) {
  const definition = PROVIDERS[provider];
  const headers = { "Content-Type": "application/json" };
  let payload;
  let endpoint = definition.endpoint;

  if (provider === "ollama") {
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
    if (provider === "openrouter") {
      headers["HTTP-Referer"] = "http://localhost";
      headers["X-Title"] = "Spark Terminal";
    }
    payload = provider === "openai"
      ? { model, messages, temperature: 0.7, max_completion_tokens: maxOutputTokens }
      : { model, messages, temperature: 0.7, max_tokens: maxOutputTokens };
  }

  const upstream = await fetchImpl(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const message = data.error?.message || data.message || "The provider could not complete this request.";
    throw Object.assign(new Error(message), { status: upstream.status });
  }

  const text = extractText(provider, data);
  if (!text) {
    throw Object.assign(new Error("The provider returned an empty response."), { status: 502 });
  }
  const usage = provider === "ollama"
    ? Number(data.prompt_eval_count) + Number(data.eval_count)
    : provider === "anthropic"
      ? Number(data.usage?.input_tokens) + Number(data.usage?.output_tokens)
      : data.usage?.total_tokens;
  if (!Number.isSafeInteger(usage) || usage < 0) {
    throw Object.assign(new Error("The provider did not return token usage, so Spark cannot update your token balance safely."), { status: 502 });
  }
  return { text, tokens: usage };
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
  let tokensReserved = 0;
  const configDirectory = path.dirname(configPath);
  let storedConfig = {
    apiKeys: {},
    models: structuredClone(DEFAULT_MODELS),
    dailyLimit,
    usage: { day: usageDay, requests: 0, tokens: 0 },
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
        requestCount = Number.isSafeInteger(savedUsage.requests) && savedUsage.requests >= 0 ? savedUsage.requests : 0;
      }
      storedConfig = {
        apiKeys: loaded.apiKeys && typeof loaded.apiKeys === "object" ? loaded.apiKeys : {},
        models: Object.fromEntries(
          Object.keys(PROVIDERS).map((provider) => [
            provider,
            Array.isArray(loaded.models?.[provider])
              ? [...new Set(loaded.models[provider].filter((model) => typeof model === "string"))]
              : [...DEFAULT_MODELS[provider]],
          ]),
        ),
        dailyLimit,
        usage: { day: usageDay, requests: requestCount, tokens: tokensUsed },
      };
    }
  } catch (error) {
    throw new Error(`Could not read Spark settings at ${configPath}: ${error.message}`);
  }

  function saveConfig() {
    storedConfig.dailyLimit = dailyLimit;
    storedConfig.usage = { day: usageDay, requests: requestCount, tokens: tokensUsed };
    fs.mkdirSync(configDirectory, { recursive: true, mode: 0o700 });
    const temporaryPath = `${configPath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(storedConfig, null, 2), { mode: 0o600 });
    fs.chmodSync(temporaryPath, 0o600);
    fs.renameSync(temporaryPath, configPath);
    fs.chmodSync(configPath, 0o600);
  }

  function providerKey(provider) {
    const environmentKey = API_KEY_ENV[provider];
    return environmentKey ? storedConfig.apiKeys[provider] || env[environmentKey] || "" : "";
  }

  function getUsage() {
    const today = getDayKey(now());
    if (today !== usageDay) {
      usageDay = today;
      requestCount = 0;
      tokensUsed = 0;
      tokensReserved = 0;
    }
    return { day: usageDay, requests: requestCount, tokens: tokensUsed, limit: dailyLimit };
  }

  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method === "GET" && url.pathname === "/api/config") {
      const providers = Object.fromEntries(
        Object.entries(PROVIDERS).map(([id, definition]) => [
          id,
          {
            label: definition.label,
            models: storedConfig.models[id],
            available: Boolean(definition.local || providerKey(id)),
            local: Boolean(definition.local),
            keyRequired: !definition.local,
            keyStored: Boolean(storedConfig.apiKeys[id]),
          },
        ]),
      );
      sendJson(response, 200, { providers, usage: getUsage(), decision: decisionStatus() });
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
        if ((provider !== "nvidia" && (!Object.hasOwn(PROVIDERS, provider) || PROVIDERS[provider].local)) || typeof apiKey !== "string" || apiKey.trim().length < 8 || apiKey.length > 500) {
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
      if (provider !== "nvidia" && !Object.hasOwn(PROVIDERS, provider)) {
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

    if (request.method === "POST" && url.pathname === "/api/models") {
      try {
        const body = await readJson(request);
        const { provider, model } = body;
        if (
          !Object.hasOwn(PROVIDERS, provider) ||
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
        if (!Object.hasOwn(PROVIDERS, provider) || !storedConfig.models[provider].includes(model)) {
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
        const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 502;
        sendJson(response, status, {
          error: status === 502 && error.name === "TimeoutError"
            ? "The decision model took too long to respond. Spark escalates instead of guessing."
            : error.message || "The decision request failed.",
        });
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

        const apiKey = PROVIDERS[provider].local ? "" : providerKey(provider);
        if (!PROVIDERS[provider].local && !apiKey) {
          sendJson(response, 503, { error: `Add your ${PROVIDERS[provider].label} API key in settings first.` });
          return;
        }
        const usage = getUsage();
        const estimatedInputTokens = messages.reduce(
          (total, message) => total + Buffer.byteLength(message.content, "utf8"),
          0,
        ) + messages.length * 8;
        const remainingTokens = dailyLimit - tokensUsed - tokensReserved;
        const maxOutputTokens = remainingTokens - estimatedInputTokens;
        if (maxOutputTokens < 1) {
          sendJson(response, 429, { error: "Not enough Spark tokens remain for this prompt. Increase your daily limit or try again tomorrow.", usage });
          return;
        }

        requestCount += 1;
        reservation = remainingTokens;
        reservationDay = usage.day;
        tokensReserved += reservation;
        const result = await callProvider(provider, model, messages, apiKey, maxOutputTokens, fetchImpl, env);
        const currentUsage = getUsage();
        if (reservationDay === currentUsage.day) {
          tokensReserved -= reservation;
          tokensUsed += result.tokens;
          saveConfig();
        }
        reservation = 0;
        sendJson(response, 200, { text: result.text, model, tokens: result.tokens, usage: getUsage() });
      } catch (error) {
        if (reservation && reservationDay === getDayKey(now())) tokensReserved -= reservation;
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
      Object.entries(PROVIDERS).map(([id, definition]) => [
        id,
        {
          label: definition.label,
          models: storedConfig.models[id],
          available: Boolean(definition.local || providerKey(id)),
          local: Boolean(definition.local),
          keyRequired: !definition.local,
          keyStored: Boolean(storedConfig.apiKeys[id]),
        },
      ]),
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

module.exports = { createSparkServer };
