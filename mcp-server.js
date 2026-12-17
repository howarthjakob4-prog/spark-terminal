#!/usr/bin/env node

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PROTOCOL_VERSION = "2024-11-05";
const MAX_FILE_BYTES = 256 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  ".html", ".css", ".js", ".json", ".lua", ".luau", ".md",
  ".cpp", ".h", ".cs", ".uproject",
]);
const GAMES_ROOT = path.resolve(process.env.SPARK_GAMES_DIR || path.join(os.homedir(), "SparkGames"));

function projectSlug(value) {
  if (typeof value !== "string") throw new Error("Project name is required.");
  const slug = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug || slug.length > 48) throw new Error("Project name must contain 1–48 letters or numbers.");
  return slug;
}

function ensureGamesRoot() {
  fs.mkdirSync(GAMES_ROOT, { recursive: true, mode: 0o700 });
  return fs.realpathSync(GAMES_ROOT);
}

function projectDirectory(name) {
  const root = ensureGamesRoot();
  const slug = projectSlug(name);
  const directory = path.join(root, slug);
  if (!directory.startsWith(`${root}${path.sep}`)) throw new Error("Project path is outside the games folder.");
  if (fs.existsSync(directory) && fs.lstatSync(directory).isSymbolicLink()) {
    throw new Error("Project folders cannot be symbolic links.");
  }
  return { root, slug, directory };
}

function resolveProjectFile(name, relativePath, { createDirectories = false } = {}) {
  if (typeof relativePath !== "string" || !relativePath.trim()) throw new Error("A relative file path is required.");
  const normalized = relativePath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || normalized.includes("\0")) throw new Error("Use a relative path inside the game project.");
  const pieces = normalized.split("/");
  if (pieces.some((piece) => !piece || piece === "." || piece === "..")) {
    throw new Error("File paths cannot contain empty, current, or parent-directory segments.");
  }
  const extension = path.extname(normalized).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error(`Unsupported file type "${extension || "(none)"}".`);
  }

  const project = projectDirectory(name);
  if (!fs.existsSync(project.directory)) throw new Error(`Game project "${project.slug}" does not exist.`);
  const projectStat = fs.lstatSync(project.directory);
  if (!projectStat.isDirectory() || projectStat.isSymbolicLink()) throw new Error("Project path is not a regular directory.");

  let current = project.directory;
  for (const piece of pieces.slice(0, -1)) {
    current = path.join(current, piece);
    if (!fs.existsSync(current)) {
      if (!createDirectories) throw new Error("File not found.");
      fs.mkdirSync(current, { mode: 0o755 });
    }
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Project paths cannot traverse symbolic links or non-directories.");
  }

  const file = path.join(current, pieces.at(-1));
  if (!file.startsWith(`${project.directory}${path.sep}`)) throw new Error("File path is outside the game project.");
  if (fs.existsSync(file)) {
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Only regular project files can be accessed.");
  }
  return file;
}

function htmlStarter() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Spark Crystal Run</title>
  <style>
    * { box-sizing: border-box }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #101725; color: #e8f2ff; font: 16px system-ui, sans-serif }
    main { width: min(94vw, 760px); text-align: center }
    canvas { display: block; width: 100%; border: 1px solid #38506b; border-radius: 12px; background: linear-gradient(#1b3350, #111b2c); touch-action: none }
    p { color: #a9bdd3 }
    strong { color: #94e5ff }
  </style>
</head>
<body>
  <main>
    <h1>Crystal Run</h1>
    <p>Move with <strong>← →</strong> or <strong>A / D</strong>. Collect all the crystals!</p>
    <canvas id="game" width="720" height="420" aria-label="Crystal Run game"></canvas>
    <p id="score">Crystals: 0 / 8</p>
  </main>
  <script>
    const canvas = document.querySelector("#game");
    const ctx = canvas.getContext("2d");
    const player = { x: 70, y: 340, width: 30, height: 34, speed: 5 };
    const keys = new Set();
    const crystals = Array.from({ length: 8 }, (_, i) => ({
      x: 130 + i * 75, y: 80 + (i % 3) * 55, collected: false
    }));
    let score = 0;
    addEventListener("keydown", event => {
      if (["ArrowLeft", "ArrowRight", "a", "d", "A", "D"].includes(event.key)) event.preventDefault();
      keys.add(event.key.toLowerCase());
    });
    addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
    function frame() {
      if (keys.has("arrowleft") || keys.has("a")) player.x -= player.speed;
      if (keys.has("arrowright") || keys.has("d")) player.x += player.speed;
      player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#294564";
      ctx.fillRect(0, 375, canvas.width, 45);
      for (const crystal of crystals) {
        if (crystal.collected) continue;
        ctx.fillStyle = "#8de4ff";
        ctx.beginPath();
        ctx.moveTo(crystal.x, crystal.y - 12);
        ctx.lineTo(crystal.x + 10, crystal.y);
        ctx.lineTo(crystal.x, crystal.y + 12);
        ctx.lineTo(crystal.x - 10, crystal.y);
        ctx.closePath();
        ctx.fill();
        if (player.x < crystal.x + 12 && player.x + player.width > crystal.x - 12 &&
            player.y < crystal.y + 12 && player.y + player.height > crystal.y - 12) {
          crystal.collected = true;
          score++;
          document.querySelector("#score").textContent = "Crystals: " + score + " / " + crystals.length;
        }
      }
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(player.x, player.y, player.width, player.height);
      if (score === crystals.length) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 30px system-ui";
        ctx.textAlign = "center";
        ctx.fillText("You did it!", canvas.width / 2, 220);
      } else {
        requestAnimationFrame(frame);
      }
    }
    frame();
  </script>
</body>
</html>
`;
}

function robloxFiles() {
  return {
    "README.md": `# Roblox Crystal Collector

Starter project for Roblox Studio. Create a new Baseplate experience, then add the scripts below in the matching services:

- \`src/ServerScriptService/Main.server.lua\` → ServerScriptService (Script)
- \`src/StarterPlayer/StarterPlayerScripts/Main.client.lua\` → StarterPlayer > StarterPlayerScripts (LocalScript)

The server creates a Coins leaderboard and collectible crystals. The client adds a small HUD. Test with **Play** in Studio.
`,
    "src/ServerScriptService/Main.server.lua": `local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")

local function setupPlayer(player)
    local leaderstats = Instance.new("Folder")
    leaderstats.Name = "leaderstats"
    leaderstats.Parent = player

    local coins = Instance.new("IntValue")
    coins.Name = "Crystals"
    coins.Value = 0
    coins.Parent = leaderstats
end

Players.PlayerAdded:Connect(setupPlayer)
for _, player in Players:GetPlayers() do
    if not player:FindFirstChild("leaderstats") then
        setupPlayer(player)
    end
end

local function spawnCrystal()
    local crystal = Instance.new("Part")
    crystal.Name = "SparkCrystal"
    crystal.Shape = Enum.PartType.Ball
    crystal.Size = Vector3.new(2, 2, 2)
    crystal.Material = Enum.Material.Neon
    crystal.Color = Color3.fromRGB(105, 220, 255)
    crystal.Anchored = true
    crystal.CanCollide = false
    crystal.Position = Vector3.new(math.random(-42, 42), 4, math.random(-42, 42))
    crystal.Parent = Workspace

    local collected = false
    crystal.Touched:Connect(function(hit)
        if collected then return end
        local character = hit:FindFirstAncestorOfClass("Model")
        local player = character and Players:GetPlayerFromCharacter(character)
        local coins = player and player:FindFirstChild("leaderstats")
            and player.leaderstats:FindFirstChild("Crystals")
        if not coins then return end

        collected = true
        coins.Value += 1
        crystal:Destroy()
    end)

    task.delay(18, function()
        if crystal.Parent then crystal:Destroy() end
    end)
end

while true do
    spawnCrystal()
    task.wait(2)
end
`,
    "src/StarterPlayer/StarterPlayerScripts/Main.client.lua": `local Players = game:GetService("Players")
local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local gui = Instance.new("ScreenGui")
gui.Name = "SparkHUD"
gui.ResetOnSpawn = false
gui.Parent = playerGui

local label = Instance.new("TextLabel")
label.Name = "CrystalCount"
label.Size = UDim2.fromOffset(220, 48)
label.Position = UDim2.fromOffset(20, 20)
label.BackgroundColor3 = Color3.fromRGB(18, 27, 40)
label.BackgroundTransparency = 0.1
label.TextColor3 = Color3.fromRGB(141, 220, 255)
label.TextScaled = true
label.Font = Enum.Font.GothamBold
label.Text = "Crystals: 0"
label.Parent = gui

local function watchStats()
    local stats = player:WaitForChild("leaderstats")
    local crystals = stats:WaitForChild("Crystals")
    local function update()
        label.Text = "Crystals: " .. crystals.Value
    end
    update()
    crystals:GetPropertyChangedSignal("Value"):Connect(update)
end

watchStats()
`,
  };
}

function unrealFiles() {
  return {
    "README.md": `# Spark Arena (Unreal Engine 5)

Open \`SparkArena.uproject\` in Unreal Engine 5. The starter includes a game module and a minimal game mode. Add a map and assets in the Unreal Editor, then set the map in Project Settings → Maps & Modes.
`,
    "SparkArena.uproject": JSON.stringify({
      FileVersion: 3,
      EngineAssociation: "",
      Category: "",
      Description: "Spark Arena starter project",
      Modules: [{ Name: "SparkGame", Type: "Runtime", LoadingPhase: "Default" }],
    }, null, 2) + "\n",
    "Source/SparkGame/SparkGame.Build.cs": `using UnrealBuildTool;

public class SparkGame : ModuleRules
{
    public SparkGame(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore" });
    }
}
`,
    "Source/SparkGame/Public/SparkGameMode.h": `#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "SparkGameMode.generated.h"

UCLASS()
class SPARKGAME_API ASparkGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    ASparkGameMode();
};
`,
    "Source/SparkGame/Private/SparkGameMode.cpp": `#include "SparkGameMode.h"

ASparkGameMode::ASparkGameMode()
{
    PrimaryActorTick.bCanEverTick = false;
}
`,
    "Source/SparkGame.Target.cs": `using UnrealBuildTool;
using System.Collections.Generic;

public class SparkGameTarget : TargetRules
{
    public SparkGameTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        ExtraModuleNames.Add("SparkGame");
    }
}
`,
    "Source/SparkGameEditor.Target.cs": `using UnrealBuildTool;
using System.Collections.Generic;

public class SparkGameEditorTarget : TargetRules
{
    public SparkGameEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        ExtraModuleNames.Add("SparkGame");
    }
}
`,
  };
}

function createProject({ name, engine, description = "" }) {
  const templates = { html: htmlStarter, roblox: robloxFiles, unreal: unrealFiles };
  if (!Object.hasOwn(templates, engine)) throw new Error("Engine must be html, roblox, or unreal.");
  const project = projectDirectory(name);
  if (fs.existsSync(project.directory)) throw new Error(`Project "${project.slug}" already exists.`);
  fs.mkdirSync(project.directory, { recursive: false, mode: 0o755 });

  const files = engine === "html"
    ? { "index.html": templates.html(), "README.md": "# Spark Web Game\n\nOpen `index.html` in a browser. This starter is self-contained and uses the Canvas API.\n" }
    : templates[engine]();
  files["spark-game.json"] = JSON.stringify({
    name: project.slug,
    engine,
    description: String(description).slice(0, 500),
    createdAt: new Date().toISOString(),
  }, null, 2) + "\n";

  for (const [relativePath, content] of Object.entries(files)) {
    const destination = resolveProjectFile(project.slug, relativePath, { createDirectories: true });
    fs.writeFileSync(destination, content, { encoding: "utf8", mode: 0o644, flag: "wx" });
  }
  return { project: project.slug, engine, directory: project.directory, files: Object.keys(files) };
}

function listProjects() {
  const root = ensureGamesRoot();
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => {
      try {
        const metadata = JSON.parse(fs.readFileSync(path.join(root, entry.name, "spark-game.json"), "utf8"));
        return { name: entry.name, engine: metadata.engine, description: metadata.description || "" };
      } catch {
        return { name: entry.name, engine: "unknown", description: "" };
      }
    });
}

function writeGameFile({ projectName, relativePath, content }) {
  if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
    throw new Error(`File content must be text no larger than ${MAX_FILE_BYTES} bytes.`);
  }
  const destination = resolveProjectFile(projectName, relativePath, { createDirectories: true });
  const temporary = `${destination}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, content, { encoding: "utf8", mode: 0o644 });
  fs.renameSync(temporary, destination);
  return { project: projectSlug(projectName), file: relativePath, bytes: Buffer.byteLength(content, "utf8") };
}

function readGameFile({ projectName, relativePath }) {
  const file = resolveProjectFile(projectName, relativePath);
  const stat = fs.statSync(file);
  if (stat.size > MAX_FILE_BYTES) throw new Error(`File is larger than ${MAX_FILE_BYTES} bytes.`);
  return { project: projectSlug(projectName), file: relativePath, content: fs.readFileSync(file, "utf8") };
}

const TOOL_DEFINITIONS = [
  {
    name: "list_game_projects",
    description: "List game projects in the Spark Games workspace.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "create_game_project",
    description: "Create a starter game project for a browser game, Roblox Studio, or Unreal Engine 5.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Project name; converted to a safe folder name." },
        engine: { type: "string", enum: ["html", "roblox", "unreal"], description: "Target platform." },
        description: { type: "string", description: "Short game concept." },
      },
      required: ["name", "engine"],
      additionalProperties: false,
    },
  },
  {
    name: "read_game_file",
    description: "Read a source or documentation file from a Spark game project.",
    inputSchema: {
      type: "object",
      properties: {
        projectName: { type: "string" },
        relativePath: { type: "string", description: "Path relative to the project folder." },
      },
      required: ["projectName", "relativePath"],
      additionalProperties: false,
    },
  },
  {
    name: "write_game_file",
    description: "Create or update a game source/document file inside a Spark project. Supported files include HTML, CSS, JS, Luau, C++, C#, JSON, and Markdown.",
    inputSchema: {
      type: "object",
      properties: {
        projectName: { type: "string" },
        relativePath: { type: "string", description: "Relative project path; traversal and symlinks are rejected." },
        content: { type: "string", description: "Full replacement file content, up to 256 KB." },
      },
      required: ["projectName", "relativePath", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "get_game_engine_guide",
    description: "Get workflow guidance for creating, testing, and fixing a browser, Roblox, or Unreal game.",
    inputSchema: {
      type: "object",
      properties: { engine: { type: "string", enum: ["html", "roblox", "unreal"] } },
      required: ["engine"],
      additionalProperties: false,
    },
  },
];

function engineGuide(engine) {
  const guides = {
    html: "Use a self-contained HTML/CSS/JavaScript game. Create a project, edit index.html, then open the file in a browser. Spark Game Studio previews generated HTML in a sandboxed iframe.",
    roblox: "Create a Roblox Studio Baseplate project. Put server logic in ServerScriptService Scripts and client UI/input LocalScripts in StarterPlayerScripts. Use Luau, validate remote input on the server, and test with Studio's Play/Test controls.",
    unreal: "Open the generated .uproject in Unreal Engine 5. Use C++ classes under Source/SparkGame, build through the Unreal Editor or your platform's Unreal build tools, and test in PIE (Play In Editor). Add assets and maps in the editor.",
  };
  if (!Object.hasOwn(guides, engine)) throw new Error("Engine must be html, roblox, or unreal.");
  return { engine, guide: guides[engine] };
}

async function callTool(name, args) {
  switch (name) {
    case "list_game_projects":
      return listProjects();
    case "create_game_project":
      return createProject(args);
    case "read_game_file":
      return readGameFile(args);
    case "write_game_file":
      return writeGameFile(args);
    case "get_game_engine_guide":
      return engineGuide(args.engine);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function sendMessage(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handleMessage(message) {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    if (message?.id !== undefined) sendMessage(jsonRpcError(message.id, -32600, "Invalid JSON-RPC request."));
    return;
  }
  if (message.method.startsWith("notifications/")) return;
  if (message.id === undefined) return;

  try {
    let result;
    switch (message.method) {
      case "initialize":
        result = {
          protocolVersion: message.params?.protocolVersion === PROTOCOL_VERSION
            ? message.params.protocolVersion
            : PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: "spark-game-studio", version: "1.0.0" },
        };
        break;
      case "ping":
        result = {};
        break;
      case "tools/list":
        result = { tools: TOOL_DEFINITIONS };
        break;
      case "tools/call": {
        const name = message.params?.name;
        const args = message.params?.arguments || {};
        if (!TOOL_DEFINITIONS.some((tool) => tool.name === name)) {
          result = { content: [{ type: "text", text: `Unknown tool "${name}".` }], isError: true };
          break;
        }
        try {
          const output = await callTool(name, args);
          result = { content: [{ type: "text", text: JSON.stringify(output, null, 2) }] };
        } catch (error) {
          result = { content: [{ type: "text", text: error.message }], isError: true };
        }
        break;
      }
      default:
        sendMessage(jsonRpcError(message.id, -32601, `Method not found: ${message.method}`));
        return;
    }
    sendMessage({ jsonrpc: "2.0", id: message.id, result });
  } catch (error) {
    sendMessage(jsonRpcError(message.id, -32603, error.message || "Internal error."));
  }
}

let inputBuffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  inputBuffer += chunk;
  let newline;
  while ((newline = inputBuffer.indexOf("\n")) !== -1) {
    const line = inputBuffer.slice(0, newline);
    inputBuffer = inputBuffer.slice(newline + 1);
    if (!line.trim()) continue;
    try {
      void handleMessage(JSON.parse(line));
    } catch (error) {
      sendMessage(jsonRpcError(null, -32700, `Parse error: ${error.message}`));
    }
  }
});
process.stdin.on("end", () => {
  if (inputBuffer.trim()) {
    try {
      void handleMessage(JSON.parse(inputBuffer));
    } catch (error) {
      sendMessage(jsonRpcError(null, -32700, `Parse error: ${error.message}`));
    }
  }
});
