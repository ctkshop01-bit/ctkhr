import assert from "node:assert/strict";
import { test } from "node:test";
import { createSeedDb } from "../src/data/seedDb.js";
import {
  synthesizeLineItemsForPayrollItem,
} from "../scripts/server/security.mjs";
import { applySharedCommand as applyAuthorizedCommand } from "../scripts/server/app-db-commands.mjs";

const applySharedCommand = (db: any, command: any, context?: any) => applyAuthorizedCommand(
  db,
  command,
  context || { userId: db.users.find((user: any) => user.role === "admin")?.id, role: "admin" },
);
import { transformAppDbToPgSchema } from "../scripts/server/pg-migration.mjs";

test("Payroll Detail Upgrade - Backward compatibility synthesis for legacy records", () => {
  const legacyItem = {
    id: "payroll_test_1",
    userId: "emp_1",
    monthISO: "2026-08",
    baseSalaryCents: 1000000,
    overtimePayCents: 150000,
    paidLeaveDays: 2,
    unpaidLeaveDays: 1,
    unpaidLeaveDeductionCents: 50000,
    missingDays: 0,
    missingDeductionCents: 0,
    deductionsCents: 50000,
    netPayCents: 1100000,
    generatedAtISO: "2026-08-01T00:00:00.000Z",
  };

  const lineItems = synthesizeLineItemsForPayrollItem(legacyItem, []);
  assert.equal(lineItems.length, 3);

  const baseItem = lineItems.find(i => i.type === "BASE_SALARY");
  assert.ok(baseItem);
  assert.equal(baseItem.amountCents, 1000000);
  assert.equal(baseItem.category, "earnings");

  const otItem = lineItems.find(i => i.type === "OVERTIME_PAY");
  assert.ok(otItem);
  assert.equal(otItem.amountCents, 150000);
  assert.equal(otItem.category, "earnings");

  const unpaidItem = lineItems.find(i => i.type === "UNPAID_LEAVE_DEDUCTION");
  assert.ok(unpaidItem);
  assert.equal(unpaidItem.amountCents, 50000);
  assert.equal(unpaidItem.category, "deductions");
});

test("Payroll Detail Upgrade - Add, Update, Delete Line Items and Lock/Unlock Payroll", async () => {
  const seed = createSeedDb();
  let db = { ...seed };

  // 1. Generate Payroll
  const genResult = await applySharedCommand(db, {
    type: "generatePayroll",
    payload: { monthISO: "2026-08" },
  });
  db = genResult.db;

  const payrollItem = db.payrollItems.find(p => p.monthISO === "2026-08");
  assert.ok(payrollItem);
  const initialNet = payrollItem.netPayCents;

  // 2. Add custom line item (ATTENDANCE_ALLOWANCE)
  const addResult = await applySharedCommand(db, {
    type: "addPayrollLineItem",
    payload: {
      payrollItemId: payrollItem.id,
      type: "ATTENDANCE_ALLOWANCE",
      title: "全勤奖金",
      amountCents: 20000,
      category: "earnings",
      adjustmentReason: "打卡全勤补奖",
    },
  });
  db = addResult.db;

  let updatedItem = db.payrollItems.find(p => p.id === payrollItem.id);
  assert.equal(updatedItem.netPayCents, initialNet + 20000);

  // 3. Lock Payroll
  const lockResult = await applySharedCommand(db, {
    type: "lockPayroll",
    payload: { monthISO: "2026-08", lockReason: "8月结算封盘" },
  });
  db = lockResult.db;

  updatedItem = db.payrollItems.find(p => p.id === payrollItem.id);
  assert.equal(updatedItem.isLocked, true);
  assert.equal(updatedItem.lockReason, "8月结算封盘");

  // 4. Try modifying locked payroll item - should be rejected protecting historical payroll
  const updateLockedRes = await applySharedCommand(db, {
    type: "updatePayrollItem",
    payload: {
      id: payrollItem.id,
      patch: { baseSalaryCents: 999999 },
    },
  });
  assert.equal(updateLockedRes.ok, false);
  assert.match(updateLockedRes.message, /锁定/);

  // 5. Unlock Payroll
  const unlockResult = await applySharedCommand(db, {
    type: "unlockPayroll",
    payload: { monthISO: "2026-08", unlockReason: "管理员特殊复核" },
  });
  db = unlockResult.db;

  updatedItem = db.payrollItems.find(p => p.id === payrollItem.id);
  assert.equal(updatedItem.isLocked, false);
});

test("PostgreSQL Migration Foundation - AppDb snapshot to PG schema transformer (DATA_LOSS = 0)", async () => {
  const seed = createSeedDb();
  let db = { ...seed };

  // Ensure payroll generated
  const genResult = await applySharedCommand(db, {
    type: "generatePayroll",
    payload: { monthISO: "2026-08" },
  });
  db = genResult.db;

  const pgSnapshot = transformAppDbToPgSchema(db);

  assert.equal(pgSnapshot.usersCount, db.users.length);
  assert.equal(pgSnapshot.payrollItemsCount, db.payrollItems.length);
  assert.ok(pgSnapshot.payrollLineItemsCount >= db.payrollItems.length);

  // Verify fields match without data loss
  const firstUser = pgSnapshot.pgUsers[0];
  assert.ok(firstUser.id);
  assert.ok(firstUser.username);
  assert.ok(firstUser.name);

  const firstPgPayroll = pgSnapshot.pgPayrollItems[0];
  assert.ok(firstPgPayroll.id);
  assert.ok(firstPgPayroll.user_id);
  assert.ok(firstPgPayroll.month_iso);
  assert.equal(typeof firstPgPayroll.net_pay_cents, "number");

  const firstLineItem = pgSnapshot.pgPayrollLineItems[0];
  assert.ok(firstLineItem.id);
  assert.ok(firstLineItem.payroll_item_id);
  assert.ok(firstLineItem.type);
  assert.ok(firstLineItem.category);
});
