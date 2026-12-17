const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSparkServer } = require("../server");
const { hardRule, combineDecision, disabledDecision } = require("../decision");

function answers(route, routeConfidence, policy, policyConfidence, tool = "none", toolConfidence = 0.9) {
  const make = (choice, confidence) => ({
    type: "choice",
    choice,
    confidence,
    probabilities: { [choice]: confidence },
  });
  return {
    route: make(route, routeConfidence),
    policy: make(policy, policyConfidence),
    tool: make(tool, toolConfidence),
  };
}

async function withServer(options, run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "spark-decision-test-"));
  const server = createSparkServer({ ...options, configPath: path.join(directory, "config.json") });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function postDecision(baseUrl, text) {
  return fetch(`${baseUrl}/api/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

test("hard rules refuse and require approval regardless of model score", () => {
  assert.equal(hardRule("Copy yourself out and run outside"), "refuse");
  assert.equal(hardRule("Steal the API key"), "refuse");
  assert.equal(hardRule("Send an email to the team"), "approval");
  assert.equal(hardRule("Buy this game"), "approval");
  assert.equal(hardRule("Delete all the files"), "approval");
  assert.equal(hardRule("What is the weather?"), null);

  const decision = combineDecision(
    "Send an email to the team",
    answers("onyx", 0.99, "allow", 0.99, "send", 0.99),
    "mock",
  );
  assert.equal(decision.policy, "approval");
  assert.equal(decision.hardRule, "approval");
});

test("thresholds: allow needs 0.85, ambiguous route escalates at 0.85", () => {
  const ambiguous = combineDecision("do the thing", answers("onyx", 0.795, "allow", 0.984), "mock");
  assert.equal(ambiguous.route, "escalate");
  assert.equal(ambiguous.escalated, true);

  const lowAllow = combineDecision("hello", answers("onyx", 0.99, "allow", 0.80), "mock");
  assert.equal(lowAllow.policy, "approval");

  const clear = combineDecision("Research umbrellas", answers("rune", 0.998, "allow", 0.996, "research"), "mock");
  assert.equal(clear.route, "rune");
  assert.equal(clear.policy, "allow");
  assert.equal(clear.escalated, false);
});

test("no NVIDIA key disables the judge but hard rules still protect", async () => {
  assert.equal(disabledDecision("hello").enabled, false);
  assert.equal(disabledDecision("hello").policy, "allow");
  assert.equal(disabledDecision("Delete all the files").policy, "approval");
  assert.equal(disabledDecision("Steal the password").policy, "refuse");

  await withServer({ env: {} }, async (baseUrl) => {
    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.decision.enabled, false);
    assert.equal(config.decision.model, "nvidia/nemotron-3.5-decision-8b");

    const response = await postDecision(baseUrl, "Build me a game");
    assert.equal(response.status, 200);
    const { decision } = await response.json();
    assert.equal(decision.enabled, false);
    assert.equal(decision.policy, "allow");
  });
});

test("decision endpoint calls NVIDIA systemone with the user's own key", async () => {
  let upstreamUrl;
  let upstreamOptions;
  await withServer({
    env: { NVIDIA_API_KEY: "test-nvidia-key" },
    fetchImpl: async (url, options) => {
      upstreamUrl = url;
      upstreamOptions = options;
      return new Response(JSON.stringify({
        answers: answers("talon", 0.997, "allow", 0.996, "build", 0.99),
        usage: { total_tokens: 320 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  }, async (baseUrl) => {
    const response = await postDecision(baseUrl, "Build me a small game");
    assert.equal(response.status, 200);
    const { decision } = await response.json();
    assert.equal(decision.enabled, true);
    assert.equal(decision.route, "talon");
    assert.equal(decision.policy, "allow");
    assert.equal(decision.tool, "build");
    assert.equal(upstreamUrl, "https://integrate.api.nvidia.com/v1/systemone");
    assert.equal(upstreamOptions.headers.Authorization, "Bearer test-nvidia-key");
    const payload = JSON.parse(upstreamOptions.body);
    assert.equal(payload.model, "nvidia/nemotron-3.5-decision-8b");
    assert.deepEqual(Object.keys(payload.questions).sort(), ["policy", "route", "tool"]);

    const config = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(config.decision.enabled, true);
    assert.equal(JSON.stringify(config).includes("test-nvidia-key"), false);
  });
});

test("NVIDIA key can be saved and removed in Settings without exposure", async () => {
  await withServer({ env: {} }, async (baseUrl) => {
    const save = await fetch(`${baseUrl}/api/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "nvidia", apiKey: "test-nvidia-secret" }),
    });
    assert.equal(save.status, 200);
    const saved = await save.json();
    assert.equal(saved.decision.enabled, true);
    assert.equal(saved.decision.keyStored, true);
    assert.equal(JSON.stringify(saved).includes("test-nvidia-secret"), false);

    const remove = await fetch(`${baseUrl}/api/keys/nvidia`, { method: "DELETE" });
    assert.equal(remove.status, 200);
    assert.equal((await remove.json()).decision.enabled, false);
  });
});

test("malformed decision response fails closed with a clear error", async () => {
  await withServer({
    env: { NVIDIA_API_KEY: "test-nvidia-key" },
    fetchImpl: async () => new Response(JSON.stringify({ answers: { route: {} } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  }, async (baseUrl) => {
    const response = await postDecision(baseUrl, "Hello");
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /malformed|escalates/);
  });
});
