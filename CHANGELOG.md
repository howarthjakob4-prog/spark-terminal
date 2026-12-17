# Spark Terminal Changelog

Each entry names the boundary it protects.

## Unreleased — Calm starfield UI

- Rebuilt the Terminal home screen clean-room around a dark blue/black
  starfield, slim translucent sidebar, centered greeting and suggestion
  rows, and a large floating rounded composer. Removed the activity
  rail, top bar, session tabs, and right inspector clutter. Chat, Game
  Studio, models/keys, token budget, and Decision Judge status remain
  reachable from the sidebar and composer.
- Boundary protected: **clean-room layout, Spark's own identity.** No
  third-party code, assets, logo, or product name were copied; the
  greeting is generic and contains no person's name.
- Boundary protected: **keys stay local.** This is a presentation-only
  change; provider keys, model choices, token accounting, hard rules,
  and approval/refusal behavior are unchanged.

## Unreleased — Nemotron Decision judge/router

- Added `decision.js`: NVIDIA Nemotron 3.5 Decision judge/router
  (route Onyx/Rune/Talon/escalate, policy allow/approval/refuse, tool
  category) behind `POST /api/decision`, using the user's own NVIDIA
  API key from Settings or `NVIDIA_API_KEY`.
- Boundary protected: **the model recommends, hard rules and the human
  decide.** Sending, spending, deleting, and publishing always require
  approval; containment escape, key theft, child safety, and credible
  harm are refused — deterministically, before any model score. Route
  confidence below 0.85 escalates; "allow" needs 0.85 and no hard-rule
  hit. Malformed or failed judge responses escalate instead of guessing.
- Boundary protected: **keys stay on the device.** The NVIDIA key is
  stored owner-only like other provider keys and never returned to the
  browser. No key means the judge is cleanly disabled and the Terminal
  works as before, with hard rules still active.
- Honest labeling: Nemotron is NVIDIA's model on a hosted development
  route; NVIDIA's free tier records input/output and is not a
  commercial license. No renter or private data through it until
  commercial terms are checked.
- UI: Decision Judge card in the sidebar shows enabled status and
  the last decision (route, policy, confidence, escalation). Refused
  prompts are not sent; approval/escalation prompts ask first.
- Tests: `test/decision.test.js` (mock fetch, no real API calls) —
  hard rules, thresholds, no-key disabled, key save/remove without
  exposure, malformed response fails closed.

## Earlier

- Rules and violation policy (`RULES.md`, `VIOLATION-POLICY.md`) and a
  static website (`website/`). Boundary protected: Spark Terminal is
  part of The Spark app, under the same safety rules, with graduated
  enforcement and appeals.
- Initial package: local AI workbench for OpenAI, Claude, OpenRouter,
  and Ollama; daily Spark-token budget; Game Studio; MCP game tools
  that only write inside the configured games folder. Boundary
  protected: users' own keys stay on device, localhost by default.
