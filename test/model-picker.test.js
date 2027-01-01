const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSparkServer, DEFAULT_MODELS, PROVIDER_INFO, normalizeGatewayBase, gatewayUrl } = require("../server");

const GPT_MODELS = [
  "gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6.1-sol",
  "gpt-6.1-terra", "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-4o-mini",
];
const GEMINI_MODELS = [
  "gemini-4-carbon", "gemini-4-neon", "gemini-helium", "gemini-4-hydrogen",
  "gemini-3.8-flash", "gemini-3.1-pro-preview", "gemini-3.5-flash",
  "gemini-2.5-pro", "gemini-2.5-flash",
];
const GPT_OSS_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
const GROK_MODELS = [
  "grok-4.7", "grok-4.6", "grok-4.5", "grok-4.3",
  "grok-4.20-0309-reasoning", "grok-4.20-0309-non-reasoning",
];
const MUSE_MODELS = [
  "muse-wonder-1.0", "muse-spark-1.3", "muse-spark-1.2",
  "muse-spark-1.1", "muse-ember-1.1", "muse-ember-1.0",
];
const MUSE_MEDIA_MODELS = ["muse-image-2.0", "muse-image-1.0", "muse-video-2.0"];
const DEEPSEEK_MODELS = ["deepseek-flash", "deepseek-v4-pro"];
const GLIMMER_MODELS = ["meta-models/Muse-Glimmer-1.5-30B"];
const CLAUDE_MODELS = [
  "claude-opus-5-6", "claude-sonnet-5-6", "claude-fable-5-2", "claude-haiku-5-5",
  "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-1", "claude-opus-5",
  "claude-sonnet-5", "claude-fable-5", "claude-opus-4-8", "claude-opus-4-7",
  "claude-sonnet-4-6", "claude-opus-4-6", "claude-opus-4-5", "claude-haiku-4-5-20251001",
];

async function withServer(options, run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-picker-test-"));
  const configPath = options.configPath || path.join(directory, "config.json");
  const server = createSparkServer({ ...options, configPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`, configPath, directory);
  } finally {
    await new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
    if (!options.keepDirectory) fs.rmSync(directory, { recursive: true, force: true });
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

test("picker catalog lists all GPT and Claude models, grouped, key-gated", async () => {
  assert.deepEqual(DEFAULT_MODELS.openai, GPT_MODELS);
  assert.deepEqual(DEFAULT_MODELS.anthropic, CLAUDE_MODELS);
  await withServer({ env: {} }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.deepEqual(Object.keys(config.providers),
      ["ferrum-apex", "ferrum-apex-mini", "openai", "anthropic", "meta", "meta-media", "meta-glimmer", "xai", "gemini", "deepseek", "gpt-oss", "openrouter", "ollama", "gateway"]);
    assert.deepEqual(
      Object.values(config.providers).map((provider) => provider.group),
      ["Ferrum", "Ferrum", "OpenAI GPT", "Claude", "Meta Muse", "Meta Muse Media", "Meta Muse Glimmer (local)", "xAI Grok", "Google Gemini", "DeepSeek", "GPT-OSS", "OpenRouter", "Ollama local", "Custom Gateway"],
    );
    assert.deepEqual(config.providers.meta.models, MUSE_MODELS);
    assert.equal(config.providers.meta.available, false, "no Meta key: Muse key needed");
    assert.equal(config.providers.meta.creditSurcharge, 50000, "Muse +50,000 credits");
    assert.equal(config.providers["meta-media"].creditSurcharge, 50000, "media badges +50,000 per run");
    assert.deepEqual(config.providers["meta-media"].models, MUSE_MEDIA_MODELS);
    assert.equal(config.providers["meta-media"].available, false, "media not wired to chat");
    assert.equal(config.providers["meta-media"].media, true);
    assert.equal(config.providers["meta-media"].keySharedWith, "meta");
    assert.match(config.providers["meta-media"].status, /not wired to chat/);
    assert.deepEqual(config.providers["meta-glimmer"].models, GLIMMER_MODELS);
    assert.equal(config.providers["meta-glimmer"].local, true, "Glimmer runs on the user's own computer");
    assert.equal(config.providers["meta-glimmer"].keyRequired, false, "Glimmer needs no key");
    assert.equal(config.providers["meta-glimmer"].available, true, "local provider, like Ollama");
    assert.equal(config.providers["meta-glimmer"].creditSurcharge, 0,
      "Glimmer normal counting, no Muse surcharge (Jakob 2026-12-18)");
    assert.deepEqual(config.providers.xai.models, GROK_MODELS);
    assert.equal(config.providers.xai.available, false, "no xAI key: Grok key needed");
    assert.equal(config.providers.xai.creditSurcharge, 20000);
    assert.equal(config.providers.gemini.creditSurcharge, 5000);
    assert.deepEqual(config.providers.gemini.models, GEMINI_MODELS);
    assert.deepEqual(config.providers["gpt-oss"].models, GPT_OSS_MODELS);
    assert.equal(config.providers.gemini.available, false, "no Gemini key: key needed");
    assert.deepEqual(config.providers.deepseek.models, DEEPSEEK_MODELS);
    assert.equal(config.providers.deepseek.available, false, "no DeepSeek key: key needed");
    assert.equal(config.providers.deepseek.creditSurcharge, 0, "DeepSeek normal counting, no surcharge set");
    assert.equal(config.providers["gpt-oss"].available, false, "no OpenRouter key: GPT-OSS key needed");
    assert.equal(config.providers["gpt-oss"].keySharedWith, "openrouter");
    assert.deepEqual(config.providers.ollama.models,
      ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"]);
    assert.deepEqual(config.providers.openai.models, GPT_MODELS);
    assert.deepEqual(config.providers.anthropic.models, CLAUDE_MODELS);
    assert.equal(config.providers.openai.available, false, "no key: GPT models disabled as key needed");
    assert.equal(config.providers.anthropic.available, false, "no key: Claude models disabled as key needed");
    assert.equal(config.providers["ferrum-apex"].locked, true);
    assert.deepEqual(config.providers.gateway.models, []);
    assert.equal(config.providers.gateway.available, false);
    const all = Object.values(config.providers).flatMap((provider) => provider.models);
    assert.equal(all.some((model) => /mythos/i.test(model)), false, "Mythos is vetted-only, not selectable");
    assert.equal(all.some((model) => /cyber/i.test(model)), false, "GPT-6 Cyber is approved-only, not selectable");
  });
  await withServer({
    env: { OPENAI_API_KEY: "test-openai-key", ANTHROPIC_API_KEY: "test-claude-key" },
  }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.providers.openai.available, true, "user key enables GPT catalog");
    assert.equal(config.providers.anthropic.available, true, "user key enables Claude catalog");
  });
});

test("existing installs gain the catalog once and removals then stick", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-catalog-migration-"));
  const configPath = path.join(directory, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({
    apiKeys: {}, models: { openai: ["my-custom-model"], anthropic: [] },
    dailyLimit: 100000, usage: { day: "2000-01-01", requests: 0, tokens: 0 },
  }), { mode: 0o600 });
  try {
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers.openai.models, [...GPT_MODELS, "my-custom-model"]);
      assert.deepEqual(config.providers.anthropic.models, CLAUDE_MODELS);
      const remove = await fetch(`${baseUrl}/api/models/openai/gpt-6-luna`, { method: "DELETE" });
      assert.equal(remove.status, 200);
    });
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.equal(config.providers.openai.models.includes("gpt-6-luna"), false, "removal sticks after migration");
      assert.equal(config.providers.openai.models.includes("my-custom-model"), true);
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("custom gateway discovery fills picker, hides key, and routes chat", async () => {
  const calls = [];
  await withServer({
    env: {},
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/models")) {
        return jsonResponse({ data: [
          { id: "gpt-6.3-astra" }, { id: "claude-opus-5-5" },
          { id: "gpt-6.3-astra" }, { id: "bad id!" }, { id: 42 },
        ] });
      }
      return jsonResponse({
        choices: [{ message: { content: "Gateway reply." } }],
        usage: { prompt_tokens: 11, completion_tokens: 7 },
      });
    },
  }, async (baseUrl) => {
    const save = await fetch(`${baseUrl}/api/gateway`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseUrl: "https://gateway.example.com", apiKey: "test-gateway-secret" }),
    });
    assert.equal(save.status, 200);
    assert.equal((await save.json()).discovered, 2);
    assert.equal(calls[0].url, "https://gateway.example.com/v1/models");
    assert.equal(calls[0].options.headers.Authorization, "Bearer test-gateway-secret");
    assert.equal(calls[0].options.redirect, "error");

    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-gateway-secret"), false, "gateway key never returned to browser");
    const gateway = JSON.parse(configText).providers.gateway;
    assert.equal(gateway.available, true);
    assert.equal(gateway.configured, true);
    assert.deepEqual(gateway.models, ["gpt-6.3-astra", "claude-opus-5-5"]);

    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "gateway", model: "gpt-6.3-astra",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await chat.json();
    assert.equal(chat.status, 200);
    assert.equal(result.text, "Gateway reply.");
    assert.equal(result.tokens, 18, "gateway usage counts against Spark-token budget");
    assert.equal(result.tokensEstimated, false);
    assert.equal(result.usage.tokens, 18);
    assert.equal(calls[1].url, "https://gateway.example.com/v1/chat/completions");
    assert.equal(JSON.parse(calls[1].options.body).model, "gpt-6.3-astra");

    // Base already ending in /v1 is not doubled; blank key reuses stored key.
    const resave = await fetch(`${baseUrl}/api/gateway`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseUrl: "https://gateway.example.com/v1/", apiKey: "" }),
    });
    assert.equal(resave.status, 200);
    assert.equal(calls.at(-1).url, "https://gateway.example.com/v1/models");

    // Gateway models/keys are managed only through the gateway endpoints.
    const manualKey = await fetch(`${baseUrl}/api/keys`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "gateway", apiKey: "test-gateway-secret" }),
    });
    assert.equal(manualKey.status, 400);
    const manualModel = await fetch(`${baseUrl}/api/models`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "gateway", model: "gpt-6.3-astra" }),
    });
    assert.equal(manualModel.status, 400);

    const remove = await fetch(`${baseUrl}/api/gateway`, { method: "DELETE" });
    assert.equal(remove.status, 200);
    const after = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(after.providers.gateway.configured, false);
    assert.deepEqual(after.providers.gateway.models, []);
  });
});

test("gateway SSRF guards block unsafe base URLs before any fetch", async () => {
  let fetchCalls = 0;
  const blocked = [
    "http://gateway.example.com/v1", // http only for localhost
    "https://10.0.0.5/v1",
    "https://192.168.1.10/v1",
    "https://169.254.169.254/latest/meta-data",
    "https://metadata.google.internal/v1",
    "https://user:pass@gateway.example.com/v1",
    "https://gateway.example.com/v1?key=secret",
    "ftp://gateway.example.com/v1",
    "not a url",
  ];
  for (const baseUrl of blocked) assert.equal(normalizeGatewayBase(baseUrl), "", baseUrl);
  assert.equal(normalizeGatewayBase("http://localhost:8080/v1"), "http://localhost:8080/v1");
  assert.equal(normalizeGatewayBase("http://127.0.0.1:8080"), "http://127.0.0.1:8080");
  assert.equal(gatewayUrl("https://gateway.example.com/v1", "models"), "https://gateway.example.com/v1/models");
  assert.equal(gatewayUrl("https://gateway.example.com", "models"), "https://gateway.example.com/v1/models");

  await withServer({
    env: {},
    fetchImpl: async () => { fetchCalls += 1; return jsonResponse({ data: [] }); },
  }, async (baseUrl) => {
    for (const bad of blocked) {
      const response = await fetch(`${baseUrl}/api/gateway`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl: bad, apiKey: "test-gateway-secret" }),
      });
      assert.equal(response.status, 400, bad);
    }
    assert.equal(fetchCalls, 0, "blocked URLs never reach fetch");
  });
});

test("gateway discovery caps response size and model count; failures do not save", async () => {
  await withServer({
    env: {},
    fetchImpl: async (url) => {
      if (url.includes("huge")) return new Response("x".repeat(1024 * 1024 + 1), { status: 200 });
      if (url.includes("many")) {
        return jsonResponse({ data: Array.from({ length: 250 }, (_, i) => ({ id: `model-${i}` })) });
      }
      return jsonResponse({ error: { message: "nope" } }, 401);
    },
  }, async (baseUrl) => {
    const huge = await fetch(`${baseUrl}/api/gateway`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseUrl: "https://huge.example.com/v1", apiKey: "test-gateway-secret" }),
    });
    assert.equal(huge.status, 502);
    assert.match((await huge.json()).error, /too large/);

    const denied = await fetch(`${baseUrl}/api/gateway`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseUrl: "https://denied.example.com/v1", apiKey: "test-gateway-secret" }),
    });
    assert.equal(denied.status, 502);
    let config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.providers.gateway.configured, false, "failed discovery is not saved");

    const many = await fetch(`${baseUrl}/api/gateway`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ baseUrl: "https://many.example.com/v1", apiKey: "test-gateway-secret" }),
    });
    assert.equal(many.status, 200);
    assert.equal((await many.json()).discovered, 200, "model count capped");
    config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.providers.gateway.models.length, 200);
  });
});

test("Gemini and GPT-OSS route, meter, and hide keys", async () => {
  const calls = [];
  await withServer({
    env: { GEMINI_API_KEY: "test-gemini-secret", OPENROUTER_API_KEY: "test-openrouter-secret" },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        choices: [{ message: { content: "Routed reply." } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      });
    },
  }, async (baseUrl) => {
    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-gemini-secret"), false, "Gemini key never returned to browser");
    assert.equal(configText.includes("test-openrouter-secret"), false, "OpenRouter key never returned to browser");
    const config = JSON.parse(configText);
    assert.equal(config.providers.gemini.available, true);
    assert.equal(config.providers["gpt-oss"].available, true, "GPT-OSS shares the OpenRouter key");
    assert.equal(config.providers["gpt-oss"].keyStored, false, "no separate GPT-OSS key");

    for (const [provider, model] of [["gemini", "gemini-3.8-flash"], ["gpt-oss", "openai/gpt-oss-120b"]]) {
      const chat = await fetch(`${baseUrl}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model, messages: [{ role: "user", content: "Hi" }] }),
      });
      const result = await chat.json();
      assert.equal(chat.status, 200, provider);
      assert.equal(result.usageTokens, 15, `${provider} provider usage`);
      assert.equal(result.creditSurcharge, 5000, `${provider} +5,000 credits surcharge`);
      assert.equal(result.tokens, 5015, `${provider} total metered incl. surcharge`);
      assert.equal(result.usage.surchargeCredits, provider === "gemini" ? 5000 : 10000);
      assert.equal(result.tokensEstimated, false);
    }
    assert.equal(calls[0].url,
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    assert.equal(calls[0].options.headers.Authorization, "Bearer test-gemini-secret");
    assert.equal(JSON.parse(calls[0].options.body).model, "gemini-3.8-flash");
    assert.equal(calls[1].url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(calls[1].options.headers.Authorization, "Bearer test-openrouter-secret");
    assert.equal(JSON.parse(calls[1].options.body).model, "openai/gpt-oss-120b");

    // GPT-OSS takes no separate key; saving one is refused.
    const separateKey = await fetch(`${baseUrl}/api/keys`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "gpt-oss", apiKey: "test-separate-secret" }),
    });
    assert.equal(separateKey.status, 400);
  });

  // GOOGLE_API_KEY also unlocks Gemini; no key means a clear 503.
  await withServer({ env: { GOOGLE_API_KEY: "test-google-secret" } }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.providers.gemini.available, true);
  });
  await withServer({ env: {} }, async (baseUrl) => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "gemini", model: "gemini-2.5-flash",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /Google Gemini API key/);
  });
});

test("v1 installs gain Gemini/GPT-OSS once; earlier removals stick", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-catalog-v2-"));
  const configPath = path.join(directory, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({
    apiKeys: {}, catalogVersion: 1,
    models: {
      openai: GPT_MODELS.filter((model) => model !== "gpt-6-luna"), // user removed it under v1
      anthropic: CLAUDE_MODELS, openrouter: ["openai/gpt-oss-20b:free"],
      ollama: ["qwen2.5-coder:7b"], gateway: [],
    },
    dailyLimit: 100000, usage: { day: "2000-01-01", requests: 0, tokens: 0 },
  }), { mode: 0o600 });
  try {
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers.gemini.models, GEMINI_MODELS);
      assert.deepEqual(config.providers["gpt-oss"].models, GPT_OSS_MODELS);
      assert.deepEqual(config.providers.ollama.models,
        ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"]);
      assert.equal(config.providers.openai.models.includes("gpt-6-luna"), false,
        "v1 removal is not resurrected by v2 migration");
      const remove = await fetch(`${baseUrl}/api/models/gemini/gemini-2.5-pro`, { method: "DELETE" });
      assert.equal(remove.status, 200);
    });
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.equal(config.providers.gemini.models.includes("gemini-2.5-pro"), false,
        "Gemini removal sticks after migration");
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("+5,000 credits surcharge applies once per Gemini/GPT-OSS message, never to others", async () => {
  const { creditSurchargeFor } = require("../server");
  assert.equal(creditSurchargeFor("gemini", "gemini-3.8-flash"), 5000);
  assert.equal(creditSurchargeFor("gpt-oss", "openai/gpt-oss-20b"), 5000);
  assert.equal(creditSurchargeFor("ollama", "gpt-oss:20b"), 5000, "local GPT-OSS route too");
  assert.equal(creditSurchargeFor("openrouter", "openai/gpt-oss-20b:free"), 5000);
  assert.equal(creditSurchargeFor("xai", "grok-4.7"), 20000, "Grok +20,000");
  assert.equal(creditSurchargeFor("gateway", "grok-4.3"), 20000, "Grok via gateway too");
  assert.equal(creditSurchargeFor("openai", "gpt-6.3-astra"), 0);
  assert.equal(creditSurchargeFor("anthropic", "claude-opus-5-5"), 0);
  assert.equal(creditSurchargeFor("meta", "muse-spark-1.3"), 50000, "Muse +50,000");
  assert.equal(creditSurchargeFor("meta", "muse-wonder-1.0"), 50000);
  assert.equal(creditSurchargeFor("meta-media", "muse-image-2.0"), 50000, "media per run");
  assert.equal(creditSurchargeFor("meta-media", "muse-video-2.0"), 50000);
  assert.equal(creditSurchargeFor("gateway", "muse-ember-1.1"), 50000, "Muse via gateway too");
  assert.equal(creditSurchargeFor("meta-glimmer", "meta-models/Muse-Glimmer-1.5-30B"), 0,
    "Glimmer normal counting despite Muse in the id");
  assert.equal(creditSurchargeFor("gateway", "meta-models/Muse-Glimmer-1.5-30B"), 0,
    "Glimmer via gateway still no surcharge");
  assert.equal(creditSurchargeFor("meta", "muse-spark-1.3"), 50000, "hosted Muse stays +50,000");
  assert.equal(creditSurchargeFor("meta-media", "muse-image-2.0"), 50000, "media stays +50,000");
  assert.equal(creditSurchargeFor("deepseek", "deepseek-flash"), 0, "DeepSeek no surcharge");
  assert.equal(creditSurchargeFor("gateway", "deepseek-v4-pro"), 0);
  assert.equal(creditSurchargeFor("ollama", "qwen2.5-coder:7b"), 0);

  await withServer({
    env: { OPENAI_API_KEY: "test-key", GEMINI_API_KEY: "test-key" },
    fetchImpl: async () => jsonResponse({
      choices: [{ message: { content: "Reply." } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
  }, async (baseUrl) => {
    const send = async (provider, model) => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model, messages: [{ role: "user", content: "Hi" }] }),
      });
      assert.equal(response.status, 200, `${provider}/${model}`);
      return response.json();
    };
    const gpt = await send("openai", "gpt-6.3-astra");
    assert.equal(gpt.creditSurcharge, 0);
    assert.equal(gpt.tokens, 15);
    assert.equal(gpt.usage.surchargeCredits, 0);
    const gemini = await send("gemini", "gemini-3.5-flash");
    assert.equal(gemini.creditSurcharge, 5000);
    assert.equal(gemini.tokens, 5015);
    assert.equal(gemini.usage.tokens, 5030);
    assert.equal(gemini.usage.surchargeCredits, 5000);
    const geminiAgain = await send("gemini", "gemini-3.5-flash");
    assert.equal(geminiAgain.usage.surchargeCredits, 10000, "once per message, every message");
  });
});

test("Spark tokens meter every provider; missing usage is a labeled estimate", async () => {
  const cases = [
    {
      name: "openai catalog", env: { OPENAI_API_KEY: "test-key" },
      provider: "openai", model: "gpt-6.3-astra",
      upstream: { choices: [{ message: { content: "GPT reply here." } }] }, // no usage
    },
    {
      name: "claude catalog", env: { ANTHROPIC_API_KEY: "test-key" },
      provider: "anthropic", model: "claude-opus-5-5",
      upstream: { content: [{ type: "text", text: "Claude reply here." }] }, // no usage
    },
    {
      name: "ollama local", env: {},
      provider: "ollama", model: "qwen2.5-coder:7b",
      upstream: { message: { content: "Local reply here." } }, // no usage
    },
  ];
  for (const item of cases) {
    await withServer({
      env: item.env,
      fetchImpl: async () => jsonResponse(item.upstream),
    }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: item.provider, model: item.model,
          messages: [{ role: "user", content: "Hello Spark, please reply." }],
        }),
      });
      const result = await response.json();
      assert.equal(response.status, 200, item.name);
      assert.equal(result.tokensEstimated, true, `${item.name}: estimate is labeled`);
      assert.ok(result.tokens > 0, item.name);
      assert.equal(result.usage.tokens, result.tokens, `${item.name}: estimate counts against budget`);
      assert.equal(result.usage.estimatedTokens, result.tokens, item.name);
    });
  }

  // Reported usage is exact, not estimated, and still metered.
  await withServer({
    env: { ANTHROPIC_API_KEY: "test-key" },
    fetchImpl: async () => jsonResponse({
      content: [{ type: "text", text: "Counted." }],
      usage: { input_tokens: 20, output_tokens: 6 },
    }),
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "anthropic", model: "claude-sonnet-5-5",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await response.json();
    assert.equal(result.tokens, 26);
    assert.equal(result.tokensEstimated, false);
    assert.equal(result.usage.tokens, 26);
    assert.equal(result.usage.estimatedTokens, 0);
  });
});

test("xAI Grok routes, meters +20,000, hides key, key-gated", async () => {
  const calls = [];
  await withServer({
    env: { XAI_API_KEY: "test-xai-secret" },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        choices: [{ message: { content: "Grok reply." } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      });
    },
  }, async (baseUrl) => {
    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-xai-secret"), false, "xAI key never returned to browser");
    const config = JSON.parse(configText);
    assert.equal(config.providers.xai.available, true);
    assert.deepEqual(config.providers.xai.models, GROK_MODELS);
    for (let i = 0; i < 2; i++) {
      const chat = await fetch(`${baseUrl}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "xai", model: "grok-4.7", messages: [{ role: "user", content: "Hi" }] }),
      });
      const result = await chat.json();
      assert.equal(chat.status, 200);
      assert.equal(result.usageTokens, 15);
      assert.equal(result.creditSurcharge, 20000, "Grok +20,000 credits");
      assert.equal(result.tokens, 20015);
      assert.equal(result.usage.surchargeCredits, 20000 * (i + 1), "once per message, every message");
    }
    assert.equal(calls[0].url, "https://api.x.ai/v1/chat/completions");
    assert.equal(JSON.parse(calls[0].options.body).model, "grok-4.7");
  });
  await withServer({ env: {} }, async (baseUrl) => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "xai", model: "grok-4.3", messages: [{ role: "user", content: "Hi" }] }),
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /xAI Grok API key/);
  });
});

test("v2 installs gain Grok once; removals stick", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-catalog-v3-"));
  const configPath = path.join(directory, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({
    apiKeys: {}, catalogVersion: 2,
    models: {
      openai: GPT_MODELS, anthropic: CLAUDE_MODELS, gemini: GEMINI_MODELS,
      "gpt-oss": GPT_OSS_MODELS, openrouter: ["openai/gpt-oss-20b:free"],
      ollama: ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"], gateway: [],
    },
    dailyLimit: 100000, usage: { day: "2000-01-01", requests: 0, tokens: 0 },
  }), { mode: 0o600 });
  try {
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers.xai.models, GROK_MODELS);
      const remove = await fetch(`${baseUrl}/api/models/xai/grok-4.5`, { method: "DELETE" });
      assert.equal(remove.status, 200);
    });
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.equal(config.providers.xai.models.includes("grok-4.5"), false,
        "Grok removal sticks after migration");
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("Meta Muse routes, meters normal, hides key; media listed not wired", async () => {
  const calls = [];
  await withServer({
    env: { META_API_KEY: "test-meta-secret", SPARK_DAILY_TOKEN_LIMIT: "1000000" },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        choices: [{ message: { content: "Muse Spark reply." } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      });
    },
  }, async (baseUrl) => {
    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-meta-secret"), false, "Meta key never returned to browser");
    const config = JSON.parse(configText);
    assert.equal(config.providers.meta.available, true);
    assert.deepEqual(config.providers.meta.models, MUSE_MODELS);
    assert.equal(config.providers["meta-media"].available, false,
      "media stays unavailable for chat even with a Meta key");
    assert.deepEqual(config.providers["meta-media"].models, MUSE_MEDIA_MODELS);

    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "meta", model: "muse-spark-1.3", messages: [{ role: "user", content: "Hi" }] }),
    });
    const result = await chat.json();
    assert.equal(chat.status, 200);
    assert.equal(result.text, "Muse Spark reply.");
    assert.equal(result.usageTokens, 15);
    assert.equal(result.creditSurcharge, 50000, "Muse +50,000 credits per run");
    assert.equal(result.tokens, 50015);
    assert.equal(result.usage.surchargeCredits, 50000);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.meta.ai/v1/chat/completions");
    assert.equal(calls[0].options.headers.Authorization, "Bearer test-meta-secret");
    assert.equal(JSON.parse(calls[0].options.body).model, "muse-spark-1.3");

    const chatAgain = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "meta", model: "muse-ember-1.1", messages: [{ role: "user", content: "Hi again" }] }),
    });
    const resultAgain = await chatAgain.json();
    assert.equal(chatAgain.status, 200);
    assert.equal(resultAgain.creditSurcharge, 50000);
    assert.equal(resultAgain.usage.surchargeCredits, 100000, "once per message, every message");

    // Media models refuse chat honestly and never reach upstream.
    for (const model of MUSE_MEDIA_MODELS) {
      const mediaChat = await fetch(`${baseUrl}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "meta-media", model, messages: [{ role: "user", content: "Draw a cat" }] }),
      });
      assert.equal(mediaChat.status, 503, model);
      assert.match((await mediaChat.json()).error, /media generation.*not wired to chat/i);
    }
    assert.equal(calls.length, 2, "media chat never calls upstream — no fake generation");

    // Media takes no separate key; saving one is refused.
    const separateKey = await fetch(`${baseUrl}/api/keys`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "meta-media", apiKey: "test-separate-secret" }),
    });
    assert.equal(separateKey.status, 400);
  });

  // Meta's docs env name MODEL_API_KEY also unlocks Muse chat.
  await withServer({ env: { MODEL_API_KEY: "test-model-secret" } }, async (baseUrl) => {
    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-model-secret"), false);
    assert.equal(JSON.parse(configText).providers.meta.available, true);
  });
  await withServer({ env: {} }, async (baseUrl) => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "meta", model: "muse-wonder-1.0", messages: [{ role: "user", content: "Hi" }] }),
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /Meta Muse API key/);
  });
});

test("v3 installs gain Meta Muse + media once; removals stick", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-catalog-v4-"));
  const configPath = path.join(directory, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({
    apiKeys: {}, catalogVersion: 3,
    models: {
      openai: GPT_MODELS, anthropic: CLAUDE_MODELS,
      xai: GROK_MODELS.filter((model) => model !== "grok-4.5"),
      gemini: GEMINI_MODELS, "gpt-oss": GPT_OSS_MODELS,
      openrouter: ["openai/gpt-oss-20b:free"],
      ollama: ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"], gateway: [],
    },
    dailyLimit: 100000, usage: { day: "2000-01-01", requests: 0, tokens: 0 },
  }), { mode: 0o600 });
  try {
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers.meta.models, MUSE_MODELS);
      assert.deepEqual(config.providers["meta-media"].models, MUSE_MEDIA_MODELS);
      assert.equal(config.providers.xai.models.includes("grok-4.5"), false,
        "earlier Grok removal is not resurrected by v4 migration");
      const remove = await fetch(`${baseUrl}/api/models/meta/muse-ember-1.0`, { method: "DELETE" });
      assert.equal(remove.status, 200);
      const removeMedia = await fetch(`${baseUrl}/api/models/meta-media/muse-video-2.0`, { method: "DELETE" });
      assert.equal(removeMedia.status, 200);
    });
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.equal(config.providers.meta.models.includes("muse-ember-1.0"), false,
        "Muse removal sticks after migration");
      assert.equal(config.providers["meta-media"].models.includes("muse-video-2.0"), false,
        "media removal sticks after migration");
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("DeepSeek V4 Flash routes, meters normal, hides key, key-gated", async () => {
  const calls = [];
  await withServer({
    env: { DEEPSEEK_API_KEY: "test-deepseek-secret" },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        choices: [{ message: { content: "DeepSeek reply." } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      });
    },
  }, async (baseUrl) => {
    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-deepseek-secret"), false,
      "DeepSeek key never returned to browser");
    const config = JSON.parse(configText);
    assert.equal(config.providers.deepseek.available, true);
    assert.deepEqual(config.providers.deepseek.models, DEEPSEEK_MODELS);
    assert.equal(config.providers.deepseek.creditSurcharge, 0);
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "deepseek", model: "deepseek-flash", messages: [{ role: "user", content: "Hi" }] }),
    });
    const result = await chat.json();
    assert.equal(chat.status, 200);
    assert.equal(result.text, "DeepSeek reply.");
    assert.equal(result.usageTokens, 15);
    assert.equal(result.creditSurcharge, 0, "no DeepSeek surcharge set by Jakob");
    assert.equal(result.tokens, 15, "normal counting");
    assert.equal(result.usage.surchargeCredits, 0);
    assert.equal(calls[0].url, "https://api.deepseek.com/chat/completions");
    assert.equal(JSON.parse(calls[0].options.body).model, "deepseek-flash");
  });
  await withServer({ env: {} }, async (baseUrl) => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "deepseek", model: "deepseek-v4-pro", messages: [{ role: "user", content: "Hi" }] }),
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /DeepSeek API key/);
  });
});

test("v4 installs gain DeepSeek once; removals stick", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-catalog-v5-"));
  const configPath = path.join(directory, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({
    apiKeys: {}, catalogVersion: 4,
    models: {
      openai: GPT_MODELS, anthropic: CLAUDE_MODELS,
      meta: MUSE_MODELS.filter((model) => model !== "muse-ember-1.0"),
      "meta-media": MUSE_MEDIA_MODELS,
      xai: GROK_MODELS, gemini: GEMINI_MODELS, "gpt-oss": GPT_OSS_MODELS,
      openrouter: ["openai/gpt-oss-20b:free"],
      ollama: ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"], gateway: [],
    },
    dailyLimit: 100000, usage: { day: "2000-01-01", requests: 0, tokens: 0 },
  }), { mode: 0o600 });
  try {
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers.deepseek.models, DEEPSEEK_MODELS);
      assert.equal(config.providers.meta.models.includes("muse-ember-1.0"), false,
        "earlier Muse removal is not resurrected by v5 migration");
      const remove = await fetch(`${baseUrl}/api/models/deepseek/deepseek-v4-pro`, { method: "DELETE" });
      assert.equal(remove.status, 200);
    });
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers.deepseek.models, ["deepseek-flash"],
        "DeepSeek removal sticks after migration");
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("every family has company badge, description, no logo marks; affiliation warning visible", async () => {
  const families = ["ferrum-apex", "ferrum-apex-mini", "openai", "anthropic", "meta", "meta-media", "meta-glimmer",
    "xai", "gemini", "deepseek", "gpt-oss", "openrouter", "ollama", "gateway"];
  for (const id of families) {
    assert.ok(PROVIDER_INFO[id]?.company, `${id} company`);
    assert.ok(PROVIDER_INFO[id]?.description?.length > 30, `${id} description`);
    assert.ok(PROVIDER_INFO[id]?.badge?.length > 1, `${id} company badge label`);
    assert.equal(PROVIDER_INFO[id]?.mark, undefined, `${id} no drawn logo mark`);
    assert.match(PROVIDER_INFO[id]?.color || "", /^#[0-9a-f]{6}$/i, `${id} badge color`);
  }
  assert.match(PROVIDER_INFO.gemini.description, /\+5,000 credits/);
  assert.match(PROVIDER_INFO["gpt-oss"].description, /\+5,000 credits/);
  assert.match(PROVIDER_INFO.xai.description, /\+20,000 credits/);
  assert.match(PROVIDER_INFO.meta.description, /\+50,000 credits/);
  assert.match(PROVIDER_INFO["meta-media"].description, /\+50,000 credits/);
  assert.match(PROVIDER_INFO["meta-glimmer"].description, /Normal credit counting, no surcharge/);
  assert.match(PROVIDER_INFO["meta-glimmer"].description, /not downloaded/);
  assert.equal(PROVIDER_INFO["meta-glimmer"].badge, "Meta");
  assert.match(PROVIDER_INFO.openai.description, /key needed/);
  assert.match(PROVIDER_INFO["ferrum-apex"].description, /locked/);
  await withServer({ env: {} }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    for (const id of families) {
      assert.equal(config.providers[id].company, PROVIDER_INFO[id].company, id);
      assert.equal(config.providers[id].description, PROVIDER_INFO[id].description, id);
      assert.equal(config.providers[id].badge.label, PROVIDER_INFO[id].badge, id);
      assert.equal(config.providers[id].mark, undefined, `${id} no mark exposed`);
    }
    const page = await (await fetch(`${baseUrl}/`)).text();
    assert.match(page, /id="model-info"/, "picker info bar present");
    assert.match(page, /Ferrum is not affiliated with or endorsed by OpenAI, Anthropic, xAI, Google, DeepSeek, Meta/,
      "affiliation warning visible in picker UI");
    assert.match(page, /Company and model names belong to their owners/);
    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    assert.match(appJs, /providerBadge/, "company badges rendered client-side");
    assert.doesNotMatch(appJs, /providerMark/, "no drawn logo marks client-side");
    assert.match(appJs, /provider\.description/, "descriptions rendered client-side");
  });
});

test("Muse Glimmer routes locally via muse-inference, no key, normal counting", async () => {
  const calls = [];
  await withServer({
    env: {},
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        choices: [{ message: { content: "Glimmer reply." } }],
        usage: { total_tokens: 15 },
      });
    },
  }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.providers["meta-glimmer"].available, true);
    assert.equal(config.providers["meta-glimmer"].keyRequired, false);
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "meta-glimmer", model: "meta-models/Muse-Glimmer-1.5-30B",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await chat.json();
    assert.equal(chat.status, 200);
    assert.equal(result.text, "Glimmer reply.");
    assert.equal(result.usageTokens, 15);
    assert.equal(result.creditSurcharge, 0, "no Muse surcharge for local Glimmer");
    assert.equal(result.tokens, 15, "normal counting");
    assert.equal(result.usage.surchargeCredits, 0);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "http://127.0.0.1:8000/v1/chat/completions");
    assert.equal(calls[0].options.headers.Authorization, undefined, "local: no Authorization header");
    const payload = JSON.parse(calls[0].options.body);
    assert.equal(payload.model, "meta-models/Muse-Glimmer-1.5-30B");
    assert.equal(payload.temperature, 0.7);
    assert.ok(Number.isInteger(payload.max_tokens) && payload.max_tokens > 0);
    // Local provider takes no key; saving one is refused.
    const key = await fetch(`${baseUrl}/api/keys`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "meta-glimmer", apiKey: "test-separate-secret" }),
    });
    assert.equal(key.status, 400);
  });

  // MUSE_INFERENCE_BASE_URL with a trailing /v1 is not doubled.
  const calls2 = [];
  await withServer({
    env: { MUSE_INFERENCE_BASE_URL: "http://127.0.0.1:9000/v1/" },
    fetchImpl: async (url, options) => {
      calls2.push({ url, options });
      return jsonResponse({ choices: [{ message: { content: "Ok." } }] }); // no usage: labeled estimate
    },
  }, async (baseUrl) => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "meta-glimmer", model: "meta-models/Muse-Glimmer-1.5-30B",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await chat.json();
    assert.equal(chat.status, 200);
    assert.equal(calls2[0].url, "http://127.0.0.1:9000/v1/chat/completions");
    assert.equal(result.tokensEstimated, true, "missing usage is a labeled estimate");
    assert.equal(result.creditSurcharge, 0);
  });
});

test("v5 installs gain Muse Glimmer once; removals stick", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-catalog-v6-"));
  const configPath = path.join(directory, "config.json");
  fs.writeFileSync(configPath, JSON.stringify({
    apiKeys: {}, catalogVersion: 5,
    models: {
      openai: GPT_MODELS, anthropic: CLAUDE_MODELS,
      meta: MUSE_MODELS.filter((model) => model !== "muse-ember-1.0"),
      "meta-media": MUSE_MEDIA_MODELS,
      xai: GROK_MODELS, gemini: GEMINI_MODELS, deepseek: DEEPSEEK_MODELS,
      "gpt-oss": GPT_OSS_MODELS, openrouter: ["openai/gpt-oss-20b:free"],
      ollama: ["qwen2.5-coder:7b", "gpt-oss:20b", "gpt-oss:120b"], gateway: [],
    },
    dailyLimit: 100000, usage: { day: "2000-01-01", requests: 0, tokens: 0 },
  }), { mode: 0o600 });
  try {
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers["meta-glimmer"].models, GLIMMER_MODELS,
        "v5 install gains Glimmer on migration");
      assert.equal(config.providers.meta.models.includes("muse-ember-1.0"), false,
        "earlier Muse removal is not resurrected by v6 migration");
      const remove = await fetch(
        `${baseUrl}/api/models/meta-glimmer/meta-models%2FMuse-Glimmer-1.5-30B`,
        { method: "DELETE" });
      assert.equal(remove.status, 200);
    });
    await withServer({ env: {}, configPath, keepDirectory: true }, async (baseUrl) => {
      const config = await (await fetch(`${baseUrl}/api/config`)).json();
      assert.deepEqual(config.providers["meta-glimmer"].models, [],
        "Glimmer removal sticks after migration");
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("static/Android fallback picker lists every provider and model, not only OpenAI", () => {
  // Regression (2026-12-19): on the static website / Android shell there
  // is no /api/config, so the picker kept only the placeholder option
  // (OpenAI gpt-4o-mini) and every other family looked missing.
  const root = path.join(__dirname, "..");
  const appJs = fs.readFileSync(path.join(root, "public", "app.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
  assert.match(appJs, /FALLBACK_CONFIG/, "frontend carries a full catalog fallback");
  assert.match(appJs, /renderFallbackConfig\(\);\s*\nloadConfig\(\);/,
    "fallback renders before the live config fetch resolves");
  assert.doesNotMatch(indexHtml, /<option value="openai::gpt-4o-mini">/,
    "placeholder is not a lone OpenAI option");
  for (const [providerId, models] of Object.entries(DEFAULT_MODELS)) {
    assert.ok(appJs.includes(`"${providerId}"`) || appJs.includes(`${providerId}:`),
      `fallback lists provider ${providerId}`);
    for (const model of models) {
      assert.ok(appJs.includes(`"${model}"`),
        `fallback lists ${providerId} model ${model}`);
    }
  }
  for (const group of ["Ferrum", "Ferrum", "OpenAI GPT", "Claude", "Meta Muse", "Meta Muse Media",
    "Meta Muse Glimmer (local)", "xAI Grok", "Google Gemini", "DeepSeek", "GPT-OSS",
    "OpenRouter", "Ollama local", "Custom Gateway"]) {
    assert.ok(appJs.includes(`group: "${group}"`), `fallback group ${group}`);
  }
  // The three shipped copies of the UI must carry the same picker.
  for (const copy of ["docs", "website"]) {
    assert.equal(fs.readFileSync(path.join(root, copy, "app.js"), "utf8"), appJs,
      `${copy}/app.js in sync with public/app.js`);
    // docs/website index.html is the landing page, not the app.
    assert.match(fs.readFileSync(path.join(root, copy, "index.html"), "utf8"),
      /Download Spark Terminal/, `${copy}/index.html is the landing page`);
  }
});

test("picker groups models by family; local models stay in local categories", () => {
  // Jakob, 2026-12-24: Opus models under an Opus category, GPT in
  // the GPT area, Gemini with Gemini — display grouping only, the
  // option value still carries the real provider for routing/keys.
  const root = path.join(__dirname, "..");
  const appJs = fs.readFileSync(path.join(root, "public", "app.js"), "utf8");
  for (const category of ["Claude Opus", "Claude Sonnet", "Claude Fable", "Claude Haiku",
    "OpenAI GPT", "GPT-OSS", "Google Gemini", "Meta Muse", "Meta Muse Media",
    "xAI Grok", "DeepSeek", "Mistral",
    "Meta Muse Glimmer (local)", "Ollama local", "Custom Gateway"]) {
    assert.ok(appJs.includes(`"${category}"`), `picker category ${category}`);
  }
  assert.match(appJs, /if \(provider\.local\) return provider\.group/,
    "local models stay in their existing local categories");
  assert.match(appJs, /via OpenRouter/,
    "OpenRouter-routed copies keep their route label inside a family");
});

test("Apex Mini 5.5 server-side listed, $20/mo policy, talk warning", async () => {
  assert.deepEqual(DEFAULT_MODELS["ferrum-apex-mini"], ["ferrum-apex-mini-5.5"]);
  assert.match(PROVIDER_INFO["ferrum-apex-mini"].description, /server.*speaks by itself/i);
  assert.match(PROVIDER_INFO["ferrum-apex-mini"].description, /no Ollama/);
  assert.match(PROVIDER_INFO["ferrum-apex-mini"].description, /\$20\/month subscription, token usage counted and billed at the end of the year/);
  assert.match(PROVIDER_INFO["ferrum-apex-mini"].description, /might not talk well/);
  const total = Object.values(DEFAULT_MODELS).flat().length;
  assert.equal(total, 65, "64-model picker + Apex Mini 5.5");
  await withServer({ env: {} }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.notEqual(config.providers["ferrum-apex-mini"].local, true);
    assert.equal(config.providers["ferrum-apex-mini"].keyRequired, true, "early-access key is the credential");
  });
});

test("early-access key unlocks Apex Mini, wrong key blocked, feedback logged locally", async () => {
  const { earlyAccessHolder } = require("../server");
  assert.equal(earlyAccessHolder("wrong"), "");
  // Plain key is never in repo; hash-only check via endpoint with wrong key:
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spark-ea-"));
  const server = createSparkServer({ configPath: path.join(dir, "config.json"), env: {} });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const blocked = await fetch(`${base}/api/chat`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ provider: "ferrum-apex-mini", model: "ferrum-apex-mini-5.5", messages: [{role:"user",content:"hi"}] }) });
    assert.equal(blocked.status, 403);
    const bad = await fetch(`${base}/api/early-access`, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ key: "nope" }) });
    assert.equal(bad.status, 403);
    const cfg = await (await fetch(`${base}/api/config`)).json();
    assert.equal(cfg.earlyAccess.unlocked, false);
    const log = fs.readFileSync(path.join(dir, "feedback.jsonl"), "utf8");
    assert.match(log, /early_access_blocked/);
    assert.doesNotMatch(log, /"hi"/);
  } finally { server.close(); }
});

test("early-access unlock is a modal with lock badge and feedback link, no window.prompt", () => {
  const root = path.join(__dirname, "..");
  const appJs = fs.readFileSync(path.join(root, "public", "app.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
  const styles = fs.readFileSync(path.join(root, "public", "styles.css"), "utf8");
  assert.doesNotMatch(appJs, /window\.prompt/, "no browser prompt for the early-access key");
  assert.match(indexHtml, /<dialog id="early-access-dialog"/, "proper modal dialog");
  assert.match(indexHtml, /id="early-access-form"/);
  assert.match(indexHtml, /id="early-access-key" type="password"/, "key entry is masked");
  assert.match(appJs, /openEarlyAccessDialog/, "blocked send / locked pick opens the modal");
  assert.match(appJs, /fetch\("\/api\/early-access"/, "modal posts the key to the unlock endpoint");
  assert.match(appJs, /🔒 \$\{displayModel\} · early access/, "locked picker row shows lock + early access");
  assert.match(appJs, /early-access-badge/, "early access badge rendered when locked");
  assert.match(styles, /\.early-access-badge\{/, "badge is styled");
  assert.match(indexHtml, /id="feedback-link" href="https:\/\/github\.com\/howarthjakob4-prog\/spark-terminal\/issues"/,
    "feedback link present");
  assert.match(appJs, /"ferrum-apex", "ferrum-apex-mini"/, "Apex Mini row is in the picker order");
  for (const copy of ["docs", "website"]) {
    assert.equal(fs.readFileSync(path.join(root, copy, "app.js"), "utf8"), appJs, `${copy}/app.js in sync`);
    // docs/website index.html is the LANDING page (Jakob: the link must
    // show the website, not the Terminal app) with download, Q&A,
    // maintenance, key request and the $20/mo subscription policy.
    const landing = fs.readFileSync(path.join(root, copy, "index.html"), "utf8");
    assert.match(landing, /Request an early-access key/, `${copy} landing has key request`);
    assert.match(landing, /\$20\/month/, `${copy} landing states subscription policy`);
    assert.match(landing, /billed at the end of the year/, `${copy} landing states year-end token bill`);
    assert.match(landing, /no Ollama/, `${copy} landing says server-side, no Ollama`);
    assert.doesNotMatch(landing, /early-access-dialog/, `${copy} landing is not the Terminal app`);
  }
});
