# Spark Terminal

A local AI workbench for OpenAI, Claude, OpenRouter, and Ollama, with a configurable daily Spark-token budget, a game-building studio, an MCP server for game-project tools, and an optional Nemotron Decision judge/router. OpenRouter gives access to hosted open models; Ollama runs models locally without an OpenAI or Claude account.

![Spark Terminal workbench preview](public/spark-terminal-preview.svg)

## Run locally

Requires Node.js 20 or newer. No package installation is needed.

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173), open Settings, and add a key for any hosted provider you want. Keys entered in Settings are saved in `~/.spark-terminal/config.json` with owner-only file permissions and are never returned to the browser. The app binds to localhost by default.

### Use open models without OpenAI or Claude

- **OpenRouter:** Add an OpenRouter API key in Settings and select an OpenRouter model. The default is `openai/gpt-oss-20b:free`; free model availability and provider terms can change.
- **Ollama:** Install Ollama, start its local server, and pull a model (for example, `ollama pull qwen2.5-coder:7b`). Select **Ollama (local)** in Spark; no API key or cloud account is needed. By default Spark connects to `http://127.0.0.1:11434`.

Optional environment settings:

- `SPARK_DAILY_TOKEN_LIMIT`: initial daily Spark-token cap (default `100000`, maximum `10000000`)
- `SPARK_CONFIG_PATH`: path for the local settings/key file
- `OPENROUTER_API_KEY`: optional OpenRouter key (can also be entered in Settings)
- `NVIDIA_API_KEY`: optional NVIDIA key for the Decision judge/router (can also be entered in Settings)
- `OLLAMA_BASE_URL`: Ollama server URL (default `http://127.0.0.1:11434`)
- `PORT`: local server port (default `4173`)
- `HOST`: server bind address (default `127.0.0.1`)

Spark tokens are the input and output tokens reported by the selected provider. The budget is shared across models and resets at midnight UTC; the server caps generated output against the remaining budget. Provider API usage is billed separately by the provider according to your account plan. Add/remove models in Settings using the model IDs supported by your provider. You can also set a workspace name and upload a local logo; branding is saved in this browser.

Conversation history stays in the current browser tab and is sent only to the selected provider when you submit a message. **Game Studio** can generate or fix a small standalone HTML game and preview it in a sandboxed iframe. The preview cannot access your API keys or make network requests.


## Decision judge/router (Nemotron Decision)

Spark Terminal can ask **NVIDIA Nemotron 3.5 Decision 8B** — NVIDIA's
decision model, not a Ferrum model — to judge each prompt before it is
sent: which Spark teammate should handle it (Onyx, Rune, Talon, or
escalate to you), what policy fits (allow, approval, or refuse), and
which tool category it needs. The model **recommends, never decides**:
deterministic hard rules in `decision.js` run first and cannot be
overridden by any score — sending, spending, deleting, and publishing
always need your approval; containment escape, key theft, child safety,
and credible harm are refused. Route confidence below 0.85 escalates
to you (tunable in `decision.js`), and "allow" needs at least 0.85
confidence with no hard-rule hit.

To enable it, add **your own NVIDIA API key** in Settings (provider:
"NVIDIA (Decision judge)"), or set `NVIDIA_API_KEY`. The key is stored
on this device with owner-only permissions like other provider keys and
is never returned to the browser. Without a key the judge is disabled,
the Terminal works as before, and the hard rules still protect you.

Honest status: this uses NVIDIA's hosted endpoint
(`integrate.api.nvidia.com`) as a development route. NVIDIA's free tier
records input/output and is a developer trial, not a commercial
license — do not send renter or private data through it until
commercial terms are checked. Decision calls are not counted against
your daily Spark-token budget; NVIDIA usage is billed under your own
NVIDIA account terms.

## MCP game tools

Spark includes a dependency-free MCP server that an MCP-compatible AI client can use to create and edit game projects. Add this to that client's MCP configuration, replacing the paths with your local paths:

```json
{
  "mcpServers": {
    "spark-game-studio": {
      "command": "node",
      "args": ["/absolute/path/to/spark-terminal/mcp-server.js"],
      "env": {
        "SPARK_GAMES_DIR": "/absolute/path/to/SparkGames"
      }
    }
  }
}
```

Available tools: `list_game_projects`, `create_game_project`, `read_game_file`, `write_game_file`, and `get_game_engine_guide`. Project starters are available for standalone HTML games, Roblox Studio (Luau), and Unreal Engine 5 (C++). The server only reads and writes supported source/document formats inside `SPARK_GAMES_DIR`; it does not run game code. Each person configures this local MCP server in their own MCP client.

## Test

```sh
npm test
```

## Rules, policy, and website

- [Spark Terminal Rules](RULES.md) — who can use the Terminal, safety,
  containment, keys, token budget, and game-tool rules.
- [Violation Policy](VIOLATION-POLICY.md) — graduated enforcement, immediate
  termination cases, screening/logging, and how appeals work.
- [Website](website/index.html) — a static page about Spark Terminal. Open
  `website/index.html` in a browser; no build step or server is needed.
