const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSparkServer } = require("../server");

async function withServer(options, run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-terminal-test-"));
  const server = createSparkServer({ ...options, configPath: path.join(directory, "config.json") });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test("configuration exposes provider availability and default Spark-token cap", async () => {
  await withServer({ env: {} }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/config`);
    const config = await response.json();
    assert.equal(response.status, 200);
    assert.equal(config.providers.openai.available, false);
    assert.equal(config.providers.anthropic.available, false);
    assert.equal(config.providers.openrouter.available, false);
    assert.equal(config.providers.ollama.available, true);
    assert.equal(config.providers.ollama.local, true);
    assert.equal(config.providers.ollama.keyRequired, false);
    assert.equal(config.usage.limit, 100000);
    assert.equal(config.usage.tokens, 0);
  });
});

test("OpenRouter uses its API key, slash-style model IDs, and token usage", async () => {
  let upstreamUrl;
  let upstreamOptions;
  await withServer({
    env: { OPENROUTER_API_KEY: "test-openrouter-key" },
    fetchImpl: async (url, options) => {
      upstreamUrl = url;
      upstreamOptions = options;
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Open model response." } }],
        usage: { total_tokens: 27 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  }, async (baseUrl) => {
    const addModel = await fetch(`${baseUrl}/api/models`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openrouter", model: "meta-llama/llama-3.3-70b-instruct:free" }),
    });
    assert.equal(addModel.status, 200);

    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openrouter",
        model: "meta-llama/llama-3.3-70b-instruct:free",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.text, "Open model response.");
    assert.equal(result.usage.tokens, 27);
    assert.equal(upstreamUrl, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(upstreamOptions.headers.Authorization, "Bearer test-openrouter-key");
    assert.equal(JSON.parse(upstreamOptions.body).model, "meta-llama/llama-3.3-70b-instruct:free");
    const removeModel = await fetch(
      `${baseUrl}/api/models/openrouter/${encodeURIComponent("meta-llama/llama-3.3-70b-instruct:free")}`,
      { method: "DELETE" },
    );
    assert.equal(removeModel.status, 200);
  });
});

test("Ollama works without an API key and counts local token usage", async () => {
  let upstreamUrl;
  let upstreamPayload;
  await withServer({
    env: { OLLAMA_BASE_URL: "http://ollama.local:11434/" },
    fetchImpl: async (url, options) => {
      upstreamUrl = url;
      upstreamPayload = JSON.parse(options.body);
      return new Response(JSON.stringify({
        message: { content: "Local model response." },
        prompt_eval_count: 14,
        eval_count: 9,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "ollama",
        model: "qwen2.5-coder:7b",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.text, "Local model response.");
    assert.equal(result.tokens, 23);
    assert.equal(upstreamUrl, "http://ollama.local:11434/api/chat");
    assert.equal(upstreamPayload.options.num_predict > 0, true);
  });
});

test("daily Spark-token limit can be changed and provider usage is tracked", async () => {
  let providerCalls = 0;
  await withServer({
    env: { OPENAI_API_KEY: "test-key", SPARK_DAILY_TOKEN_LIMIT: "100" },
    fetchImpl: async () => {
      providerCalls += 1;
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Hello from the model." } }],
        usage: { total_tokens: 32 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  }, async (baseUrl) => {
    const settings = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyLimit: 40 }),
    });
    assert.equal(settings.status, 200);

    const request = () => fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openai",
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const first = await request();
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.equal(firstBody.text, "Hello from the model.");
    assert.equal(firstBody.tokens, 32);
    assert.equal(firstBody.usage.tokens, 32);
    assert.equal(firstBody.usage.limit, 40);

    const second = await request();
    assert.equal(second.status, 429);
    assert.equal(providerCalls, 1);
  });
});

test("invalid limits and missing provider keys return clear errors", async () => {
  await withServer({ env: {} }, async (baseUrl) => {
    const invalid = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyLimit: 0 }),
    });
    assert.equal(invalid.status, 400);

    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "anthropic",
        model: "claude-haiku-4-5-20251001",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /Claude API key in settings/);
  });
});

test("API keys and custom models persist locally without exposing key material", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-terminal-persist-test-"));
  const configPath = path.join(directory, "config.json");
  let server = createSparkServer({
    env: { SPARK_DAILY_TOKEN_LIMIT: "100" },
    configPath,
    fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ message: { content: "Persisted usage." } }],
      usage: { total_tokens: 35 },
    }), { status: 200, headers: { "Content-Type": "application/json" } }),
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const keyResponse = await fetch(`${baseUrl}/api/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", apiKey: "test-secret-key-value" }),
    });
    assert.equal(keyResponse.status, 200);

    const modelResponse = await fetch(`${baseUrl}/api/models`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openai", model: "gpt-test-model" }),
    });
    assert.equal(modelResponse.status, 200);
    const removeModel = await fetch(`${baseUrl}/api/models/openai/gpt-test-model`, { method: "DELETE" });
    assert.equal(removeModel.status, 200);

    const chatResponse = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openai",
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    assert.equal(chatResponse.status, 200);

    const configResponse = await fetch(`${baseUrl}/api/config`);
    const config = await configResponse.json();
    assert.equal(config.providers.openai.available, true);
    assert.equal(config.providers.openai.keyStored, true);
    assert.equal(config.providers.openai.models[0], "gpt-6.3-astra");
    assert.equal(config.providers.openai.models.at(-1), "gpt-4o-mini");
    assert.equal(JSON.stringify(config).includes("test-secret-key-value"), false);
    assert.equal(fs.statSync(configPath).mode & 0o777, 0o600);
    assert.equal(JSON.parse(fs.readFileSync(configPath, "utf8")).apiKeys.openai, "test-secret-key-value");

    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    server = createSparkServer({ env: {}, configPath });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const restartedResponse = await fetch(`http://127.0.0.1:${server.address().port}/api/config`);
    const restartedConfig = await restartedResponse.json();
    assert.equal(restartedConfig.usage.tokens, 35);
    assert.equal(restartedConfig.usage.limit, 100);
    assert.equal(restartedConfig.providers.openai.available, true);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("Ferrum Apex 6.1 is private, contained, and locked by default", async () => {
  let providerCalls = 0;
  await withServer({
    env: {},
    fetchImpl: async () => { providerCalls += 1; throw new Error("must not be called"); },
  }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    const apex = config.providers["ferrum-apex"];
    assert.equal(apex.label, "Ferrum Apex 6.1 · Private");
    assert.equal(apex.private, true);
    assert.equal(apex.contained, true);
    assert.equal(apex.locked, true);
    assert.equal(apex.available, false);
    assert.deepEqual(apex.models, ["ferrum-apex-6.1-4b"]);
    assert.match(apex.status, /unlocks after r12 scoring/);

    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "ferrum-apex",
        model: "ferrum-apex-6.1-4b",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /private and contained.*locked/s);
    assert.equal(providerCalls, 0);

    // Apex takes no user key and its model cannot be added/removed.
    const key = await fetch(`${baseUrl}/api/keys`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "ferrum-apex", apiKey: "test-secret-value" }),
    });
    assert.equal(key.status, 400);
    const add = await fetch(`${baseUrl}/api/models`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "ferrum-apex", model: "other" }),
    });
    assert.equal(add.status, 400);
    const remove = await fetch(`${baseUrl}/api/models/ferrum-apex/ferrum-apex-6.1-4b`, { method: "DELETE" });
    assert.equal(remove.status, 404);
  });
});

test("configured Apex endpoint proxies server-side without exposing token or endpoint", async () => {
  let upstreamUrl; let upstreamOptions;
  await withServer({
    env: {
      FERRUM_APEX_ENDPOINT: "https://apex.contained.example/v1",
      FERRUM_APEX_TOKEN: "test-apex-token-value",
    },
    fetchImpl: async (url, options) => {
      upstreamUrl = url; upstreamOptions = options;
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Contained reply." } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  }, async (baseUrl) => {
    const configText = await (await fetch(`${baseUrl}/api/config`)).text();
    assert.equal(configText.includes("test-apex-token-value"), false);
    assert.equal(configText.includes("apex.contained.example"), false);
    const apex = JSON.parse(configText).providers["ferrum-apex"];
    assert.equal(apex.private, true);
    assert.equal(apex.locked, false);
    assert.equal(apex.available, true);

    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "ferrum-apex",
        model: "ferrum-apex-6.1-4b",
        messages: [{ role: "user", content: "Hi" }],
      }),
    });
    const result = await chat.json();
    assert.equal(chat.status, 200);
    assert.equal(result.text, "Contained reply.");
    assert.equal(result.tokens, 15);
    assert.equal(result.usage.tokens, 15);
    assert.equal(upstreamUrl, "https://apex.contained.example/v1/chat/completions");
    assert.equal(JSON.parse(upstreamOptions.body).model, "ferrum-apex-6.1-4b");
    assert.equal(JSON.stringify(result).includes("test-apex-token-value"), false);
  });
});

test("owner /apex disable kill switch blocks even a configured endpoint; enable restores locked door", async () => {
  let providerCalls = 0;
  await withServer({
    env: { FERRUM_APEX_ENDPOINT: "https://apex.contained.example/v1", FERRUM_APEX_TOKEN: "test-apex-token-value" },
    fetchImpl: async () => {
      providerCalls += 1;
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Contained reply." } }],
        usage: { total_tokens: 3 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  }, async (baseUrl) => {
    const command = async (cmd) => {
      const res = await fetch(`${baseUrl}/api/apex/command`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cmd }),
      });
      return { status: res.status, body: await res.json() };
    };
    const chat = () => fetch(`${baseUrl}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "ferrum-apex", model: "ferrum-apex-6.1-4b", messages: [{ role: "user", content: "Hi" }] }),
    });

    assert.equal((await command("status")).body.apex.disabled, false);
    const disabled = await command("disable");
    assert.equal(disabled.status, 200);
    assert.equal(disabled.body.apex.disabled, true);
    assert.equal(disabled.body.apex.available, false);
    assert.match(disabled.body.apex.status, /Disabled by owner/);

    const blocked = await chat();
    assert.equal(blocked.status, 503);
    assert.match((await blocked.json()).error, /disabled by the owner/);
    assert.equal(providerCalls, 0, "commands and blocked chat never reach a provider");

    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.providers["ferrum-apex"].disabled, true);

    const enabled = await command("enable");
    assert.equal(enabled.body.apex.disabled, false);
    assert.equal(enabled.body.apex.available, true, "door re-opens to configured contained endpoint");
    assert.equal((await chat()).status, 200);
    assert.equal(providerCalls, 1);

    assert.equal((await command("bogus")).status, 400);
  });
});

test("owner disable persists across restart and enable without endpoint stays locked", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-apex-persist-"));
  const configPath = path.join(directory, "config.json");
  let server = createSparkServer({ env: {}, configPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await fetch(`${baseUrl}/api/apex/command`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "disable" }),
    });
    await new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
    server = createSparkServer({ env: {}, configPath });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    let apex = (await (await fetch(`${baseUrl}/api/config`)).json()).providers["ferrum-apex"];
    assert.equal(apex.disabled, true, "kill switch persisted in owner-only config");

    const enabled = await (await fetch(`${baseUrl}/api/apex/command`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: "enable" }),
    })).json();
    apex = enabled.apex;
    assert.equal(apex.disabled, false);
    assert.equal(apex.locked, true, "enable alone does not unlock or make Apex live");
    assert.equal(apex.available, false);

    const audit = fs.readFileSync(path.join(directory, "apex-audit.log"), "utf8");
    assert.match(audit, /\/apex disable -> local:disabled/);
    assert.match(audit, /\/apex enable -> local:locked/);
    assert.equal(audit.includes("token"), false);
  } finally {
    await new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
