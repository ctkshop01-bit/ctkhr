import test from "node:test";
import assert from "node:assert/strict";
import { testPgConnection, loadPgDb, savePgDb } from "../scripts/server/pg-store.mjs";
import { loginWithSharedDb } from "../scripts/server/app-db-commands.mjs";
import { validateSession, revokeSession } from "../scripts/server/security.mjs";

test("Production Cloud SQL Postgres E2E: Admin and ctk01 Login, Session Lifecycle, and Data Integrity", async () => {
  // 1. Test PostgreSQL connection
  const conn = await testPgConnection();
  assert.equal(conn.ok, true, "PostgreSQL connection must succeed");

  // 2. Load DB from PostgreSQL
  const { initialized, db } = await loadPgDb();
  assert.equal(initialized, true, "DB must be initialized");
  assert.ok(db, "DB object must exist");

  const users = db.users || [];
  const employees = users.filter(u => u.role !== "admin");
  assert.equal(users.length, 5, "Must have exactly 5 users");
  assert.equal(employees.length, 4, "Must have exactly 4 employees");

  // 3. Test Invalid Password returns 401 failure
  const invalidLogin = await loginWithSharedDb(db, "admin", "WrongPassword999!", "127.0.0.1", "TestAgent/1.0");
  assert.equal(invalidLogin.ok, false);
  assert.equal(invalidLogin.message, "用户名或密码错误");

  // 4. Test admin Login
  const adminUser = users.find(u => u.username === "admin");
  assert.ok(adminUser, "admin user must exist");
  assert.equal(adminUser.status, "active");

  const adminLogin = await loginWithSharedDb(db, "admin", "admin123", "127.0.0.1", "TestAgent/1.0");
  assert.equal(adminLogin.ok, true, "admin login must succeed");
  assert.ok(adminLogin.token, "admin login must return session token");
  assert.equal(adminLogin.user.username, "admin");
  assert.equal(adminLogin.user.role, "admin");

  // Save to PostgreSQL to persist session
  await savePgDb(db);

  // 5. Test admin Session Restore
  const adminSession = validateSession(db, adminLogin.token);
  assert.ok(adminSession, "admin session must be valid");
  assert.equal(adminSession.userId, adminUser.id);
  assert.equal(adminSession.role, "admin");

  // 6. Test ctk01 Login
  const ctkUser = users.find(u => u.username === "ctk01");
  assert.ok(ctkUser, "ctk01 user must exist");
  assert.equal(ctkUser.status, "active");

  const ctkLogin = await loginWithSharedDb(db, "ctk01", "123456", "127.0.0.1", "TestAgent/1.0");
  assert.equal(ctkLogin.ok, true, "ctk01 login must succeed");
  assert.ok(ctkLogin.token, "ctk01 login must return session token");
  assert.equal(ctkLogin.user.username, "ctk01");
  assert.equal(ctkLogin.user.role, "employee");

  // Save to PostgreSQL to persist session
  await savePgDb(db);

  // 7. Test ctk01 Session Restore
  const ctkSession = validateSession(db, ctkLogin.token);
  assert.ok(ctkSession, "ctk01 session must be valid");
  assert.equal(ctkSession.userId, ctkUser.id);
  assert.equal(ctkSession.role, "employee");

  // 8. Test Logout
  revokeSession(db, ctkLogin.token);
  await savePgDb(db);

  const revokedSession = validateSession(db, ctkLogin.token);
  assert.equal(revokedSession, null, "Revoked session must not validate");

  // Clean up test session for admin as well
  revokeSession(db, adminLogin.token);
  await savePgDb(db);

  // Re-verify counts after operations
  const { db: finalDb } = await loadPgDb();
  assert.equal(finalDb.users.length, 5);
  assert.equal(finalDb.users.filter(u => u.role !== "admin").length, 4);

  // Close pg pool for graceful exit
  const { getPgPool } = await import("../scripts/server/pg-store.mjs");
  await getPgPool().end();
});
