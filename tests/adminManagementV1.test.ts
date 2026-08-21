import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeedDb } from "../src/data/seedDb.js";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";
import { createSession, validateSession } from "../scripts/server/security.mjs";

function fixture() {
  const db = createSeedDb();
  const owner = { id: "owner_local", username: "owner-local", name: "LOCAL OWNER", role: "owner", status: "active", passwordHash: "test", createdAtISO: new Date().toISOString() } as any;
  db.users.unshift(owner);
  const admin = db.users.find(user => user.role === "admin")!;
  return { db, owner, admin, ownerSession: { userId: owner.id, role: "owner" as const }, adminSession: { userId: admin.id, role: "admin" as const } };
}

test("Admin Management page and navigation are OWNER-only", () => {
  const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
  const layout = readFileSync(resolve(process.cwd(), "src/pages/admin/AdminLayout.tsx"), "utf8");
  const page = readFileSync(resolve(process.cwd(), "src/pages/admin/AdminManagement.tsx"), "utf8");
  const account = readFileSync(resolve(process.cwd(), "src/pages/admin/AdminAccount.tsx"), "utf8");
  assert.match(app, /<RequireAuth role="owner" \/>[\s\S]*?path="admin-management"/);
  assert.match(layout, /admin-management[\s\S]*?ownerOnly:\s*true/);
  assert.match(layout, /!item\.ownerOnly \|\| role === "owner"/);
  assert.match(page, /最近登录 \/ Last login/);
  assert.match(page, /Recent privileged audit/);
  assert.doesNotMatch(account, /upsertAdminAccount|setPrivilegedAccountStatus|resetPrivilegedAccountPassword/);
});

test("OWNER can create ADMIN", async () => {
  const { db, ownerSession } = fixture();
  const result = await applySharedCommand(db, { type: "upsertAdminAccount", payload: { username: "owner-created-admin", name: "Owner Created Admin", password: "LocalOnly!Admin2026" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(result.result.role, "admin");
  assert.equal(result.db.auditLogs.some((log: any) => log.action === "OWNER_CREATED_ADMIN" && log.entityId === result.result.id), true);
});

test("ADMIN cannot create ADMIN or OWNER", async () => {
  const { db, adminSession } = fixture();
  const createAdmin = await applySharedCommand(db, { type: "upsertAdminAccount", payload: { username: "denied-admin", name: "Denied", password: "LocalOnly!Admin2026" } }, adminSession);
  const createOwner = await applySharedCommand(db, { type: "upsertEmployee", payload: { id: "denied-owner", username: "denied-owner", name: "Denied", role: "owner", status: "active" } }, adminSession);
  assert.equal(createAdmin.code, "OWNER_REQUIRED");
  assert.equal(createOwner.code, "SELF_ESCALATION_BLOCKED");
});

test("ADMIN cannot modify OWNER or self-escalate", async () => {
  const { db, owner, admin, adminSession } = fixture();
  const ownerStatus = await applySharedCommand(db, { type: "setUserStatus", payload: { userId: owner.id, status: "inactive" } }, adminSession);
  const escalate = await applySharedCommand(db, { type: "upsertEmployee", payload: { ...admin, role: "owner" } }, adminSession);
  assert.equal(ownerStatus.code, "OWNER_REQUIRED");
  assert.equal(escalate.code, "SELF_ESCALATION_BLOCKED");
});

test("disabling ADMIN revokes the old Session immediately", async () => {
  const { db, admin, ownerSession } = fixture();
  const token = createSession(db, admin).token;
  const result = await applySharedCommand(db, { type: "setPrivilegedAccountStatus", payload: { userId: admin.id, status: "inactive" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(validateSession(result.db, token), null);
});

test("resetting ADMIN password revokes the old Session immediately", async () => {
  const { db, admin, ownerSession } = fixture();
  const token = createSession(db, admin).token;
  const result = await applySharedCommand(db, { type: "resetPrivilegedAccountPassword", payload: { userId: admin.id, newPassword: "LocalOnly!Reset2026" } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(validateSession(result.db, token), null);
});

test("ADMIN lifecycle create, status, password, and role changes write Audit Log", async () => {
  const { db, ownerSession } = fixture();
  const created = await applySharedCommand(db, { type: "upsertAdminAccount", payload: { username: "audit-admin", name: "Audit Admin", password: "LocalOnly!Admin2026" } }, ownerSession);
  const userId = created.result.id;
  const disabled = await applySharedCommand(created.db, { type: "setPrivilegedAccountStatus", payload: { userId, status: "inactive" } }, ownerSession);
  const reset = await applySharedCommand(disabled.db, { type: "resetPrivilegedAccountPassword", payload: { userId, newPassword: "LocalOnly!Reset2026" } }, ownerSession);
  const promoted = await applySharedCommand(reset.db, { type: "changePrivilegedAccountRole", payload: { userId, role: "owner" } }, ownerSession);
  const actions = promoted.db.auditLogs.filter((log: any) => log.entityId === userId).map((log: any) => log.action);
  assert.deepEqual(new Set(actions), new Set(["OWNER_CREATED_ADMIN", "PRIVILEGED_ACCOUNT_STATUS_CHANGED", "PRIVILEGED_ACCOUNT_PASSWORD_RESET", "PRIVILEGED_ACCOUNT_ROLE_CHANGED"]));
});
