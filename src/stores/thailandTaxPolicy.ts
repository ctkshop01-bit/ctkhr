import type {
  ThailandTaxPolicy,
  TaxBracket,
  TaxCalculationSnapshot,
  TaxBracketBreakdownItem,
  EmployeeTaxProfile,
  User,
  PublicUser,
} from "../types/domain.js";

/**
 * Standard Thailand Personal Income Tax Progressive Brackets (Statutory PIT Structure)
 */
export const DEFAULT_THAILAND_TAX_BRACKETS: TaxBracket[] = [
  { minNetIncomeCents: 0, maxNetIncomeCents: 15000000, rate: 0.0, label: "0 – 150,000 THB (免税 / Exempt)" },
  { minNetIncomeCents: 15000000, maxNetIncomeCents: 30000000, rate: 0.05, label: "150,001 – 300,000 THB (5%)" },
  { minNetIncomeCents: 30000000, maxNetIncomeCents: 50000000, rate: 0.10, label: "300,001 – 500,000 THB (10%)" },
  { minNetIncomeCents: 50000000, maxNetIncomeCents: 75000000, rate: 0.15, label: "500,001 – 750,000 THB (15%)" },
  { minNetIncomeCents: 75000000, maxNetIncomeCents: 100000000, rate: 0.20, label: "750,001 – 1,000,000 THB (20%)" },
  { minNetIncomeCents: 100000000, maxNetIncomeCents: 200000000, rate: 0.25, label: "1,000,001 – 2,000,000 THB (25%)" },
  { minNetIncomeCents: 200000000, maxNetIncomeCents: 500000000, rate: 0.30, label: "2,000,001 – 5,000,000 THB (30%)" },
  { minNetIncomeCents: 500000000, maxNetIncomeCents: null, rate: 0.35, label: "> 5,000,000 THB (35%)" },
];

/**
 * Standard Thailand Tax Policy Version (2026 Statutory Standard)
 */
export const DEFAULT_THAILAND_TAX_POLICIES: ThailandTaxPolicy[] = [
  {
    id: "th_pit_2026_v1",
    taxYear: 2026,
    version: 1,
    name: "Thailand Personal Income Tax Standard Policy (2026)",
    effectiveFrom: "2026-01-01",
    status: "ACTIVE",
    expenseDeductionRate: 0.50, // 50% Section 40(1)/(2)
    expenseDeductionMaximumCents: 10000000, // 100,000 THB max
    personalAllowanceCents: 6000000, // 60,000 THB standard personal allowance
    spouseAllowanceCents: 6000000, // 60,000 THB non-income spouse allowance
    childAllowancePerPersonCents: 3000000, // 30,000 THB per child
    parentAllowancePerPersonCents: 3000000, // 30,000 THB per parent (>=60 yrs)
    taxBrackets: DEFAULT_THAILAND_TAX_BRACKETS,
    roundingPolicy: "ROUND_HALF_UP",
    legalReference: "Revenue Code Sections 40(1), 40(2), 42 ter, 47 and 48",
    legalReviewRequired: false,
    notes: "2026年度泰国法定个人所得税代扣代缴标准政策：50%费用扣除（最高10万泰铢），个人免税额6万泰铢，累进税率表0%~35%",
    createdAtISO: "2026-01-01T00:00:00.000Z",
  },
];

export const DEFAULT_TAX_BRACKETS = DEFAULT_THAILAND_TAX_BRACKETS;
export const DEFAULT_TAX_POLICIES = DEFAULT_THAILAND_TAX_POLICIES;

/**
 * Pure deterministic progressive tax calculation.
 * Returns total tax in satang/cents and detailed bracket breakdown.
 */
export function calculateProgressiveTax(
  taxableNetIncomeCents: number,
  brackets: TaxBracket[] = DEFAULT_THAILAND_TAX_BRACKETS
): { totalTaxCents: number; breakdown: TaxBracketBreakdownItem[] } {
  if (taxableNetIncomeCents <= 0) {
    return {
      totalTaxCents: 0,
      breakdown: (brackets || []).map(b => ({
        bracketLabel: b.label,
        taxableInBracketCents: 0,
        rate: b.rate,
        taxCents: 0,
      })),
    };
  }

  let totalTaxCents = 0;
  const breakdown: TaxBracketBreakdownItem[] = [];

  for (const b of brackets) {
    const bracketSpanCents = b.maxNetIncomeCents !== null ? b.maxNetIncomeCents - b.minNetIncomeCents : Infinity;
    if (taxableNetIncomeCents <= b.minNetIncomeCents) {
      breakdown.push({
        bracketLabel: b.label,
        taxableInBracketCents: 0,
        rate: b.rate,
        taxCents: 0,
      });
      continue;
    }

    const incomeInBracket = Math.min(taxableNetIncomeCents - b.minNetIncomeCents, bracketSpanCents);
    const taxInBracket = Math.round(incomeInBracket * b.rate);

    totalTaxCents += taxInBracket;
    breakdown.push({
      bracketLabel: b.label,
      taxableInBracketCents: incomeInBracket,
      rate: b.rate,
      taxCents: taxInBracket,
    });
  }

  return { totalTaxCents, breakdown };
}

export interface TaxAnnualizationInput {
  monthISO: string; // e.g. "2026-08"
  user: User | PublicUser;
  currentPeriodTaxableIncomeCents: number;
  currentPeriodSsoEmployeeCents: number;
  taxPolicy: ThailandTaxPolicy;
  employeeTaxProfile?: EmployeeTaxProfile | null;
  ytdHistoricalPayrolls?: {
    monthISO: string;
    taxableEarningsCents: number;
    ssoEmployeeCents: number;
    taxWithheldCents: number;
  }[];
}

/**
 * Authoritative Thailand Payroll Personal Income Tax Withholding Engine.
 * Implements cumulative / annualized projection methodology according to Revenue Department Section 50(1).
 */
export function calculatePersonalIncomeTaxWithholding(
  input: TaxAnnualizationInput
): TaxCalculationSnapshot {
  const {
    monthISO,
    user,
    currentPeriodTaxableIncomeCents,
    currentPeriodSsoEmployeeCents,
    taxPolicy,
    employeeTaxProfile,
    ytdHistoricalPayrolls = [],
  } = input;

  const monthNum = parseInt(monthISO.split("-")[1] || "1", 10);
  const taxYear = parseInt(monthISO.split("-")[0] || "2026", 10);

  // 1. Calculate YTD Prior Values
  const ytdTaxableIncomePriorCents = ytdHistoricalPayrolls.reduce((sum, p) => sum + (p.taxableEarningsCents || 0), 0);
  const ytdSsoEmployeePriorCents = ytdHistoricalPayrolls.reduce((sum, p) => sum + (p.ssoEmployeeCents || 0), 0);
  const ytdTaxWithheldPriorCents = ytdHistoricalPayrolls.reduce((sum, p) => sum + (p.taxWithheldCents || 0), 0);

  // 2. Determine employment duration and remaining periods in current tax year
  const remainingPeriodsAfterCurrent = Math.max(0, 12 - monthNum);

  // 3. Project Total Annual Assessable Income
  // Include prior external employer income if verified
  const previousEmployerIncomeCents = employeeTaxProfile?.previousEmployerIncomeCents || 0;
  const previousEmployerTaxWithheldCents = employeeTaxProfile?.previousEmployerTaxWithheldCents || 0;

  // Project recurring base income for remaining periods (using regular base salary)
  const estimatedRemainingIncomeCents = (user.baseSalaryCents || 0) * remainingPeriodsAfterCurrent;
  
  const estimatedAnnualGrossIncomeCents =
    previousEmployerIncomeCents +
    ytdTaxableIncomePriorCents +
    currentPeriodTaxableIncomeCents +
    estimatedRemainingIncomeCents;

  // 4. Calculate Statutory Expense Deduction (50% max 100,000 THB)
  const expenseRate = taxPolicy.expenseDeductionRate || 0.50;
  const maxExpenseCents = taxPolicy.expenseDeductionMaximumCents || 10000000;
  const estimatedAnnualExpenseDeductionCents = Math.min(
    Math.round(estimatedAnnualGrossIncomeCents * expenseRate),
    maxExpenseCents
  );

  // 5. Calculate Statutory Personal & Dependent Allowances
  const personalAllowanceCents = taxPolicy.personalAllowanceCents || 6000000;
  let additionalAllowancesCents = 0;

  if (employeeTaxProfile) {
    if (employeeTaxProfile.spouseStatus === "MARRIED_NO_INCOME") {
      additionalAllowancesCents += taxPolicy.spouseAllowanceCents || 6000000;
    }
    const eligibleChildren = (employeeTaxProfile.childrenCount || 0);
    additionalAllowancesCents += eligibleChildren * (taxPolicy.childAllowancePerPersonCents || 3000000);

    const eligibleParents = (employeeTaxProfile.parentsCount || 0);
    additionalAllowancesCents += eligibleParents * (taxPolicy.parentAllowancePerPersonCents || 3000000);

    // Other verified approved deductions (Life insurance, PVD, Home loan interest, etc.)
    additionalAllowancesCents += (employeeTaxProfile.lifeInsuranceDeductionCents || 0);
    additionalAllowancesCents += (employeeTaxProfile.healthInsuranceDeductionCents || 0);
    additionalAllowancesCents += (employeeTaxProfile.providentFundDeductionCents || 0);
    additionalAllowancesCents += (employeeTaxProfile.homeLoanInterestDeductionCents || 0);
    additionalAllowancesCents += (employeeTaxProfile.otherApprovedDeductionCents || 0);
  }

  // 6. Annualized Social Security Tax Deduction (from actual Phase 5 SSO engine)
  // Projected remaining SSO at standard rate based on current period or base salary
  const projectedRemainingSsoCents = currentPeriodSsoEmployeeCents * remainingPeriodsAfterCurrent;
  const estimatedAnnualSsoDeductionCents =
    ytdSsoEmployeePriorCents +
    currentPeriodSsoEmployeeCents +
    projectedRemainingSsoCents;

  // 7. Calculate Estimated Net Taxable Income
  const totalDeductionsAndAllowancesCents =
    estimatedAnnualExpenseDeductionCents +
    personalAllowanceCents +
    additionalAllowancesCents +
    estimatedAnnualSsoDeductionCents;

  const estimatedAnnualNetTaxableIncomeCents = Math.max(
    0,
    estimatedAnnualGrossIncomeCents - totalDeductionsAndAllowancesCents
  );

  // 8. Apply Progressive PIT Brackets
  const { totalTaxCents: estimatedAnnualTaxCents, breakdown: taxBracketBreakdown } =
    calculateProgressiveTax(estimatedAnnualNetTaxableIncomeCents, taxPolicy.taxBrackets);

  // 9. Reconcile Current Period Withholding against YTD
  // Total tax to be collected up to current period = (estimatedAnnualTax / totalExpectedPeriods) * periodsElapsed
  // Current Period Tax = Total tax to be collected - Tax already withheld prior
  const totalTaxWithheldPriorCents = ytdTaxWithheldPriorCents + previousEmployerTaxWithheldCents;
  
  let currentPeriodCalculatedTaxCents = 0;
  let taxReviewRequired = false;
  let taxReviewReason: string | undefined = undefined;

  if (estimatedAnnualTaxCents <= 0) {
    currentPeriodCalculatedTaxCents = 0;
  } else {
    // Method standard: (Annual Tax - Prior Withheld) / Remaining Periods Including Current
    const periodsLeftIncludingCurrent = remainingPeriodsAfterCurrent + 1;
    const remainingTaxToWithhold = estimatedAnnualTaxCents - totalTaxWithheldPriorCents;

    if (remainingTaxToWithhold < 0) {
      // Prior over-withholding would lead to negative withholding -> flag for review
      currentPeriodCalculatedTaxCents = 0;
      taxReviewRequired = true;
      taxReviewReason = `既往已累计代扣税额 (฿${(totalTaxWithheldPriorCents / 100).toFixed(2)}) 超过预估全年总税额 (฿${(estimatedAnnualTaxCents / 100).toFixed(2)})，当月暂不扣税并标记复核`;
    } else {
      currentPeriodCalculatedTaxCents = Math.round(remainingTaxToWithhold / periodsLeftIncludingCurrent);
    }
  }

  return {
    id: `tax_snap_${user.id}_${monthISO}`,
    taxYear,
    monthISO,
    userId: user.id,
    taxPolicyId: taxPolicy.id,
    taxPolicyVersion: taxPolicy.version,
    taxPolicySnapshot: {
      id: taxPolicy.id,
      taxYear: taxPolicy.taxYear,
      version: taxPolicy.version,
      name: taxPolicy.name,
      expenseDeductionRate: taxPolicy.expenseDeductionRate,
      expenseDeductionMaximumCents: taxPolicy.expenseDeductionMaximumCents,
      personalAllowanceCents: taxPolicy.personalAllowanceCents,
      taxBrackets: taxPolicy.taxBrackets,
    },
    ytdGrossTaxableIncomePriorCents: ytdTaxableIncomePriorCents,
    currentPeriodTaxableIncomeCents,
    estimatedRemainingIncomeCents,
    estimatedAnnualGrossIncomeCents,
    estimatedAnnualExpenseDeductionCents,
    personalAllowanceCents,
    additionalAllowancesCents,
    estimatedAnnualSsoDeductionCents,
    estimatedAnnualNetTaxableIncomeCents,
    taxBracketBreakdown,
    estimatedAnnualTaxCents,
    ytdTaxWithheldPriorCents: totalTaxWithheldPriorCents,
    currentPeriodCalculatedTaxCents,
    taxReviewRequired,
    taxReviewReason,
    createdAtISO: new Date().toISOString(),
  };
}
