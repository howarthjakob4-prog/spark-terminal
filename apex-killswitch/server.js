// Ferrum Apex GLOBAL kill switch — central switch service.
//
// Runs on Ferrum Cloud. One switch for everyone: when Jakob disables
// Apex here, every Spark Terminal that checks this service is blocked.
// Node standard library only. No secrets in responses or logs.
//
//   GET  /health        -> { ok: true, service: "apex-killswitch" }
//   GET  /apex/status   -> { enabled, disabled, version, updatedAt, reason }
//   POST /apex/disable  -> owner bearer token required (APEX_OWNER_TOKEN)
//   POST /apex/enable   -> owner bearer token required
//
// State persists atomically to APEX_KILLSWITCH_STATE (owner-only file).
// Malformed state fails CLOSED (disabled). Honest status: this code is
// ready to deploy; it is NOT deployed public yet, and Apex itself stays
// locked/unscored until r12 scoring + Jakob's verdict.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_BODY_BYTES = 4096;

function sendJson(response, status, data) {
  // Deliberately NO CORS headers: browsers on other origins cannot read
  // or write this service. Spark Terminal checks it server-side.
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(data));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let body = "";
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request is too large."), { status: 413 }));
        request.destroy();
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      if (!body.trim()) return resolve({});
      try {
        const parsed = JSON.parse(body);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function tokenMatches(provided, expected) {
  if (!provided || !expected) return false;
  // Hash both sides so timingSafeEqual always compares equal lengths.
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function cleanReason(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200);
}

function createKillSwitchServer({
  env = process.env,
  statePath = env.APEX_KILLSWITCH_STATE || path.join(__dirname, "apex-killswitch-state.json"),
  auditPath = env.APEX_KILLSWITCH_AUDIT || path.join(path.dirname(statePath), "apex-killswitch-audit.log"),
  now = () => new Date(),
} = {}) {
  const ownerToken = typeof env.APEX_OWNER_TOKEN === "string" ? env.APEX_OWNER_TOKEN.trim() : "";

  function loadState() {
    try {
      if (!fs.existsSync(statePath)) {
        // No state yet: switch starts enabled (Apex itself is still
        // locked in every terminal until scoring + verdict).
        return { enabled: true, version: 0, updatedAt: null, reason: "" };
      }
      const parsed = JSON.parse(fs.readFileSync(statePath, "utf8"));
      if (
        typeof parsed.enabled !== "boolean" ||
        !Number.isSafeInteger(parsed.version) || parsed.version < 0 ||
        !(parsed.updatedAt === null || typeof parsed.updatedAt === "string") ||
        typeof parsed.reason !== "string"
      ) throw new Error("malformed");
      return {
        enabled: parsed.enabled,
        version: parsed.version,
        updatedAt: parsed.updatedAt,
        reason: cleanReason(parsed.reason),
      };
    } catch {
      // Fail closed: unreadable/malformed state means Apex is OFF.
      return {
        enabled: false,
        version: 0,
        updatedAt: null,
        reason: "Kill-switch state unreadable — failing closed (Apex disabled).",
        malformed: true,
      };
    }
  }

  let state = loadState();

  function publicStatus() {
    return {
      enabled: state.enabled,
      disabled: !state.enabled,
      version: state.version,
      updatedAt: state.updatedAt,
      reason: state.reason,
    };
  }

  function persist() {
    const directory = path.dirname(statePath);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const temporaryPath = `${statePath}.${process.pid}.tmp`;
    const { malformed, ...stored } = state;
    fs.writeFileSync(temporaryPath, JSON.stringify(stored, null, 2), { mode: 0o600 });
    fs.chmodSync(temporaryPath, 0o600);
    fs.renameSync(temporaryPath, statePath);
    fs.chmodSync(statePath, 0o600);
  }

  function audit(action, result) {
    try {
      fs.mkdirSync(path.dirname(auditPath), { recursive: true, mode: 0o700 });
      // Never log the token, headers, or request body.
      fs.appendFileSync(
        auditPath,
        `${now().toISOString()} apex-killswitch ${action} -> ${result} version=${state.version}\n`,
        { mode: 0o600 },
      );
      fs.chmodSync(auditPath, 0o600);
    } catch { /* audit failure must not break the kill switch */ }
  }

  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");

    if (request.method === "GET" && url.pathname === "/health") {
      sendJson(response, 200, { ok: true, service: "apex-killswitch" });
      return;
    }
    if (request.method === "GET" && url.pathname === "/apex/status") {
      sendJson(response, 200, publicStatus());
      return;
    }
    if (request.method === "POST" && (url.pathname === "/apex/disable" || url.pathname === "/apex/enable")) {
      const action = url.pathname.endsWith("disable") ? "disable" : "enable";
      if (!ownerToken) {
        audit(action, "rejected-owner-token-not-configured");
        sendJson(response, 503, { error: "Owner token is not configured on the kill-switch service." });
        return;
      }
      const header = typeof request.headers.authorization === "string" ? request.headers.authorization : "";
      const provided = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
      if (!tokenMatches(provided, ownerToken)) {
        audit(action, "rejected-unauthorized");
        sendJson(response, 401, { error: "Owner authorization required. Only Jakob can flip the global Apex switch." });
        return;
      }
      try {
        const body = await readJson(request);
        state = {
          enabled: action === "enable",
          version: state.version + 1,
          updatedAt: now().toISOString(),
          reason: cleanReason(body.reason) || (action === "disable" ? "Disabled by owner (global kill switch)." : ""),
        };
        persist();
        audit(action, state.enabled ? "enabled" : "disabled");
        sendJson(response, 200, publicStatus());
      } catch (error) {
        sendJson(response, error.status || 500, { error: error.message || "Kill-switch update failed." });
      }
      return;
    }
    sendJson(response, 404, { error: "Not found." });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8791);
  const host = process.env.HOST || "127.0.0.1";
  createKillSwitchServer().listen(port, host, () => {
    console.log(`Apex kill switch is running at http://${host}:${port}`);
  });
}

module.exports = { createKillSwitchServer };
