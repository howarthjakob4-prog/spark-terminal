# Spark Terminal

A local AI workbench with a grouped model picker — Ferrum Apex 6.1 · Private, the full OpenAI GPT and Claude catalogs, Meta Muse (chat + Image/Video media + Glimmer 1.5 local), xAI Grok, Google Gemini, DeepSeek, GPT-OSS, OpenRouter, Ollama, and a Custom Gateway you configure — — plus Ferrum's own **Ferrum Apex 6.1 · Private** model entry (contained and locked, see below) — with a configurable daily Spark-token budget, a game-building studio, an MCP server for game-project tools, and an optional Nemotron Decision judge/router. OpenRouter gives access to hosted open models; Ollama runs models locally without an OpenAI or Claude account.

![Spark Terminal workbench preview](public/spark-terminal-preview.svg)

## Models in Spark Terminal

> ⚠ **Ferrum is not affiliated with or endorsed by OpenAI, Anthropic, xAI, Google, DeepSeek, Meta, or other model providers.** Company and model names belong to their owners and are shown only to identify whose model you are selecting. Providers are identified by name only below — no logos. **Listing a model is not access** — hosted models stay disabled as "key needed" until you add your own paid provider key in Settings; your key/account decides what actually runs.

| Company | Models in the picker | What it is | Credits |
|---|---|---|---|
| `Ferrum` | Ferrum Apex 6.1 (4B) · Private | Ferrum's own contained model — private and locked until r12 scoring + Jakob's verdict. Weights never ship; no user key. | Normal |
| `OpenAI` | GPT-6.3 Astra, GPT-6.2 Astra/Sol, GPT-6.1 Sol/Terra, GPT-6 Astra/Sol/Luna, GPT-4o mini | Frontier reasoning, coding and agents. Your own paid OpenAI key needed. | Normal |
| `Anthropic` | Claude Fable 5.2, Opus/Sonnet/Haiku 5.5, Fable 5.1, Opus/Sonnet 5, Haiku 4.5 | Long-form writing, analysis and coding. Your own paid Anthropic key needed. | Normal |
| `Meta` | Muse Wonder 1.0, Muse Spark 1.3/1.2/1.1, Muse Ember 1.1/1.0 | Meta's Muse model family via API — agentic reasoning and coding. Not Muse the personal agent. Your own Meta key needed. | **+50,000 / run** |
| `Meta` | Muse Image 2.0/1.0, Muse Video 2.0 | Image/video generation models. Needs your Meta key; not wired to chat — no fake generation. | **+50,000 / run** |
| `Meta` | Muse Glimmer 1.5 30B (local) | 30B open-weights model (Apache 2.0) running locally via muse-inference on your own GPU. No key; listing is not downloaded — pull it first, needs a 24/32GB-class GPU. | Normal |
| `xAI` | Grok 4.7, 4.6, 4.5, 4.3, 4.20 reasoning / non-reasoning | Fast reasoning with huge context windows. Your own paid xAI key needed. | **+20,000 / use** |
| `Google` | Gemini 3.8 Flash, 3.1 Pro, 3.5 Flash, 2.5 Pro, 2.5 Flash | Multimodal models with big context. Your own Google key needed. | **+5,000 / use** |
| `DeepSeek` | DeepSeek Flash (V4.1), DeepSeek V4 Pro | Open-weight reasoning models — strong coding at low cost. Your own paid DeepSeek key needed. | Normal |
| `OpenAI (open weights)` | GPT-OSS 120B, GPT-OSS 20B | Open-weight models, hosted via your OpenRouter key or local under Ollama. | **+5,000 / use** |
| `OpenRouter` | Hosted open models via one key | One key routing to many hosted open models. Your own OpenRouter key needed. | Normal* |
| `Ollama` | Local models (incl. GPT-OSS 20B/120B) | Open models running locally on this computer. No key; listing is not downloaded — pull the model first. | Normal* |
| `Your gateway` | Discovered from your gateway key | Your own OpenAI-compatible gateway — only models your account grants appear. | Normal* |

\* Family surcharges still apply by model (Gemini/GPT-OSS +5,000, Grok +20,000, Muse +50,000) — except Muse Glimmer, which runs free on your own hardware: normal counting, no surcharge. Credits are Spark's budget metering (Jakob's pricing rules) — not billing and not an Embers conversion; provider usage is billed separately by the provider under your own account.

## Run locally

Requires Node.js 20 or newer. No package installation is needed.

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173), open Settings, and add a key for any hosted provider you want. Keys entered in Settings are saved in `~/.spark-terminal/config.json` with owner-only file permissions and are never returned to the browser. The app binds to localhost by default.

### Use open models without OpenAI or Claude

- **OpenRouter:** Add an OpenRouter API key in Settings and select an OpenRouter model. The default is `openai/gpt-oss-20b:free`; free model availability and provider terms can change (the GPT-OSS `:free` ids were retired in Nov 2026 — the **GPT-OSS** picker group uses the paid OpenRouter ids `openai/gpt-oss-120b` / `openai/gpt-oss-20b` with the same key).
- **xAI Grok:** Add your own paid xAI API key in Settings (or set `XAI_API_KEY`). Chat routes server-side through xAI's OpenAI-compatible endpoint (`https://api.x.ai/v1/chat/completions`). Listing a Grok model does not grant access — your key/account decides. Each Grok use adds **+20,000 credits** (Jakob's pricing rule, see metering below).
- **Meta Muse:** Add your own Meta Model API key in Settings (or set `META_API_KEY`; Meta's docs name is `MODEL_API_KEY`, also accepted). Chat (`muse-wonder-1.0`, `muse-spark-1.3/1.2/1.1`, `muse-ember-1.1/1.0`) routes server-side through Meta's OpenAI-compatible endpoint (`https://api.meta.ai/v1/chat/completions`). This is Meta's Muse **model family via API**, not Muse the personal agent — no memory or personality travels with it. **Muse Image/Video** (`muse-image-2.0/1.0`, `muse-video-2.0`) are listed under **Meta Muse Media** as media generation: they need your Meta key and are **not wired to chat** (separate Meta image/video endpoints); Spark does not fake generation. Each Muse run adds **+50,000 credits** (Jakob's pricing rule, picker badge "+50,000 credits"; media entries badge the same per run). Listing does not grant access.
- **DeepSeek:** Add your own paid DeepSeek API key in Settings (or set `DEEPSEEK_API_KEY`). Chat routes server-side through DeepSeek's OpenAI-compatible endpoint (`https://api.deepseek.com/chat/completions`). The current Flash id is `deepseek-flash` (served by DeepSeek-V4.1-Flash; the legacy `deepseek-v4-flash` name is accepted but retired/forwarded to the same model, so it is not listed twice), with sibling `deepseek-v4-pro`. Listing does not grant access — your key/account decides. No credit surcharge is set for DeepSeek: normal counting.
- **Google Gemini:** Add your own Gemini API key in Settings (or set `GEMINI_API_KEY` / `GOOGLE_API_KEY`). Chat routes server-side through Google's OpenAI-compatible endpoint. Gemini 3.1 Pro's exact id is `gemini-3.1-pro-preview`; the `gemini-2.5-pro` / `gemini-2.5-flash` ids are deprecated and Google routes them to newer models (billed at the target model's rates) from 2026-12-01.
- **Meta Muse Glimmer (local):** Meta's 30B open-weights model (Apache 2.0, 1M context) running on **your own computer** — no key, no provider bill. Install Meta's local engine (`uv pip install muse-inference`), pull the model (`muse-inference pull glimmer_1_5`), start it (`muse-inference serve`, OpenAI-compatible at `http://127.0.0.1:8000`), then select **Meta Muse Glimmer (local)** in Spark. Listing is not downloaded — pull it first, and it needs a 24/32GB-class GPU (4-bit variants). Normal credit counting: no Muse +50,000 surcharge, because it runs free on your hardware (Jakob's rule, 2026-12-18).
- **Ollama:** Install Ollama, start its local server, and pull a model (for example, `ollama pull qwen2.5-coder:7b`). Select **Ollama (local)** in Spark; no API key or cloud account is needed. By default Spark connects to `http://127.0.0.1:11434`.

Optional environment settings:

- `SPARK_DAILY_TOKEN_LIMIT`: initial daily Spark-token cap (default `100000`, maximum `10000000`)
- `SPARK_CONFIG_PATH`: path for the local settings/key file
- `OPENROUTER_API_KEY`: optional OpenRouter key, also unlocks the GPT-OSS group (can also be entered in Settings)
- `GEMINI_API_KEY` / `GOOGLE_API_KEY`: optional Google Gemini key (can also be entered in Settings)
- `XAI_API_KEY`: optional xAI Grok key (can also be entered in Settings)
- `META_API_KEY` / `MODEL_API_KEY`: optional Meta Model API key for Meta Muse chat + media listing (can also be entered in Settings)
- `DEEPSEEK_API_KEY`: optional DeepSeek key (can also be entered in Settings)
- `NVIDIA_API_KEY`: optional NVIDIA key for the Decision judge/router (can also be entered in Settings)
- `FERRUM_APEX_ENDPOINT`: optional server-side contained Apex endpoint (full `.../chat/completions` URL or a base ending in `/v1`); never returned to the browser
- `FERRUM_APEX_TOKEN`: optional server-side Apex token; read only by the server, never returned to the browser or logged
- `FERRUM_APEX_KILLSWITCH_URL`: optional central global kill-switch service URL (see `apex-killswitch/`); checked server-side before every Apex chat
- `FERRUM_APEX_OWNER_TOKEN`: **Jakob's terminal only** — lets his `/apex disable`/`enable` flip the global switch for everyone; server-side only, never in the repo, chat, browser, or logs
- `OLLAMA_BASE_URL`: Ollama server URL (default `http://127.0.0.1:11434`)
- `MUSE_INFERENCE_BASE_URL`: muse-inference server URL for Muse Glimmer (default `http://127.0.0.1:8000`; a trailing `/v1` also works)
- `PORT`: local server port (default `4173`)
- `HOST`: server bind address (default `127.0.0.1`)

Spark tokens meter usage from **every** provider — GPT, Claude, Meta Muse, Muse Glimmer (local), xAI Grok, Google Gemini, DeepSeek, GPT-OSS, OpenRouter, Ollama, Custom Gateway, and contained Apex when unlocked — against one shared daily budget that resets at midnight UTC; the server caps generated output against the remaining budget. Provider-reported usage counts exactly. If a provider reports no usage, Spark counts a clearly labeled **estimate** (shown in the sidebar, Settings, and on the reply) instead of metering zero. Jakob's pricing rules: each use of a **Gemini or GPT-OSS model adds a flat +5,000 credits** and each **xAI Grok use adds a flat +20,000 credits** and each **Meta Muse run adds a flat +50,000 credits** on top of normal usage counting (Muse Glimmer local is the exception: normal counting, no surcharge) (picker badge "+5,000 credits"; the reply and usage lines show the surcharge, and it counts against the daily budget). This is budget/credits metering only: it is not billing, not a price, and not an Embers conversion. Provider API usage is billed separately by the provider according to your account plan, and no provider price is promised here. Add/remove models in Settings using the model IDs supported by your provider. You can also set a workspace name and upload a local logo; branding is saved in this browser.

Conversation history stays in the current browser tab and is sent only to the selected provider when you submit a message. **Game Studio** can generate or fix a small standalone HTML game and preview it in a sandboxed iframe. The preview cannot access your API keys or make network requests.


## Model picker: GPT, Claude, Meta Muse, Muse Glimmer (local), Grok, Gemini, DeepSeek, GPT-OSS, and Custom Gateway

The picker is grouped like a coding-agent model menu: **Ferrum**
(Apex private/locked), **OpenAI GPT** (`gpt-6.3-astra` down through
the GPT-6 family, plus legacy `gpt-4o-mini`), **Claude**
(`claude-opus-5-6`, `claude-sonnet-5-6`, Fable 5.2, Haiku 5.5,
Sonnet/Opus 5.5, Fable 5.1, Opus/Sonnet/Fable 5, Opus 4.8/4.7,
Sonnet 4.6, Opus 4.6/4.5, Haiku 4.5 — all 16 Anthropic models;
newest Claude also via OpenRouter with your own key), **Meta Muse** (`muse-wonder-1.0`, `muse-spark-1.3`,
`muse-spark-1.2`, `muse-spark-1.1`, `muse-ember-1.1`,
`muse-ember-1.0` — Meta's model family via API, not the personal
agent), **Meta Muse Media** (`muse-image-2.0`, `muse-image-1.0`,
`muse-video-2.0` — media generation, needs your Meta key, not
wired to chat), **Meta Muse Glimmer (local)**
(`meta-models/Muse-Glimmer-1.5-30B` — 30B open weights, Apache
2.0, via muse-inference on your own GPU; no key, normal
counting, listing is not downloaded), **xAI Grok** (`grok-4.7`, `grok-4.6`, `grok-4.5`,
`grok-4.3`, `grok-4.20-0309-reasoning`,
`grok-4.20-0309-non-reasoning`; the multi-agent 4.20 variant is
Responses-API only, so it is not a chat entry), **Google Gemini** (`gemini-3.8-flash`,
`gemini-3.1-pro-preview`, `gemini-3.5-flash`, `gemini-2.5-pro`,
`gemini-2.5-flash`), **DeepSeek** (`deepseek-flash` — current Flash id, served by DeepSeek-V4.1-Flash; legacy `deepseek-v4-flash` forwards to it — and `deepseek-v4-pro`; normal counting, no surcharge), **GPT-OSS** (`openai/gpt-oss-120b`,
`openai/gpt-oss-20b` via your OpenRouter key; local
`gpt-oss:20b` / `gpt-oss:120b` under Ollama — listing them does not
download them), **OpenRouter**, **Ollama local**, and **Custom
Gateway**. Gemini and GPT-OSS models carry a **+5,000 credits**
badge, xAI Grok models a **+20,000 credits** badge, and Meta
Muse models (chat and media) a **+50,000 credits** badge: each use
adds that flat surcharge on top of normal usage counting (Jakob's
pricing rules; budget/credits only, not billing). Muse Glimmer
(local) carries no badge: normal counting, no surcharge.
Models show "key needed" and stay disabled until you add that
provider's key in Settings. **Listing a model does not grant access**
— your own key and account decide what actually runs, and provider
prices/availability are not promised. Mythos (vetted access only) and
GPT-6 Cyber (approved access only) are deliberately not selectable.

**Custom Gateway:** in Settings, add any OpenAI-compatible gateway
base URL + API key. Spark fetches `GET {base}/v1/models` server-side
(a base already ending in `/v1` works too) and the discovered models
appear under Custom Gateway — so GPT-6.3 shows up automatically *only
if that gateway key actually grants it*. Chat goes through
`/v1/chat/completions` server-side and its usage counts against the
Spark-token budget. The gateway key is stored owner-only on this
device and never returned to the browser. Guards: https only (http
only for localhost), no embedded credentials, private/metadata
addresses refused, redirects never followed, timeout, response-size
and model-count caps. Only add gateways you trust — your prompts go
to that gateway.

## Ferrum Apex 6.1 · Private (contained, locked)

Spark Terminal lists Ferrum's own model, **Ferrum Apex 6.1 (4B)**, as a
**private, contained** provider. Honest status: Apex r12 is saved but
**unscored** — its gates have not passed and **nothing is live**. The
entry is locked by default: selecting it returns "Contained on Ferrum
Cloud — unlocks after r12 scoring + Jakob's verdict." Apex is never the
default model selection, takes no user API key, and **its weights and
adapter never ship with Spark Terminal** — no model files are in this
repo or on the user's device.

The only plumbing is server-side: if the operator deliberately sets
`FERRUM_APEX_ENDPOINT` (and optionally `FERRUM_APEX_TOKEN`) in the
server environment, the server proxies OpenAI-compatible chat
completions to that contained endpoint with a timeout and counts
reported usage against the daily Spark-token budget. The endpoint and
token are never returned to the browser. Without the endpoint, Apex
chat returns a clean locked `503`.

**Owner kill switch.** Jakob can disable Apex at any time from the
composer — these commands are intercepted locally and never sent to any
model or to the decision judge:

- `/apex status` — show Apex's private/contained/locked state.
- `/apex disable` — instant kill switch. Persisted in the owner-only
  config, blocks Apex chat even if an endpoint is configured, and the
  UI badge switches to "Disabled by owner". **Disable wins over
  everything.**
- `/apex enable` — asks for confirmation, then re-opens the door only.
  Apex stays locked/unavailable until a contained endpoint is
  configured **and** r12 scoring + Jakob's verdict gates pass; enable
  never makes Apex live by itself.

Each owner command is audit-logged server-side (`apex-audit.log` beside
the config, owner-only, no secrets).

**Global kill switch — disable affects everyone.** The central switch
service lives in [`apex-killswitch/`](apex-killswitch/README.md) and is
meant to run on Ferrum Cloud. When `FERRUM_APEX_KILLSWITCH_URL` is set,
the terminal checks the central status before every Apex chat (cached
at most 5 seconds): if Jakob has disabled Apex globally, Apex is
blocked for **everyone**, even with a contained endpoint configured —
the badge reads **GLOBAL DISABLED BY OWNER**. If the check is
unreachable or malformed, the terminal fails closed for Apex only;
other models keep working. Only Jakob's own terminal carries
`FERRUM_APEX_OWNER_TOKEN`, so only his `/apex disable` / `/apex enable`
flip the global switch; a regular user's `/apex disable` is local-only
and says the global switch is owner-only. `/apex status` shows local +
global state. Honest status: the service code is ready but **not
deployed public yet**, and Apex stays locked/unscored regardless.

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

> ⚠ Ferrum is not affiliated with or endorsed by OpenAI, Anthropic, xAI, Google, DeepSeek, Meta, or other model providers. Company and model names belong to their owners and are shown only to identify whose model you are selecting. Providers are identified by name only — no logos. Each picker family shows its company, a short description, its credit price (Gemini/GPT-OSS +5,000, Grok +20,000, Muse +50,000 per use; others normal counting), and key-needed honesty — listing a model is not access.
