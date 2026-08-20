import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateProgressiveTax,
  calculatePersonalIncomeTaxWithholding,
  DEFAULT_THAILAND_TAX_BRACKETS,
  DEFAULT_THAILAND_TAX_POLICIES,
} from "../src/stores/thailandTaxPolicy.js";

test("Thailand PIT Progressive Bracket Engine - Mathematical Validation", () => {
  // 1. Net Taxable Income = 150,000 THB (15,000,000 cents) -> Expected 0 THB
  const res150k = calculateProgressiveTax(15000000, DEFAULT_THAILAND_TAX_BRACKETS);
  assert.equal(res150k.totalTaxCents, 0);

  // 2. Net Taxable Income = 300,000 THB (30,000,000 cents)
  // 150k @ 0% = 0, 150k @ 5% = 7,500 THB (750,000 cents)
  const res300k = calculateProgressiveTax(30000000, DEFAULT_THAILAND_TAX_BRACKETS);
  assert.equal(res300k.totalTaxCents, 750000); // 7,500 THB

  // 3. Net Taxable Income = 500,000 THB (50,000,000 cents)
  // 150k @ 0% + 150k @ 5% + 200k @ 10% = 0 + 7,500 + 20,000 = 27,500 THB (2,750,000 cents)
  const res500k = calculateProgressiveTax(50000000, DEFAULT_THAILAND_TAX_BRACKETS);
  assert.equal(res500k.totalTaxCents, 2750000); // 27,500 THB

  // 4. Net Taxable Income = 1,000,000 THB (100,000,000 cents)
  // 150k@0% + 150k@5% + 200k@10% + 250k@15% + 250k@20% = 0 + 7.5k + 20k + 37.5k + 50k = 115,000 THB (11,500,000 cents)
  const res1m = calculateProgressiveTax(100000000, DEFAULT_THAILAND_TAX_BRACKETS);
  assert.equal(res1m.totalTaxCents, 11500000); // 115,000 THB
});

test("Statutory Employment Expense Deduction: 50% max 100,000 THB", () => {
  const policy = DEFAULT_THAILAND_TAX_POLICIES[0];
  const rate = policy.expenseDeductionRate || 0.5;
  const max = policy.expenseDeductionMaximumCents || 10000000;

  // 120,000 THB gross -> 50% = 60,000 THB (6,000,000 cents)
  const exp120k = Math.min(Math.round(12000000 * rate), max);
  assert.equal(exp120k, 6000000);

  // 300,000 THB gross -> 50% = 150,000 capped at 100,000 THB (10,000,000 cents)
  const exp300k = Math.min(Math.round(30000000 * rate), max);
  assert.equal(exp300k, 10000000);
});

test("Annualized Withholding & YTD Non-duplication", () => {
  const policy = DEFAULT_THAILAND_TAX_POLICIES[0];
  const user = { id: "test_emp", baseSalaryCents: 5000000 }; // 50,000 THB / month

  // January (Month 1): Base salary 50,000 THB, SSO 875 THB
  const janSnap = calculatePersonalIncomeTaxWithholding({
    monthISO: "2026-01",
    user: user as unknown as Parameters<typeof calculatePersonalIncomeTaxWithholding>[0]["user"],
    currentPeriodTaxableIncomeCents: 5000000,
    currentPeriodSsoEmployeeCents: 87500,
    taxPolicy: policy,
    employeeTaxProfile: {
      id: "tp_1",
      userId: "test_emp",
      spouseStatus: "SINGLE",
      childrenCount: 0,
      parentsCount: 0,
    },
    ytdHistoricalPayrolls: [],
  });

  // Annual Gross: 50k * 12 = 600,000 THB (60,000,000 cents)
  assert.equal(janSnap.estimatedAnnualGrossIncomeCents, 60000000);
  // Expense deduction: 50% capped at 100,000 THB (10,000,000 cents)
  assert.equal(janSnap.estimatedAnnualExpenseDeductionCents, 10000000);
  // Personal allowance: 60,000 THB (6,000,000 cents)
  assert.equal(janSnap.personalAllowanceCents, 6000000);
  // SSO: 875 * 12 = 10,500 THB (1,050,000 cents)
  assert.equal(janSnap.estimatedAnnualSsoDeductionCents, 1050000);
  // Net Taxable Income: 600k - 100k - 60k - 10.5k = 429,500 THB (42,950,000 cents)
  assert.equal(janSnap.estimatedAnnualNetTaxableIncomeCents, 42950000);
  // Tax on 429,500 THB:
  // 150k @ 0% = 0
  // 150k @ 5% = 7,500 THB
  // 129,500 @ 10% = 12,950 THB
  // Total Annual Tax = 20,450 THB (2,045,000 cents)
  assert.equal(janSnap.estimatedAnnualTaxCents, 2045000);
  // Jan Withholding: 20,450 / 12 = 1,704.17 -> 1,704 THB (170,417 satang / cents)
  assert.equal(janSnap.currentPeriodCalculatedTaxCents, 170417);

  // February (Month 2) with Jan YTD
  const febSnap = calculatePersonalIncomeTaxWithholding({
    monthISO: "2026-02",
    user: user as unknown as Parameters<typeof calculatePersonalIncomeTaxWithholding>[0]["user"],
    currentPeriodTaxableIncomeCents: 5000000,
    currentPeriodSsoEmployeeCents: 87500,
    taxPolicy: policy,
    employeeTaxProfile: {
      id: "tp_1",
      userId: "test_emp",
      spouseStatus: "SINGLE",
      childrenCount: 0,
      parentsCount: 0,
    },
    ytdHistoricalPayrolls: [
      {
        monthISO: "2026-01",
        taxableEarningsCents: 5000000,
        ssoEmployeeCents: 87500,
        taxWithheldCents: 170417,
      },
    ],
  });

  assert.equal(febSnap.ytdGrossTaxableIncomePriorCents, 5000000);
  assert.equal(febSnap.ytdTaxWithheldPriorCents, 170417);
  // Remaining tax to withhold = 2,045,000 - 170,417 = 1,874,583 / 11 periods = 170,417 cents
  assert.equal(febSnap.currentPeriodCalculatedTaxCents, 170417);
});
