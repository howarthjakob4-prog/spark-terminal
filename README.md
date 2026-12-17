# Spark Terminal

A local AI workbench for OpenAI, Claude, OpenRouter, and Ollama, with a configurable daily Spark-token budget, a game-building studio, and an MCP server for game-project tools. OpenRouter gives access to hosted open models; Ollama runs models locally without an OpenAI or Claude account.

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
- `OLLAMA_BASE_URL`: Ollama server URL (default `http://127.0.0.1:11434`)
- `PORT`: local server port (default `4173`)
- `HOST`: server bind address (default `127.0.0.1`)

Spark tokens are the input and output tokens reported by the selected provider. The budget is shared across models and resets at midnight UTC; the server caps generated output against the remaining budget. Provider API usage is billed separately by the provider according to your account plan. Add/remove models in Settings using the model IDs supported by your provider. You can also set a workspace name and upload a local logo; branding is saved in this browser.

Conversation history stays in the current browser tab and is sent only to the selected provider when you submit a message. **Game Studio** can generate or fix a small standalone HTML game and preview it in a sandboxed iframe. The preview cannot access your API keys or make network requests.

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
