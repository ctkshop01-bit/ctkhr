import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { createSeedDb } from "../src/data/seedDb.js";
import { createHrServer } from "../scripts/serve-dist.mjs";
import { addAuditLog, createSession } from "../scripts/server/security.mjs";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";

function actor(db: ReturnType<typeof createSeedDb>, role: "owner" | "admin" | "employee") {
  let user = db.users.find(item => item.role === role && item.status === "active");
  if (!user) {
    user = { id: `audit-${role}`, username: `audit-${role}`, passwordHash: "test", name: `Audit ${role}`, role, status: "active", createdAtISO: new Date().toISOString() } as any;
    db.users.push(user);
  }
  return user;
}

test("more than 50 audit records remain available through OWNER pagination", async () => {
  const db = createSeedDb();
  const owner = actor(db, "owner");
  db.auditLogs = Array.from({ length: 65 }, (_, index) => ({ id: `audit-page-${index}`, actorUserId: owner.id, actorRole: "owner" as const, action: `ACTION_${index}`, createdAtISO: new Date(Date.UTC(2026, 7, 1, 0, index)).toISOString() }));
  const token = createSession(db, owner).token;
  const root = await mkdtemp(join(tmpdir(), "cthr-audit-page-"));
  const dataFilePath = join(root, "app-db.json");
  writeFileSync(dataFilePath, JSON.stringify(db));
  const server = createHrServer({ dataFilePath });
  await server.listen(0);
  const port = (server.address() as { port: number }).port;
  try {
    const first = await fetch(`http://127.0.0.1:${port}/api/audit-logs?page=1&pageSize=25`, { headers: { authorization: `Bearer ${token}` } });
    const third = await fetch(`http://127.0.0.1:${port}/api/audit-logs?page=3&pageSize=25`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(first.status, 200);
    assert.equal(third.status, 200);
    const firstBody = await first.json();
    const thirdBody = await third.json();
    assert.equal(firstBody.total, 65);
    assert.equal(firstBody.items.length, 25);
    assert.equal(firstBody.hasMore, true);
    assert.equal(thirdBody.items.length, 15);
    assert.equal(thirdBody.hasMore, false);
  } finally { await server.close(); }
});

test("ADMIN and EMPLOYEE cannot read complete audit history", async () => {
  const db = createSeedDb();
  actor(db, "owner");
  const adminToken = createSession(db, actor(db, "admin")).token;
  const employeeToken = createSession(db, actor(db, "employee")).token;
  const root = await mkdtemp(join(tmpdir(), "cthr-audit-deny-"));
  const dataFilePath = join(root, "app-db.json");
  writeFileSync(dataFilePath, JSON.stringify(db));
  const server = createHrServer({ dataFilePath });
  await server.listen(0);
  const port = (server.address() as { port: number }).port;
  try {
    for (const token of [adminToken, employeeToken]) {
      const response = await fetch(`http://127.0.0.1:${port}/api/audit-logs`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(response.status, 403);
      assert.equal((await response.json()).code, "OWNER_REQUIRED");
    }
  } finally { await server.close(); }
});

test("ADMIN cannot delete or tamper with audit records", async () => {
  const db = createSeedDb();
  const original = { id: "immutable-audit", actorUserId: "system", actorRole: "system" as const, action: "IMMUTABLE", createdAtISO: new Date().toISOString() };
  db.auditLogs = [original];
  await assert.rejects(() => applySharedCommand(db, { type: "deleteAuditLog", payload: { id: original.id } }, { userId: actor(db, "admin").id, role: "admin", username: "admin" }), /Unsupported command/);
  assert.equal(db.auditLogs.some(item => item.id === original.id), true);
});

test("structured passwords tokens hashes credentials and secrets are redacted", () => {
  const db = createSeedDb();
  db.auditLogs = [];
  addAuditLog(db, { action: "SECRET_TEST", before: { password: "plain", nested: { token: "token", safe: "kept" } }, after: { passwordHash: "hash", apiSecret: "secret", credential: "credential" }, reason: "password=reason-secret Authorization:BearerValue Bearer live-token-value" });
  const serialized = JSON.stringify(db.auditLogs[0]);
  for (const secret of ["plain", "token", "hash", "secret", "credential"]) assert.equal(serialized.includes(`:\"${secret}\"`), false);
  assert.equal(serialized.includes("kept"), true);
  assert.equal(serialized.includes("[REDACTED]"), true);
  assert.equal(serialized.includes("reason-secret"), false);
  assert.equal(serialized.includes("BearerValue"), false);
  assert.equal(serialized.includes("live-token-value"), false);
});

test("RBAC approval and performance-setting high-risk operations create audit records", async () => {
  let db = createSeedDb();
  const owner = actor(db, "owner");
  const admin = actor(db, "admin");
  const ownerContext = { userId: owner.id, role: "owner", username: owner.username };
  const created = await applySharedCommand(db, { type: "upsertAdminAccount", payload: { username: "audit-new-admin", name: "Audit New Admin", password: "LocalOnly!Audit123" } }, ownerContext);
  assert.equal(created.ok, true); db = created.db;
  const approval = await applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: admin.id } }, ownerContext);
  assert.equal(approval.ok, true); db = approval.db;
  const performance = await applySharedCommand(db, { type: "updatePerformanceSettings", payload: { scoreBase: 99 } }, ownerContext);
  assert.equal(performance.ok, true);
  const actions = performance.db.auditLogs.map(item => item.action);
  assert.equal(actions.includes("OWNER_CREATED_ADMIN"), true);
  assert.equal(actions.includes("update_approval_settings"), true);
  assert.equal(actions.includes("update_performance_settings"), true);
});

test("employee snapshot never contains system audit records", async () => {
  const db = createSeedDb();
  db.auditLogs = [{ id: "private-audit", action: "PRIVATE", actorUserId: "owner", createdAtISO: new Date().toISOString() }];
  const employee = actor(db, "employee");
  const { sanitizeDb } = await import("../scripts/server/security.mjs");
  assert.equal(sanitizeDb(db, { userId: employee.id, role: "employee" }).auditLogs, undefined);
});

test("OWNER-only audit page is wired to paginated API with three-language labels", () => {
  const app = readFileSync(join(process.cwd(), "src/App.tsx"), "utf8");
  const layout = readFileSync(join(process.cwd(), "src/pages/admin/AdminLayout.tsx"), "utf8");
  const page = readFileSync(join(process.cwd(), "src/pages/admin/AuditLog.tsx"), "utf8");
  const i18n = readFileSync(join(process.cwd(), "src/i18n/translations.ts"), "utf8");
  assert.match(app, /RequireAuth role="owner"[\s\S]*path="audit-log"/);
  assert.match(layout, /\/admin\/audit-log[\s\S]*ownerOnly: true/);
  assert.match(page, /loadAuditLogPage\(page, PAGE_SIZE\)/);
  assert.match(page, /setPage\(value => value \+ 1\)/);
  assert.equal((i18n.match(/"admin\.audit\.title"/g) ?? []).length, 3);
  assert.equal((i18n.match(/"nav\.auditLog"/g) ?? []).length, 3);
});
