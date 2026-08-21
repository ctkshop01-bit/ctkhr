import test from "node:test";
import assert from "node:assert/strict";
import { createSeedDb } from "../src/data/seedDb.js";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";

function employeeSession(db: any) {
  const user = db.users.find((item: any) => item.role === "employee" && item.status === "active");
  assert.ok(user);
  return { userId: user.id, role: "employee" as const };
}

test("employee cannot execute an admin command", async () => {
  const db = createSeedDb();
  const result = await applySharedCommand(db, { type: "setUserStatus", payload: { userId: db.users[0].id, status: "inactive" } }, employeeSession(db));
  assert.equal(result.ok, false);
  assert.match(result.message, /Forbidden/);
});

test("employee payload userId cannot target another employee", async () => {
  const db = createSeedDb();
  const session = employeeSession(db);
  const other = db.users.find(item => item.role === "employee" && item.id !== session.userId)!;
  const result = await applySharedCommand(db, { type: "markAllNotificationsRead", payload: { userId: other.id } }, session);
  assert.equal(result.ok, false);
  assert.equal(result.code, "EMPLOYEE_IDOR_BLOCKED");
});

test("employee cannot cancel another employee leave request", async () => {
  const db = createSeedDb();
  const session = employeeSession(db);
  const other = db.users.find(item => item.role === "employee" && item.id !== session.userId)!;
  db.leaveRequests = [{ id: "leave-other", userId: other.id, status: "pending" }] as any;
  const result = await applySharedCommand(db, { type: "cancelLeave", payload: { id: "leave-other" } }, session);
  assert.equal(result.ok, false);
  assert.equal(result.code, "EMPLOYEE_IDOR_BLOCKED");
});

test("employee cannot submit or toggle an unassigned task", async () => {
  const db = createSeedDb();
  const session = employeeSession(db);
  db.tasks = [{ id: "task-other", title: "Other", status: "open", createdAtISO: new Date().toISOString() }] as any;
  db.taskAssignees = [];
  const submit = await applySharedCommand(db, { type: "submitTaskCompletion", payload: { taskId: "task-other", userId: session.userId } }, session);
  const toggle = await applySharedCommand(db, { type: "toggleTaskDone", payload: { taskId: "task-other" } }, session);
  assert.equal(submit.code, "EMPLOYEE_IDOR_BLOCKED");
  assert.equal(toggle.code, "EMPLOYEE_IDOR_BLOCKED");
});
