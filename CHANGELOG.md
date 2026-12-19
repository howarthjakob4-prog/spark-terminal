# Spark Terminal Changelog

Each entry names the boundary it protects.

## Unreleased — Muse Glimmer 1.5 (local) in the picker

- New picker family **Meta Muse Glimmer (local)**: Meta's 30B
  open-weights model (Apache 2.0, 1M context) running on the
  user's own computer via muse-inference
  (`uv pip install muse-inference`, `muse-inference pull
  glimmer_1_5`, `muse-inference serve` at 127.0.0.1:8000,
  OpenAI-compatible; `MUSE_INFERENCE_BASE_URL` overrides).
  Catalog v6; existing installs gain it once, removals stick.
- Jakob's pricing rule (2026-12-18): **normal credit counting,
  no Muse +50,000 surcharge** — it runs free on the user's
  hardware. Hosted Muse chat/media stay +50,000 per run.
- Honest labels: no key, listing is not downloaded (pull
  first), needs a 24/32GB-class GPU. Company badge "Meta",
  name only; not-affiliated warning unchanged.
- Boundary protected: listing is not access and not a
  download; no weights ship with Spark Terminal; Apex
  private/locked and metering unchanged. Pushed 2026-12-19
  on Jakob's go; tests 40 pass / 0 fail.

## Unreleased — Website published (GitHub Pages)

- Website copy brought current before publishing: all model
  families (GPT, Claude, Muse, Grok, Gemini, DeepSeek, GPT-OSS),
  Models & credits section explaining credit prices (Gemini/
  GPT-OSS +5,000, Grok +20,000, Muse +50,000, others normal),
  subscription honestly labeled coming / bring-your-own-key today,
  Apex private/locked, not-affiliated warning prominent.
- Published from `docs/` (copy of `website/`) via GitHub Pages so
  everyone can see it. Boundary protected: no hosted-credits-live
  claim, keys stay the owner's.

## Unreleased — Provider marks removed, company name badges

- Per Jakob's verdict (2026-12-17), the own-drawn geometric
  provider marks looked bad/rude, especially OpenAI's. Removed
  everywhere: picker info bar, Settings key/model lists, and the
  README models table (`assets/marks/*.svg` deleted).
- Replaced with clean typographic company badges — name only
  ("OpenAI", "Anthropic", "xAI", "Google", "DeepSeek", "Meta",
  "Ferrum", …) in a neat pill with subtle brand-ish color.
  No fake logo artwork, no copied logos.
- Boundary protected: respectful identification by name only;
  descriptions, credit prices (Gemini/GPT-OSS +5,000, Grok
  +20,000, Muse +50,000), and the not-affiliated warning stay
  prominent in picker, Settings, README, RULES, and website.
- Apex private/locked, metering, migrations unchanged.

## Unreleased — README models table with provider marks

- README gained a "Models in Spark Terminal" section: a table of
  every picker family with its Ferrum-drawn provider mark
  (`assets/marks/*.svg`, own geometric shapes — no official logo
  files copied or downloaded), company, models, honest
  description, and credit price (Gemini/GPT-OSS +5,000, Grok
  +20,000, Muse +50,000 per use/run, others normal), so people
  can see which models are in the Terminal from the GitHub repo.
- Boundary protected: the not-affiliated warning sits prominently
  under the heading; listing is not access — hosted models need
  the user's own paid key. GitHub repo description is plain text
  (no logos possible there); proposed description text awaits
  Jakob's verdict before any push.
- Apex private/locked, metering, migrations unchanged.

## Unreleased — Provider marks, descriptions, affiliation warning

- Every picker family (Ferrum Apex, OpenAI GPT, Claude, Meta Muse
  chat + media, xAI Grok, Google Gemini, DeepSeek, GPT-OSS,
  OpenRouter, Ollama, Custom Gateway) now shows its company, a
  short honest description (strengths, credit price — Gemini/GPT-OSS
  +5,000, Grok +20,000, Muse +50,000 per use, others normal — and
  key-needed honesty), and a small provider mark in the picker info
  bar, Settings key list, and Settings model list.
- Boundary protected: marks are simple Ferrum-drawn geometric shapes
  in brand-ish colors for nominative identification only — no
  official logo files/assets copied or downloaded, no endorsement
  claimed. Visible warning in the picker UI, Settings, README,
  RULES, and website: "Ferrum is not affiliated with or endorsed by
  OpenAI, Anthropic, xAI, Google, DeepSeek, Meta, or other model
  providers. Names and marks belong to their owners and are shown
  only to identify whose model you are selecting."
- Apex private/locked, metering, and migrations unchanged.
- Tests: provider company/description/mark presence, credit text,
  affiliation warning served in the page.

## Unreleased — DeepSeek picker group (V4 Flash + V4 Pro)

- Added **DeepSeek** group (`deepseek-flash`, `deepseek-v4-pro`;
  ids/endpoint verified Dec 2026 against api-docs.deepseek.com)
  routed server-side through DeepSeek's OpenAI-compatible
  `https://api.deepseek.com/chat/completions` with the user's own
  paid DeepSeek key (Settings or `DEEPSEEK_API_KEY`; owner-only,
  never returned to the browser). Disabled as "key needed" until
  a key exists. Listing != access.
- Honesty note: `deepseek-flash` is the current Flash id, served
  by DeepSeek-V4.1-Flash; the legacy `deepseek-v4-flash` name is
  accepted but retired/forwarded to the same model, so it is not
  listed twice. `deepseek-v4-pro` is the labeled sibling.
- No credit surcharge is set for DeepSeek (Jakob, 2026-12-17):
  normal counting. Gemini/GPT-OSS stay +5,000, Grok +20,000,
  Muse +50,000. Credits are not billing.
- Catalog v5 migration: v4 installs gain only DeepSeek, earlier
  installs gain their missing additions; removals keep sticking.
  Apex private/locked unchanged.
- Tests: DeepSeek grouping/key-gating/no-surcharge,
  routing/metering/key-secrecy mock, v5 migration/removal-sticks.

## Unreleased — Meta Muse picker groups (chat + Image/Video media)

- Added **Meta Muse** group (`muse-wonder-1.0`, `muse-spark-1.3`,
  `muse-spark-1.2`, `muse-spark-1.1`, `muse-ember-1.1`,
  `muse-ember-1.0`; ids/endpoint verified Dec 2026 against
  dev.meta.ai) routed server-side through Meta's OpenAI-compatible
  `https://api.meta.ai/v1/chat/completions` with the user's own
  Meta Model API key (Settings, `META_API_KEY`, or Meta's docs
  name `MODEL_API_KEY`; owner-only, never returned to the
  browser). Disabled as "key needed" until a key exists.
- Added **Meta Muse Media** group (`muse-image-2.0`,
  `muse-image-1.0`, `muse-video-2.0`) listed honestly as media
  generation: needs the user's Meta key, **not wired to chat**
  (separate Meta image/video endpoints), chat route refuses with
  a clear 503. No fake generation. Shares the Meta key.
- Honesty boundary: Meta Muse here is Meta's Muse **model
  family via API**, not Muse the personal agent — no memory or
  personality claim.
- Jakob's pricing rule (2026-12-17): each Muse run adds a flat
  **+50,000 credits** on top of normal usage counting — picker
  badge "+50,000 credits" (media Image/Video entries badge the
  same per run), reply line, persisted surcharge subtotal,
  budget pre-check. Gemini/GPT-OSS stay +5,000, Grok +20,000,
  other models no surcharge. Credits are not billing.
- Catalog v4 migration: v3 installs gain only Meta Muse +
  media, earlier installs gain their missing additions;
  removals keep sticking. Apex private/locked unchanged.
- Tests: Meta grouping/key-gating/media state, routing/metering/
  key-secrecy mock, media chat refusal, no-surcharge, v4
  migration/removal-sticks.

## Unreleased — xAI Grok picker group, +20,000 credits rule

- Added **xAI Grok** group (`grok-4.7`, `grok-4.6`, `grok-4.5`,
  `grok-4.3`, `grok-4.20-0309-reasoning`,
  `grok-4.20-0309-non-reasoning`; ids verified Dec 2026, multi-agent
  4.20 excluded as Responses-API only) routed server-side through
  `https://api.x.ai/v1/chat/completions` with the user's own paid
  xAI key (Settings or `XAI_API_KEY`; owner-only, never returned to
  the browser). Disabled as "key needed" until a key exists —
  listing is not access.
- Jakob's pricing rule (2026-12-17): each Grok use adds a flat
  **+20,000 credits** on top of normal usage counting — picker
  badge "+20,000 credits", reply line, persisted surcharge
  subtotal, budget pre-check. Gemini/GPT-OSS stay +5,000; other
  models carry no surcharge. Boundary protected: **credits are
  not billing** and no Embers conversion is invented.
- Catalog v3 migration: v2 installs gain only Grok, v1 installs
  gain v2+v3; earlier removals keep sticking. Apex private/locked
  unchanged, never the default.
- Tests: Grok grouping/key-gating, routing/metering/key-secrecy
  mock, +20,000 once-per-message, v3 migration/removal-sticks.

## Unreleased — Gemini + GPT-OSS picker groups, +5,000 credits rule

- Added **Google Gemini** group (`gemini-3.8-flash`,
  `gemini-3.1-pro-preview`, `gemini-3.5-flash`, `gemini-2.5-pro`,
  `gemini-2.5-flash`) routed server-side through Google's
  OpenAI-compatible endpoint with the user's own Gemini key
  (Settings, `GEMINI_API_KEY`, or `GOOGLE_API_KEY`; owner-only,
  never returned to the browser). Honest labels: 3.1 Pro is a
  preview id; the 2.5 ids are deprecated and Google routes them to
  newer models from 2026-12-01.
- Added **GPT-OSS** group (`openai/gpt-oss-120b`,
  `openai/gpt-oss-20b`) hosted via the user's OpenRouter key (paid
  ids; the `:free` ids were retired in Nov 2026), plus local
  `gpt-oss:20b` / `gpt-oss:120b` under Ollama. No separate GPT-OSS
  key exists to save.
- Jakob's pricing rule (2026-12-17): each Gemini or GPT-OSS use
  adds a flat **+5,000 credits** on top of normal usage counting —
  picker badge, reply line, usage totals, persisted surcharge
  subtotal, counts against the daily budget. Boundary protected:
  **credits are not billing** and no Embers conversion is invented.
- Catalog v2 migration: v1 installs gain only the new models;
  earlier removals keep sticking. Apex private/locked unchanged,
  never the default.
- Tests: grouping/key-gating, Gemini + GPT-OSS routing/metering/key
  secrecy mocks, v2 migration, surcharge once-per-message and
  never for other models.

## Unreleased — Full GPT/Claude picker, Custom Gateway, Spark-token metering

- Model picker is now grouped with optgroups: **Ferrum** (Apex
  private/locked), **OpenAI GPT** (gpt-6.3-astra, 6.2-astra, 6.2-sol,
  6.1-sol, 6.1-terra, 6-astra, 6-sol, 6-luna, legacy gpt-4o-mini),
  **Claude** (fable-5-2, opus/sonnet/haiku-5-5, fable-5-1, opus-5,
  sonnet-5, haiku-4-5-20251001), **OpenRouter**, **Ollama local**,
  **Custom Gateway**. Models are disabled with "key needed" until the
  user's key is present. Existing installs gain the catalog once via
  a versioned migration; later removals stick.
- Boundary protected: **listing is not access.** The catalog grants
  nothing; the user's key/account decides what runs, and no provider
  price is promised. Mythos (vetted only) and GPT-6 Cyber (approved
  only) are deliberately not selectable.
- Added **Custom Gateway** provider: Settings base URL + API key
  (owner-only storage, key never returned to the browser), server-side
  `GET {base}/v1/models` discovery (base already ending `/v1` handled)
  so GPT-6.3 appears automatically only if the gateway key grants it,
  chat via OpenAI-compatible `/chat/completions` server-side.
- Boundary protected: **SSRF guards.** https only except http
  loopback, no embedded credentials/query/fragment, private and
  cloud-metadata addresses refused, redirects never followed,
  timeout, 1 MiB response cap, 200-model cap. Failed discovery is
  not saved. Residual: a hostile hostname could still DNS-rebind —
  only add gateways you trust.
- **Spark tokens meter every provider**, including the new GPT/Claude
  catalog and Custom Gateway. Reported usage counts exactly; missing
  usage counts a labeled estimate (sidebar, Settings, reply label,
  persisted estimated subtotal) instead of zero or an error.
- Boundary protected: **metering is not billing.** No price and no
  Embers conversion are invented; provider billing stays with the
  provider.
- Tests: catalog/grouping/key-gating, catalog migration, gateway
  discovery + chat routing mocks, key secrecy, SSRF blocks, size/count
  caps, per-provider metering with labeled estimates.

## Unreleased — Global Apex kill switch (disable affects everyone)

- Added central switch service `apex-killswitch/server.js` (Node
  stdlib only, for Ferrum Cloud): `GET /health`, `GET /apex/status`
  (no secrets), owner-only `POST /apex/disable` / `POST /apex/enable`
  (bearer token from `APEX_OWNER_TOKEN`, timing-safe compare, never
  logged/returned), atomic owner-only state file, version increments,
  audit log, JSON size caps, no CORS wildcard, malformed state fails
  closed (disabled).
- Boundary protected: **Jakob's disable wins for everyone.** Terminals
  with `FERRUM_APEX_KILLSWITCH_URL` check the central status before
  every Apex chat (cache ≤5s); global disabled blocks all terminals
  even with endpoint configured/local enabled (badge GLOBAL DISABLED
  BY OWNER). Unreachable/malformed check fails closed for Apex only.
  Only Jakob's terminal carries `FERRUM_APEX_OWNER_TOKEN` to flip the
  global switch; regular users get a clear owner-only message and
  their disable stays local. Local kill switch still works.
- Honest status: code ready, **not deployed public yet**; Apex still
  locked/unscored until r12 scoring + Jakob's verdict. Token never in
  repo/chat/browser/logs.
- Tests: central auth/persist/version/malformed-fail-closed, global
  disabled blocks configured endpoint, unreachable fails closed
  (other models unaffected), regular user cannot flip global, owner
  terminal flips global, token absent from `/api/config` and logs.

## Unreleased — Ferrum Apex 6.1 private model + owner kill switch

- Added **Ferrum Apex 6.1 · Private** (4B) as a private, contained
  provider in the model picker, sidebar card, and Settings, badged
  PRIVATE/CONTAINED and **locked by default**: "Contained on Ferrum
  Cloud — unlocks after r12 scoring + Jakob's verdict." Apex is never
  the default selection and takes no user key.
- Boundary protected: **weights never ship.** No Apex weights or
  adapter are in this repo or on the device. Plumbing is server-side
  only: optional `FERRUM_APEX_ENDPOINT` / `FERRUM_APEX_TOKEN` env,
  proxied with timeout and token-budget accounting when configured;
  endpoint and token are never returned to the browser or logged.
  Without an endpoint, Apex chat returns a clean locked 503.
- Honest status: r12 is saved but **unscored**, gates not passed,
  nothing live. This entry does not claim Apex is available.
- Owner commands in the composer, intercepted locally and never sent
  to a model or the decision judge: `/apex status`, `/apex disable`
  (instant, persisted kill switch — **disable wins over everything**,
  including a configured endpoint; UI badge "Disabled by owner"), and
  `/apex enable` (confirmation first; re-opens the door only, Apex
  stays locked until endpoint + scoring + verdict). Commands are
  audit-logged server-side with no secrets.
- Tests: Apex locked default, no token/endpoint exposure, configured
  proxy accounting, disable blocks configured endpoint, disable
  persists across restart, enable without endpoint stays locked.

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
