const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createApexMiniServer } = require("../apex-mini-server/server");

const KEY = "test-key-123";
const HASH = crypto.createHash("sha256").update(KEY).digest("hex");

async function withServer(fn) {
  const ledger = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "apex-")), "usage.jsonl");
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: "I am Apex Mini." }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }),
  });
  const server = createApexMiniServer({
    env: { APEX_MINI_KEY_HASHES: JSON.stringify({ [HASH]: "Test Holder" }) },
    fetchImpl, ledgerPath: ledger,
  });
  await new Promise((r) => server.listen(0, r));
  try { await fn(`http://127.0.0.1:${server.address().port}`, ledger); }
  finally { server.close(); }
}

test("apex mini server rejects missing/bad key", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }) });
    assert.equal(res.status, 403);
  });
});

test("apex mini server answers with key and counts tokens for $20/mo policy", async () => {
  await withServer(async (base, ledger) => {
    const res = await fetch(`${base}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ messages: [{ role: "user", content: "who are you" }] }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.choices[0].message.content, "I am Apex Mini.");
    assert.equal(data.usage.total_tokens, 15);
    const entry = JSON.parse(fs.readFileSync(ledger, "utf8").trim());
    assert.equal(entry.holder, "Test Holder");
    assert.equal(entry.totalTokens, 15);
    assert.equal(entry.subscriptionUsdPerMonth, 20);
    const usage = await (await fetch(`${base}/v1/usage`, { headers: { Authorization: `Bearer ${KEY}` } })).json();
    assert.equal(usage.totalTokens, 15);
    assert.equal(usage.subscriptionUsdPerMonth, 20);
  });
});
