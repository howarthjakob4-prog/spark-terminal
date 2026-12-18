# Ferrum Apex global kill switch

One central switch for **everyone**. When Jakob disables Apex here,
every Spark Terminal that checks this service blocks Apex chat —
`/apex disable` affects everyone, not just one terminal.

**Honest status:** this code is ready, but it is **not deployed public
yet**. Ferrum Apex 6.1 itself also stays locked/unscored until r12
scoring + Jakob's verdict. Nothing here makes Apex live.

## How it works

- `GET /health` → `{ ok: true, service: "apex-killswitch" }`
- `GET /apex/status` → `{ enabled, disabled, version, updatedAt, reason }`
  (no secrets; terminals check this server-side before Apex chat)
- `POST /apex/disable` / `POST /apex/enable` → owner only. Requires
  `Authorization: Bearer <APEX_OWNER_TOKEN>` (timing-safe compare; the
  token is never logged or returned). Optional JSON body
  `{ "reason": "..." }` (4 KB cap).
- State persists atomically to `APEX_KILLSWITCH_STATE` (owner-only
  `0600` file), `version` increments on every flip, and each flip or
  rejected attempt is audit-logged (`apex-killswitch-audit.log` beside
  the state file, no tokens/headers/bodies).
- Malformed/unreadable state **fails closed**: status reports disabled.
- No CORS headers at all — browsers on other origins can't read or
  write it; Spark Terminal checks it server-side.

## Deploy on Ferrum Cloud (when Jakob says go)

1. Copy this `apex-killswitch/` folder to the Ferrum Cloud host.
2. Set environment (never commit these values):
   - `APEX_OWNER_TOKEN` — long random owner token, Jakob's only.
   - `APEX_KILLSWITCH_STATE` — path to the state file on persistent,
     owner-only storage.
   - `PORT` / `HOST` — bind address (put it behind Ferrum's HTTPS door;
     do not expose the raw port publicly without TLS).
3. Start: `node apex-killswitch/server.js`
4. Verify: `curl https://<door>/health` and `curl https://<door>/apex/status`.
5. Point terminals at it: `FERRUM_APEX_KILLSWITCH_URL=https://<door>`.
   Only Jakob's own terminal also gets `FERRUM_APEX_OWNER_TOKEN` (same
   value, server-side env only) so his `/apex disable` / `/apex enable`
   flip the global switch. Regular users' terminals never receive it,
   so they cannot flip the global switch — their `/apex disable` is
   local-only and says so.

## Terminal behavior

- Before every Apex chat the terminal checks the central status
  (cached at most 5 seconds). Global disabled → blocked for everyone,
  even with a contained endpoint configured and local switch enabled.
- If the URL is configured but the check is unreachable/malformed, the
  terminal **fails closed for Apex only**; other models keep working.
- `/apex status` shows local + global state. The sidebar badge reads
  **GLOBAL DISABLED BY OWNER** when the central switch is off.
- The local kill switch still works on every terminal.
