import { ensureSharedDbFile, loadAuditLogPage, saveSharedDb, getEffectiveDbProvider, isWriteFreezeActive, resetPasswordSharedDb } from "./app-db-file.mjs";
import { applySharedCommand, loginWithSharedDb } from "./app-db-commands.mjs";
import { sanitizeDb, sanitizeUser, validateSession, revokeSession, addAuditLog } from "./security.mjs";
import { APP_VERSION, BUILD_ID, DEPLOYED_AT, IMAGE_DIGEST, GIT_COMMIT } from "./version.mjs";
import { checkPgHealth, getPgDiagnostics } from "./pg-store.mjs";
import { ensureQuickLoginFixture, isQuickLoginAllowed } from "./quick-login.mjs";
import {
  getPostgresAuthUserV2,
  loginPostgresV2,
  resetPasswordV2,
  revokePostgresSessionV2,
  validatePostgresSessionV2,
} from "./auth-service-v2.mjs";
import { executePostgresCommandV2 } from "./postgres-v2-modules.mjs";

function requestSessionTokens(req) {
  const tokens = [];
  const authHeader = req.headers["authorization"];
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) tokens.push({ token, source: "bearer" });
  }
  const cookieToken = req.headers["cookie"]?.match(/session_token=([^;]+)/)?.[1]?.trim();
  if (cookieToken && !tokens.some(item => item.token === cookieToken)) tokens.push({ token: cookieToken, source: "cookie" });
  return tokens;
}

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

export async function resolveRequestSession(req, db) {
  if (getEffectiveDbProvider() !== "postgres") return resolveSessionContext(req, db);
  const tokens = requestSessionTokens(req);
  for (const item of tokens) {
    const session = await validatePostgresSessionV2(item.token);
    if (session) return { sessionContext: session, tokenProvided: true, source: item.source };
  }
  return { sessionContext: null, tokenProvided: tokens.length > 0 };
}

const AUTHORIZED_ROLES = new Set(["owner", "admin", "accountant", "employee", "manager"]);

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

export function isOriginAllowed(req) {
  const rawOrigin = req.headers["origin"] || req.headers["referer"];
  if (!rawOrigin) return true;
  if (rawOrigin === "null") return false;

  let requestUrl;
  try {
    requestUrl = new URL(rawOrigin);
  } catch {
    return false;
  }
  const requestOrigin = requestUrl.origin;

  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const protocol = forwardedProto || (req.socket?.encrypted ? "https" : "http");
  const requestHosts = [req.headers["host"], req.headers["x-forwarded-host"]]
    .flatMap(value => String(value || "").split(","))
    .map(value => value.trim())
    .filter(Boolean);

  // Match same host regardless of protocol discrepancies in reverse proxy setups
  for (const host of requestHosts) {
    if (requestOrigin === `https://${host}` || requestOrigin === `http://${host}`) {
      return true;
    }
  }

  // Allow Cloud Run preview domains (*.run.app), production domain, official AI Studio production domain, and local dev
  const hostname = requestUrl.hostname;
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "run.app" ||
    hostname.endsWith(".run.app") ||
    hostname === "ctkhronline.com" ||
    hostname.endsWith(".ctkhronline.com") ||
    hostname === "cthr-studio.ai.studio"
  ) {
    return true;
  }

  const configuredOrigins = String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean)
    .map(value => {
      try {
        const parsed = new URL(value);
        return parsed.pathname === "/" && !parsed.search && !parsed.hash ? parsed.origin : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  const developmentOrigins = process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173"];

  const sameOrigin = requestHosts.map(host => `${protocol}://${host}`);
  return new Set([...sameOrigin, ...configuredOrigins, ...developmentOrigins]).has(requestOrigin);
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
    if (status === 401 && errorCode === "UNAUTHORIZED_SESSION") {
      console.info(`[API_INFO_LOG] ${JSON.stringify(logData)}`);
    } else {
      console.error(`[API_ERROR_LOG] ${JSON.stringify(logData)}`);
    }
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
    const { sessionContext } = await resolveRequestSession(req, state.db);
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
      imageDigest: IMAGE_DIGEST,
      gitCommit: GIT_COMMIT,
    });
    return true;
  }

  if (pathname === "/api/bootstrap" && req.method === "GET") {
    const state = await ensureSharedDbFile(dataFilePath);
    sendJson(res, 200, { initialized: state.initialized });
    return true;
  }

  if (pathname === "/api/auth/quick-login/status" && req.method === "GET") {
    sendJson(res, 200, { enabled: isQuickLoginAllowed() });
    return true;
  }

  if (pathname === "/api/auth/quick-login" && req.method === "POST") {
    if (!isQuickLoginAllowed()) {
      sendJson(res, 404, { ok: false, code: "QUICK_LOGIN_DISABLED", message: "Endpoint not found" });
      return true;
    }
    try {
      const body = await readJson(req, 16 * 1024);
      const postgresAuth = getEffectiveDbProvider() === "postgres";
      const state = postgresAuth ? null : await ensureSharedDbFile(dataFilePath);
      if (!postgresAuth && (!state?.initialized || !state.db)) {
        sendJson(res, 503, { ok: false, code: "DB_NOT_INITIALIZED", message: "Local database is not initialized" });
        return true;
      }
      const { user, password } = await ensureQuickLoginFixture(state?.db, body.role);
      if (!postgresAuth) await saveSharedDb(dataFilePath, state.db);

      const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "";
      const userAgent = req.headers["user-agent"] || "";

      const loginRes = postgresAuth
        ? await loginPostgresV2({ login: user.username, password, ip, userAgent })
        : await loginWithSharedDb(state.db, user.username, password, ip, userAgent);

      if (!loginRes.ok) throw new Error("Quick login authentication failed");
      if (!postgresAuth) await saveSharedDb(dataFilePath, state.db);

      const isSecure = req.headers["x-forwarded-proto"] === "https" || Boolean(req.socket?.encrypted);
      const cookieAttr = isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax";
      sendJson(res, 200, {
        ok: true,
        user: sanitizeUser(loginRes.user),
        token: loginRes.token,
      }, { "Set-Cookie": `session_token=${loginRes.token}; Path=/; HttpOnly; ${cookieAttr}` });
    } catch (error) {
      console.error("[Quick Login Error]:", error);
      const code = error?.code || "QUICK_LOGIN_FAILED";
      sendJson(res, code === "INVALID_QUICK_LOGIN_ROLE" ? 400 : 500, { ok: false, code, message: error?.message || "Quick login failed" });
    }
    return true;
  }

  if (pathname === "/api/auth/forgot-password" && req.method === "POST") {
    try {
      const body = await readJson(req, 16 * 1024);
      const username = String(body.username || "").trim();
      if (!username) {
        sendJson(res, 400, { ok: false, code: "USERNAME_REQUIRED", message: "Username is required" });
        return true;
      }
      sendJson(res, 200, {
        ok: true,
        code: "FORGOT_PASSWORD_REQUESTED",
        message: "Password recovery process initiated. Controlled identity verification by Administrator or OWNER is required.",
      });
    } catch (error) {
      sendJson(res, 500, { ok: false, code: "FORGOT_PASSWORD_FAILED", message: error?.message || "Forgot password request failed" });
    }
    return true;
  }

  if (pathname === "/api/auth/reset-password" && req.method === "POST") {
    const postgresAuth = getEffectiveDbProvider() === "postgres";
    const state = postgresAuth ? null : await ensureSharedDbFile(dataFilePath);
    const { sessionContext } = await resolveRequestSession(req, state?.db);

    try {
      const body = await readJson(req, 16 * 1024);
      const { username, newPassword } = body;
      const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "";
      const userAgent = req.headers["user-agent"] || "";

      const actorUser = sessionContext?.user || sessionContext || null;
      const isQuickAdmin = actorUser?.id === "usr_local_quick_admin" || actorUser?.username === "preview-quick-admin" || actorUser?.username === "local-quick-admin";

      if (process.env.NODE_ENV === "production" && isQuickAdmin) {
        sendJson(res, 403, { ok: false, code: "PRODUCTION_QUICK_ADMIN_RECOVERY_BLOCKED", message: "Quick Admin recovery is blocked in production" });
        return true;
      }

      const resResult = postgresAuth
        ? await resetPasswordV2({ username, newPassword, actorUser, ip, userAgent })
        : await resetPasswordSharedDb(state.db, username, newPassword, actorUser);

      if (!postgresAuth && resResult.ok) {
        await saveSharedDb(dataFilePath, state.db);
      }

      if (!resResult.ok) {
        const statusCode = resResult.code === "FORBIDDEN" || resResult.code === "QUICK_ADMIN_OWNER_RESET_BLOCKED" ? 403 : resResult.code === "USER_NOT_FOUND" ? 404 : 400;
        sendJson(res, statusCode, { ok: false, code: resResult.code, message: resResult.message });
        return true;
      }

      sendJson(res, 200, {
        ok: true,
        code: "PASSWORD_RESET_SUCCESS",
        message: "Password reset successfully. Active sessions revoked.",
        username: resResult.username,
      });
    } catch (error) {
      console.error("[Reset Password Error]:", error);
      sendJson(res, 500, { ok: false, code: "RESET_PASSWORD_FAILED", message: error?.message || "Password reset failed" });
    }
    return true;
  }

  if (pathname === "/api/bootstrap/import-local" && req.method === "POST") {
    const state = await ensureSharedDbFile(dataFilePath);
    const { sessionContext } = await resolveRequestSession(req, state.db);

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
      const postgresAuth = getEffectiveDbProvider() === "postgres";
      const state = postgresAuth ? null : await ensureSharedDbFile(dataFilePath);
      if (!postgresAuth && (!state?.initialized || !state.db)) {
        logApiEvent({ requestId, endpoint: "/api/auth/login", status: 503, errorCode: "DB_NOT_INITIALIZED", errorMessage: "Shared DB is not initialized", serverRevision: "20260816-PROD-MULTILOCATION" });
        sendJson(res, 503, { ok: false, message: "Shared DB is not initialized" });
        return true;
      }

      const ip = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "";
      const userAgent = req.headers["user-agent"] || "";

      const username = body.username || body.account || "";
      const password = body.password || "";

      const loginRes = postgresAuth
        ? await loginPostgresV2({ login: username, password, ip, userAgent })
        : await loginWithSharedDb(state.db, username, password, ip, userAgent);
      if (loginRes.ok) {
        if (!postgresAuth) await saveSharedDb(dataFilePath, state.db);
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
        if (!postgresAuth) await saveSharedDb(dataFilePath, state.db);
        const failureCode = loginRes.code || loginRes.error || "INVALID_CREDENTIALS";
        const status = failureCode === "RATE_LIMIT_EXCEEDED" || failureCode === "rate_limit" ? 429 : 401;
        logApiEvent({
          requestId,
          timestamp: new Date().toISOString(),
          endpoint: "/api/auth/login",
          status,
          errorCode: failureCode,
          errorMessage: loginRes.message || "登录失败",
          userRecordFound: failureCode === "ACCOUNT_LOCKED" ? "YES" : "UNKNOWN",
          accountActive: failureCode === "ACCOUNT_LOCKED" ? "YES" : "UNKNOWN",
          accountLocked: failureCode === "ACCOUNT_LOCKED" ? "YES" : "NO",
          passwordComparison: "FAIL",
          sessionCreated: "NO",
          originValidation: "PASS",
          serverRevision: "20260816-PROD-MULTILOCATION",
        });
        sendJson(res, status, { ok: false, message: loginRes.message || "用户名或密码错误", code: failureCode }, getClearCookieHeader(req));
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

  if ((pathname === "/api/auth/me" || pathname === "/api/me") && req.method === "GET") {
    const state = getEffectiveDbProvider() === "postgres" ? null : await ensureSharedDbFile(dataFilePath);
    const { sessionContext } = await resolveRequestSession(req, state?.db);
    if (!sessionContext) {
      sendJson(res, 401, { ok: false, code: "UNAUTHORIZED_SESSION", message: "Valid session required" }, getClearCookieHeader(req));
      return true;
    }
    const user = getEffectiveDbProvider() === "postgres"
      ? await getPostgresAuthUserV2(sessionContext.userId)
      : sanitizeUser((state.db.users || []).find(item => item.id === sessionContext.userId));
    sendJson(res, user ? 200 : 401, user ? { ok: true, user } : { ok: false, code: "UNAUTHORIZED_SESSION" });
    return true;
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    if (getEffectiveDbProvider() === "postgres") {
      for (const item of requestSessionTokens(req)) await revokePostgresSessionV2(item.token);
    } else {
      const state = await ensureSharedDbFile(dataFilePath);
      if (state.initialized && state.db) {
        const { sessionContext } = resolveSessionContext(req, state.db);
        if (sessionContext) {
          revokeSession(state.db, sessionContext.tokenHash);
          await saveSharedDb(dataFilePath, state.db);
        }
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

    const { sessionContext } = await resolveRequestSession(req, state.db);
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
    const { sessionContext } = await resolveRequestSession(req, state.db);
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

    const postgresV2 = getEffectiveDbProvider() === "postgres";
    const state = postgresV2 ? null : await ensureSharedDbFile(dataFilePath);
    if (!postgresV2 && (!state.initialized || !state.db)) {
      logApiEvent({ endpoint: "/api/db/command", status: 503, errorCode: "DB_NOT_INITIALIZED", errorMessage: "Shared DB is not initialized" });
      sendJson(res, 503, { ok: false, message: "Shared DB is not initialized" });
      return true;
    }

    try {
      const body = await readJson(req, 10 * 1024 * 1024);
      const { sessionContext } = await resolveRequestSession(req, state?.db);
      if (rejectInvalidApiSession(req, res, "/api/db/command", sessionContext)) {
        return true;
      }

      const result = postgresV2
        ? await executePostgresCommandV2(body, sessionContext)
        : await applySharedCommand(state.db, body, sessionContext);
      if (!postgresV2 && result.db) {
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
      } else if (error && error.code === "PERSISTENCE_CONFLICT") {
        logApiEvent({ endpoint: "/api/db/command", status: 409, errorCode: "PERSISTENCE_CONFLICT", errorMessage: error.message });
        sendJson(res, 409, {
          ok: false,
          message: error.message,
          code: "PERSISTENCE_CONFLICT",
        });
      } else {
        const errMsg = error instanceof Error ? error.message : "Unsupported command";
        const safeCode = /invalid input syntax for type bigint/i.test(errMsg)
          ? "PAYROLL_NON_INTEGER_CENTS"
          : "COMMAND_EXCEPTION";
        logApiEvent({ endpoint: "/api/db/command", status: 400, errorCode: safeCode, errorMessage: errMsg });
        sendJson(res, 400, {
          ok: false,
          message: errMsg,
          code: safeCode,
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
    "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https: ws: wss:; font-src 'self' data:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'self' https://*.google.com https://*.run.app https://*.ctkhronline.com https://ctkhronline.com https://cthr-studio.ai.studio;",
    ...extraHeaders,
  };

  if (process.env.NODE_ENV === "production") {
    headers["strict-transport-security"] = "max-age=31536000; includeSubDomains";
  }

  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}
