import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeedDb } from "../src/data/seedDb.js";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";
import { createSession, sanitizeDb, validateSession } from "../scripts/server/security.mjs";

function ownerDb() {
  const db = createSeedDb();
  const owner = {
    id: "usr_local_owner",
    username: "localowner",
    name: "LOCAL_DEV_ONLY OWNER",
    role: "owner",
    status: "active",
    passwordHash: "local-test-hash",
    createdAtISO: new Date().toISOString(),
  } as any;
  db.users.unshift(owner);
  return { db, owner, ownerSession: { userId: owner.id, role: "owner" as const } };
}

function adminSession(db: any) {
  const admin = db.users.find((user: any) => user.role === "admin" && user.status === "active");
  assert.ok(admin);
  return { userId: admin.id, role: "admin" as const };
}

test("OWNER and ADMIN can enter admin portal while EMPLOYEE cannot", () => {
  const app = readFileSync(resolve(process.cwd(), "src", "App.tsx"), "utf8");
  const store = readFileSync(resolve(process.cwd(), "src", "stores", "dbStore.ts"), "utf8");
  assert.match(app, /allowedRoles=\{\["owner", "admin"\]\}/);
  assert.match(store, /role === "owner" \|\| role === "admin"/);
  assert.doesNotMatch(store, /path\.startsWith\("\/admin"\).*role === "employee"/);
});

test("OWNER can create ADMIN with Argon2id password", async () => {
  const { db, ownerSession } = ownerDb();
  const result = await applySharedCommand(db, { type: "upsertAdminAccount", payload: { username: "hradmin2", name: "HR Admin 2", password: "LocalOnly!Admin2026" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(result.result.role, "admin");
  assert.equal(result.db.users.find((user: any) => user.username === "hradmin2").passwordHash.startsWith("$argon2id"), true);
  assert.equal(result.db.auditLogs.some((log: any) => log.action === "OWNER_CREATED_ADMIN"), true);
});

test("ADMIN cannot create OWNER or privileged accounts", async () => {
  const { db } = ownerDb();
  const session = adminSession(db);
  const ownerAttempt = await applySharedCommand(db, { type: "upsertEmployee", payload: { id: "bad-owner", username: "bad-owner", name: "Bad", role: "owner", status: "active" } }, session);
  const adminAttempt = await applySharedCommand(db, { type: "upsertAdminAccount", payload: { username: "bad-admin", name: "Bad", password: "LocalOnly!Admin2026" } }, session);
  assert.equal(ownerAttempt.ok, false);
  assert.equal(adminAttempt.code, "OWNER_REQUIRED");
});

test("ADMIN cannot modify, disable, or reset OWNER", async () => {
  const { db, owner } = ownerDb();
  const session = adminSession(db);
  const status = await applySharedCommand(db, { type: "setUserStatus", payload: { userId: owner.id, status: "inactive" } }, session);
  const reset = await applySharedCommand(db, { type: "resetPrivilegedAccountPassword", payload: { userId: owner.id, newPassword: "LocalOnly!Reset2026" } }, session);
  assert.equal(status.code, "OWNER_REQUIRED");
  assert.equal(reset.code, "OWNER_REQUIRED");
  assert.equal(status.db.auditLogs.some((log: any) => log.action === "AUTHORIZATION_DENIED"), true);
});

test("ADMIN cannot self-escalate to OWNER", async () => {
  const { db } = ownerDb();
  const session = adminSession(db);
  const result = await applySharedCommand(db, { type: "upsertEmployee", payload: { id: session.userId, username: "admin", name: "Admin", role: "owner", status: "active" } }, session);
  assert.equal(result.ok, false);
  assert.equal(result.code, "SELF_ESCALATION_BLOCKED");
});

test("last active OWNER cannot be disabled", async () => {
  const { db, owner, ownerSession } = ownerDb();
  const result = await applySharedCommand(db, { type: "setPrivilegedAccountStatus", payload: { userId: owner.id, status: "inactive" } }, ownerSession);
  assert.equal(result.code, "LAST_OWNER_PROTECTED");
  assert.equal(result.db.users.find((user: any) => user.id === owner.id).status, "active");
});

test("last active OWNER cannot be downgraded", async () => {
  const { db, owner, ownerSession } = ownerDb();
  const result = await applySharedCommand(db, { type: "changePrivilegedAccountRole", payload: { userId: owner.id, role: "admin" } }, ownerSession);
  assert.equal(result.code, "LAST_OWNER_PROTECTED");
  assert.equal(result.db.users.find((user: any) => user.id === owner.id).role, "owner");
});

test("last active OWNER cannot be deleted through employee termination command", async () => {
  const { db, owner, ownerSession } = ownerDb();
  const result = await applySharedCommand(db, { type: "terminateEmployee", payload: { userId: owner.id } }, ownerSession);
  assert.equal(result.ok, false);
  assert.equal(result.db.users.find((user: any) => user.id === owner.id).status, "active");
});

test("OWNER role change revokes target old Session", async () => {
  const { db, owner, ownerSession } = ownerDb();
  db.users.push({ id: "usr_owner_2", username: "owner2", name: "Owner 2", role: "owner", status: "active", passwordHash: "x", createdAtISO: new Date().toISOString() } as any);
  const token = createSession(db, owner).token;
  const result = await applySharedCommand(db, { type: "changePrivilegedAccountRole", payload: { userId: owner.id, role: "admin" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(validateSession(result.db, token), null);
});

test("OWNER changing ADMIN status revokes ADMIN old Session", async () => {
  const { db, ownerSession } = ownerDb();
  const admin = db.users.find(user => user.role === "admin")!;
  const token = createSession(db, admin).token;
  const result = await applySharedCommand(db, { type: "setPrivilegedAccountStatus", payload: { userId: admin.id, status: "inactive" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(validateSession(result.db, token), null);
});

test("OWNER resetting ADMIN password revokes ADMIN old Session", async () => {
  const { db, ownerSession } = ownerDb();
  const admin = db.users.find(user => user.role === "admin")!;
  const token = createSession(db, admin).token;
  const result = await applySharedCommand(db, { type: "resetPrivilegedAccountPassword", payload: { userId: admin.id, newPassword: "LocalOnly!Reset2026" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(validateSession(result.db, token), null);
  assert.equal(result.db.auditLogs.some((log: any) => log.action === "PRIVILEGED_ACCOUNT_PASSWORD_RESET"), true);
});

test("only OWNER snapshot includes complete Audit Log", () => {
  const { db, owner, ownerSession } = ownerDb();
  db.auditLogs = [{ id: "audit-secret", actorUserId: owner.id, actorRole: "owner", action: "OWNER_TEST", createdAtISO: new Date().toISOString() } as any];
  const ownerSnapshot = sanitizeDb(db, ownerSession) as any;
  const adminSnapshot = sanitizeDb(db, adminSession(db)) as any;
  assert.equal(ownerSnapshot.auditLogs.some((log: any) => log.id === "audit-secret"), true);
  assert.deepEqual(adminSnapshot.auditLogs, []);
});

test("manager remains on minimum self-service permissions", async () => {
  const { db } = ownerDb();
  const manager = db.users.find(user => user.role === "employee")!;
  manager.role = "manager";
  const result = await applySharedCommand(db, { type: "reviewLeave", payload: { id: "anything", status: "approved" } }, { userId: manager.id, role: "manager" });
  assert.equal(result.ok, false);
  assert.equal(result.code, "ADMIN_REQUIRED");
  const snapshot = sanitizeDb(db, { userId: manager.id, role: "manager" }) as any;
  assert.equal(snapshot.auditLogs, undefined);
});
