import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeedDb } from "../src/data/seedDb.js";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";
import { sanitizeDb } from "../scripts/server/security.mjs";

function fixture() {
  const db = createSeedDb();
  const admin = db.users.find(user => user.role === "admin" && user.status === "active")!;
  const employee = db.users.find(user => user.role === "employee" && user.status === "active")!;
  const owner = { id: "owner_approval_local", username: "approval-owner", name: "LOCAL_DEV_ONLY OWNER", role: "owner", status: "active", passwordHash: "test", createdAtISO: new Date().toISOString() } as any;
  db.users.unshift(owner);
  db.approvalSettings = { leaveReviewerUserId: null, overtimeReviewerUserId: null, attendanceReviewerUserId: null };
  return {
    db,
    owner,
    admin,
    employee,
    ownerSession: { userId: owner.id, role: "owner" as const },
    adminSession: { userId: admin.id, role: "admin" as const },
    employeeSession: { userId: employee.id, role: "employee" as const },
  };
}

test("OWNER can configure Leave reviewer", async () => {
  const { db, admin, ownerSession } = fixture();
  const result = await applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: admin.id } }, ownerSession);
  assert.equal(result.ok, true);
  assert.equal(result.db.approvalSettings.leaveReviewerUserId, admin.id);
});

test("ADMIN can configure Leave reviewer without changing roles", async () => {
  const { db, owner, admin, adminSession } = fixture();
  const result = await applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: owner.id } }, adminSession);
  assert.equal(result.ok, true);
  assert.equal(result.db.users.find((user: any) => user.id === admin.id).role, "admin");
  assert.equal(result.db.users.find((user: any) => user.id === owner.id).role, "owner");
});

test("EMPLOYEE cannot modify approval configuration", async () => {
  const { db, admin, employeeSession } = fixture();
  const result = await applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: admin.id } }, employeeSession);
  assert.equal(result.ok, false);
  assert.equal(result.code, "ADMIN_REQUIRED");
});

test("unconfigured Leave reviewer rejects employee submit with stable code", async () => {
  const { db, employee, employeeSession } = fixture();
  const result = await applySharedCommand(db, { type: "submitLeave", payload: { userId: employee.id, leaveType: "annual", startISO: "2026-09-01T09:00:00Z", endISO: "2026-09-01T18:00:00Z", reason: "Test" } }, employeeSession);
  assert.equal(result.code, "APPROVER_NOT_CONFIGURED");
});

test("unconfigured Overtime reviewer rejects employee submit with stable code", async () => {
  const { db, employee, employeeSession } = fixture();
  const result = await applySharedCommand(db, { type: "submitOvertime", payload: { userId: employee.id, startISO: "2026-09-01T18:00:00Z", endISO: "2026-09-01T20:00:00Z", reason: "Test" } }, employeeSession);
  assert.equal(result.code, "APPROVER_NOT_CONFIGURED");
});

test("unconfigured Attendance Exception reviewer rejects confirmation", async () => {
  const { db, adminSession } = fixture();
  db.attendanceDaily = [{ id: "att-unconfigured", userId: "employee", dateISO: "2026-09-01", status: "missing", confirmed: false }] as any;
  const result = await applySharedCommand(db, { type: "confirmAttendance", payload: { attendanceId: "att-unconfigured", patch: {} } }, adminSession);
  assert.equal(result.code, "APPROVER_NOT_CONFIGURED");
});

test("no first-admin or current-admin fallback is used", async () => {
  const { db, employee, employeeSession } = fixture();
  assert.ok(db.users.some(user => user.role === "admin" && user.status === "active"));
  const result = await applySharedCommand(db, { type: "submitLeave", payload: { userId: employee.id, startISO: "2026-09-02T09:00:00Z", endISO: "2026-09-02T18:00:00Z" } }, employeeSession);
  assert.equal(result.code, "APPROVER_NOT_CONFIGURED");
});

test("employee payload reviewerId is ignored and server configuration wins", async () => {
  const { db, admin, employee, owner, employeeSession } = fixture();
  db.approvalSettings.leaveReviewerUserId = admin.id;
  const result = await applySharedCommand(db, { type: "submitLeave", payload: { userId: employee.id, reviewerId: owner.id, leaveType: "annual", startISO: "2026-09-03T09:00:00Z", endISO: "2026-09-03T18:00:00Z" } }, employeeSession);
  assert.equal(result.ok, true);
  assert.equal(result.result.reviewerId, admin.id);
});

test("inactive reviewer cannot be configured or used", async () => {
  const { db, admin, ownerSession, employee, employeeSession } = fixture();
  admin.status = "inactive";
  await assert.rejects(() => applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: admin.id } }, ownerSession), /active OWNER or ADMIN/);
  db.approvalSettings.leaveReviewerUserId = admin.id;
  const result = await applySharedCommand(db, { type: "submitLeave", payload: { userId: employee.id } }, employeeSession);
  assert.equal(result.code, "APPROVER_NOT_CONFIGURED");
});

test("EMPLOYEE role reviewer cannot be configured or used", async () => {
  const { db, employee, ownerSession, employeeSession } = fixture();
  await assert.rejects(() => applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: employee.id } }, ownerSession), /active OWNER or ADMIN/);
  db.approvalSettings.leaveReviewerUserId = employee.id;
  const result = await applySharedCommand(db, { type: "submitLeave", payload: { userId: employee.id } }, employeeSession);
  assert.equal(result.code, "APPROVER_NOT_CONFIGURED");
});

test("reviewer status change immediately invalidates configuration and writes Audit Log", async () => {
  const { db, admin, ownerSession, employee, employeeSession } = fixture();
  db.approvalSettings.leaveReviewerUserId = admin.id;
  const disabled = await applySharedCommand(db, { type: "setPrivilegedAccountStatus", payload: { userId: admin.id, status: "inactive" } }, ownerSession);
  assert.equal(disabled.db.auditLogs.some((log: any) => log.action === "APPROVAL_REVIEWER_INVALIDATED" && log.entityId === "LEAVE_REVIEWER"), true);
  const submit = await applySharedCommand(disabled.db, { type: "submitLeave", payload: { userId: employee.id } }, employeeSession);
  assert.equal(submit.code, "APPROVER_NOT_CONFIGURED");
});

test("configured reviewer cannot approve their own request", async () => {
  const { db, owner, ownerSession } = fixture();
  db.approvalSettings.leaveReviewerUserId = owner.id;
  db.leaveRequests = [{ id: "leave-self", userId: owner.id, employeeId: owner.id, leaveType: "annual", startISO: "2026-09-01T09:00:00Z", endISO: "2026-09-01T18:00:00Z", durationMinutes: 480, durationDays: 1, hours: 8, paidStatus: "paid", reason: "Test", status: "pending", createdAtISO: new Date().toISOString() }] as any;
  const result = await applySharedCommand(db, { type: "reviewLeave", payload: { id: "leave-self", reviewerId: owner.id, status: "approved" } }, ownerSession);
  assert.equal(result.code, "SELF_APPROVAL_BLOCKED");
});

test("review command trusts configured reviewer and Session, not payload reviewerId", async () => {
  const { db, admin, employee, owner, adminSession } = fixture();
  db.approvalSettings.leaveReviewerUserId = admin.id;
  db.leaveRequests = [{ id: "leave-assigned", userId: employee.id, employeeId: employee.id, leaveType: "annual", startISO: "2026-09-01T09:00:00Z", endISO: "2026-09-01T18:00:00Z", durationMinutes: 480, durationDays: 1, hours: 8, paidStatus: "paid", reason: "Test", status: "pending", createdAtISO: new Date().toISOString() }] as any;
  const result = await applySharedCommand(db, { type: "reviewLeave", payload: { id: "leave-assigned", reviewerId: owner.id, status: "rejected" } }, adminSession);
  assert.equal(result.ok, true);
  assert.equal(result.db.leaveRequests[0].reviewerId, admin.id);
});

test("setting, changing, and clearing reviewers create detailed Audit Logs", async () => {
  const { db, admin, owner, ownerSession } = fixture();
  const setResult = await applySharedCommand(db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: admin.id } }, ownerSession);
  const changeResult = await applySharedCommand(setResult.db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: owner.id } }, ownerSession);
  const clearResult = await applySharedCommand(changeResult.db, { type: "updateApprovalSettings", payload: { leaveReviewerUserId: null } }, ownerSession);
  const actions = clearResult.db.auditLogs.filter((log: any) => log.entityId === "LEAVE_REVIEWER").map((log: any) => log.action);
  assert.deepEqual(actions, ["APPROVAL_REVIEWER_SET", "APPROVAL_REVIEWER_CHANGED", "APPROVAL_REVIEWER_CLEARED"]);
});

test("EMPLOYEE snapshot and portal do not expose approval management data", () => {
  const { db, employeeSession } = fixture();
  const snapshot = sanitizeDb(db, employeeSession) as any;
  const layout = readFileSync(resolve(process.cwd(), "src/pages/employee/EmployeeLayout.tsx"), "utf8");
  const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
  assert.equal(snapshot.approvalSettings, undefined);
  assert.doesNotMatch(layout, /approval-settings/);
  assert.match(app, /<RequireAuth allowedRoles=\{\["owner", "admin"\]\} \/>[\s\S]*?approval-settings/);
});
