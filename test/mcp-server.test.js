const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("MCP server creates and edits game projects while rejecting traversal", async () => {
  const gamesRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spark-mcp-test-"));
  const child = spawn(process.execPath, [path.join(__dirname, "..", "mcp-server.js")], {
    env: { ...process.env, SPARK_GAMES_DIR: gamesRoot },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const requests = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "create_game_project", arguments: { name: "Crystal Run", engine: "html" } },
    },
    {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "write_game_file",
        arguments: { projectName: "crystal-run", relativePath: "src/game.js", content: "console.log('ready');" },
      },
    },
    {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "read_game_file",
        arguments: { projectName: "crystal-run", relativePath: "src/game.js" },
      },
    },
    {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "write_game_file",
        arguments: { projectName: "crystal-run", relativePath: "../escape.js", content: "nope" },
      },
    },
    {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "create_game_project", arguments: { name: "Roblox Obby", engine: "roblox" } },
    },
    {
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: { name: "create_game_project", arguments: { name: "Spark Arena", engine: "unreal" } },
    },
  ];

  try {
    const output = await new Promise((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.once("error", reject);
      child.once("close", (code) => {
        if (code !== 0) reject(new Error(`MCP process exited ${code}: ${stderr}`));
        else resolve(stdout);
      });
      child.stdin.end(`${requests.map((request) => JSON.stringify(request)).join("\n")}\n`);
    });

    const responses = output.trim().split("\n").map((line) => JSON.parse(line));
    const byId = new Map(responses.map((response) => [response.id, response]));
    assert.equal(byId.get(1).result.serverInfo.name, "spark-game-studio");
    assert.ok(byId.get(2).result.tools.some((tool) => tool.name === "create_game_project"));
    assert.match(byId.get(3).result.content[0].text, /"engine": "html"/);
    assert.match(byId.get(5).result.content[0].text, /console\.log\('ready'\)/);
    assert.equal(byId.get(6).result.isError, true);
    assert.ok(fs.existsSync(path.join(gamesRoot, "crystal-run", "index.html")));
    assert.ok(fs.existsSync(path.join(gamesRoot, "roblox-obby", "src", "ServerScriptService", "Main.server.lua")));
    assert.ok(fs.existsSync(path.join(gamesRoot, "spark-arena", "SparkArena.uproject")));
    assert.equal(fs.existsSync(path.join(gamesRoot, "escape.js")), false);
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(gamesRoot, { recursive: true, force: true });
  }
});
