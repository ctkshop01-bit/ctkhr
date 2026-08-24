import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeedDb } from "../src/data/seedDb.js";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";
import { sanitizeDb } from "../scripts/server/security.mjs";
import { canAccess } from "../src/stores/dbStore.js";

function managerFixture() {
  const db = createSeedDb();
  const manager = db.users.find(user => user.role === "employee" && user.status === "active")!;
  manager.role = "manager";
  return { db, manager, session: { userId: manager.id, role: "manager" as const } };
}

test("legacy manager is recognized but cannot use admin or approval commands", async () => {
  const { db, manager, session } = managerFixture();
  const review = await applySharedCommand(db, { type: "reviewLeave", payload: { id: "leave-any", status: "approved" } }, session);
  const payroll = await applySharedCommand(db, { type: "generatePayroll", payload: { monthISO: "2026-08" } }, session);
  assert.equal(review.code, "ADMIN_REQUIRED");
  assert.equal(payroll.code, "ADMIN_REQUIRED");
  assert.equal(review.db.auditLogs.some((log: any) => log.action === "AUTHORIZATION_DENIED" && log.actorUserId === manager.id), true);
});

test("legacy manager remains limited to employee self-service routes and snapshot", async () => {
  const { db, manager, session } = managerFixture();
  const selfService = await applySharedCommand(db, { type: "markAllNotificationsRead", payload: { userId: manager.id } }, session);
  assert.equal(selfService.ok, true);
  const snapshot = sanitizeDb(selfService.db, session) as any;
  assert.equal(snapshot.payrollItems.every((item: any) => item.userId === manager.id), true);
  assert.equal(snapshot.attendanceDaily.every((item: any) => item.userId === manager.id), true);
  assert.equal(snapshot.auditLogs, undefined);
  assert.equal(canAccess("manager", "/app"), true);
  assert.equal(canAccess("manager", "/admin"), false);
});

test("Manager job title does not elevate an employee system role", async () => {
  const db = createSeedDb();
  const employee = db.users.find(user => user.role === "employee" && user.status === "active")!;
  employee.title = "Manager";
  const session = { userId: employee.id, role: "employee" as const };
  const result = await applySharedCommand(db, { type: "reviewOvertime", payload: { id: "ot-any", status: "approved" } }, session);
  assert.equal(employee.role, "employee");
  assert.equal(result.code, "ADMIN_REQUIRED");
  assert.equal(canAccess(employee.role, "/admin"), false);
});

test("three system roles remain explicit while unknown roles default deny", async () => {
  const db = createSeedDb();
  const employee = db.users.find(user => user.role === "employee")!;
  const unknown = await applySharedCommand(db, { type: "markAllNotificationsRead", payload: { userId: employee.id } }, { userId: employee.id, role: "accountant" });
  assert.equal(unknown.code, "UNKNOWN_ROLE");
  const api = readFileSync(resolve(process.cwd(), "scripts", "server", "http-api.mjs"), "utf8");
  const commands = readFileSync(resolve(process.cwd(), "scripts", "server", "app-db-commands.mjs"), "utf8");
  assert.match(api, /AUTHORIZED_ROLES = new Set\(\["owner", "admin", "employee", "manager"\]\)/);
  assert.doesNotMatch(commands, /ADMIN_OR_MANAGER_COMMANDS|managedEmployeeIds/);
});

test("manager production migration draft is read-only by default", () => {
  const sql = readFileSync(resolve(process.cwd(), "scripts", "server", "manager-role-migration-draft.sql"), "utf8");
  const executable = sql.split("\n").filter(line => !line.trimStart().startsWith("--")).join("\n");
  assert.match(executable, /BEGIN TRANSACTION READ ONLY/);
  assert.match(executable, /WHERE role = 'manager'/);
  assert.doesNotMatch(executable, /\b(UPDATE|INSERT|DELETE|ALTER|DROP|TRUNCATE)\b/i);
  assert.match(sql, /OWNER_APPROVAL_REQUIRED/);
  assert.match(sql, /UPDATE sessions SET revoked_at/);
});
