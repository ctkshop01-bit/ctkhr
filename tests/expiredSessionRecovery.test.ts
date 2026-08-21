import test, { beforeEach, describe } from "node:test";
import assert from "node:assert/strict";
import { resolveSessionContext, getClearCookieHeader } from "../scripts/server/http-api.mjs";
import { validateSession, createSession } from "../scripts/server/security.mjs";
import { handleSessionExpired, useAuthStore } from "../src/stores/authStore";
import { setSharedMemoryToken } from "../src/lib/sharedApi";

describe("P0 Expired Session Recovery & Auth Precedence", () => {
  beforeEach(() => {
    useAuthStore.setState({
      token: null,
      userId: null,
      role: null,
      name: null,
    });
    setSharedMemoryToken(null);
  });

  test("1. resolveSessionContext resolves valid Bearer token and ignores invalid cookie", () => {
    const mockUser = { id: "u_emp1", role: "employee", name: "Worker One", status: "active" };
    const db = { sessions: [], auditLogs: [], users: [mockUser] };
    
    // Create valid session for Bearer
    const validSession = createSession(db, mockUser, "127.0.0.1", "TestAgent");
    const validToken = validSession.token;

    // Construct request with valid Bearer token AND an invalid cookie token
    const req = {
      headers: {
        authorization: `Bearer ${validToken}`,
        cookie: "session_token=invalid_stale_cookie_123",
      },
    };

    const res = resolveSessionContext(req, db);
    assert.equal(res.tokenProvided, true);
    assert.notEqual(res.sessionContext, null);
    assert.equal(res.sessionContext.userId, "u_emp1");
    assert.equal(res.source, "bearer");
  });

  test("2. resolveSessionContext identifies invalid/expired Bearer token", () => {
    const db = { sessions: [], auditLogs: [] };
    const req = {
      headers: {
        authorization: "Bearer expired_or_bogus_token_999",
      },
    };

    const res = resolveSessionContext(req, db);
    assert.equal(res.tokenProvided, true);
    assert.equal(res.sessionContext, null);
  });

  test("3. resolveSessionContext falls back to valid Cookie if Bearer is absent", () => {
    const mockUser = { id: "u_admin", role: "admin", name: "Admin Boss", status: "active" };
    const db = { sessions: [], auditLogs: [], users: [mockUser] };
    
    const validSession = createSession(db, mockUser, "127.0.0.1", "TestAgent");
    const validToken = validSession.token;

    const req = {
      headers: {
        cookie: `session_token=${validToken}`,
      },
    };

    const res = resolveSessionContext(req, db);
    assert.equal(res.tokenProvided, true);
    assert.notEqual(res.sessionContext, null);
    assert.equal(res.sessionContext.userId, "u_admin");
    assert.equal(res.source, "cookie");
  });

  test("4. getClearCookieHeader returns valid expired cookie headers", () => {
    const req = { headers: {} };
    const headers = getClearCookieHeader(req);
    assert.ok(headers["Set-Cookie"].includes("session_token=;"));
    assert.ok(headers["Set-Cookie"].includes("Expires=Thu, 01 Jan 1970"));
  });

  test("5. handleSessionExpired atomically clears client auth state", () => {
    // Setup initial stale state
    setSharedMemoryToken("stale_token_123");
    useAuthStore.setState({
      token: "stale_token_123",
      userId: "u_stale",
      role: "employee",
      name: "Stale User",
    });

    assert.equal(useAuthStore.getState().token, "stale_token_123");

    // Execute recovery
    handleSessionExpired();

    // Verify atomic state reset
    assert.equal(useAuthStore.getState().token, null);
    assert.equal(useAuthStore.getState().userId, null);
    assert.equal(useAuthStore.getState().role, null);
    assert.equal(useAuthStore.getState().name, null);
  });

  test("6. expired session check in validateSession marks expired sessions as revoked", () => {
    const mockUser = { id: "u_expired", role: "employee", name: "Expired User" };
    const db = { sessions: [] };
    
    const session = createSession(db, mockUser, "127.0.0.1", "TestAgent");
    // Manually set expiration date in the past on stored session object
    db.sessions[0].expiresAtISO = new Date(Date.now() - 3600000).toISOString();

    const validated = validateSession(db, session.token);
    assert.equal(validated, null);
    assert.equal(db.sessions[0].revokedAt, true);
  });
});
