import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateOvertimePayCents,
  recalculatePayrollItemTotals,
} from "../scripts/server/app-db-commands.mjs";

test("OT Formula Exact Validation: approvedOtMinutes / 60 * 50 THB (5000 cents)", () => {
  // 30 min = 25.00 THB (2500 cents)
  assert.equal(calculateOvertimePayCents(30, 5000), 2500);

  // 35 min = 29.17 THB (2917 cents)
  assert.equal(calculateOvertimePayCents(35, 5000), 2917);

  // 40 min = 33.33 THB (3333 cents)
  assert.equal(calculateOvertimePayCents(40, 5000), 3333);

  // 45 min = 37.50 THB (3750 cents)
  assert.equal(calculateOvertimePayCents(45, 5000), 3750);

  // 60 min = 50.00 THB (5000 cents)
  assert.equal(calculateOvertimePayCents(60, 5000), 5000);

  // 100 min = 83.33 THB (8333 cents)
  assert.equal(calculateOvertimePayCents(100, 5000), 8333);
});

test("Payroll Totals: Gross = sum earnings, Total Deductions = sum deductions, Net = Gross - Deductions", () => {
  const item = {
    baseSalaryCents: 2600000,
    overtimePayCents: 5000,
    allowancesCents: 0,
    grossEarningsCents: 0,
    deductionsCents: 0,
    netPayCents: 0,
  };

  const lines = [
    { type: "BASE_SALARY", category: "EARNING", amountCents: 2600000 },
    { type: "OVERTIME_PAY", category: "EARNING", amountCents: 5000 },
    { type: "BONUS", category: "EARNING", amountCents: 200000 },
    { type: "LATE_DEDUCTION", category: "DEDUCTION", amountCents: 10000 },
    { type: "ABSENCE_DEDUCTION", category: "DEDUCTION", amountCents: 100000 },
  ];

  recalculatePayrollItemTotals(item, lines);

  assert.equal(item.grossEarningsCents, 2600000 + 5000 + 200000); // 2,805,000 cents (28,050.00 THB)
  assert.equal(item.deductionsCents, 10000 + 100000); // 110,000 cents (1,100.00 THB)
  assert.equal(item.netPayCents, item.grossEarningsCents - item.deductionsCents); // 2,695,000 cents (26,950.00 THB)
});

test("Negative Net Pay flag protection", () => {
  const item = {
    baseSalaryCents: 100000,
    grossEarningsCents: 0,
    deductionsCents: 0,
    netPayCents: 0,
    status: "CALCULATED",
  };

  const lines = [
    { type: "BASE_SALARY", category: "EARNING", amountCents: 100000 },
    { type: "ABSENCE_DEDUCTION", category: "DEDUCTION", amountCents: 300000 },
  ];

  recalculatePayrollItemTotals(item, lines);

  assert.equal(item.netPayCents, -200000);
  assert.equal(item.status, "REVIEW_REQUIRED");
});
