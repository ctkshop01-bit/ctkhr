import test from "node:test";
import assert from "node:assert/strict";
import { createSeedDb } from "../src/data/seedDb.js";
import { sanitizeDb } from "../scripts/server/security.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function employeeProjection() {
  const db = createSeedDb();
  const employee = db.users.find(item => item.role === "employee" && item.status === "active")!;
  return { db, employee, snapshot: sanitizeDb(db, { userId: employee.id, role: "employee" }) as any };
}

test("employee snapshot contains only own payroll records", () => {
  const { employee, snapshot } = employeeProjection();
  assert.equal(snapshot.payrollItems.every((item: any) => item.userId === employee.id), true);
  assert.equal(snapshot.payrollLineItems.every((item: any) => item.userId === employee.id || snapshot.payrollItems.some((payroll: any) => payroll.id === item.payrollItemId)), true);
});

test("employee directory excludes bank tax social security and salary fields", () => {
  const { employee, snapshot } = employeeProjection();
  for (const user of snapshot.users.filter((item: any) => item.id !== employee.id)) {
    for (const field of ["bankAccount", "bankAccountNumber", "taxId", "socialSecurityNo", "baseSalaryCents", "salaryHistory", "passwordHash", "address", "phone", "email"]) {
      assert.equal(user[field], undefined, `${field} must not be exposed`);
    }
  }
});

test("employee snapshot excludes audit logs and admin-only collections", () => {
  const { snapshot } = employeeProjection();
  assert.equal(snapshot.auditLogs, undefined);
  assert.equal(snapshot.sessions, undefined);
  assert.equal(snapshot.approvalLogs, undefined);
  assert.equal(snapshot.employeeTaxProfiles, undefined);
  assert.equal(snapshot.handbookDraft, null);
});

test("manager projection no longer receives all employee data", () => {
  const db = createSeedDb();
  const employee = db.users.find(item => item.role === "employee")!;
  employee.role = "manager";
  const snapshot = sanitizeDb(db, { userId: employee.id, role: "manager" }) as any;
  assert.equal(snapshot.payrollItems.every((item: any) => item.userId === employee.id), true);
  assert.equal(snapshot.attendanceDaily.every((item: any) => item.userId === employee.id), true);
  assert.equal(snapshot.auditLogs, undefined);
});

test("client replaces prior database state so omitted admin fields cannot remain stale", () => {
  const source = readFileSync(resolve(process.cwd(), "src", "stores", "dbStore.ts"), "utf8");
  assert.match(source, /replaceDbData\(snapshot\.db\)/);
  assert.match(source, /set\(current\s*=>[\s\S]*typeof value === "function"[\s\S]*}, true\)/);
});
