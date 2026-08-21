import { ensureSharedDbFile, loadAuditLogPage, saveSharedDb, getEffectiveDbProvider, isWriteFreezeActive } from "./app-db-file.mjs";
import { applySharedCommand, loginWithSharedDb } from "./app-db-commands.mjs";
import { sanitizeDb, sanitizeUser, validateSession, revokeSession, addAuditLog } from "./security.mjs";
import { APP_VERSION, BUILD_ID, DEPLOYED_AT } from "./version.mjs";
import { checkPgHealth, getPgDiagnostics } from "./pg-store.mjs";

export function resolveSessionContext(req, db) {
  if (!db) return { sessionContext: null, tokenProvided: false };

  let tokenProvided = false;

  // 1. Check Bearer token first
  const authHeader = req.headers["authorization"];
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      tokenProvided = true;
      const session = validateSession(db, bearerToken);
      if (session) {
        return { sessionContext: session, tokenProvided: true, source: "bearer" };
      }
    }
  }

  // 2. Check Cookie token
  const cookieHeader = req.headers["cookie"];
  if (cookieHeader) {
    const match = cookieHeader.match(/session_token=([^;]+)/);
    if (match && match[1]) {
      const cookieToken = match[1].trim();
      if (cookieToken) {
        tokenProvided = true;
        const session = validateSession(db, cookieToken);
        if (session) {
          return { sessionContext: session, tokenProvided: true, source: "cookie" };
        }
      }
    }
  }

  return { sessionContext: null, tokenProvided };
}

const AUTHORIZED_ROLES = new Set(["owner", "admin", "employee", "manager"]);

function rejectInvalidApiSession(req, res, endpoint, sessionContext) {
  if (!sessionContext) {
    logApiEvent({ endpoint, status: 401, errorCode: "UNAUTHORIZED_SESSION", errorMessage: "Valid session required" });
    sendJson(res, 401, { ok: false, message: "Unauthorized: Valid session required", code: "UNAUTHORIZED_SESSION" }, getClearCookieHeader(req));
    return true;
  }
  if (!AUTHORIZED_ROLES.has(sessionContext.role)) {
    logApiEvent({ endpoint, status: 403, errorCode: "UNKNOWN_ROLE", errorMessage: "Unrecognized role", userId: sessionContext.userId, role: sessionContext.role });
    sendJson(res, 403, { ok: false, message: "Forbidden: Unrecognized role", code: "UNKNOWN_ROLE" });
    return true;
  }
  return false;
}

export function getClearCookieHeader(req) {
  const isSecure = req.headers["x-forwarded-proto"] === "https" || req.headers["x-forwarded-ssl"] === "on" || Boolean(req.socket?.encrypted);
  const cookieAttr = isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax";
  return {
    "Set-Cookie": `session_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; ${cookieAttr}`,
  };
}

function isOriginAllowed(req) {
  const origin = req.headers["origin"] || req.headers["referer"];
  if (!origin) return true;

  const host = req.headers["host"];
  const forwardedHost = req.headers["x-forwarded-host"];

  try {
    const originUrl = new URL(origin);
    if (host && originUrl.host === host) return true;
    if (forwardedHost && (originUrl.host === forwardedHost || forwardedHost.includes(originUrl.host))) return true;
    if (originUrl.hostname === "ctkhronline.com" || originUrl.hostname.endsWith(".ctkhronline.com")) return true;
  } catch {
    // ignore URL parse errors
  }

  const allowedEnv = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",").map(s => s.trim()) : [];
  for (const allowed of allowedEnv) {
    if (allowed && origin.startsWith(allowed)) return true;
  }

  if (
    process.env.NODE_ENV !== "production" ||
    origin.includes("ctkhronline.com") ||
    origin.includes("run.app") ||
    origin.includes("google.com") ||
    origin.includes("localhost") ||
    origin.includes("127.0.0.1")
  ) {
    return true;
  }

  return false;
}

function logApiEvent({ endpoint, status, errorCode = null, errorMessage = null, userId = null, role = null }) {
  if (status >= 400) {
    const logData = {
      timestamp: new Date().toISOString(),
      endpoint,
      status,
      errorCode,
      errorMessage,
      userId,
      role,
    };
    console.error(`[API_ERROR_LOG] ${JSON.stringify(logData)}`);
  }
}

export async function handleApiRequest(req, res, { dataFilePath }) {
  const parsedUrl = new URL(req.url || "/", "http://localhost");
  const pathname = parsedUrl.pathname;

  if (!pathname.startsWith("/api") && !pathname.startsWith("/health")) {
    return false;
  }

  // CSRF & Origin Validation for state-changing requests
  if (req.method === "POST" || req.method === "PUT" || req.method === "DELETE" || req.method === "PATCH") {
    if (!isOriginAllowed(req)) {
      logApiEvent({ endpoint: pathname, status: 403, errorCode: "CSRF_ORIGIN_FORBIDDEN", errorMessage: "Forbidden: Untrusted Origin or CSRF mismatch" });
      sendJson(res, 403, { ok: false, message: "Forbidden: Untrusted Origin or CSRF mismatch" });
      return true;
    }
  }

  // Block debug routes in production
  if (pathname.startsWith("/api/debug")) {
    if (process.env.NODE_ENV === "production") {
      sendJson(res, 404, { ok: false, message: "Endpoint not found" });
      return true;
    }
  }

  if ((pathname === "/api/health/auth" || pathname === "/health/auth") && req.method === "GET") {
    const state = await ensureSharedDbFile(dataFilePath);
    let dbConnStatus = "PASS";
    if (getEffectiveDbProvider() === "postgres") {
      const health = await checkPgHealth();
      dbConnStatus = health.ok ? "PASS" : "FAIL";
    }
    const isHealthy = Boolean(state.initialized && state.db) && dbConnStatus === "PASS";
    sendJson(res, isHealthy ? 200 : 503, {
      ok: isHealthy,
      api: true,
      sessionStore: true,
      dbLoaded: Boolean(state.initialized && state.db),
      dbConnection: dbConnStatus,
      dbProvider: getEffectiveDbProvider(),
      writeFreeze: isWriteFreezeActive(),
      environment: process.env.NODE_ENV || "development",
      appVersion: APP_VERSION,
      buildId: BUILD_ID,
      build: BUILD_ID,
      deployedAt: DEPLOYED_AT,
    });
    return true;
  }

  if ((pathname === "/api/health/pool" || pathname === "/health/pool") && req.method === "GET") {
    const state = await ensureSharedDbFile(dataFilePath);
    const { sessionContext } = resolveSessionContext(req, state.db);
    const isAdmin = sessionContext?.role === "admin" || sessionContext?.user?.role === "admin";
    const health = await checkPgHealth();
    const poolData = getPgDiagnostics();

    if (isAdmin) {
      // Detailed diagnostics for Admin only
      sendJson(res, health.ok ? 200 : 503, {
        ok: health.ok,
        status: health.ok ? "healthy" : "unhealthy",
        database: health.ok ? "healthy" : "unhealthy",
        pool: health.ok ? "healthy" : "unhealthy",
        ...poolData,
      });
    } else {
      // Minimal safe public status
      sendJson(res, health.ok ? 200 : 503, {
        ok: health.ok,
        status: health.ok ? "healthy" : "unhealthy",
        database: health.ok ? "healthy" : "unhealthy",
        pool: health.ok ? "healthy" : "unhealthy",
      });
    }
    return true;
  }

  if (
    (pathname === "/api/health/version" ||
      pathname === "/api/version" ||
      pathname === "/health/version" ||
      pathname === "/health") &&
    req.method === "GET"
  ) {
    sendJson(res, 200, {
      ok: true,
      appVersion: APP_VERSION,
      buildId: BUILD_ID,
      serverVersion: APP_VERSION,
      build: BUILD_ID,
      deployedAt: DEPLOYED_AT,
    });
    return true;
  }

  if (pathname === "/api/bootstrap" && req.method === "GET") {
    const state = await ensureSharedDbFile(dataFilePath);
    sendJson(res, 200, { initialized: state.initialized });
    return true;
  }

  if (pathname === "/api/bootstrap/import-local" && req.method === "POST") {
    const state = await ensureSharedDbFile(dataFilePath);
    const { sessionContext } = resolveSessionContext(req, state.db);

    if (process.env.NODE_ENV === "production" || state.initialized) {
      if (!sessionContext || sessionContext.role !== "admin") {
        logApiEvent({ endpoint: "/api/bootstrap/import-local", status: 403, errorCode: "ADMIN_REQUIRED", errorMessage: "Admin authorization required for database import", userId: sessionContext?.userId, role: sessionContext?.role });
        sendJson(res, 403, { ok: false, message: "Forbidden: Admin authorization required for database import" });
        return true;
      }
    }

    try {
      const body = await readJson(req, 50 * 1024 * 1024);
      if (!body || !body.db || !Array.isArray(body.db.users)) {
        logApiEvent({ endpoint: "/api/bootstrap/import-local", status: 400, errorCode: "INVALID_DATABASE_PAYLOAD", errorMessage: "Invalid database payload" });
        sendJson(res, 400, { ok: false, message: "Invalid database payload" });
        return true;
      }

      await saveSharedDb(dataFilePath, body.db);

      if (body.db) {
        addAuditLog(body.db, {
          actorUserId: sessionContext ? sessionContext.userId : "system-bootstrap",
          actorRole: sessionContext ? sessionContext.role : "system",
          action: "import_database_overwrite",
          entityType: "database",
          reason: "Database re-imported / updated via import-local API",
          ip: req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "",
          userAgent: req.headers["user-agent"] || "",
        });
        await saveSharedDb(dataFilePath, body.db);
      }

      sendJson(res, 200, { ok: true });
    } catch (err) {
      if (err && err.code === "PAYLOAD_TOO_LARGE") {
        logApiEvent({ endpoint: "/api/bootstrap/import-local", status: 413, errorCode: "PAYLOAD_TOO_LARGE", errorMessage: "Payload Too Large" });
        sendJson(res, 413, { ok: false, message: "Payload Too Large" });
      } else {
        logApiEvent({ endpoint: "/api/bootstrap/import-local", status: 400, errorCode: "INVALID_PAYLOAD", errorMessage: "Invalid payload" });
        sendJson(res, 400, { ok: false, message: "Invalid payload" });
      }
    }
    return true;
  }

  if (pathname === "/api/auth/login" && req.method === "POST") {
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      const body = await readJson(req, 1 * 1024 * 1024);
      const state = await ensureSharedDbFile(dataFilePath);
      if (!state.initialized || !state.db) {
        logApiEvent({ requestId, endpoint: "/api/auth/login", status: 503, errorCode: "DB_NOT_INITIALIZED", errorMessage: "Shared DB is not initialized", serverRevision: "20260816-PROD-MULTILOCATION" });
        sendJson(res, 503, { ok: false, message: "Shared DB is not initialized" });
        return true;
      }

      const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "";
      const userAgent = req.headers["user-agent"] || "";

      const username = body.username || body.account || "";
      const password = body.password || "";

      const loginRes = await loginWithSharedDb(state.db, username, password, ip, userAgent);
      if (loginRes.ok) {
        await saveSharedDb(dataFilePath, state.db);
        const isSecure = req.headers["x-forwarded-proto"] === "https" || req.headers["x-forwarded-ssl"] === "on" || Boolean(req.socket?.encrypted);
        const cookieAttr = isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax";
        const headers = {
          "Set-Cookie": `session_token=${loginRes.token}; Path=/; HttpOnly; ${cookieAttr}`,
        };
        logApiEvent({
          requestId,
          timestamp: new Date().toISOString(),
          endpoint: "/api/auth/login",
          status: 200,
          userRecordFound: "YES",
          accountActive: "YES",
          accountLocked: "NO",
          passwordComparison: "PASS",
          sessionCreated: "YES",
          originValidation: "PASS",
          serverRevision: "20260816-PROD-MULTILOCATION",
        });
        sendJson(res, 200, { ok: true, user: sanitizeUser(loginRes.user), token: loginRes.token }, headers);
      } else {
        await saveSharedDb(dataFilePath, state.db);
        const status = loginRes.error === "rate_limit" ? 429 : 401;
        logApiEvent({
          requestId,
          timestamp: new Date().toISOString(),
          endpoint: "/api/auth/login",
          status,
          errorCode: loginRes.error || "LOGIN_FAILED",
          errorMessage: loginRes.message || "登录失败",
          userRecordFound: loginRes.error === "locked" ? "YES" : "UNKNOWN",
          accountActive: loginRes.error === "locked" ? "YES" : "UNKNOWN",
          accountLocked: loginRes.error === "locked" ? "YES" : "NO",
          passwordComparison: "FAIL",
          sessionCreated: "NO",
          originValidation: "PASS",
          serverRevision: "20260816-PROD-MULTILOCATION",
        });
        sendJson(res, status, { ok: false, message: loginRes.message || "登录失败", code: loginRes.error || (status === 429 ? "RATE_LIMIT_EXCEEDED" : "INVALID_CREDENTIALS") }, getClearCookieHeader(req));
      }
    } catch (err) {
      console.error("[Login Route Error]:", err);
      if (err && err.code === "PAYLOAD_TOO_LARGE") {
        logApiEvent({ requestId, endpoint: "/api/auth/login", status: 413, errorCode: "PAYLOAD_TOO_LARGE", errorMessage: "Payload Too Large", serverRevision: "20260816-PROD-MULTILOCATION" });
        sendJson(res, 413, { ok: false, message: "Payload Too Large" });
      } else if (err instanceof SyntaxError) {
        logApiEvent({ requestId, endpoint: "/api/auth/login", status: 400, errorCode: "INVALID_REQUEST_BODY", errorMessage: "Invalid JSON body", serverRevision: "20260816-PROD-MULTILOCATION" });
        sendJson(res, 400, { ok: false, message: "Invalid request body", code: "INVALID_REQUEST_BODY" });
      } else {
        logApiEvent({ requestId, endpoint: "/api/auth/login", status: 500, errorCode: "INTERNAL_SERVER_ERROR", errorMessage: err?.message || "Internal server error", serverRevision: "20260816-PROD-MULTILOCATION" });
        sendJson(res, 500, { ok: false, message: err?.message || "登录服务异常，请稍后重试", code: "INTERNAL_SERVER_ERROR" });
      }
    }
    return true;
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    const state = await ensureSharedDbFile(dataFilePath);
    if (state.initialized && state.db) {
      const { sessionContext } = resolveSessionContext(req, state.db);
      if (sessionContext) {
        revokeSession(state.db, sessionContext.tokenHash);
        await saveSharedDb(dataFilePath, state.db);
      }
    }
    sendJson(res, 200, { ok: true }, getClearCookieHeader(req));
    return true;
  }

  if (pathname === "/api/db/snapshot" && req.method === "GET") {
    const state = await ensureSharedDbFile(dataFilePath);
    if (!state.initialized || !state.db) {
      logApiEvent({ endpoint: "/api/db/snapshot", status: 503, errorCode: "DB_NOT_INITIALIZED", errorMessage: "Shared DB is not initialized" });
      sendJson(res, 503, { ok: false, message: "Shared DB is not initialized" });
      return true;
    }

    const { sessionContext } = resolveSessionContext(req, state.db);
    if (rejectInvalidApiSession(req, res, "/api/db/snapshot", sessionContext)) {
      return true;
    }

    sendJson(res, 200, { ok: true, db: sanitizeDb(state.db, sessionContext) });
    return true;
  }

  if (pathname === "/api/audit-logs" && req.method === "GET") {
    const state = await ensureSharedDbFile(dataFilePath);
    if (!state.initialized || !state.db) {
      sendJson(res, 503, { ok: false, message: "Shared DB is not initialized", code: "DB_NOT_INITIALIZED" });
      return true;
    }
    const { sessionContext } = resolveSessionContext(req, state.db);
    if (rejectInvalidApiSession(req, res, "/api/audit-logs", sessionContext)) return true;
    if (sessionContext.role !== "owner") {
      sendJson(res, 403, { ok: false, message: "Forbidden: OWNER privileges required", code: "OWNER_REQUIRED" });
      return true;
    }
    const page = Number(parsedUrl.searchParams.get("page") || "1");
    const pageSize = Number(parsedUrl.searchParams.get("pageSize") || "50");
    try {
      const result = await loadAuditLogPage(dataFilePath, { page, pageSize });
      sendJson(res, 200, { ok: true, ...result });
    } catch (error) {
      logApiEvent({ endpoint: "/api/audit-logs", status: 500, errorCode: "AUDIT_LOG_READ_FAILED", errorMessage: error instanceof Error ? error.message : "Audit log read failed", userId: sessionContext.userId, role: sessionContext.role });
      sendJson(res, 500, { ok: false, message: "Audit log read failed", code: "AUDIT_LOG_READ_FAILED" });
    }
    return true;
  }

  if (pathname === "/api/db/command" && req.method === "POST") {
    if (isWriteFreezeActive()) {
      logApiEvent({ endpoint: "/api/db/command", status: 423, errorCode: "WRITE_FREEZE_ACTIVE", errorMessage: "System is in write freeze mode. Business mutations are temporarily blocked." });
      sendJson(res, 423, { ok: false, message: "System is undergoing scheduled maintenance/cutover. Write operations are temporarily frozen.", code: "WRITE_FREEZE_ACTIVE" });
      return true;
    }

    const state = await ensureSharedDbFile(dataFilePath);
    if (!state.initialized || !state.db) {
      logApiEvent({ endpoint: "/api/db/command", status: 503, errorCode: "DB_NOT_INITIALIZED", errorMessage: "Shared DB is not initialized" });
      sendJson(res, 503, { ok: false, message: "Shared DB is not initialized" });
      return true;
    }

    try {
      const body = await readJson(req, 10 * 1024 * 1024);
      const { sessionContext } = resolveSessionContext(req, state.db);
      if (rejectInvalidApiSession(req, res, "/api/db/command", sessionContext)) {
        return true;
      }

      const result = await applySharedCommand(state.db, body, sessionContext);
      if (result.db) {
        await saveSharedDb(dataFilePath, result.db);
      }
      const statusCode = result.ok ? 200 : (result.code === "UNAUTHORIZED" ? 401 : (result.message?.includes("Forbidden") ? 403 : 400));
      if (!result.ok) {
        logApiEvent({ endpoint: "/api/db/command", status: statusCode, errorCode: result.code || "COMMAND_FAILED", errorMessage: result.message, userId: sessionContext?.userId, role: sessionContext?.role });
      }
      sendJson(res, statusCode, {
        ...result,
        db: result.db ? sanitizeDb(result.db, sessionContext) : undefined,
      });
    } catch (error) {
      if (error && error.code === "PAYLOAD_TOO_LARGE") {
        logApiEvent({ endpoint: "/api/db/command", status: 413, errorCode: "PAYLOAD_TOO_LARGE", errorMessage: "Payload Too Large" });
        sendJson(res, 413, { ok: false, message: "Payload Too Large" });
      } else {
        const errMsg = error instanceof Error ? error.message : "Unsupported command";
        logApiEvent({ endpoint: "/api/db/command", status: 400, errorCode: "COMMAND_EXCEPTION", errorMessage: errMsg });
        sendJson(res, 400, {
          ok: false,
          message: errMsg,
        });
      }
    }

    return true;
  }

  logApiEvent({ endpoint: pathname, status: 404, errorCode: "API_NOT_FOUND", errorMessage: "Endpoint not found" });
  sendJson(res, 404, { ok: false, message: "Endpoint not found", error: "API_NOT_FOUND" });
  return true;
}

async function readJson(req, maxSize = 1 * 1024 * 1024) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxSize) {
      const err = new Error("Payload Too Large");
      err.code = "PAYLOAD_TOO_LARGE";
      throw err;
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, no-cache, must-revalidate",
    pragma: "no-cache",
    expires: "0",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https: ws: wss:; font-src 'self' data:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'self' https://*.google.com https://*.run.app https://*.ctkhronline.com https://ctkhronline.com;",
    ...extraHeaders,
  };

  if (process.env.NODE_ENV === "production") {
    headers["strict-transport-security"] = "max-age=31536000; includeSubDomains";
  }

  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}
