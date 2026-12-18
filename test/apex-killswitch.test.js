const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSparkServer } = require("../server");
const { createKillSwitchServer } = require("../apex-killswitch/server");

const OWNER = "test-owner-token-value";

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}
async function close(server) {
  await new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
}

async function withKillSwitch(env, run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "apex-ks-"));
  const statePath = path.join(directory, "state.json");
  const server = createKillSwitchServer({ env, statePath });
  const baseUrl = await listen(server);
  try {
    await run(baseUrl, { directory, statePath });
  } finally {
    await close(server);
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

async function withTerminal(options, run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-global-"));
  const server = createSparkServer({ ...options, configPath: path.join(directory, "config.json") });
  const baseUrl = await listen(server);
  try {
    await run(baseUrl, directory);
  } finally {
    await close(server);
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

const apexChat = (baseUrl) => fetch(`${baseUrl}/api/chat`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ provider: "ferrum-apex", model: "ferrum-apex-6.1-4b", messages: [{ role: "user", content: "Hi" }] }),
});
const apexCommand = (baseUrl, command) => fetch(`${baseUrl}/api/apex/command`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ command }),
});

test("central switch: auth required, correct token flips, persists, version increments", async () => {
  await withKillSwitch({ APEX_OWNER_TOKEN: OWNER }, async (baseUrl, { statePath, directory }) => {
    assert.equal((await (await fetch(`${baseUrl}/health`)).json()).ok, true);
    let status = await (await fetch(`${baseUrl}/apex/status`)).json();
    assert.deepEqual(
      { enabled: status.enabled, disabled: status.disabled, version: status.version },
      { enabled: true, disabled: false, version: 0 },
    );
    // No token and wrong token are both refused; state unchanged.
    for (const headers of [{}, { Authorization: "Bearer wrong-token" }]) {
      const res = await fetch(`${baseUrl}/apex/disable`, { method: "POST", headers, body: "{}" });
      assert.equal(res.status, 401);
      assert.equal((await res.text()).includes(OWNER), false);
    }
    status = await (await fetch(`${baseUrl}/apex/status`)).json();
    assert.equal(status.disabled, false);

    const disabled = await (await fetch(`${baseUrl}/apex/disable`, {
      method: "POST",
      headers: { Authorization: `Bearer ${OWNER}`, "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "test disable" }),
    })).json();
    assert.equal(disabled.disabled, true);
    assert.equal(disabled.version, 1);
    assert.equal(disabled.reason, "test disable");
    assert.ok(disabled.updatedAt);

    // Persisted owner-only, and a fresh server reads it back.
    assert.equal(fs.statSync(statePath).mode & 0o777, 0o600);
    const audit = fs.readFileSync(path.join(directory, "apex-killswitch-audit.log"), "utf8");
    assert.match(audit, /disable -> disabled/);
    assert.equal(audit.includes(OWNER), false);

    const enabled = await (await fetch(`${baseUrl}/apex/enable`, {
      method: "POST",
      headers: { Authorization: `Bearer ${OWNER}` },
      body: "{}",
    })).json();
    assert.equal(enabled.enabled, true);
    assert.equal(enabled.version, 2);
  });
});

test("central switch: malformed state fails closed", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "apex-ks-bad-"));
  const statePath = path.join(directory, "state.json");
  fs.writeFileSync(statePath, "{not json");
  const server = createKillSwitchServer({ env: { APEX_OWNER_TOKEN: OWNER }, statePath });
  const baseUrl = await listen(server);
  try {
    const status = await (await fetch(`${baseUrl}/apex/status`)).json();
    assert.equal(status.disabled, true);
    assert.match(status.reason, /failing closed/);
  } finally {
    await close(server);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("terminal: global disabled blocks everyone even with endpoint configured", async () => {
  await withKillSwitch({ APEX_OWNER_TOKEN: OWNER }, async (ksUrl) => {
    await fetch(`${ksUrl}/apex/disable`, { method: "POST", headers: { Authorization: `Bearer ${OWNER}` }, body: "{}" });
    let providerCalls = 0;
    await withTerminal({
      env: {
        FERRUM_APEX_ENDPOINT: "https://apex.contained.example/v1",
        FERRUM_APEX_KILLSWITCH_URL: ksUrl,
      },
      fetchImpl: async (url, options) => {
        if (String(url).startsWith(ksUrl)) return fetch(url, options);
        providerCalls += 1;
        return new Response(JSON.stringify({ choices: [{ message: { content: "hi" } }], usage: { total_tokens: 3 } }), { status: 200 });
      },
    }, async (baseUrl) => {
      const configText = await (await fetch(`${baseUrl}/api/config`)).text();
      const apex = JSON.parse(configText).providers["ferrum-apex"];
      assert.equal(apex.globalDisabled, true);
      assert.equal(apex.available, false);
      assert.match(apex.status, /GLOBAL DISABLED BY OWNER/);
      assert.equal(configText.includes(OWNER), false);
      assert.equal(configText.includes(ksUrl), false);

      const chat = await apexChat(baseUrl);
      assert.equal(chat.status, 503);
      assert.match((await chat.json()).error, /GLOBAL DISABLED BY OWNER/);
      assert.equal(providerCalls, 0, "Apex endpoint never called while globally disabled");

      const status = await (await apexCommand(baseUrl, "status")).json();
      assert.match(status.message, /global: GLOBAL DISABLED BY OWNER/);
    });
  });
});

test("terminal: unreachable global check fails closed for Apex only", async () => {
  let providerCalls = 0;
  await withTerminal({
    env: {
      FERRUM_APEX_ENDPOINT: "https://apex.contained.example/v1",
      FERRUM_APEX_KILLSWITCH_URL: "https://killswitch.example",
      OPENROUTER_API_KEY: "test-openrouter-key",
    },
    fetchImpl: async (url) => {
      if (String(url).includes("killswitch.example")) throw new Error("unreachable");
      providerCalls += 1;
      return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }], usage: { total_tokens: 5 } }), { status: 200 });
    },
  }, async (baseUrl) => {
    const chat = await apexChat(baseUrl);
    assert.equal(chat.status, 503);
    assert.match((await chat.json()).error, /fails closed for Apex only/);
    assert.equal(providerCalls, 0);
    // Other models are unaffected.
    const other = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "openrouter", model: "openai/gpt-oss-20b:free", messages: [{ role: "user", content: "Hi" }] }),
    });
    assert.equal(other.status, 200);
  });
});

test("terminal: regular user cannot flip global; Jakob's terminal can", async () => {
  await withKillSwitch({ APEX_OWNER_TOKEN: OWNER }, async (ksUrl) => {
    const passthrough = async (url, options) => {
      if (String(url).startsWith(ksUrl)) return fetch(url, options);
      return new Response(JSON.stringify({ choices: [{ message: { content: "hi" } }], usage: { total_tokens: 3 } }), { status: 200 });
    };
    // Regular user: no owner token in env.
    await withTerminal({
      env: { FERRUM_APEX_ENDPOINT: "https://apex.contained.example/v1", FERRUM_APEX_KILLSWITCH_URL: ksUrl },
      fetchImpl: passthrough,
    }, async (baseUrl, directory) => {
      const result = await (await apexCommand(baseUrl, "disable")).json();
      assert.equal(result.scope, "local");
      assert.match(result.message, /owner-only/);
      const global = await (await fetch(`${ksUrl}/apex/status`)).json();
      assert.equal(global.disabled, false, "regular user did not flip the global switch");
      const audit = fs.readFileSync(path.join(directory, "apex-audit.log"), "utf8");
      assert.equal(audit.includes(OWNER), false);
    });
    // Jakob's terminal: owner token server-side only.
    await withTerminal({
      env: {
        FERRUM_APEX_ENDPOINT: "https://apex.contained.example/v1",
        FERRUM_APEX_KILLSWITCH_URL: ksUrl,
        FERRUM_APEX_OWNER_TOKEN: OWNER,
      },
      fetchImpl: passthrough,
    }, async (baseUrl, directory) => {
      const configText = await (await fetch(`${baseUrl}/api/config`)).text();
      assert.equal(configText.includes(OWNER), false, "owner token never in /api/config");
      const disabled = await (await apexCommand(baseUrl, "disable")).json();
      assert.equal(disabled.scope, "global");
      assert.match(disabled.message, /GLOBAL DISABLED BY OWNER/);
      assert.equal(disabled.apex.globalDisabled, true);
      assert.equal((await (await fetch(`${ksUrl}/apex/status`)).json()).disabled, true);

      const chat = await apexChat(baseUrl);
      assert.equal(chat.status, 503);

      const enabled = await (await apexCommand(baseUrl, "enable")).json();
      assert.equal(enabled.scope, "global");
      assert.equal((await (await fetch(`${ksUrl}/apex/status`)).json()).disabled, false);
      const audit = fs.readFileSync(path.join(directory, "apex-audit.log"), "utf8");
      assert.equal(audit.includes(OWNER), false, "owner token never in audit log");
    });
  });
});
