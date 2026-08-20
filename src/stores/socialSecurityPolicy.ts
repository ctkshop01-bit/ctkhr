import type { SocialSecurityPolicy, User, PublicUser } from "../types/domain.js";

export const DEFAULT_SSO_POLICIES: SocialSecurityPolicy[] = [
  {
    id: "sso_th_sec33_2026",
    name: "Thailand Social Security Section 33 (2026 Standard: 17,500 ฿ Ceiling / 5%)",
    country: "TH",
    scheme: "SSO",
    section: "SECTION_33",
    employeeRate: 0.05,
    employerRate: 0.05,
    minimumWageBaseCents: 165000, // 1,650 THB (Marked for official legal review)
    maximumWageBaseCents: 1750000, // 17,500 THB (Employee max 875 THB, Employer liability 875 THB)
    effectiveFrom: "2026-01-01",
    isTemporaryReduction: false,
    legalReviewRequired: true,
    legalReviewNote: "1,650 THB statutory minimum base configured (Subject to official legal review / verification)",
    description: "2026年度泰国企业在职雇员法定社保标准（第33条）：计费基数上限 17,500 THB，员工个人代扣 5%（最高 875 THB），雇主法定统筹缴存 5%（最高 875 THB，不计入员工个人扣款）",
    createdAtISO: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "sso_th_sec33_legacy",
    name: "Thailand Social Security Section 33 (Legacy 15,000 ฿ Ceiling / 5%)",
    country: "TH",
    scheme: "SSO",
    section: "SECTION_33",
    employeeRate: 0.05,
    employerRate: 0.05,
    minimumWageBaseCents: 165000, // 1,650 THB
    maximumWageBaseCents: 1500000, // 15,000 THB (Employee max 750 THB)
    effectiveFrom: "2000-01-01",
    effectiveTo: "2025-12-31",
    isTemporaryReduction: false,
    legalReviewRequired: true,
    legalReviewNote: "历史遗留标准（2026年前）基数上限 15,000 THB",
    description: "2026年以前历史执行标准：基数上限 15,000 THB，员工最高扣除 750 THB，雇主法定统筹 750 THB",
    createdAtISO: "2020-01-01T00:00:00.000Z",
  },
];

export interface ResolvePolicyParams {
  monthISO: string; // e.g. "2026-03"
  user?: User | PublicUser | null;
  branchId?: string;
  companyId?: string;
}

/**
 * Resolves the applicable Social Security Policy for a given payroll month and employee.
 * Follows resolution order:
 * 1. Checks employee eligibility (socialSecurityEnabled !== false, within effective date window).
 * 2. Matches country (TH), scheme (SSO), and target section (SECTION_33 by default).
 * 3. Filters by date range (effectiveFrom <= monthISO && (!effectiveTo || effectiveTo >= monthISO)).
 * 4. Matches company / branch specificity if configured.
 * 5. Prioritizes active temporary reduction policies, then branch-specific, then latest effectiveFrom.
 */
export function resolveSocialSecurityPolicy(
  policies: SocialSecurityPolicy[] | undefined,
  params: ResolvePolicyParams,
): SocialSecurityPolicy | null {
  const { monthISO, user, branchId, companyId } = params;

  // 1. Employee eligibility check
  if (user && user.socialSecurityEnabled === false) {
    return null;
  }

  if (user?.socialSecurityEffectiveFrom) {
    const userFromMonth = user.socialSecurityEffectiveFrom.slice(0, 7);
    if (monthISO < userFromMonth) {
      return null;
    }
  }

  if (user?.socialSecurityEffectiveTo) {
    const userToMonth = user.socialSecurityEffectiveTo.slice(0, 7);
    if (monthISO > userToMonth) {
      return null;
    }
  }

  const allPolicies = (policies && policies.length > 0) ? policies : DEFAULT_SSO_POLICIES;
  const targetSection = user?.socialSecuritySection || "SECTION_33";

  // Section 39 and Section 40 are voluntary / independent schemes and MUST NOT be processed through company payroll
  if (targetSection !== "SECTION_33") {
    return null;
  }

  // 2. Filter matching candidate policies
  const candidates = allPolicies.filter(p => {
    if (p.country !== "TH" || p.scheme !== "SSO") return false;
    if (p.section !== "SECTION_33") return false;

    // Date range check
    const fromMonth = p.effectiveFrom ? p.effectiveFrom.slice(0, 7) : "0000-00";
    if (fromMonth > monthISO) return false;

    if (p.effectiveTo) {
      const toMonth = p.effectiveTo.slice(0, 7);
      if (toMonth < monthISO) return false;
    }

    // Branch / Company check
    if (p.branchId && branchId && p.branchId !== branchId) return false;
    if (p.companyId && companyId && p.companyId !== companyId) return false;

    return true;
  });

  if (candidates.length === 0) {
    return null;
  }

  // 3. Sort candidates by specificity and priority
  candidates.sort((a, b) => {
    // A. Temporary reduction takes precedence
    if (Boolean(a.isTemporaryReduction) !== Boolean(b.isTemporaryReduction)) {
      return a.isTemporaryReduction ? -1 : 1;
    }

    // B. Branch-specific takes precedence over global
    const aHasBranch = Boolean(a.branchId);
    const bHasBranch = Boolean(b.branchId);
    if (aHasBranch !== bHasBranch) {
      return aHasBranch ? -1 : 1;
    }

    // C. Latest effectiveFrom takes precedence
    const aFrom = a.effectiveFrom || "";
    const bFrom = b.effectiveFrom || "";
    return bFrom.localeCompare(aFrom);
  });

  return candidates[0] || null;
}

export interface CalculateSSOContributionInput {
  baseSalaryCents?: number;
  eligibleWageCents?: number;
  policy: SocialSecurityPolicy | null;
}

export interface SocialSecurityContributionResult {
  eligibleWageCents: number;
  wageBaseCents: number;
  employeeContributionCents: number;
  employerContributionCents: number;
  employeeRate: number;
  employerRate: number;
  minimumWageBaseCents: number;
  maximumWageBaseCents: number;
  policyId?: string;
  policyName?: string;
  policySnapshot?: Partial<SocialSecurityPolicy>;
}

/**
 * Calculates Thailand Social Security (SSO) contribution amounts.
 * - Eligible wage is calculated from statutory eligible earnings (base salary, eligible allowances).
 * - Contribution Wage Base is clamped between [minimumWageBaseCents, maximumWageBaseCents].
 * - Employee Contribution = round(wageBase * employeeRate) -> Deducted from Employee Net Pay.
 * - Employer Contribution = round(wageBase * employerRate) -> Statutory Company Liability (NEVER deducted from employee net pay).
 */
export function calculateSocialSecurityContribution(
  input: CalculateSSOContributionInput,
): SocialSecurityContributionResult {
  const { baseSalaryCents = 0, eligibleWageCents: rawEligibleWage, policy } = input;
  const eligibleWageCents = rawEligibleWage !== undefined ? rawEligibleWage : baseSalaryCents;

  if (!policy || policy.section !== "SECTION_33" || eligibleWageCents <= 0) {
    return {
      eligibleWageCents: Math.max(0, eligibleWageCents),
      wageBaseCents: 0,
      employeeContributionCents: 0,
      employerContributionCents: 0,
      employeeRate: 0,
      employerRate: 0,
      minimumWageBaseCents: policy?.minimumWageBaseCents ?? 165000,
      maximumWageBaseCents: policy?.maximumWageBaseCents ?? 1750000,
      policyId: policy?.id,
      policyName: policy?.name,
    };
  }

  const minBase = Math.max(0, policy.minimumWageBaseCents || 165000);
  const maxBase = Math.max(minBase, policy.maximumWageBaseCents || 1750000);

  // Clamping wage base
  let wageBaseCents = eligibleWageCents;
  if (wageBaseCents < minBase) {
    wageBaseCents = minBase;
  } else if (wageBaseCents > maxBase) {
    wageBaseCents = maxBase;
  }

  const employeeRate = typeof policy.employeeRate === "number" ? policy.employeeRate : 0.05;
  const employerRate = typeof policy.employerRate === "number" ? policy.employerRate : 0.05;

  const employeeContributionCents = Math.round(wageBaseCents * employeeRate);
  const employerContributionCents = Math.round(wageBaseCents * employerRate);

  return {
    eligibleWageCents,
    wageBaseCents,
    employeeContributionCents,
    employerContributionCents,
    employeeRate,
    employerRate,
    minimumWageBaseCents: minBase,
    maximumWageBaseCents: maxBase,
    policyId: policy.id,
    policyName: policy.name,
    policySnapshot: {
      id: policy.id,
      name: policy.name,
      country: policy.country,
      scheme: policy.scheme,
      section: policy.section,
      employeeRate: policy.employeeRate,
      employerRate: policy.employerRate,
      minimumWageBaseCents: policy.minimumWageBaseCents,
      maximumWageBaseCents: policy.maximumWageBaseCents,
      effectiveFrom: policy.effectiveFrom,
      effectiveTo: policy.effectiveTo,
      isTemporaryReduction: policy.isTemporaryReduction,
      legalReviewRequired: policy.legalReviewRequired,
      legalReviewNote: policy.legalReviewNote,
    },
  };
}
