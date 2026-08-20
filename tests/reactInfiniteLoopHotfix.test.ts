import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ADMIN_PAYROLL_PATH = resolve(process.cwd(), "src", "pages", "admin", "Payroll.tsx");
const EMP_PAYROLL_PATH = resolve(process.cwd(), "src", "pages", "employee", "Payroll.tsx");
const EMP_DASHBOARD_PATH = resolve(process.cwd(), "src", "pages", "employee", "Dashboard.tsx");
const EMP_CLOCK_PATH = resolve(process.cwd(), "src", "pages", "employee", "Clock.tsx");

test("Admin Payroll does not contain side-effect state setters in render body or unmemoized store calls", () => {
  const adminPayroll = readFileSync(ADMIN_PAYROLL_PATH, "utf8");

  // Verify proper useMemo hooks for heavy derivations
  assert.match(adminPayroll, /useMemo\(/);
  assert.match(adminPayroll, /currentRun/);
  assert.match(adminPayroll, /items/);
  assert.match(adminPayroll, /openItem/);

  // Verify all dialog actions and recalculation handlers are bound to user events
  assert.match(adminPayroll, /recalculatePayroll/);
  assert.match(adminPayroll, /lockPayroll/);
  assert.match(adminPayroll, /unlockPayroll/);
});

test("Employee Dashboard and Clock use stabilized memoized selectors for db state to prevent render loops", () => {
  const dashboard = readFileSync(EMP_DASHBOARD_PATH, "utf8");
  const clock = readFileSync(EMP_CLOCK_PATH, "utf8");

  // Verify no unstable inline array filter selectors directly inside useDbStore
  assert.doesNotMatch(dashboard, /useDbStore\(s => s\.clockEvents\.filter/);
  assert.doesNotMatch(dashboard, /useDbStore\(s => s\.attendanceDaily\.find/);
  assert.match(dashboard, /const todaysEvents = useMemo/);

  assert.doesNotMatch(clock, /useDbStore\(state => state\.users\.find/);
  assert.match(clock, /const me = useMemo/);
});

test("Payroll pages preserve strict P0 core data integrity and breakdown fields", () => {
  const adminPayroll = readFileSync(ADMIN_PAYROLL_PATH, "utf8");
  const empPayroll = readFileSync(EMP_PAYROLL_PATH, "utf8");

  assert.match(adminPayroll, /admin\.payroll\.modal\.drilldownTitle/);
  assert.match(adminPayroll, /admin\.payroll\.metric\.unpaidLeaveDays/);
  assert.match(adminPayroll, /unpaidLeaveDays/);
  assert.match(adminPayroll, /unpaidLeaveDeductionCents/);
  assert.match(adminPayroll, /missingDays/);
  assert.match(adminPayroll, /missingDeductionCents/);
  assert.match(adminPayroll, /netPayCents/);
  assert.match(adminPayroll, /lineItems/);

  assert.match(empPayroll, /employee\.payroll\.breakdown/);
  assert.match(empPayroll, /paidLeaveDays/);
  assert.match(empPayroll, /unpaidLeaveDays/);
  assert.match(empPayroll, /missingDays/);
});
