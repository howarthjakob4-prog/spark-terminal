# Apex Mini 5.5 server (Ferrum server-side speaking)

The model runs on Ferrum's server and speaks by itself — no Muse or
other AI in the middle, and Terminal users install nothing (no Ollama,
no model download). They pick Apex Mini 5.5, their early-access key is
checked here, the model answers, tokens are counted.

## Policy
$20/month subscription. Token usage with a key is counted per holder
in `~/.apex-mini-server/usage.jsonl` and billed at the end of the
year. Per-token rate is not set yet — no price is invented in code.
Select users only: request a key on the Spark Terminal website,
Jakob reviews and approves.

## Run (server machine)
1. Model backend (llama.cpp, Ferrum adapter on Qwen3-0.6B base):
   `llama-server -m Qwen3-0.6B-Q4_K_M.gguf --lora apex-mini-5.5-lora.gguf -c 4096 --port 8792`
   Adapter GGUF is built by `tools/convert_adapter.py` from the PEFT
   adapter zip. Model files are NOT in this repo.
2. This server: `node apex-mini-server/server.js` (port 8791,
   `APEX_MINI_BACKEND_URL` points at llama-server).
3. Terminal: set `FERRUM_APEX_MINI_URL=https://<ferrum-host>` — users
   just enter their key once.

## Honest status (2027-01-01)
Adapter is the Dec 21 Qwen3-0.6B LoRA (240 rows). The 1.7B pack is
training data only; gates have NOT passed. Talking is rough. This is
early-access testing, not a finished launch. Public hosting (always-on
Ferrum host) is still needed before outside users can reach it.
