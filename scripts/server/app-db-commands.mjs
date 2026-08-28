import { createHash, randomUUID } from "node:crypto";
import {
  hashPasswordArgon2,
  verifyPasswordAndMigrate,
  sanitizeUser,
  sanitizeDb,
  checkLoginRateLimit,
  recordLoginAttempt,
  createSession,
  revokeUserSessions,
  addAuditLog,
  validateGeoLocation,
} from "./security.mjs";

export async function loginWithSharedDb(db, username, password, ip = "", userAgent = "") {
  const cleanUsername = (username || "").trim().toLowerCase();
  const rateLimit = checkLoginRateLimit(ip, cleanUsername);
  if (!rateLimit.allowed) {
    addAuditLog(db, {
      actorUserId: "system",
      action: "login_rate_limited",
      reason: `Rate limit exceeded for IP ${ip}, username ${username}`,
      ip,
      userAgent,
    });
    return { ok: false, error: "rate_limit", message: "登录尝试次数过多，请稍后再试" };
  }

  const user = db.users.find(
    item =>
      (item.username.toLowerCase() === cleanUsername || item.id.toLowerCase() === cleanUsername) &&
      item.status === "active"
  );
  if (!user) {
    recordLoginAttempt(ip, cleanUsername, false);
    addAuditLog(db, {
      actorUserId: "system",
      action: "login_failed",
      reason: `User not found or inactive: ${username}`,
      ip,
      userAgent,
    });
    return { ok: false, message: "用户名或密码错误" };
  }

  if (user.lockedUntilISO && new Date(user.lockedUntilISO) > new Date()) {
    recordLoginAttempt(ip, username, false);
    addAuditLog(db, {
      actorUserId: user.id,
      actorRole: user.role,
      action: "login_failed_locked",
      reason: `Account locked until ${user.lockedUntilISO}`,
      ip,
      userAgent,
    });
    return { ok: false, error: "locked", message: "账号已被临时锁定，请稍后再试或联系管理员" };
  }

  const verifyResult = await verifyPasswordAndMigrate(user.passwordHash, password);
  if (!verifyResult.valid) {
    user.failedLoginCount = (user.failedLoginCount || 0) + 1;
    if (user.failedLoginCount >= 5) {
      user.lockedUntilISO = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      addAuditLog(db, {
        actorUserId: user.id,
        actorRole: user.role,
        action: "account_locked",
        reason: "5 consecutive failed login attempts",
        ip,
        userAgent,
      });
    }

    recordLoginAttempt(ip, username, false);
    addAuditLog(db, {
      actorUserId: user.id,
      actorRole: user.role,
      action: "login_failed",
      reason: `Invalid password for username ${username}`,
      ip,
      userAgent,
    });

    return { ok: false, message: "用户名或密码错误" };
  }

  user.failedLoginCount = 0;
  user.lockedUntilISO = undefined;

  if (verifyResult.updatedHash) {
    user.passwordHash = verifyResult.updatedHash;
    addAuditLog(db, {
      actorUserId: user.id,
      actorRole: user.role,
      action: "password_hash_upgraded_argon2id",
      reason: "Automatic upgrade to Argon2id on successful login",
      ip,
      userAgent,
    });
  }

  recordLoginAttempt(ip, username, true);
  const sessionInfo = createSession(db, user, ip, userAgent);

  addAuditLog(db, {
    actorUserId: user.id,
    actorRole: user.role,
    action: "login_success",
    entityType: "user",
    entityId: user.id,
    ip,
    userAgent,
  });

  return {
    ok: true,
    user: sanitizeUser(user),
    token: sessionInfo.token,
    session: sessionInfo.session,
  };
}

function createId(prefix) {
  return `${prefix}_${randomUUID()}`;
}

function nowISO() {
  return new Date().toISOString();
}

function roundMoneyCents(value) {
  return Math.round(value);
}

const BUSINESS_TIMEZONE = "Asia/Bangkok";

function minutesBetween(startISO, endISO) {
  const start = new Date(startISO).getTime();
  const end = new Date(endISO).getTime();
  return Math.max(0, Math.round((end - start) / 60000));
}

function toDateISO(dateOrIso, timeZone = BUSINESS_TIMEZONE) {
  if (!dateOrIso) return "";
  if (typeof dateOrIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
    return dateOrIso;
  }
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (isNaN(d.getTime())) return "";
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(d);
  } catch {
    const y = d.getFullYear();
    const m = `${d.getMonth() + 1}`.padStart(2, "0");
    const day = `${d.getDate()}`.padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}

function toMonthISO(dateOrIso, timeZone = BUSINESS_TIMEZONE) {
  if (!dateOrIso) return "";
  if (typeof dateOrIso === "string" && /^\d{4}-\d{2}$/.test(dateOrIso)) {
    return dateOrIso;
  }
  const dIso = toDateISO(dateOrIso, timeZone);
  return dIso ? dIso.slice(0, 7) : "";
}

function monthISOFromDateTimeISO(iso, timeZone = BUSINESS_TIMEZONE) {
  if (!iso) return "";
  const writtenMonth = iso.match(/^(\d{4}-\d{2})-\d{2}T/);
  if (writtenMonth) return writtenMonth[1];
  return toMonthISO(iso, timeZone);
}

function formatTimeHM(iso, timeZone = BUSINESS_TIMEZONE) {
  if (!iso) return "--:--";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (isNaN(d.getTime())) return "--:--";
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return formatter.format(d);
  } catch {
    const hh = `${d.getHours()}`.padStart(2, "0");
    const mm = `${d.getMinutes()}`.padStart(2, "0");
    return `${hh}:${mm}`;
  }
}

function getPreviousMonthISO(monthISO) {
  const [year, month] = monthISO.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 1));
  return `${previous.getUTCFullYear()}-${`${previous.getUTCMonth() + 1}`.padStart(2, "0")}`;
}

function parseHMToMinutes(hm) {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

function minutesFromDayStart(dateOrIso, timeZone = BUSINESS_TIMEZONE) {
  const hm = formatTimeHM(dateOrIso, timeZone);
  return parseHMToMinutes(hm);
}

function roundToHalfHour(hours) {
  return Math.round(hours * 2) / 2;
}

function calcHourlyRateCents(baseSalaryCents) {
  const monthHours = 21.75 * 8;
  return roundMoneyCents(baseSalaryCents / monthHours);
}

export const DEFAULT_SSO_POLICIES = [
  {
    id: "sso_th_sec33_2026",
    name: "Thailand Social Security Section 33 (2026 Standard: 17,500 ฿ Ceiling / 5%)",
    country: "TH",
    scheme: "SSO",
    section: "SECTION_33",
    employeeRate: 0.05,
    employerRate: 0.05,
    minimumWageBaseCents: 165000,
    maximumWageBaseCents: 1750000,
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
    minimumWageBaseCents: 165000,
    maximumWageBaseCents: 1500000,
    effectiveFrom: "2000-01-01",
    effectiveTo: "2025-12-31",
    isTemporaryReduction: false,
    legalReviewRequired: true,
    legalReviewNote: "历史遗留标准（2026年前）基数上限 15,000 THB",
    description: "2026年以前历史执行标准：基数上限 15,000 THB，员工最高扣除 750 THB，雇主法定统筹 750 THB",
    createdAtISO: "2020-01-01T00:00:00.000Z",
  },
];

export function resolveSocialSecurityPolicy(policies, params) {
  const { monthISO, user, branchId, companyId } = params || {};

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

  const allPolicies = policies && policies.length > 0 ? policies : DEFAULT_SSO_POLICIES;
  const targetSection = user?.socialSecuritySection || "SECTION_33";

  // Section 39 and Section 40 are voluntary / independent schemes and MUST NOT be processed through company payroll
  if (targetSection !== "SECTION_33") {
    return null;
  }

  const candidates = allPolicies.filter(p => {
    if (p.country !== "TH" || p.scheme !== "SSO") return false;
    if (p.section !== "SECTION_33") return false;

    const fromMonth = p.effectiveFrom ? p.effectiveFrom.slice(0, 7) : "0000-00";
    if (fromMonth > monthISO) return false;

    if (p.effectiveTo) {
      const toMonth = p.effectiveTo.slice(0, 7);
      if (toMonth < monthISO) return false;
    }

    if (p.branchId && branchId && p.branchId !== branchId) return false;
    if (p.companyId && companyId && p.companyId !== companyId) return false;

    return true;
  });

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (Boolean(a.isTemporaryReduction) !== Boolean(b.isTemporaryReduction)) {
      return a.isTemporaryReduction ? -1 : 1;
    }
    const aHasBranch = Boolean(a.branchId);
    const bHasBranch = Boolean(b.branchId);
    if (aHasBranch !== bHasBranch) {
      return aHasBranch ? -1 : 1;
    }
    const aFrom = a.effectiveFrom || "";
    const bFrom = b.effectiveFrom || "";
    return bFrom.localeCompare(aFrom);
  });

  return candidates[0] || null;
}

export function calculateSocialSecurityContribution({ baseSalaryCents = 0, eligibleWageCents: rawEligibleWage, policy }) {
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

export const DEFAULT_TAX_BRACKETS = [
  { minNetIncomeCents: 0, maxNetIncomeCents: 15000000, rate: 0.0, label: "0 – 150,000 THB (免税 / Exempt)" },
  { minNetIncomeCents: 15000000, maxNetIncomeCents: 30000000, rate: 0.05, label: "150,001 – 300,000 THB (5%)" },
  { minNetIncomeCents: 30000000, maxNetIncomeCents: 50000000, rate: 0.10, label: "300,001 – 500,000 THB (10%)" },
  { minNetIncomeCents: 50000000, maxNetIncomeCents: 75000000, rate: 0.15, label: "500,001 – 750,000 THB (15%)" },
  { minNetIncomeCents: 75000000, maxNetIncomeCents: 100000000, rate: 0.20, label: "750,001 – 1,000,000 THB (20%)" },
  { minNetIncomeCents: 100000000, maxNetIncomeCents: 200000000, rate: 0.25, label: "1,000,001 – 2,000,000 THB (25%)" },
  { minNetIncomeCents: 200000000, maxNetIncomeCents: 500000000, rate: 0.30, label: "2,000,001 – 5,000,000 THB (30%)" },
  { minNetIncomeCents: 500000000, maxNetIncomeCents: null, rate: 0.35, label: "> 5,000,000 THB (35%)" },
];

export const DEFAULT_TAX_POLICIES = [
  {
    id: "th_pit_2026_v1",
    taxYear: 2026,
    version: 1,
    name: "Thailand Personal Income Tax Standard Policy (2026)",
    effectiveFrom: "2026-01-01",
    status: "ACTIVE",
    expenseDeductionRate: 0.50,
    expenseDeductionMaximumCents: 10000000,
    personalAllowanceCents: 6000000,
    spouseAllowanceCents: 6000000,
    childAllowancePerPersonCents: 3000000,
    parentAllowancePerPersonCents: 3000000,
    taxBrackets: DEFAULT_TAX_BRACKETS,
    roundingPolicy: "ROUND_HALF_UP",
    legalReference: "Revenue Code Sections 40(1), 40(2), 42 ter, 47 and 48",
    legalReviewRequired: false,
    notes: "2026年度泰国法定个人所得税代扣代缴标准政策：50%费用扣除（最高10万泰铢），个人免税额6万泰铢，累进税率表0%~35%",
    createdAtISO: "2026-01-01T00:00:00.000Z",
  },
];

export function resolveThailandTaxPolicy(policies, params) {
  const { monthISO } = params || {};
  const allPolicies = policies && policies.length > 0 ? policies : DEFAULT_TAX_POLICIES;
  const targetYear = parseInt((monthISO || "2026").split("-")[0] || "2026", 10);

  const candidates = allPolicies.filter(p => {
    if (p.status !== "ACTIVE") return false;
    if (p.taxYear && p.taxYear !== targetYear) return false;
    if (p.effectiveFrom && p.effectiveFrom.slice(0, 7) > monthISO) return false;
    if (p.effectiveTo && p.effectiveTo.slice(0, 7) < monthISO) return false;
    return true;
  });

  if (candidates.length === 0) {
    return allPolicies.find(p => p.status === "ACTIVE") || allPolicies[0] || DEFAULT_TAX_POLICIES[0];
  }

  candidates.sort((a, b) => (b.version || 1) - (a.version || 1));
  return candidates[0];
}

export function calculateProgressiveTax(taxableNetIncomeCents, brackets = DEFAULT_TAX_BRACKETS) {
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
  const breakdown = [];

  for (const b of (brackets || DEFAULT_TAX_BRACKETS)) {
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

export function calculatePersonalIncomeTaxWithholding(input) {
  const {
    monthISO,
    user,
    currentPeriodTaxableIncomeCents,
    currentPeriodSsoEmployeeCents,
    taxPolicy,
    employeeTaxProfile,
    ytdHistoricalPayrolls = [],
  } = input;

  const monthNum = parseInt((monthISO || "2026-01").split("-")[1] || "1", 10);
  const taxYear = parseInt((monthISO || "2026-01").split("-")[0] || "2026", 10);

  const ytdTaxableIncomePriorCents = ytdHistoricalPayrolls.reduce((sum, p) => sum + (p.taxableEarningsCents || 0), 0);
  const ytdSsoEmployeePriorCents = ytdHistoricalPayrolls.reduce((sum, p) => sum + (p.ssoEmployeeCents || 0), 0);
  const ytdTaxWithheldPriorCents = ytdHistoricalPayrolls.reduce((sum, p) => sum + (p.taxWithheldCents || 0), 0);

  const totalMonthsInYear = 12;
  let monthsEmployedInYear = totalMonthsInYear;
  let periodsElapsedIncludingCurrent = monthNum;

  if (user?.createdAtISO) {
    const joinDate = user.createdAtISO.slice(0, 10);
    const [joinYearStr, joinMonthStr] = joinDate.split("-");
    const joinYear = parseInt(joinYearStr || "2026", 10);
    const joinMonth = parseInt(joinMonthStr || "1", 10);

    if (joinYear === taxYear && joinMonth > 1) {
      monthsEmployedInYear = Math.max(1, 12 - joinMonth + 1);
      periodsElapsedIncludingCurrent = Math.max(1, monthNum - joinMonth + 1);
    }
  }

  const remainingPeriodsAfterCurrent = Math.max(0, 12 - monthNum);

  const previousEmployerIncomeCents = employeeTaxProfile?.previousEmployerIncomeCents || 0;
  const previousEmployerTaxWithheldCents = employeeTaxProfile?.previousEmployerTaxWithheldCents || 0;

  const estimatedRemainingIncomeCents = (user.baseSalaryCents || 0) * remainingPeriodsAfterCurrent;
  
  const estimatedAnnualGrossIncomeCents =
    previousEmployerIncomeCents +
    ytdTaxableIncomePriorCents +
    currentPeriodTaxableIncomeCents +
    estimatedRemainingIncomeCents;

  const expenseRate = taxPolicy?.expenseDeductionRate || 0.50;
  const maxExpenseCents = taxPolicy?.expenseDeductionMaximumCents || 10000000;
  const estimatedAnnualExpenseDeductionCents = Math.min(
    Math.round(estimatedAnnualGrossIncomeCents * expenseRate),
    maxExpenseCents
  );

  const personalAllowanceCents = taxPolicy?.personalAllowanceCents || 6000000;
  let additionalAllowancesCents = 0;

  if (employeeTaxProfile) {
    if (employeeTaxProfile.spouseStatus === "MARRIED_NO_INCOME") {
      additionalAllowancesCents += taxPolicy?.spouseAllowanceCents || 6000000;
    }
    const eligibleChildren = employeeTaxProfile.childrenCount || 0;
    additionalAllowancesCents += eligibleChildren * (taxPolicy?.childAllowancePerPersonCents || 3000000);

    const eligibleParents = employeeTaxProfile.parentsCount || 0;
    additionalAllowancesCents += eligibleParents * (taxPolicy?.parentAllowancePerPersonCents || 3000000);

    additionalAllowancesCents += employeeTaxProfile.lifeInsuranceDeductionCents || 0;
    additionalAllowancesCents += employeeTaxProfile.healthInsuranceDeductionCents || 0;
    additionalAllowancesCents += employeeTaxProfile.providentFundDeductionCents || 0;
    additionalAllowancesCents += employeeTaxProfile.homeLoanInterestDeductionCents || 0;
    additionalAllowancesCents += employeeTaxProfile.otherApprovedDeductionCents || 0;
  }

  const projectedRemainingSsoCents = currentPeriodSsoEmployeeCents * remainingPeriodsAfterCurrent;
  const estimatedAnnualSsoDeductionCents =
    ytdSsoEmployeePriorCents +
    currentPeriodSsoEmployeeCents +
    projectedRemainingSsoCents;

  const totalDeductionsAndAllowancesCents =
    estimatedAnnualExpenseDeductionCents +
    personalAllowanceCents +
    additionalAllowancesCents +
    estimatedAnnualSsoDeductionCents;

  const estimatedAnnualNetTaxableIncomeCents = Math.max(
    0,
    estimatedAnnualGrossIncomeCents - totalDeductionsAndAllowancesCents
  );

  const { totalTaxCents: estimatedAnnualTaxCents, breakdown: taxBracketBreakdown } =
    calculateProgressiveTax(estimatedAnnualNetTaxableIncomeCents, taxPolicy?.taxBrackets || DEFAULT_TAX_BRACKETS);

  const totalTaxWithheldPriorCents = ytdTaxWithheldPriorCents + previousEmployerTaxWithheldCents;
  
  let currentPeriodCalculatedTaxCents = 0;
  let taxReviewRequired = false;
  let taxReviewReason = undefined;

  if (estimatedAnnualTaxCents <= 0) {
    currentPeriodCalculatedTaxCents = 0;
  } else {
    const periodsLeftIncludingCurrent = remainingPeriodsAfterCurrent + 1;
    const remainingTaxToWithhold = estimatedAnnualTaxCents - totalTaxWithheldPriorCents;

    if (remainingTaxToWithhold < 0) {
      currentPeriodCalculatedTaxCents = 0;
      taxReviewRequired = true;
      taxReviewReason = `既往已累计代扣税额 (฿${(totalTaxWithheldPriorCents / 100).toFixed(2)}) 超过预估全年总税额 (฿${(estimatedAnnualTaxCents / 100).toFixed(2)})，当月暂不扣税并标记复核 (Negative Tax Withholding)`;
    } else {
      currentPeriodCalculatedTaxCents = Math.round(remainingTaxToWithhold / periodsLeftIncludingCurrent);
    }
  }

  return {
    id: `tax_snap_${user.id}_${monthISO}`,
    taxYear,
    monthISO,
    userId: user.id,
    taxPolicyId: taxPolicy?.id || "th_pit_2026_v1",
    taxPolicyVersion: taxPolicy?.version || 1,
    taxPolicySnapshot: {
      id: taxPolicy?.id,
      taxYear: taxPolicy?.taxYear,
      version: taxPolicy?.version,
      name: taxPolicy?.name,
      expenseDeductionRate: taxPolicy?.expenseDeductionRate,
      expenseDeductionMaximumCents: taxPolicy?.expenseDeductionMaximumCents,
      personalAllowanceCents: taxPolicy?.personalAllowanceCents,
      taxBrackets: taxPolicy?.taxBrackets,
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

function getOfficialSchedule(state, userId, dateISO) {
  const user = (state.users || []).find(u => u.id === userId);
  const weeklyOffDays = normalizeWeeklyOffDays(user?.weeklyOffDays ?? [0]);
  const dayOfWeek = new Date(`${dateISO}T00:00:00.000Z`).getUTCDay();
  const isRestDay = weeklyOffDays.includes(dayOfWeek);

  const customSchedule = (state.shiftSchedules || []).find(
    s => s.userId === userId && s.effectiveFrom <= dateISO && (!s.effectiveTo || s.effectiveTo >= dateISO)
  );

  const defaultStandardShift = state.companyShiftConfig?.defaultShift;
  const effectiveSchedule = customSchedule || (state.companyShiftConfig?.enabled !== false ? defaultStandardShift : null);

  if (!effectiveSchedule) {
    return {
      hasOfficialSchedule: false,
      startTimeHM: undefined,
      endTimeHM: undefined,
      shiftName: "尚未安排班次",
      isRestDay,
      weeklyOffDays,
      breakStartHM: undefined,
      breakEndHM: undefined,
    };
  }

  return {
    hasOfficialSchedule: true,
    startTimeHM: effectiveSchedule.startTimeHM,
    endTimeHM: effectiveSchedule.endTimeHM,
    shiftName: effectiveSchedule.shiftName || "标准班次",
    isRestDay,
    weeklyOffDays: effectiveSchedule.weeklyOffDays ?? weeklyOffDays,
    breakStartHM: effectiveSchedule.breakStartHM || "12:00",
    breakEndHM: effectiveSchedule.breakEndHM || "13:00",
  };
}

function deriveAttendanceStatus(clockInISO, clockOutISO, scheduledStartHM = "08:00", scheduledEndHM = "17:00") {
  if (!clockInISO && !clockOutISO) {
    return { status: "missing", abnormalReason: "reason.missing", lateMinutes: 0, earlyLeaveMinutes: 0, regularMinutes: 0 };
  }

  const startMin = parseHMToMinutes(scheduledStartHM || "08:00");
  const endMin = parseHMToMinutes(scheduledEndHM || "17:00");

  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;
  let regularMinutes = 0;

  if (clockInISO) {
    const inMin = minutesFromDayStart(new Date(clockInISO));
    lateMinutes = Math.max(0, inMin - startMin);
  }

  if (clockOutISO) {
    const outMin = minutesFromDayStart(new Date(clockOutISO));
    earlyLeaveMinutes = Math.max(0, endMin - outMin);
  }

  if (clockInISO && clockOutISO) {
    const inMin = minutesFromDayStart(new Date(clockInISO));
    const outMin = minutesFromDayStart(new Date(clockOutISO));
    regularMinutes = Math.max(0, Math.min(outMin, endMin) - Math.max(inMin, startMin));
  }

  if (!clockInISO || !clockOutISO) {
    if (lateMinutes > 0) return { status: "late", abnormalReason: "reason.late", lateMinutes, earlyLeaveMinutes, regularMinutes };
    return { status: "normal", abnormalReason: undefined, lateMinutes, earlyLeaveMinutes, regularMinutes };
  }

  if (lateMinutes > 0) {
    return { status: "late", abnormalReason: "reason.late", lateMinutes, earlyLeaveMinutes, regularMinutes };
  }
  if (earlyLeaveMinutes > 0) {
    return { status: "early_leave", abnormalReason: "reason.early_leave", lateMinutes, earlyLeaveMinutes, regularMinutes };
  }
  return { status: "normal", abnormalReason: undefined, lateMinutes, earlyLeaveMinutes, regularMinutes };
}

function deriveAttendanceStatusWithLeave(state, userId, dateISO, clockInISO, clockOutISO, scheduledStartHM = "08:00", scheduledEndHM = "17:00", isRestDay = false) {
  const startMin = parseHMToMinutes(scheduledStartHM || "08:00");
  const endMin = parseHMToMinutes(scheduledEndHM || "17:00");

  const dayLeaves = (state.leaveRequests || []).filter(l => {
    if (l.userId !== userId && l.employeeId !== userId) return false;
    if (l.status !== "approved") return false;
    const sDate = l.startDate || (l.startISO ? l.startISO.slice(0, 10) : "");
    const eDate = l.endDate || (l.endISO ? l.endISO.slice(0, 10) : "");
    return sDate <= dateISO && dateISO <= eDate;
  });

  let hasFullDayLeave = false;
  let totalApprovedLeaveShiftMinutes = 0;

  for (const leave of dayLeaves) {
    if (leave.leaveType !== "temporary" && (leave.durationDays >= 1 || leave.durationMinutes >= 480)) {
      hasFullDayLeave = true;
      break;
    }
    const leaveStart = new Date(leave.startISO);
    const leaveEnd = new Date(leave.endISO);
    const leaveDateStr = leave.startISO ? leave.startISO.slice(0, 10) : dateISO;

    let lStartMin = 0;
    let lEndMin = 1440;
    if (leaveDateStr === dateISO) {
      lStartMin = minutesFromDayStart(leave.startISO, BUSINESS_TIMEZONE);
      lEndMin = minutesFromDayStart(leave.endISO, BUSINESS_TIMEZONE);
    }
    const overlapShiftMin = Math.max(0, Math.min(endMin, lEndMin) - Math.max(startMin, lStartMin));
    totalApprovedLeaveShiftMinutes += overlapShiftMin;
    if (overlapShiftMin >= (endMin - startMin)) {
      hasFullDayLeave = true;
    }
  }

  if (hasFullDayLeave) {
    return {
      status: "leave",
      abnormalReason: undefined,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes: 0,
      approvedLeaveMinutes: endMin - startMin,
    };
  }

  if (isRestDay && !clockInISO && !clockOutISO) {
    return {
      status: "normal",
      abnormalReason: undefined,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes: 0,
      approvedLeaveMinutes: 0,
    };
  }

  if (!clockInISO && !clockOutISO) {
    if (totalApprovedLeaveShiftMinutes >= (endMin - startMin)) {
      return {
        status: "leave",
        abnormalReason: undefined,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        regularMinutes: 0,
        approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
      };
    }
    return {
      status: "missing",
      abnormalReason: "reason.missing",
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes: 0,
      approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
    };
  }

  let inMin = startMin;
  let outMin = endMin;
  let rawLateMinutes = 0;
  let rawEarlyLeaveMinutes = 0;
  let regularMinutes = 0;

  if (clockInISO) {
    inMin = minutesFromDayStart(clockInISO, BUSINESS_TIMEZONE);
    rawLateMinutes = Math.max(0, inMin - startMin);
  }
  if (clockOutISO) {
    outMin = minutesFromDayStart(clockOutISO, BUSINESS_TIMEZONE);
    rawEarlyLeaveMinutes = Math.max(0, endMin - outMin);
  }
  if (clockInISO && clockOutISO) {
    regularMinutes = Math.max(0, Math.min(outMin, endMin) - Math.max(inMin, startMin));
  }

  let coveredLateMinutes = 0;
  if (rawLateMinutes > 0) {
    for (const leave of dayLeaves) {
      const lStartMin = minutesFromDayStart(leave.startISO, BUSINESS_TIMEZONE);
      const lEndMin = minutesFromDayStart(leave.endISO, BUSINESS_TIMEZONE);
      const overlap = Math.max(0, Math.min(inMin, lEndMin) - Math.max(startMin, lStartMin));
      coveredLateMinutes += overlap;
    }
  }

  let coveredEarlyMinutes = 0;
  if (rawEarlyLeaveMinutes > 0) {
    for (const leave of dayLeaves) {
      const lStartMin = minutesFromDayStart(leave.startISO, BUSINESS_TIMEZONE);
      const lEndMin = minutesFromDayStart(leave.endISO, BUSINESS_TIMEZONE);
      const overlap = Math.max(0, Math.min(endMin, lEndMin) - Math.max(outMin, lStartMin));
      coveredEarlyMinutes += overlap;
    }
  }

  const lateMinutes = Math.max(0, rawLateMinutes - coveredLateMinutes);
  const earlyLeaveMinutes = Math.max(0, rawEarlyLeaveMinutes - coveredEarlyMinutes);

  if (lateMinutes > 0) {
    return { status: "late", abnormalReason: "reason.late", lateMinutes, earlyLeaveMinutes, regularMinutes, approvedLeaveMinutes: totalApprovedLeaveShiftMinutes };
  }
  if (earlyLeaveMinutes > 0) {
    return { status: "early_leave", abnormalReason: "reason.early_leave", lateMinutes, earlyLeaveMinutes, regularMinutes, approvedLeaveMinutes: totalApprovedLeaveShiftMinutes };
  }

  return { status: "normal", abnormalReason: undefined, lateMinutes: 0, earlyLeaveMinutes: 0, regularMinutes, approvedLeaveMinutes: totalApprovedLeaveShiftMinutes };
}

function ensureDayAttendance(state, userId, dateISO) {
  const existing = state.attendanceDaily.find(item => item.userId === userId && item.dateISO === dateISO);
  if (existing) {
    return existing;
  }

  const schedule = getOfficialSchedule(state, userId, dateISO);
  const derived = deriveAttendanceStatusWithLeave(
    state,
    userId,
    dateISO,
    undefined,
    undefined,
    schedule.startTimeHM,
    schedule.endTimeHM,
    schedule.isRestDay
  );

  const created = {
    id: createId("att"),
    userId,
    dateISO,
    scheduledStartHM: schedule.startTimeHM,
    scheduledEndHM: schedule.endTimeHM,
    status: derived.status,
    abnormalReason: derived.abnormalReason,
    lateMinutes: derived.lateMinutes,
    earlyLeaveMinutes: derived.earlyLeaveMinutes,
    regularMinutes: derived.regularMinutes,
    confirmed: false,
  };
  state.attendanceDaily.push(created);
  return created;
}

function reconcileAttendanceForDateRange(state, userId, startDateISO, endDateISO) {
  if (!startDateISO || !endDateISO) return;
  const sDay = new Date(startDateISO.slice(0, 10));
  const eDay = new Date(endDateISO.slice(0, 10));
  if (Number.isNaN(sDay.getTime()) || Number.isNaN(eDay.getTime())) return;

  const cur = new Date(sDay);
  while (cur <= eDay) {
    const dateISO = cur.toISOString().slice(0, 10);
    const schedule = getOfficialSchedule(state, userId, dateISO);
    const daily = ensureDayAttendance(state, userId, dateISO);
    daily.scheduledStartHM = schedule.startTimeHM;
    daily.scheduledEndHM = schedule.endTimeHM;

    const derived = deriveAttendanceStatusWithLeave(
      state,
      userId,
      dateISO,
      daily.clockInISO,
      daily.clockOutISO,
      schedule.startTimeHM,
      schedule.endTimeHM,
      schedule.isRestDay
    );

    daily.status = derived.status;
    daily.abnormalReason = derived.abnormalReason;
    daily.lateMinutes = derived.lateMinutes;
    daily.earlyLeaveMinutes = derived.earlyLeaveMinutes;
    daily.regularMinutes = derived.regularMinutes;

    cur.setDate(cur.getDate() + 1);
  }
}

function monthMatchesDate(monthISO, dateISO) {
  return dateISO.startsWith(`${monthISO}-`);
}

function normalizeWeeklyOffDays(weeklyOffDays) {
  return Array.from(new Set(weeklyOffDays))
    .filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((a, b) => a - b);
}

function computeMonthlyLeaveDeduction(input) {
  const dailySalaryCents = Math.round(input.baseSalaryCents / 26);
  const paidQuota = input.employmentType === "regular" ? Math.max(0, input.monthlyPaidLeaveDays) : 0;
  const paidLeaveDays = Math.min(input.approvedLeaveDays, paidQuota);
  const unpaidLeaveDays = Math.max(0, input.approvedLeaveDays - paidLeaveDays);
  const unpaidLeaveDeductionCents = unpaidLeaveDays * dailySalaryCents;
  const missingDeductionCents = input.missingDays * dailySalaryCents;

  return {
    paidLeaveDays,
    unpaidLeaveDays,
    unpaidLeaveDeductionCents,
    missingDeductionCents,
    deductionCents: unpaidLeaveDeductionCents + missingDeductionCents,
  };
}

function allocateLeaveUsage({ requestedDays, availablePaidDays }) {
  const usedPaidDays = Math.min(requestedDays, Math.max(0, availablePaidDays));
  const usedUnpaidDays = Math.max(0, requestedDays - usedPaidDays);

  return { usedPaidDays, usedUnpaidDays };
}

function buildNextLeaveBalance({
  month,
  grantDays,
  previousClosingBalanceDays,
  carryoverMode,
  carryoverCapDays,
  usedPaidDays,
  usedUnpaidDays,
}) {
  const carriedDays =
    carryoverMode === "none"
      ? 0
      : carryoverMode === "full"
        ? previousClosingBalanceDays
        : Math.min(previousClosingBalanceDays, carryoverCapDays);
  const expiredDays = Math.max(0, previousClosingBalanceDays - carriedDays);
  const closingBalanceDays = Math.max(0, carriedDays + grantDays - usedPaidDays);

  return {
    month,
    grantedDays: grantDays,
    carriedDays,
    usedPaidDays,
    usedUnpaidDays,
    expiredDays,
    closingBalanceDays,
  };
}

function getMonthlyGrantDays(user) {
  const employmentType = user.employmentType ?? "regular";
  return typeof user.monthlyPaidLeaveDays === "number" ? user.monthlyPaidLeaveDays : employmentType === "probation" ? 0 : 4;
}

function ensureLeaveBalanceForMonth(db, user, monthISO, approvedLeaveDays) {
  const previousMonthISO = getPreviousMonthISO(monthISO);
  const previousBalance = (db.leaveBalances ?? []).find(item => item.userId === user.id && item.month === previousMonthISO);
  const previousClosingBalanceDays = previousBalance?.closingBalanceDays ?? 0;
  const grantDays = getMonthlyGrantDays(user);
  const carryoverMode = db.leavePolicySettings?.carryoverMode ?? "none";
  const carryoverCapDays = db.leavePolicySettings?.carryoverCapDays ?? 0;
  const carriedDays =
    carryoverMode === "none"
      ? 0
      : carryoverMode === "full"
        ? previousClosingBalanceDays
        : Math.min(previousClosingBalanceDays, carryoverCapDays);
  const { usedPaidDays, usedUnpaidDays } = allocateLeaveUsage({
    requestedDays: approvedLeaveDays,
    availablePaidDays: carriedDays + grantDays,
  });

  return {
    userId: user.id,
    ...buildNextLeaveBalance({
      month: monthISO,
      grantDays,
      previousClosingBalanceDays,
      carryoverMode,
      carryoverCapDays,
      usedPaidDays,
      usedUnpaidDays,
    }),
  };
}

function upsertLeaveBalance(db, leaveBalance) {
  const leaveBalances = [...(db.leaveBalances ?? [])];
  const existingIndex = leaveBalances.findIndex(item => item.userId === leaveBalance.userId && item.month === leaveBalance.month);
  if (existingIndex >= 0) {
    leaveBalances[existingIndex] = leaveBalance;
  } else {
    leaveBalances.push(leaveBalance);
  }
  db.leaveBalances = leaveBalances;
}

function getConfiguredReviewer(db, requestType) {
  if (requestType === "leave") return db.approvalSettings?.leaveReviewerUserId ?? null;
  if (requestType === "overtime") return db.approvalSettings?.overtimeReviewerUserId ?? null;
  return db.approvalSettings?.attendanceReviewerUserId ?? null;
}

function getApprovalSettingsWithDefaults(db) {
  return db.approvalSettings ?? {
    leaveReviewerUserId: null,
    overtimeReviewerUserId: null,
    attendanceReviewerUserId: null,
  };
}

function assertEligibleReviewerIfConfigured(db, reviewerUserId) {
  if (!reviewerUserId) return;
  const reviewer = db.users.find(user => user.id === reviewerUserId && user.status === "active" && ["owner", "admin"].includes(user.role));
  if (!reviewer) {
    throw new Error("reviewer must be an active OWNER or ADMIN");
  }
}

function getEligibleConfiguredReviewer(db, requestType) {
  const reviewerUserId = getConfiguredReviewer(db, requestType);
  return db.users.find(user => user.id === reviewerUserId && user.status === "active" && ["owner", "admin"].includes(user.role)) || null;
}

function approverNotConfiguredResult(requestType) {
  return {
    ok: false,
    code: "APPROVER_NOT_CONFIGURED",
    message: `APPROVER_NOT_CONFIGURED: ${requestType} reviewer is not configured. 公司尚未配置审批人，请联系管理员。`,
  };
}

function addInvalidatedReviewerAuditLogs(db, beforeUser, afterUser, sessionContext) {
  if (!beforeUser || !afterUser || (afterUser.status === "active" && ["owner", "admin"].includes(afterUser.role))) return;
  const settings = getApprovalSettingsWithDefaults(db);
  const mappings = [
    ["LEAVE_REVIEWER", settings.leaveReviewerUserId],
    ["OVERTIME_REVIEWER", settings.overtimeReviewerUserId],
    ["ATTENDANCE_EXCEPTION_REVIEWER", settings.attendanceReviewerUserId],
  ];
  for (const [approvalType, reviewerUserId] of mappings) {
    if (reviewerUserId !== beforeUser.id) continue;
    addAuditLog(db, {
      actorUserId: sessionContext.userId,
      actorRole: sessionContext.role,
      action: "APPROVAL_REVIEWER_INVALIDATED",
      entityType: "approvalSettings",
      entityId: approvalType,
      before: { reviewerUserId: beforeUser.id, role: beforeUser.role, status: beforeUser.status },
      after: { reviewerUserId: beforeUser.id, role: afterUser.role, status: afterUser.status },
    });
  }
}

function appendApprovalLog(db, log) {
  const approvalLogs = db.approvalLogs ?? [];
  approvalLogs.push({
    id: createId("apl"),
    createdAtISO: nowISO(),
    ...log,
  });
  db.approvalLogs = approvalLogs;
}

function appendTaskReviewLog(db, log) {
  const taskReviewLogs = db.taskReviewLogs ?? [];
  taskReviewLogs.unshift({
    id: createId("trl"),
    createdAtISO: nowISO(),
    ...log,
  });
  db.taskReviewLogs = taskReviewLogs;
}

function appendNotification(db, notification) {
  const notifications = db.notifications ?? [];
  notifications.push({
    id: createId("ntf"),
    createdAtISO: nowISO(),
    isRead: false,
    ...notification,
  });
  db.notifications = notifications;
}

function appendNotificationForActiveEmployees(db, notificationFactory) {
  for (const user of db.users.filter(user => user.role === "employee" && user.status === "active")) {
    appendNotification(db, notificationFactory(user));
  }
}

function getPerformanceSettings(db) {
  const ps = db?.performanceSettings || {};
  const defaultTaskRules = {
    allCompletedBonus: 2,
    unfinishedTier1Penalty: -1,
    unfinishedTier2Penalty: -3,
    unfinishedTier3Penalty: -5,
    afterClockOutPenalty: -1,
    returnPenalty: -2,
    multiReturnExtraPenalty: -2,
  };
  const defaultAttendanceRules = {
    latePenalty: -2,
    seriousLatePenalty: -4,
    earlyLeavePenalty: -2,
    seriousEarlyLeavePenalty: -4,
    missingPunchPenalty: -3,
  };
  const defaultWarningRules = {
    lateThreshold: 3,
    earlyLeaveThreshold: 3,
    taskUnfinishedThreshold: 3,
    secondWarningPenalty: -5,
    thirdWarningPenalty: -10,
  };
  const tr = ps.taskRules && typeof ps.taskRules === "object" && !Array.isArray(ps.taskRules) ? ps.taskRules : {};
  const ar = ps.attendanceRules && typeof ps.attendanceRules === "object" && !Array.isArray(ps.attendanceRules) ? ps.attendanceRules : {};
  const wr = ps.warningRules && typeof ps.warningRules === "object" && !Array.isArray(ps.warningRules) ? ps.warningRules : {};
  return {
    enabled: ps.enabled !== false,
    scoreBase: Number(ps.scoreBase ?? 100),
    kpiBaseDefaultCents: Number(ps.kpiBaseDefaultCents ?? 100000),
    fullAttendanceBonus: Number(ps.fullAttendanceBonus ?? 10),
    kpiRateRules: Array.isArray(ps.kpiRateRules) && ps.kpiRateRules.length ? ps.kpiRateRules : [
      { minScore: 95, rate: 1 },
      { minScore: 90, rate: 0.9 },
      { minScore: 80, rate: 0.8 },
      { minScore: 70, rate: 0.6 },
      { minScore: 0, rate: 0.5 },
    ],
    taskRules: { ...defaultTaskRules, ...tr },
    attendanceRules: { ...defaultAttendanceRules, ...ar },
    warningRules: { ...defaultWarningRules, ...wr },
    updatedAtISO: ps.updatedAtISO || new Date().toISOString(),
  };
}

function mergePerformanceSettings(current, patch = {}) {
  return {
    ...current,
    ...patch,
    kpiRateRules: patch.kpiRateRules ?? current.kpiRateRules,
    taskRules: {
      ...current.taskRules,
      ...(patch.taskRules ?? {}),
    },
    attendanceRules: {
      ...current.attendanceRules,
      ...(patch.attendanceRules ?? {}),
    },
    warningRules: {
      ...current.warningRules,
      ...(patch.warningRules ?? {}),
    },
  };
}

function validatePerformanceSettingsPatch(patch = {}) {
  const nonNegative = [patch.scoreBase, patch.kpiBaseDefaultCents, patch.fullAttendanceBonus, patch.taskRules?.allCompletedBonus, patch.warningRules?.lateThreshold, patch.warningRules?.earlyLeaveThreshold, patch.warningRules?.taskUnfinishedThreshold].filter(value => value !== undefined);
  const penalties = [patch.taskRules?.unfinishedTier1Penalty, patch.taskRules?.unfinishedTier2Penalty, patch.taskRules?.unfinishedTier3Penalty, patch.taskRules?.afterClockOutPenalty, patch.taskRules?.returnPenalty, patch.taskRules?.multiReturnExtraPenalty, patch.warningRules?.secondWarningPenalty, patch.warningRules?.thirdWarningPenalty].filter(value => value !== undefined);
  const integers = [patch.scoreBase, patch.fullAttendanceBonus, patch.taskRules?.allCompletedBonus, patch.taskRules?.unfinishedTier1Penalty, patch.taskRules?.unfinishedTier2Penalty, patch.taskRules?.unfinishedTier3Penalty, patch.warningRules?.taskUnfinishedThreshold, patch.warningRules?.secondWarningPenalty, patch.warningRules?.thirdWarningPenalty].filter(value => value !== undefined);
  const invalid = nonNegative.some(value => typeof value !== "number" || !Number.isFinite(value) || value < 0)
    || penalties.some(value => typeof value !== "number" || !Number.isFinite(value) || value > 0)
    || integers.some(value => !Number.isInteger(value))
    || (patch.enabled !== undefined && typeof patch.enabled !== "boolean");
  return invalid
    ? { ok: false, status: 400, code: "INVALID_PERFORMANCE_SETTINGS", message: "Performance settings contain invalid numeric values" }
    : { ok: true };
}

function resolveKpiRate(settings, finalScore) {
  const sortedRules = [...(settings.kpiRateRules ?? [])].sort((a, b) => b.minScore - a.minScore);
  return sortedRules.find(rule => finalScore >= rule.minScore)?.rate ?? 0.5;
}

function createPerformanceEvent(base) {
  return {
    id: createId("pfe"),
    createdAtISO: nowISO(),
    createdBy: "system",
    isReverted: false,
    ...base,
  };
}

function countSameDayTaskPenalty(settings, unfinishedCount) {
  if (unfinishedCount <= 0) {
    return {
      scoreDelta: settings.taskRules.allCompletedBonus,
      eventType: "task_all_completed",
      category: "reward",
      title: "当天任务全部完成",
      detail: "unfinished=0",
    };
  }
  if (unfinishedCount === 1) {
    return {
      scoreDelta: settings.taskRules.unfinishedTier1Penalty,
      eventType: "task_unfinished_tier_1",
      category: "task",
      title: "当天任务未完成",
      detail: "unfinished=1",
    };
  }
  if (unfinishedCount === 2) {
    return {
      scoreDelta: settings.taskRules.unfinishedTier2Penalty,
      eventType: "task_unfinished_tier_2",
      category: "task",
      title: "当天任务未完成",
      detail: "unfinished=2",
    };
  }
  return {
    scoreDelta: settings.taskRules.unfinishedTier3Penalty,
    eventType: "task_unfinished_tier_3",
    category: "task",
    title: "当天任务未完成",
    detail: `unfinished=${unfinishedCount}`,
  };
}

function createWarningsForThreshold(db, { userId, dateISO, month, warningType, triggerCount, threshold, sourceEventIds }) {
  if (!threshold || triggerCount < threshold) {
    return { warnings: [], events: [] };
  }

  const activeWarnings = (db.performanceWarnings ?? []).filter(
    item => item.userId === userId && item.month === month && !item.resolved,
  );
  const existingWarningsOfType = activeWarnings.filter(item => item.warningType === warningType);
  const expectedWarningsOfType = Math.floor(triggerCount / threshold);
  const warningsToCreate = Math.max(0, expectedWarningsOfType - existingWarningsOfType.length);

  if (warningsToCreate === 0) {
    return { warnings: [], events: [] };
  }

  const warnings = [];
  const events = [];

  for (let index = 0; index < warningsToCreate; index += 1) {
    const warningOrdinal = activeWarnings.length + index + 1;
    const warning = {
      id: createId("pfw"),
      userId,
      month,
      warningType,
      triggerCount,
      threshold,
      sourceEventIds,
      createdAtISO: nowISO(),
      resolved: false,
    };
    warnings.push(warning);
    events.push(
      createPerformanceEvent({
        userId,
        date: dateISO,
        month,
        category: "warning",
        eventType: "warning_triggered",
        scoreDelta: 0,
        warningDelta: 1,
        sourceType: "system",
        sourceId: warning.id,
        title: "绩效警告触发",
        detail: `warningType=${warningType};triggerCount=${triggerCount}`,
      }),
    );

    if (warningOrdinal === 2) {
      events.push(
        createPerformanceEvent({
          userId,
          date: dateISO,
          month,
          category: "warning",
          eventType: "warning_penalty_level_2",
          scoreDelta: db.performanceSettings.warningRules.secondWarningPenalty,
          warningDelta: 0,
          sourceType: "system",
          sourceId: warning.id,
          title: "绩效警告附加扣分",
          detail: "warningLevel=2",
        }),
      );
    } else if (warningOrdinal >= 3) {
      events.push(
        createPerformanceEvent({
          userId,
          date: dateISO,
          month,
          category: "warning",
          eventType: "warning_penalty_level_3",
          scoreDelta: db.performanceSettings.warningRules.thirdWarningPenalty,
          warningDelta: 0,
          sourceType: "system",
          sourceId: warning.id,
          title: "绩效警告附加扣分",
          detail: `warningLevel=${warningOrdinal}`,
        }),
      );
    }
  }

  return { warnings, events };
}

const COMPANY_OT_HOURLY_RATE_THB = 50;
const COMPANY_OT_HOURLY_RATE_CENTS = 5000;

function calculateOvertimePayCents(approvedOtMinutes, hourlyRateCents = COMPANY_OT_HOURLY_RATE_CENTS) {
  if (!approvedOtMinutes || approvedOtMinutes <= 0) return 0;
  return Math.round((approvedOtMinutes / 60) * hourlyRateCents);
}

function calculateMinuteSalaryRateCents(baseSalaryCents, workDays = 26, workHoursPerDay = 8) {
  const dailySalaryCents = Math.round((baseSalaryCents || 0) / workDays);
  return dailySalaryCents / (workHoursPerDay * 60);
}

function synthesizeLineItemsForPayrollItem(payrollItem, existingLineItems = []) {
  if (existingLineItems && existingLineItems.length > 0) return existingLineItems;
  const lineItems = [];
  const payId = payrollItem.id;
  const userId = payrollItem.userId;
  const monthISO = payrollItem.monthISO;

  if (payrollItem.baseSalaryCents > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "BASE_SALARY",
      category: "EARNING",
      title: "基本工资",
      description: "基础月薪快照",
      amountCents: payrollItem.baseSalaryCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "BASE_SALARY",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  if (payrollItem.overtimePayCents > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "OVERTIME_PAY",
      category: "EARNING",
      title: "加班费",
      description: "已审批加班费 (50 ฿/小时)",
      quantity: payrollItem.approvedOtMinutes || Math.round((payrollItem.overtimePayCents / 5000) * 60),
      unit: "MINUTE",
      rate: 5000,
      amountCents: payrollItem.overtimePayCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "OVERTIME",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  if ((payrollItem.lateDeductionCents || 0) > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "LATE_DEDUCTION",
      category: "DEDUCTION",
      title: "迟到扣款",
      description: `迟到合计 ${payrollItem.lateMinutes || 0} 分钟`,
      quantity: payrollItem.lateMinutes || 0,
      unit: "MINUTE",
      amountCents: payrollItem.lateDeductionCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "ATTENDANCE",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  if ((payrollItem.earlyLeaveDeductionCents || 0) > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "EARLY_LEAVE_DEDUCTION",
      category: "DEDUCTION",
      title: "早退扣款",
      description: `早退合计 ${payrollItem.earlyLeaveMinutes || 0} 分钟`,
      quantity: payrollItem.earlyLeaveMinutes || 0,
      unit: "MINUTE",
      amountCents: payrollItem.earlyLeaveDeductionCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "ATTENDANCE",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  if ((payrollItem.unpaidLeaveDeductionCents || 0) > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "UNPAID_LEAVE_DEDUCTION",
      category: "DEDUCTION",
      title: "无薪假扣款",
      description: `无薪假 ${payrollItem.unpaidLeaveDays || 0} 天`,
      quantity: payrollItem.unpaidLeaveDays || 0,
      unit: "DAY",
      amountCents: payrollItem.unpaidLeaveDeductionCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "LEAVE",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  if ((payrollItem.tempLeaveDeductionCents || 0) > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "TEMPORARY_LEAVE_DEDUCTION",
      category: "DEDUCTION",
      title: "事假/临时无薪假扣款",
      description: `临时请假无薪时长 ${payrollItem.tempLeaveUnpaidMinutes || 0} 分钟`,
      quantity: payrollItem.tempLeaveUnpaidMinutes || 0,
      unit: "MINUTE",
      amountCents: payrollItem.tempLeaveDeductionCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "LEAVE",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  if ((payrollItem.missingDeductionCents || 0) > 0) {
    lineItems.push({
      id: createId("li"),
      payrollItemId: payId,
      userId,
      employeeId: userId,
      monthISO,
      type: "ABSENCE_DEDUCTION",
      category: "DEDUCTION",
      title: "缺勤旷工扣款",
      description: `缺勤 ${payrollItem.missingDays || 0} 天`,
      quantity: payrollItem.missingDays || 0,
      unit: "DAY",
      amountCents: payrollItem.missingDeductionCents,
      isAutomatic: true,
      isAutoCalculated: true,
      isManual: false,
      sourceType: "ATTENDANCE",
      createdAtISO: payrollItem.generatedAtISO || nowISO(),
    });
  }

  return lineItems;
}

function recalculatePayrollItemTotals(targetItem, itemLines) {
  const earningsCategories = ["EARNING", "ALLOWANCE", "earnings"];
  const deductionsCategories = ["DEDUCTION", "SOCIAL_SECURITY", "TAX", "deductions"];

  // PostgreSQL stores all monetary cent values as BIGINT. Normalize every line
  // at the calculation boundary so fractional cents can never reach persistence.
  for (const line of itemLines) {
    line.amountCents = Math.round(Number(line.amountCents) || 0);
  }

  const grossEarningsCents = itemLines
    .filter(li => earningsCategories.includes(li.category))
    .reduce((s, li) => s + li.amountCents, 0);

  const deductionsCents = itemLines
    .filter(li => deductionsCategories.includes(li.category))
    .reduce((s, li) => s + li.amountCents, 0);

  const baseSalarySum = itemLines
    .filter(li => li.type === "BASE_SALARY")
    .reduce((s, li) => s + li.amountCents, 0);

  const overtimeSum = itemLines
    .filter(li => li.type === "OVERTIME_PAY")
    .reduce((s, li) => s + li.amountCents, 0);

  const allowancesSum = itemLines
    .filter(li => ["UNUSED_LEAVE_ALLOWANCE", "ATTENDANCE_ALLOWANCE", "BONUS", "OTHER_ALLOWANCE", "OTHER_EARNING"].includes(li.type) || li.category === "ALLOWANCE")
    .reduce((s, li) => s + li.amountCents, 0);

  const ssoEmployeeSum = itemLines
    .filter(li => li.type === "SOCIAL_SECURITY_EMPLOYEE")
    .reduce((s, li) => s + li.amountCents, 0);

  const taxWithholdingSum = itemLines
    .filter(li => li.type === "PERSONAL_INCOME_TAX_WITHHOLDING" || (li.category === "TAX" && li.type !== "TAX_ALLOWANCE"))
    .reduce((s, li) => s + li.amountCents, 0);

  const netPayCents = grossEarningsCents - deductionsCents;
  const reviewRequired = netPayCents < 0 || Boolean(targetItem.taxCalculationSnapshot?.taxReviewRequired);
  const reviewReason = netPayCents < 0
    ? `实发工资小于0 (฿${(netPayCents / 100).toFixed(2)})，需要人工复核审核 (Negative Net Pay)`
    : (targetItem.taxCalculationSnapshot?.taxReviewRequired ? targetItem.taxCalculationSnapshot.taxReviewReason : undefined);

  targetItem.baseSalaryCents = baseSalarySum || targetItem.baseSalaryCents;
  targetItem.overtimePayCents = overtimeSum;
  targetItem.allowancesCents = allowancesSum;
  targetItem.grossEarningsCents = grossEarningsCents;
  targetItem.deductionsCents = deductionsCents;
  targetItem.netPayCents = netPayCents;
  if (ssoEmployeeSum > 0 || targetItem.socialSecurityEmployeeCents === undefined) {
    targetItem.socialSecurityEmployeeCents = ssoEmployeeSum;
  }
  if (taxWithholdingSum > 0 || targetItem.taxWithholdingCents === undefined) {
    targetItem.taxWithholdingCents = taxWithholdingSum;
  }
  targetItem.reviewRequired = reviewRequired;
  targetItem.reviewReason = reviewReason;
  if (reviewRequired && targetItem.status !== "LOCKED" && targetItem.status !== "PAID") {
    targetItem.status = "REVIEW_REQUIRED";
  }
}

function okResult(db, result) {
  return { ok: true, db, result };
}

const ADMIN_ONLY_COMMANDS = new Set([
  "upsertEmployee",
  "resetEmployeePassword",
  "terminateEmployee",
  "setUserWeeklyOffDays",
  "setUserStatus",
  "updateApprovalSettings",
  "updatePerformanceSettings",
  "generatePayroll",
  "recalculatePayroll",
  "reviewPayroll",
  "approvePayroll",
  "lockPayroll",
  "unlockPayroll",
  "payPayroll",
  "updatePayrollItem",
  "addPayrollLineItem",
  "updatePayrollLineItem",
  "deletePayrollLineItem",
  "cashOutUnusedLeave",
  "updatePayrollAttendancePolicy",
  "updateAdminCredentials",
  "upsertDeductionRule",
  "deleteDeductionRule",
  "upsertSocialSecurityPolicy",
  "deleteSocialSecurityPolicy",
  "upsertEmployeeTaxProfile",
  "upsertThailandTaxPolicy",
  "deleteThailandTaxPolicy",
  "createAttendanceLocation",
  "updateAttendanceLocation",
  "setAttendanceLocationStatus",
  "deleteAttendanceLocation",
  "setEmployeeLocationAssignment",
]);

const SELF_SERVICE_COMMANDS = new Set([
  "clock",
  "submitLeave",
  "submitOvertime",
  "cancelLeave",
  "requestLeaveCancellation",
  "markAnnouncementRead",
  "markNotificationRead",
  "markAllNotificationsRead",
  "submitTaskCompletion",
  "toggleTaskDone",
  "evaluateSameDayTasksOnClockOut",
  "acknowledgeHandbook",
]);

const ACCOUNTANT_ALLOWED_COMMANDS = new Set([
  "generatePayroll",
  "recalculatePayroll",
  "reviewPayroll",
  "approvePayroll",
  "lockPayroll",
  "unlockPayroll",
  "payPayroll",
  "updatePayrollItem",
  "addPayrollLineItem",
  "updatePayrollLineItem",
  "deletePayrollLineItem",
  "cashOutUnusedLeave",
  "updatePayrollAttendancePolicy",
  "upsertDeductionRule",
  "deleteDeductionRule",
  "upsertSocialSecurityPolicy",
  "deleteSocialSecurityPolicy",
  "upsertEmployeeTaxProfile",
  "upsertThailandTaxPolicy",
  "deleteThailandTaxPolicy",
  "batchIssuePayslips",
  "voidPayslip",
  ...SELF_SERVICE_COMMANDS,
]);

const OWNER_ONLY_COMMANDS = new Set([
  "upsertAdminAccount",
  "setPrivilegedAccountStatus",
  "resetPrivilegedAccountPassword",
  "changePrivilegedAccountRole",
]);

function isSelfServiceRole(role) {
  return role === "employee" || role === "manager";
}

function resolveScopedUserId(sessionContext, requestedUserId) {
  if (!isSelfServiceRole(sessionContext.role)) {
    return { ok: true, userId: requestedUserId || sessionContext.userId };
  }
  if (requestedUserId && requestedUserId !== sessionContext.userId) {
    return { ok: false, message: "Forbidden: Cannot act on another employee", code: "EMPLOYEE_IDOR_BLOCKED" };
  }
  return { ok: true, userId: sessionContext.userId };
}

function denyWithAudit(db, sessionContext, command, message, code) {
  const nextDb = structuredClone(db);
  addAuditLog(nextDb, {
    actorUserId: sessionContext?.userId || "anonymous",
    actorRole: sessionContext?.role || "system",
    action: "AUTHORIZATION_DENIED",
    entityType: "command",
    entityId: command?.type || "unknown",
    reason: `${code}: ${message}`,
    after: { requestedType: command?.type, targetUserId: command?.payload?.userId || command?.payload?.id },
  });
  return { ok: false, db: nextDb, message, code };
}

function activeOwnerCount(db) {
  return (db.users || []).filter(user => user.role === "owner" && user.status === "active").length;
}

function wouldRemoveLastActiveOwner(db, target, nextRole = target?.role, nextStatus = target?.status) {
  return target?.role === "owner" && target.status === "active" &&
    (nextRole !== "owner" || nextStatus !== "active") && activeOwnerCount(db) <= 1;
}

export async function applySharedCommand(db, command, sessionContext = null) {
  if (!sessionContext) {
    return denyWithAudit(db, sessionContext, command, "Unauthorized: Valid session required", "UNAUTHORIZED");
  }
  if (!["owner", "admin", "accountant", "employee", "manager"].includes(sessionContext.role)) {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Unrecognized role", "UNKNOWN_ROLE");
  }
  if (OWNER_ONLY_COMMANDS.has(command?.type) && sessionContext.role !== "owner") {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Owner privileges required", "OWNER_REQUIRED");
  }
  if (sessionContext.role === "accountant" && !ACCOUNTANT_ALLOWED_COMMANDS.has(command?.type)) {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Accountant privileges insufficient", "ACCOUNTANT_FORBIDDEN");
  }
  if (isSelfServiceRole(sessionContext.role) && !SELF_SERVICE_COMMANDS.has(command?.type)) {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Admin privileges required", "ADMIN_REQUIRED");
  }
  if (!["owner", "admin"].includes(sessionContext.role) && sessionContext.role !== "accountant" && ADMIN_ONLY_COMMANDS.has(command?.type)) {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Admin privileges required", "ADMIN_REQUIRED");
  }

  const targetId = command?.payload?.userId || command?.payload?.id;
  const targetUser = targetId ? (db.users || []).find(user => user.id === targetId) : null;
  if (sessionContext.role === "admin") {
    if (command?.type === "upsertEmployee" && command?.payload?.role && command.payload.role !== "employee") {
      return denyWithAudit(db, sessionContext, command, "Forbidden: Admin cannot create or promote privileged accounts", "SELF_ESCALATION_BLOCKED");
    }
    if (targetUser && ["owner", "admin", "accountant"].includes(targetUser.role) && ["upsertEmployee", "setUserStatus", "terminateEmployee", "resetEmployeePassword"].includes(command?.type)) {
      return denyWithAudit(db, sessionContext, command, "Forbidden: Owner privileges required for privileged accounts", "OWNER_REQUIRED");
    }
  }
  if (sessionContext.role === "owner" && targetUser && ["owner", "admin", "accountant"].includes(targetUser.role) && ["upsertEmployee", "setUserStatus", "terminateEmployee", "resetEmployeePassword"].includes(command?.type)) {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Use the privileged account command for OWNER, ADMIN, or ACCOUNTANT targets", "PRIVILEGED_ACCOUNT_COMMAND_REQUIRED");
  }
  if (command?.type === "upsertEmployee" && command?.payload?.role && command.payload.role !== "employee") {
    return denyWithAudit(db, sessionContext, command, "Forbidden: Employee command cannot create privileged roles", "PRIVILEGED_ROLE_COMMAND_REQUIRED");
  }

  switch (command?.type) {
    case "upsertAdminAccount": {
      const input = command.payload || {};
      const existing = input.id ? db.users.find(user => user.id === input.id) : null;
      if (existing?.role === "owner" || (input.role && !["admin", "accountant"].includes(input.role))) {
        return denyWithAudit(db, sessionContext, command, "Forbidden: This command manages ADMIN or ACCOUNTANT accounts only", "OWNER_ACCOUNT_PROTECTED");
      }
      const username = (input.username || "").trim();
      if (!username || (!existing && !input.password)) {
        return { ok: false, message: "管理员账号需要用户名和初始密码", code: "INVALID_INPUT" };
      }
      if (input.password && input.password.length < 12) {
        return { ok: false, message: "管理员密码至少需要 12 个字符", code: "WEAK_PASSWORD" };
      }
      if (db.users.some(user => user.id !== existing?.id && user.username?.toLowerCase() === username.toLowerCase())) {
        return { ok: false, message: "用户名已被使用", code: "USERNAME_TAKEN" };
      }
      const passwordHash = input.password ? await hashPasswordArgon2(input.password) : existing.passwordHash;
      const targetRole = input.role && ["admin", "accountant"].includes(input.role) ? input.role : (existing?.role || "admin");
      const account = {
        ...(existing || {}),
        id: existing?.id || createId(targetRole === "accountant" ? "usr_acct" : "usr_admin"),
        username,
        name: input.name?.trim() || existing?.name || username,
        role: targetRole,
        status: input.status || existing?.status || "active",
        passwordHash,
        createdAtISO: existing?.createdAtISO || nowISO(),
      };
      const nextDb = structuredClone(db);
      nextDb.users = existing
        ? nextDb.users.map(user => user.id === existing.id ? account : user)
        : [account, ...nextDb.users];
      if (existing && (existing.passwordHash !== account.passwordHash || existing.status !== account.status)) {
        revokeUserSessions(nextDb, account.id);
      }
      if (existing) addInvalidatedReviewerAuditLogs(nextDb, existing, account, sessionContext);
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: existing ? "ADMIN_ACCOUNT_UPDATED" : "OWNER_CREATED_ADMIN",
        entityType: "user",
        entityId: account.id,
        before: existing ? sanitizeUser(existing) : null,
        after: sanitizeUser(account),
      });
      return okResult(nextDb, sanitizeUser(account));
    }

    case "setPrivilegedAccountStatus": {
      const { userId, status } = command.payload || {};
      const target = db.users.find(user => user.id === userId);
      if (!target || !["owner", "admin", "accountant"].includes(target.role)) {
        return { ok: false, message: "未找到最高权限账号", code: "ACCOUNT_NOT_FOUND" };
      }
      if (wouldRemoveLastActiveOwner(db, target, target.role, status)) {
        return denyWithAudit(db, sessionContext, command, "Forbidden: Last active OWNER cannot be disabled", "LAST_OWNER_PROTECTED");
      }
      const nextDb = structuredClone(db);
      const nextTarget = nextDb.users.find(user => user.id === userId);
      nextTarget.status = status;
      revokeUserSessions(nextDb, userId);
      addInvalidatedReviewerAuditLogs(nextDb, target, nextTarget, sessionContext);
      addAuditLog(nextDb, { actorUserId: sessionContext.userId, actorRole: "owner", action: "PRIVILEGED_ACCOUNT_STATUS_CHANGED", entityType: "user", entityId: userId, before: { status: target.status }, after: { status } });
      return okResult(nextDb, sanitizeUser(nextTarget));
    }

    case "changePrivilegedAccountRole": {
      const { userId, role } = command.payload || {};
      const target = db.users.find(user => user.id === userId);
      if (!target || !["owner", "admin", "accountant"].includes(target.role) || !["owner", "admin", "accountant"].includes(role)) {
        return { ok: false, message: "无效的最高权限角色变更", code: "INVALID_ROLE_CHANGE" };
      }
      if (wouldRemoveLastActiveOwner(db, target, role, target.status)) {
        return denyWithAudit(db, sessionContext, command, "Forbidden: Last active OWNER cannot be downgraded", "LAST_OWNER_PROTECTED");
      }
      const nextDb = structuredClone(db);
      const nextTarget = nextDb.users.find(user => user.id === userId);
      nextTarget.role = role;
      revokeUserSessions(nextDb, userId);
      addAuditLog(nextDb, { actorUserId: sessionContext.userId, actorRole: "owner", action: "PRIVILEGED_ACCOUNT_ROLE_CHANGED", entityType: "user", entityId: userId, before: { role: target.role }, after: { role } });
      return okResult(nextDb, sanitizeUser(nextTarget));
    }

    case "resetPrivilegedAccountPassword": {
      const { userId, newPassword } = command.payload || {};
      const target = db.users.find(user => user.id === userId);
      if (!target || !["owner", "admin", "accountant"].includes(target.role)) {
        return { ok: false, message: "未找到最高权限账号", code: "ACCOUNT_NOT_FOUND" };
      }
      if (!newPassword || newPassword.length < 12) {
        return { ok: false, message: "管理员密码至少需要 12 个字符", code: "WEAK_PASSWORD" };
      }
      const nextDb = structuredClone(db);
      const nextTarget = nextDb.users.find(user => user.id === userId);
      nextTarget.passwordHash = await hashPasswordArgon2(newPassword);
      nextTarget.mustChangePasswordOnFirstLogin = true;
      revokeUserSessions(nextDb, userId);
      addAuditLog(nextDb, { actorUserId: sessionContext.userId, actorRole: "owner", action: "PRIVILEGED_ACCOUNT_PASSWORD_RESET", entityType: "user", entityId: userId, reason: "OWNER reset privileged account password" });
      return okResult(nextDb, { success: true });
    }

    case "upsertEmployee": {
      const employee = command.payload;
      const nextEmployee = { ...employee };

      const existing = db.users.find(u => u.id === employee.id);

      // Validate unique username
      if (nextEmployee.username) {
        const duplicateUsername = db.users.find(
          u => u.id !== nextEmployee.id && u.username?.toLowerCase() === nextEmployee.username?.trim().toLowerCase()
        );
        if (duplicateUsername) {
          return { ok: false, message: "用户名已被使用，请使用其他用户名 (Username already exists)" };
        }
      }

      // Validate unique employeeNo
      if (nextEmployee.employeeNo) {
        const duplicateEmpNo = db.users.find(
          u => u.id !== nextEmployee.id && u.employeeNo?.toLowerCase() === nextEmployee.employeeNo?.trim().toLowerCase()
        );
        if (duplicateEmpNo) {
          return { ok: false, message: "员工编号已存在，请使用其他编号 (Employee ID already exists)" };
        }
      }

      if (nextEmployee.password && nextEmployee.password.length < 12) {
        return {
          ok: false,
          code: "INITIAL_PASSWORD_TOO_SHORT",
          message: "初始密码至少需要 12 个字符 / Initial password must be at least 12 characters",
        };
      }
      if (nextEmployee.password) {
        nextEmployee.passwordHash = await hashPasswordArgon2(nextEmployee.password);
        delete nextEmployee.password;
      } else if (!nextEmployee.passwordHash) {
        if (!existing) {
          return {
            ok: false,
            code: "INITIAL_PASSWORD_REQUIRED",
            message: "创建员工必须提供合法初始密码 / A valid initial password is required",
          };
        } else {
          nextEmployee.passwordHash = existing.passwordHash;
        }
      }

      // Handle salary history tracking
      nextEmployee.salaryHistory = Array.isArray(existing?.salaryHistory) ? [...existing.salaryHistory] : [];
      const salaryEffectiveDate = command.payload.salaryEffectiveDate || nextEmployee.employmentStartDate || toDateISO(new Date());
      const salaryChangeReason = command.payload.salaryChangeReason || (existing ? "薪资调整" : "初始入职薪资");

      const salaryChanged = existing && (
        existing.baseSalaryCents !== nextEmployee.baseSalaryCents ||
        existing.overtimeHourlyRateCents !== nextEmployee.overtimeHourlyRateCents ||
        existing.otMethod !== nextEmployee.otMethod
      );

      if (!existing && (nextEmployee.baseSalaryCents !== undefined || nextEmployee.overtimeHourlyRateCents !== undefined)) {
        nextEmployee.salaryHistory.push({
          id: createId("sal"),
          effectiveDate: salaryEffectiveDate,
          baseSalaryCents: nextEmployee.baseSalaryCents || 0,
          overtimeHourlyRateCents: nextEmployee.overtimeHourlyRateCents,
          otMethod: nextEmployee.otMethod || "default",
          changeReason: "初始入职薪资",
          createdAtISO: nowISO(),
          createdBy: sessionContext.userId,
        });
      } else if (salaryChanged) {
        nextEmployee.salaryHistory.push({
          id: createId("sal"),
          effectiveDate: salaryEffectiveDate,
          baseSalaryCents: nextEmployee.baseSalaryCents || 0,
          overtimeHourlyRateCents: nextEmployee.overtimeHourlyRateCents,
          otMethod: nextEmployee.otMethod || "default",
          changeReason: salaryChangeReason,
          createdAtISO: nowISO(),
          createdBy: sessionContext.userId,
        });
      }

      const exists = Boolean(existing);
      const updatedUsers = exists
        ? db.users.map(item => (item.id === nextEmployee.id ? { ...item, ...nextEmployee } : item))
        : [nextEmployee, ...db.users];

      const nextDb = { ...db, users: updatedUsers };
      if (existing && (
        existing.role !== nextEmployee.role ||
        existing.status !== nextEmployee.status ||
        existing.passwordHash !== nextEmployee.passwordHash
      )) {
        revokeUserSessions(nextDb, nextEmployee.id);
      }

      // Core audit logs
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: exists ? "EMPLOYEE_PROFILE_UPDATED" : "EMPLOYEE_CREATED",
        entityType: "user",
        entityId: nextEmployee.id,
        before: exists ? sanitizeUser(existing) : null,
        after: sanitizeUser(nextEmployee),
      });

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: exists ? "update_employee" : "create_employee",
        entityType: "user",
        entityId: nextEmployee.id,
        after: sanitizeUser(nextEmployee),
      });

      if (salaryChanged) {
        addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
          action: "EMPLOYEE_SALARY_CHANGED",
          entityType: "user",
          entityId: nextEmployee.id,
          reason: salaryChangeReason,
          before: {
            baseSalaryCents: existing.baseSalaryCents,
            overtimeHourlyRateCents: existing.overtimeHourlyRateCents,
            otMethod: existing.otMethod,
          },
          after: {
            baseSalaryCents: nextEmployee.baseSalaryCents,
            overtimeHourlyRateCents: nextEmployee.overtimeHourlyRateCents,
            otMethod: nextEmployee.otMethod,
            effectiveDate: salaryEffectiveDate,
          },
        });
      }

      if (existing && (existing.assignedShiftId !== nextEmployee.assignedShiftId || existing.shiftName !== nextEmployee.shiftName)) {
        addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
          action: "EMPLOYEE_SHIFT_CHANGED",
          entityType: "user",
          entityId: nextEmployee.id,
          before: { assignedShiftId: existing.assignedShiftId, shiftName: existing.shiftName },
          after: { assignedShiftId: nextEmployee.assignedShiftId, shiftName: nextEmployee.shiftName },
        });
      }

      if (existing && existing.status !== nextEmployee.status) {
        addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
          action: "EMPLOYEE_STATUS_CHANGED",
          entityType: "user",
          entityId: nextEmployee.id,
          before: { status: existing.status },
          after: { status: nextEmployee.status },
        });
      }

      return okResult(nextDb, sanitizeUser(nextEmployee));
    }

    case "resetEmployeePassword": {
      const { userId, newPassword } = command.payload || {};
      if (!userId || !newPassword) {
        return { ok: false, message: "缺少必要的用户ID或密码参数" };
      }
      const targetUser = db.users.find(u => u.id === userId);
      if (!targetUser) {
        return { ok: false, message: "未找到指定的员工账号" };
      }
      const newHash = await hashPasswordArgon2(newPassword);
      const nextDb = {
        ...db,
        users: db.users.map(u =>
          u.id === userId
            ? {
                ...u,
                passwordHash: newHash,
                failedLoginCount: 0,
                lockedUntilISO: undefined,
                mustChangePasswordOnFirstLogin: true,
              }
            : u
        ),
      };
      revokeUserSessions(nextDb, userId);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "EMPLOYEE_ACCOUNT_RESET",
        entityType: "user",
        entityId: userId,
        reason: "管理员重置员工登录密码 (Password reset by admin)",
      });

      return okResult(nextDb, { success: true });
    }

    case "terminateEmployee": {
      const { userId, lastWorkDate, terminationDate, terminationReason } = command.payload || {};
      if (!userId) {
        return { ok: false, message: "缺少员工ID" };
      }
      const targetUser = db.users.find(u => u.id === userId);
      if (!targetUser) {
        return { ok: false, message: "未找到指定的员工" };
      }

      const nextDb = {
        ...db,
        users: db.users.map(u =>
          u.id === userId
            ? {
                ...u,
                status: "resigned",
                lastWorkDate: lastWorkDate || toDateISO(new Date()),
                terminationDate: terminationDate || toDateISO(new Date()),
                terminationReason: terminationReason || "员工离职",
                failedLoginCount: 0,
                lockedUntilISO: undefined,
              }
            : u
        ),
      };
      revokeUserSessions(nextDb, userId);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "EMPLOYEE_STATUS_CHANGED",
        entityType: "user",
        entityId: userId,
        reason: `办理离职：${terminationReason || "正常离职"}`,
        before: { status: targetUser.status },
        after: {
          status: "resigned",
          lastWorkDate,
          terminationDate,
          terminationReason,
        },
      });

      return okResult(nextDb, { success: true });
    }

    case "setUserWeeklyOffDays": {
      const { userId, weeklyOffDays } = command.payload;
      const targetUser = db.users.find(u => u.id === userId);
      const normalizedOffDays = normalizeWeeklyOffDays(weeklyOffDays);
      const nextDb = {
        ...db,
        users: db.users.map(user => (user.id === userId ? { ...user, weeklyOffDays: normalizedOffDays } : user)),
      };
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "set_user_weekly_off_days",
        entityType: "user",
        entityId: userId,
        before: targetUser ? { weeklyOffDays: targetUser.weeklyOffDays } : null,
        after: { weeklyOffDays: normalizedOffDays },
      });
      return okResult(nextDb, null);
    }

    case "setUserStatus": {
      const { userId, status } = command.payload;
      const targetUser = db.users.find(u => u.id === userId);
      const nextDb = {
        ...db,
        users: db.users.map(user =>
          user.id === userId
            ? { ...user, status, failedLoginCount: 0, lockedUntilISO: undefined }
            : user
        ),
      };
      revokeUserSessions(nextDb, userId);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "set_user_status",
        entityType: "user",
        entityId: userId,
        before: targetUser ? { status: targetUser.status } : null,
        after: { status, failedLoginCount: 0, lockedUntilISO: null },
      });

      return okResult(nextDb, null);
    }

    case "updateApprovalSettings": {
      const patch = command.payload ?? {};
      const current = getApprovalSettingsWithDefaults(db);
      const nextSettings = {
        leaveReviewerUserId:
          Object.prototype.hasOwnProperty.call(patch, "leaveReviewerUserId") ? patch.leaveReviewerUserId : current.leaveReviewerUserId,
        overtimeReviewerUserId:
          Object.prototype.hasOwnProperty.call(patch, "overtimeReviewerUserId")
            ? patch.overtimeReviewerUserId
            : current.overtimeReviewerUserId,
        attendanceReviewerUserId:
          Object.prototype.hasOwnProperty.call(patch, "attendanceReviewerUserId")
            ? patch.attendanceReviewerUserId
            : current.attendanceReviewerUserId,
      };

      assertEligibleReviewerIfConfigured(db, nextSettings.leaveReviewerUserId);
      assertEligibleReviewerIfConfigured(db, nextSettings.overtimeReviewerUserId);
      assertEligibleReviewerIfConfigured(db, nextSettings.attendanceReviewerUserId);

      const nextDb = {
        ...db,
        approvalSettings: nextSettings,
      };
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "update_approval_settings",
        entityType: "approvalSettings",
        before: current,
        after: nextSettings,
      });
      const reviewerChanges = [
        ["LEAVE_REVIEWER", "leaveReviewerUserId"],
        ["OVERTIME_REVIEWER", "overtimeReviewerUserId"],
        ["ATTENDANCE_EXCEPTION_REVIEWER", "attendanceReviewerUserId"],
      ];
      for (const [approvalType, settingKey] of reviewerChanges) {
        if (current[settingKey] === nextSettings[settingKey]) continue;
        addAuditLog(nextDb, {
          actorUserId: sessionContext.userId,
          actorRole: sessionContext.role,
          action: nextSettings[settingKey]
            ? (current[settingKey] ? "APPROVAL_REVIEWER_CHANGED" : "APPROVAL_REVIEWER_SET")
            : "APPROVAL_REVIEWER_CLEARED",
          entityType: "approvalSettings",
          entityId: approvalType,
          before: { reviewerUserId: current[settingKey] },
          after: { reviewerUserId: nextSettings[settingKey] },
        });
      }

      return okResult(nextDb, null);
    }

    case "updatePerformanceSettings": {
      const patch = command.payload ?? {};
      const validation = validatePerformanceSettingsPatch(patch);
      if (!validation.ok) return validation;
      const current = getPerformanceSettings(db);
      const performanceSettings = mergePerformanceSettings(current, patch);
      const nextDb = {
        ...db,
        performanceSettings,
      };
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "update_performance_settings",
        entityType: "performanceSettings",
        before: current,
        after: performanceSettings,
      });
      return okResult(nextDb, performanceSettings);
    }

    case "clock": {
      const { type, payload } = command.payload;
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      const rawLocation = payload?.location || command.payload?.location;
      const rawPhoto = payload?.photoDataUrl || command.payload?.photoDataUrl;
      const timeISO = command.payload?.timeISO || payload?.timeISO || nowISO();
      const dateISO = toDateISO(new Date(timeISO));

      // Official Shift Schedule Validation
      const schedule = getOfficialSchedule(db, userId, dateISO);
      if (!schedule.hasOfficialSchedule && !schedule.isRestDay) {
        return {
          ok: false,
          code: "NO_EFFECTIVE_OFFICIAL_SCHEDULE",
          message: "打卡失败：尚未安排正式班次，请联系管理员 (ยังไม่ได้กำหนดกะการทำงานทางการ กรุณาติดต่อผู้ดูแลระบบ)",
        };
      }

      // Punch State Machine & Duplicate Check
      const todaysEvents = (db.clockEvents || []).filter(
        e => e.userId === userId && toDateISO(e.timeISO) === dateISO
      );

      const existingDaily = (db.attendanceDaily || []).find(
        a => a.userId === userId && a.dateISO === dateISO
      );

      const clockInEvent = todaysEvents.find(e => e.type === "in");
      const clockOutEvent = todaysEvents.find(e => e.type === "out");
      const otStartEvent = todaysEvents.find(e => e.type === "ot_start");
      const otEndEvent = todaysEvents.find(e => e.type === "ot_end");

      const hasClockIn = Boolean(clockInEvent || existingDaily?.clockInISO);
      const hasClockOut = Boolean(clockOutEvent || existingDaily?.clockOutISO);

      if (type === "in") {
        if (hasClockIn) {
          return { ok: false, message: "打卡失败：今日已完成签到打卡，不可重复签到" };
        }
      } else if (type === "out") {
        if (!hasClockIn) {
          return { ok: false, message: "打卡失败：尚未进行签到打卡，无法签退" };
        }
        if (hasClockOut) {
          return { ok: false, message: "打卡失败：今日已完成签退打卡，不可重复签退" };
        }
      } else if (type === "ot_start") {
        if (!hasClockIn || !hasClockOut) {
          return { ok: false, message: "打卡失败：须完成工作日签到和签退后方可开始加班" };
        }
        if (otStartEvent) {
          return { ok: false, message: "打卡失败：今日已开始加班，不可重复操作" };
        }
      } else if (type === "ot_end") {
        if (!otStartEvent) {
          return { ok: false, message: "打卡失败：尚未开始加班打卡，无法结束加班" };
        }
        if (otEndEvent) {
          return { ok: false, message: "打卡失败：今日已结束加班，不可重复操作" };
        }
      }

      // Validate business state before peripheral location checks so callers receive
      // the actionable punch-sequence error first.
      const geoCheck = validateGeoLocation(db, rawLocation, userId);
      if (!geoCheck.ok) {
        return { ok: false, message: `打卡失败：${geoCheck.reason}`, geoCheck };
      }

      const nextDb = structuredClone(db);

      const clockEvent = {
        id: createId("clk"),
        userId,
        type,
        timeISO,
        location: rawLocation,
        photoDataUrl: rawPhoto,
        attendanceLocationId: geoCheck.matchedLocation?.id,
        locationNameSnapshot: geoCheck.matchedLocation?.name,
        locationLatitudeSnapshot: geoCheck.matchedLocation?.latitude,
        locationLongitudeSnapshot: geoCheck.matchedLocation?.longitude,
        locationRadiusMetersSnapshot: geoCheck.matchedLocation?.radiusMeters,
        employeeLatitude: rawLocation?.lat,
        employeeLongitude: rawLocation?.lng,
        distanceMeters: geoCheck.distanceMeters !== undefined ? Math.round(geoCheck.distanceMeters) : undefined,
        gpsAccuracyMeters: geoCheck.gpsAccuracyMeters !== undefined ? Math.round(geoCheck.gpsAccuracyMeters) : undefined,
        serverTimestamp: timeISO,
      };

      nextDb.clockEvents.push(clockEvent);

      const daily = ensureDayAttendance(nextDb, userId, dateISO);
      daily.scheduledStartHM = schedule.startTimeHM;
      daily.scheduledEndHM = schedule.endTimeHM;

      if (type === "in") {
        daily.clockInISO = timeISO;
      }
      if (type === "out") {
        daily.clockOutISO = timeISO;
      }
      if (type === "ot_end" && otStartEvent) {
        const actualOtMinutes = minutesBetween(otStartEvent.timeISO, timeISO);
        daily.otMinutes = actualOtMinutes;
      }

      if (type === "in" || type === "out") {
        const derived = deriveAttendanceStatusWithLeave(nextDb, userId, dateISO, daily.clockInISO, daily.clockOutISO, schedule.startTimeHM, schedule.endTimeHM, schedule.isRestDay);
        daily.status = derived.status;
        daily.abnormalReason = derived.abnormalReason;
        daily.lateMinutes = derived.lateMinutes;
        daily.earlyLeaveMinutes = derived.earlyLeaveMinutes;
        daily.regularMinutes = derived.regularMinutes;
      }

      addAuditLog(nextDb, {
        actorUserId: userId,
        action: `clock_${type}`,
        entityType: "clockEvent",
        entityId: clockEvent.id,
        after: {
          type,
          timeISO,
          location: payload?.location,
          attendanceLocationId: clockEvent.attendanceLocationId,
          locationNameSnapshot: clockEvent.locationNameSnapshot,
          distanceMeters: clockEvent.distanceMeters,
          gpsAccuracyMeters: clockEvent.gpsAccuracyMeters,
        },
      });

      return okResult(nextDb, {
        daily,
        clockEvent,
        matchedLocation: geoCheck.matchedLocation,
        distanceMeters: geoCheck.distanceMeters,
      });
    }

    case "submitLeave": {
      const configuredReviewer = getEligibleConfiguredReviewer(db, "leave");
      if (!configuredReviewer) return approverNotConfiguredResult("leave");
      const input = command.payload || {};
      const scopedUser = resolveScopedUserId(sessionContext, input.userId || input.employeeId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      if (!userId) {
        return { ok: false, message: "请假提交失败：缺少员工标识" };
      }

      const leaveType = input.leaveType || input.type || "annual";
      const startISO = input.startISO;
      const endISO = input.endISO;
      if (!startISO || !endISO) {
        return { ok: false, message: "请假提交失败：请选择开始时间和结束时间" };
      }

      const startTimeMs = new Date(startISO).getTime();
      const endTimeMs = new Date(endISO).getTime();
      if (Number.isNaN(startTimeMs) || Number.isNaN(endTimeMs) || startTimeMs >= endTimeMs) {
        return { ok: false, message: "请假提交失败：结束时间必须晚于开始时间" };
      }

      // Attachment security verification
      if (input.attachment) {
        if (typeof input.attachmentSize === "number" && input.attachmentSize > 5 * 1024 * 1024) {
          return { ok: false, message: "请假提交失败：附件大小不能超过 5MB" };
        }
        if (typeof input.attachment === "string" && input.attachment.length > 7 * 1024 * 1024) {
          return { ok: false, message: "请假提交失败：附件大小不能超过 5MB" };
        }
        if (input.attachmentName) {
          const lowerName = input.attachmentName.toLowerCase();
          const forbiddenExts = [".exe", ".bat", ".cmd", ".sh", ".js", ".mjs", ".ts", ".py", ".bin", ".msi", ".dll", ".php"];
          if (forbiddenExts.some(ext => lowerName.endsWith(ext))) {
            return { ok: false, message: "请假提交失败：不支持上传此类可执行或脚本附件文件" };
          }
        }
      }

      // Leave Overlap Protection: Check active leaves (pending, approved, or cancellation_requested)
      const activeLeaves = (db.leaveRequests || []).filter(
        r => (r.userId === userId || r.employeeId === userId) &&
             (r.status === "pending" || r.status === "approved" || r.status === "cancellation_requested")
      );
      for (const ex of activeLeaves) {
        const exStartMs = new Date(ex.startISO).getTime();
        const exEndMs = new Date(ex.endISO).getTime();
        if (Math.max(startTimeMs, exStartMs) < Math.min(endTimeMs, exEndMs)) {
          return {
            ok: false,
            message: "请假提交失败：该时间段与已有待审批或已通过的请假申请冲突",
            conflictId: ex.id,
          };
        }
      }

      // Duration calculation (exact minutes as authoritative source of truth)
      const schedule = getOfficialSchedule(db, userId, startISO.slice(0, 10));
      const offDays = schedule.weeklyOffDays || [0];
      const shiftStartMin = parseHMToMinutes(schedule.startTimeHM || "08:00");
      const shiftEndMin = parseHMToMinutes(schedule.endTimeHM || "17:00");
      const breakStartMin = parseHMToMinutes(schedule.breakStartHM || "12:00");
      const breakEndMin = parseHMToMinutes(schedule.breakEndHM || "13:00");
      const breakDuration = Math.max(0, breakEndMin - breakStartMin);
      const standardDailyWorkingMinutes = Math.max(60, (shiftEndMin - shiftStartMin) - breakDuration);

      let durationMinutes = typeof input.durationMinutes === "number" && input.durationMinutes > 0
        ? input.durationMinutes
        : 0;
      let durationDays = typeof input.durationDays === "number" && input.durationDays > 0
        ? input.durationDays
        : 0;
      let hours = typeof input.hours === "number" && input.hours > 0 ? input.hours : 0;

      if (input.durationMode === "HALF_DAY") {
        durationDays = 0.5;
        if (durationMinutes <= 0) {
          if (input.halfDayPeriod === "AM") {
            durationMinutes = Math.max(60, breakStartMin - shiftStartMin);
          } else if (input.halfDayPeriod === "PM") {
            durationMinutes = Math.max(60, shiftEndMin - breakEndMin);
          } else {
            durationMinutes = Math.round(standardDailyWorkingMinutes / 2);
          }
        }
        hours = Math.round((durationMinutes / 60) * 100) / 100;
      } else if (input.durationMode === "HOURLY" || leaveType === "temporary") {
        if (durationMinutes <= 0) {
          const sMin = minutesFromDayStart(startISO, BUSINESS_TIMEZONE);
          const eMin = minutesFromDayStart(endISO, BUSINESS_TIMEZONE);
          const leaveStartClamped = Math.max(shiftStartMin, Math.min(shiftEndMin, sMin));
          const leaveEndClamped = Math.max(shiftStartMin, Math.min(shiftEndMin, eMin));
          const totalClampedSpan = Math.max(0, leaveEndClamped - leaveStartClamped);
          const breakOverlap = Math.max(0, Math.min(leaveEndClamped, breakEndMin) - Math.max(leaveStartClamped, breakStartMin));
          const netWorking = Math.max(0, totalClampedSpan - breakOverlap);
          durationMinutes = netWorking > 0 ? netWorking : Math.max(1, Math.round((endTimeMs - startTimeMs) / 60000));
        }
        hours = Math.round((durationMinutes / 60) * 100) / 100;
        durationDays = Math.round((durationMinutes / standardDailyWorkingMinutes) * 100) / 100;
      } else {
        // DAY mode or default
        if (durationMinutes <= 0 || durationDays <= 0) {
          const sDay = new Date(startISO.slice(0, 10));
          const eDay = new Date(endISO.slice(0, 10));
          let count = 0;
          const cur = new Date(sDay);
          while (cur <= eDay) {
            if (!offDays.includes(cur.getDay())) count++;
            cur.setDate(cur.getDate() + 1);
          }
          durationDays = Math.max(0, count);
          durationMinutes = durationDays * standardDailyWorkingMinutes;
          hours = durationDays * (standardDailyWorkingMinutes / 60);
        } else {
          if (hours <= 0) hours = Math.round((durationMinutes / 60) * 100) / 100;
        }
      }

      const paidStatus = input.paidStatus || (leaveType === "unpaid" ? "unpaid" : "paid");
      const paidMinutes = paidStatus === "paid" ? durationMinutes : 0;
      const unpaidMinutes = paidStatus === "unpaid" ? durationMinutes : 0;

      const created = {
        id: createId("lv"),
        userId,
        employeeId: userId,
        leaveType,
        durationMode: input.durationMode || (leaveType === "temporary" ? "HOURLY" : "DAY"),
        halfDayPeriod: input.halfDayPeriod || null,
        startDate: input.startDate || startISO.slice(0, 10),
        endDate: input.endDate || endISO.slice(0, 10),
        startISO,
        endISO,
        startTime: input.startTime || null,
        endTime: input.endTime || null,
        durationMinutes,
        durationDays,
        hours,
        paidStatus,
        paidMinutes,
        unpaidMinutes,
        reason: (input.reason || "").trim() || "—",
        attachment: input.attachment || null,
        attachmentName: input.attachmentName || null,
        attachmentSize: input.attachmentSize || null,
        attachmentType: input.attachmentType || null,
        status: "pending",
        reviewerId: configuredReviewer.id,
        submittedAt: nowISO(),
        createdAtISO: nowISO(),
        createdAt: nowISO(),
        updatedAt: nowISO(),
      };

      const nextDb = {
        ...db,
        leaveRequests: [created, ...(db.leaveRequests || [])],
      };

      const auditAction = leaveType === "temporary" ? "TEMPORARY_LEAVE_SUBMITTED" : "LEAVE_SUBMITTED";
      addAuditLog(nextDb, {
        actorUserId: userId,
        actorRole: sessionContext.role,
        action: auditAction,
        entityType: "leaveRequest",
        entityId: created.id,
        after: {
          userId,
          leaveType,
          startISO,
          endISO,
          durationMinutes,
          durationDays,
          hours,
          paidStatus,
          paidMinutes,
          unpaidMinutes,
          reason: created.reason,
        },
      });

      addAuditLog(nextDb, {
        actorUserId: userId,
        actorRole: sessionContext.role,
        action: "submit_leave",
        entityType: "leaveRequest",
        entityId: created.id,
        after: created,
      });

      return okResult(nextDb, created);
    }

    case "reviewLeave": {
      const { id, reviewerId, status, note } = command.payload || {};
      const nextDb = structuredClone(db);
      const request = (nextDb.leaveRequests || []).find(item => item.id === id);
      if (!request) {
        return { ok: false, message: "未找到指定的请假申请记录" };
      }

      const callerUserId = sessionContext.userId;
      const configuredReviewer = getEligibleConfiguredReviewer(db, "leave");
      if (!configuredReviewer) return approverNotConfiguredResult("leave");

      // 1. Strict Segregation of Duties: Employee Self-Approval BLOCKED
      if (callerUserId === request.userId || callerUserId === request.employeeId) {
        return denyWithAudit(db, sessionContext, command, "审批失败：不能审批自己的请假申请", "SELF_APPROVAL_BLOCKED");
      }
      if (callerUserId !== configuredReviewer.id) {
        return denyWithAudit(db, sessionContext, command, "无权限审批：该申请未分配给当前账号", "REVIEWER_NOT_ASSIGNED");
      }

      const reviewedAt = nowISO();
      request.status = status;
      request.reviewerId = callerUserId;
      request.reviewedBy = callerUserId;
      request.reviewNote = note || "";
      request.reviewedAtISO = reviewedAt;
      request.reviewedAt = reviewedAt;
      request.updatedAt = reviewedAt;

      if (status === "approved") {
        if (!nextDb.leaveTransactions) nextDb.leaveTransactions = [];
        const txnId = createId("ltxn");
        nextDb.leaveTransactions.push({
          id: txnId,
          userId: request.userId,
          leaveType: request.leaveType,
          transactionType: "USAGE",
          amountMinutes: request.durationMinutes,
          amountDays: request.durationDays,
          leaveRequestId: request.id,
          note: `Approved leave: ${request.leaveType} (${request.durationMinutes} mins)`,
          createdAtISO: reviewedAt,
          createdBy: callerUserId,
        });
        request.ledgerTransactionId = txnId;

        reconcileAttendanceForDateRange(
          nextDb,
          request.userId,
          request.startDate || request.startISO.slice(0, 10),
          request.endDate || request.endISO.slice(0, 10)
        );
      }

      appendApprovalLog(nextDb, {
        requestType: "leave",
        requestId: request.id,
        submitterUserId: request.userId,
        reviewerUserId: callerUserId,
        decision: status,
        note: note ?? "",
      });

      appendNotification(nextDb, {
        userId: request.userId,
        type: "leave_reviewed",
        title: status === "approved" ? "请假申请已通过" : "请假申请被驳回",
        body: note || (status === "approved" ? `已批准请假时长: ${request.durationMinutes}分钟` : "请查看审批详情"),
        relatedType: "leave",
        relatedId: request.id,
      });

      addAuditLog(nextDb, {
        actorUserId: callerUserId,
        actorRole: sessionContext.role,
        action: status === "approved" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
        entityType: "leaveRequest",
        entityId: id,
        before: { status: "pending" },
        after: {
          status,
          reviewerId: callerUserId,
          reviewNote: note,
          reviewedAt,
        },
      });

      addAuditLog(nextDb, {
        actorUserId: callerUserId,
        actorRole: sessionContext.role,
        action: `review_leave_${status}`,
        entityType: "leaveRequest",
        entityId: id,
        before: { status: "pending" },
        after: {
          status,
          reviewerId: callerUserId,
          reviewNote: note,
          reviewedAt,
        },
      });

      return okResult(nextDb, null);
    }

    case "requestLeaveCancellation": {
      const { id, reason } = command.payload || {};
      const nextDb = structuredClone(db);
      const request = (nextDb.leaveRequests || []).find(item => item.id === id);
      if (!request) {
        return { ok: false, message: "未找到指定的请假申请记录" };
      }
      if (isSelfServiceRole(sessionContext.role) && request.userId !== sessionContext.userId && request.employeeId !== sessionContext.userId) {
        return { ok: false, message: "Forbidden: Cannot cancel another employee's leave", code: "EMPLOYEE_IDOR_BLOCKED" };
      }
      if (request.status !== "approved") {
        return { ok: false, message: "仅已批准的请假申请可提交撤销申请" };
      }

      const callerUserId = sessionContext.userId;
      const requestedAt = nowISO();
      request.status = "cancellation_requested";
      request.cancellationReason = (reason || "").trim() || "员工申请撤销";
      request.cancellationRequestedAt = requestedAt;
      request.updatedAt = requestedAt;

      addAuditLog(nextDb, {
        actorUserId: callerUserId,
        actorRole: sessionContext.role,
        action: "LEAVE_CANCELLATION_REQUESTED",
        entityType: "leaveRequest",
        entityId: id,
        after: {
          status: "cancellation_requested",
          cancellationReason: request.cancellationReason,
          cancellationRequestedAt: requestedAt,
        },
      });

      return okResult(nextDb, null);
    }

    case "reviewLeaveCancellation": {
      const { id, action, note } = command.payload || {}; // action: "approved" | "rejected"
      const nextDb = structuredClone(db);
      const request = (nextDb.leaveRequests || []).find(item => item.id === id);
      if (!request) {
        return { ok: false, message: "未找到指定的请假申请记录" };
      }
      if (request.status !== "cancellation_requested") {
        return { ok: false, message: "当前记录并非待审核的撤销申请" };
      }

      const callerUserId = sessionContext.userId;
      if (callerUserId === request.userId || callerUserId === request.employeeId) {
        return { ok: false, message: "审批失败：管理员或主管不能审批自己的撤销申请" };
      }

      const processedAt = nowISO();

      if (action === "approved") {
        request.status = "cancelled";
        request.cancelledAt = processedAt;
        request.cancellationApprovedBy = callerUserId;
        request.cancellationApprovedAt = processedAt;
        request.reversalReason = request.cancellationReason || note || "Approved leave cancellation";
        request.updatedAt = processedAt;

        // Add REVERSAL transaction into leave ledger (preserve original USAGE transaction)
        if (!nextDb.leaveTransactions) nextDb.leaveTransactions = [];
        nextDb.leaveTransactions.push({
          id: createId("ltxn"),
          userId: request.userId,
          leaveType: request.leaveType,
          transactionType: "REVERSAL",
          amountMinutes: -request.durationMinutes,
          amountDays: -request.durationDays,
          leaveRequestId: request.id,
          originalLeaveRequestId: request.id,
          reversalReason: request.reversalReason,
          approvedBy: callerUserId,
          approvedAt: processedAt,
          note: `Reversal of approved leave: ${request.reversalReason}`,
          createdAtISO: processedAt,
          createdBy: callerUserId,
        });

        reconcileAttendanceForDateRange(
          nextDb,
          request.userId,
          request.startDate || request.startISO.slice(0, 10),
          request.endDate || request.endISO.slice(0, 10)
        );

        addAuditLog(nextDb, {
          actorUserId: callerUserId,
          actorRole: sessionContext.role,
          action: "LEAVE_REVERSED",
          entityType: "leaveRequest",
          entityId: id,
          before: { status: "cancellation_requested" },
          after: {
            status: "cancelled",
            originalLeaveRequestId: request.id,
            reversalReason: request.reversalReason,
            approvedBy: callerUserId,
            approvedAt: processedAt,
          },
        });
      } else {
        request.status = "approved";
        request.cancellationRejectedAt = processedAt;
        request.cancellationRejectNote = note || "Cancellation request rejected";
        request.updatedAt = processedAt;

        addAuditLog(nextDb, {
          actorUserId: callerUserId,
          actorRole: sessionContext.role,
          action: "LEAVE_CANCELLATION_REJECTED",
          entityType: "leaveRequest",
          entityId: id,
          after: {
            status: "approved",
            cancellationRejectNote: request.cancellationRejectNote,
          },
        });
      }

      return okResult(nextDb, null);
    }

    case "cancelLeave": {
      const { id, reason } = command.payload || {};
      const nextDb = structuredClone(db);
      const request = (nextDb.leaveRequests || []).find(item => item.id === id);
      if (!request) {
        return { ok: false, message: "未找到指定的请假申请记录" };
      }
      if (isSelfServiceRole(sessionContext.role) && request.userId !== sessionContext.userId && request.employeeId !== sessionContext.userId) {
        return { ok: false, message: "Forbidden: Cannot cancel another employee's leave", code: "EMPLOYEE_IDOR_BLOCKED" };
      }

      const callerUserId = sessionContext.userId;
      const callerRole = sessionContext.role;

      // Strict rule: Employee cannot directly cancel an approved leave
      if (callerRole === "employee" && request.status !== "pending") {
        return { ok: false, message: "员工不可直接撤销已批准的请假，请提交撤销申请或联系管理员" };
      }

      const prevStatus = request.status;
      const cancelledAt = nowISO();
      request.status = "cancelled";
      request.updatedAt = cancelledAt;
      if (reason) request.reversalReason = reason;

      if (prevStatus === "approved") {
        if (!nextDb.leaveTransactions) nextDb.leaveTransactions = [];
        nextDb.leaveTransactions.push({
          id: createId("ltxn"),
          userId: request.userId,
          leaveType: request.leaveType,
          transactionType: "REVERSAL",
          amountMinutes: -request.durationMinutes,
          amountDays: -request.durationDays,
          leaveRequestId: request.id,
          originalLeaveRequestId: request.id,
          reversalReason: reason || "Admin direct cancellation",
          approvedBy: callerUserId || "admin",
          approvedAt: cancelledAt,
          note: `Admin cancelled approved leave: ${reason || "Admin revocation"}`,
          createdAtISO: cancelledAt,
          createdBy: callerUserId || "admin",
        });

        reconcileAttendanceForDateRange(
          nextDb,
          request.userId,
          request.startDate || request.startISO.slice(0, 10),
          request.endDate || request.endISO.slice(0, 10)
        );
      }

      addAuditLog(nextDb, {
        actorUserId: callerUserId || request.userId,
        actorRole: callerRole,
        action: prevStatus === "approved" ? "LEAVE_REVERSED" : "LEAVE_CANCELLED",
        entityType: "leaveRequest",
        entityId: id,
        before: { status: prevStatus },
        after: {
          status: "cancelled",
          originalLeaveRequestId: prevStatus === "approved" ? id : undefined,
          reversalReason: reason || "",
          approvedBy: callerUserId || "admin",
          approvedAt: cancelledAt,
        },
      });

      return okResult(nextDb, null);
    }

    case "submitOvertime": {
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId || command.payload?.employeeId);
      if (!scopedUser.ok) return scopedUser;
      command = { ...command, payload: { ...command.payload, userId: scopedUser.userId } };
      const configuredReviewer = getEligibleConfiguredReviewer(db, "overtime");
      if (!configuredReviewer) return approverNotConfiguredResult("overtime");
      const input = command.payload || {};
      const userId = input.userId || sessionContext.userId;
      if (!userId) {
        return { ok: false, message: "加班提交失败：缺少员工标识" };
      }

      const startISO = input.startISO;
      const endISO = input.endISO;
      if (!startISO || !endISO) {
        return { ok: false, message: "加班提交失败：请填写加班开始和结束时间" };
      }

      const startTimeMs = new Date(startISO).getTime();
      const endTimeMs = new Date(endISO).getTime();
      if (Number.isNaN(startTimeMs) || Number.isNaN(endTimeMs) || startTimeMs >= endTimeMs) {
        return { ok: false, message: "加班提交失败：结束时间必须晚于开始时间" };
      }

      const actualMinutes = Math.max(1, Math.round((endTimeMs - startTimeMs) / 60000));
      const hours = Math.round((actualMinutes / 60) * 100) / 100;
      const hourlyRateCents = input.hourlyRateCents || 5000;
      const overtimePayCents = Math.round((actualMinutes / 60) * hourlyRateCents);

      const created = {
        id: createId("ot"),
        userId,
        startISO,
        endISO,
        reason: (input.reason || "").trim() || "加班工作",
        hours,
        actualMinutes,
        originalMinutes: actualMinutes,
        approvedMinutes: 0,
        hourlyRateCents,
        overtimePayCents,
        status: "pending",
        reviewerId: configuredReviewer.id,
        createdAtISO: nowISO(),
      };

      const nextDb = {
        ...db,
        overtimeRequests: [created, ...(db.overtimeRequests || [])],
      };

      addAuditLog(nextDb, {
        actorUserId: userId,
        actorRole: sessionContext.role,
        action: "submit_overtime",
        entityType: "overtimeRequest",
        entityId: created.id,
        after: created,
      });

      return okResult(nextDb, created);
    }

    case "reviewOvertime": {
      const { id, reviewerId, status, note, approvedMinutes, override } = command.payload;
      const nextDb = structuredClone(db);
      const request = nextDb.overtimeRequests.find(item => item.id === id);
      if (!request) {
        return { ok: false, message: "未找到指定的加班申请记录" };
      }
      const configuredReviewer = getEligibleConfiguredReviewer(db, "overtime");
      if (!configuredReviewer) return approverNotConfiguredResult("overtime");
      if (sessionContext.userId === request.userId) {
        return denyWithAudit(db, sessionContext, command, "审批失败：不能审批自己的加班申请", "SELF_APPROVAL_BLOCKED");
      }
      if (sessionContext.userId !== configuredReviewer.id) {
        return denyWithAudit(db, sessionContext, command, "无权限审批：该申请未分配给当前账号", "REVIEWER_NOT_ASSIGNED");
      }

      const origActualMinutes = request.actualMinutes ?? Math.round(request.hours * 60);
      let finalApprovedMinutes = typeof approvedMinutes === "number" ? approvedMinutes : origActualMinutes;
      if (status === "rejected") {
        finalApprovedMinutes = 0;
      }

      const hourlyRateCents = 5000;
      let overtimePayCents = Math.round((finalApprovedMinutes / 60) * hourlyRateCents);
      if (status === "rejected") {
        overtimePayCents = 0;
      } else if (override?.overtimePayCents !== undefined) {
        overtimePayCents = override.overtimePayCents;
      }

      const isAdjusted = status === "approved" && typeof approvedMinutes === "number" && approvedMinutes !== origActualMinutes;

      appendApprovalLog(nextDb, {
        requestType: "overtime",
        requestId: request.id,
        submitterUserId: request.userId,
        reviewerUserId: sessionContext.userId,
        decision: status,
        note: note ?? "",
      });

      appendNotification(nextDb, {
        userId: request.userId,
        type: "overtime_reviewed",
        title: status === "approved" ? (isAdjusted ? "加班已调整并批准" : "加班已通过") : "加班被驳回",
        body: note || (status === "approved" ? `批准加班时长: ${finalApprovedMinutes}分钟` : "请查看审批详情"),
        relatedType: "overtime",
        relatedId: request.id,
      });

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: isAdjusted ? "adjust_overtime" : `review_overtime_${status}`,
        entityType: "overtimeRequest",
        entityId: id,
        before: {
          status: request.status,
          actualMinutes: origActualMinutes,
          overtimePayCents: request.overtimePayCents,
        },
        after: {
          status,
          approvedMinutes: finalApprovedMinutes,
          originalMinutes: origActualMinutes,
          overtimePayCents,
          reviewerId: sessionContext.userId,
          reviewNote: note,
          adjustedBy: isAdjusted ? sessionContext.userId : undefined,
          adjustedAt: isAdjusted ? nowISO() : undefined,
          adjustmentReason: override?.adjustmentReason || (isAdjusted ? (note || "时长调整") : undefined),
        },
        reason: note,
      });

      return okResult(
        {
          ...nextDb,
          overtimeRequests: nextDb.overtimeRequests.map(item => {
            if (item.id !== id) return item;
            return {
              ...item,
              status,
              actualMinutes: origActualMinutes,
              originalMinutes: origActualMinutes,
              approvedMinutes: status === "approved" ? finalApprovedMinutes : 0,
              hours: Math.round((finalApprovedMinutes / 60) * 100) / 100,
              hourlyRateCents,
              overtimePayCents,
              reviewerId: sessionContext.userId,
              reviewNote: note,
              reviewedAtISO: nowISO(),
              adjustedBy: isAdjusted ? sessionContext.userId : item.adjustedBy,
              adjustedAt: isAdjusted ? nowISO() : item.adjustedAt,
              adjustmentReason: override?.adjustmentReason || (isAdjusted ? (note || "时长调整") : item.adjustmentReason),
            };
          }),
        },
        null,
      );
    }

    case "correctAttendance": {
      const { attendanceId, clockInISO, clockOutISO, status, reason, actorUserId } = command.payload;
      if (!reason || !reason.trim()) {
        return { ok: false, message: "更正考勤必须填写修改原因" };
      }
      const nextDb = structuredClone(db);
      const attendance = nextDb.attendanceDaily.find(item => item.id === attendanceId);
      if (!attendance) {
        return { ok: false, message: "未找到指定的考勤记录" };
      }

      const beforeVal = {
        clockInISO: attendance.clockInISO,
        clockOutISO: attendance.clockOutISO,
        status: attendance.status,
        abnormalReason: attendance.abnormalReason,
      };

      const schedule = getOfficialSchedule(nextDb, attendance.userId, attendance.dateISO);
      const nextIn = clockInISO !== undefined ? clockInISO : attendance.clockInISO;
      const nextOut = clockOutISO !== undefined ? clockOutISO : attendance.clockOutISO;
      const derived = deriveAttendanceStatusWithLeave(nextDb, attendance.userId, attendance.dateISO, nextIn, nextOut, schedule.startTimeHM, schedule.endTimeHM, schedule.isRestDay);

      attendance.clockInISO = nextIn;
      attendance.clockOutISO = nextOut;
      attendance.status = status || derived.status;
      attendance.abnormalReason = status === "normal" ? undefined : derived.abnormalReason;
      attendance.lateMinutes = derived.lateMinutes;
      attendance.earlyLeaveMinutes = derived.earlyLeaveMinutes;
      attendance.regularMinutes = derived.regularMinutes;

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "manual_correct_attendance",
        entityType: "attendanceDaily",
        entityId: attendanceId,
        before: beforeVal,
        after: {
          clockInISO: attendance.clockInISO,
          clockOutISO: attendance.clockOutISO,
          status: attendance.status,
          abnormalReason: attendance.abnormalReason,
          lateMinutes: attendance.lateMinutes,
          earlyLeaveMinutes: attendance.earlyLeaveMinutes,
        },
        reason,
      });

      return okResult(nextDb, attendance);
    }

    case "confirmAttendance": {
      const { attendanceId, patch } = command.payload;
      const nextDb = structuredClone(db);
      const configuredReviewer = getEligibleConfiguredReviewer(nextDb, "attendance");
      if (!configuredReviewer) return approverNotConfiguredResult("attendance");
      const attendance = nextDb.attendanceDaily.find(item => item.id === attendanceId);
      if (attendance?.userId === sessionContext.userId) {
        return denyWithAudit(db, sessionContext, command, "审批失败：不能确认自己的考勤异常", "SELF_APPROVAL_BLOCKED");
      }
      if (sessionContext.userId !== configuredReviewer.id) {
        return denyWithAudit(db, sessionContext, command, "无权限审批：该考勤异常未分配给当前账号", "REVIEWER_NOT_ASSIGNED");
      }
      const reviewerUserId = configuredReviewer.id;
      if (attendance) {
        appendApprovalLog(nextDb, {
          requestType: "attendance",
          requestId: attendance.id,
          submitterUserId: attendance.userId,
          reviewerUserId,
          decision: "confirmed",
          note: patch.abnormalReason ?? "",
        });
        appendNotification(nextDb, {
          userId: attendance.userId,
          type: "attendance_confirmed",
          title: "考勤已确认",
          body: patch.abnormalReason || "请查看最新考勤结果",
          relatedType: "attendance",
          relatedId: attendance.id,
        });
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "confirm_attendance",
        entityType: "attendanceDaily",
        entityId: attendanceId,
        before: attendance ? { status: attendance.status, confirmed: attendance.confirmed } : null,
        after: { ...patch, confirmed: true },
      });

      return okResult(
        {
          ...nextDb,
          attendanceDaily: nextDb.attendanceDaily.map(attendance => {
            if (attendance.id !== attendanceId) {
              return attendance;
            }

            const next = { ...attendance, ...patch, confirmed: true };
            const derived = deriveAttendanceStatus(next.clockInISO, next.clockOutISO);
            next.status = patch.status ?? derived.status;
            next.abnormalReason = patch.abnormalReason ?? derived.abnormalReason;
            return next;
          }),
        },
        null,
      );
    }

    case "upsertDeductionRule": {
      const rule = command.payload;
      const exists = db.deductionRules.some(item => item.id === rule.id);
      const nextDb = {
        ...db,
        deductionRules: exists ? db.deductionRules.map(item => (item.id === rule.id ? rule : item)) : [rule, ...db.deductionRules],
      };
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: exists ? "update_deduction_rule" : "create_deduction_rule",
        entityType: "deductionRule",
        entityId: rule.id,
        after: rule,
      });
      return okResult(nextDb, rule);
    }

    case "deleteDeductionRule": {
      const { id } = command.payload;
      const nextDb = {
        ...db,
        deductionRules: db.deductionRules.filter(item => item.id !== id),
      };
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "delete_deduction_rule",
        entityType: "deductionRule",
        entityId: id,
      });
      return okResult(nextDb, null);
    }

    case "upsertShiftSchedule": {
      const { id, userId, shiftName, startTimeHM, endTimeHM, breakStartHM, breakEndHM, weeklyOffDays, effectiveFrom, effectiveTo } = command.payload;
      if (!userId || !startTimeHM || !endTimeHM || !effectiveFrom) {
        return { ok: false, message: "参数不完整：必须包含员工ID、班次起止时间与生效日期" };
      }
      const nextDb = structuredClone(db);
      if (!nextDb.shiftSchedules) nextDb.shiftSchedules = [];

      const scheduleId = id || createId("shift");
      const existingIdx = nextDb.shiftSchedules.findIndex(s => s.id === scheduleId);
      const nowTime = nowISO();

      const shiftItem = {
        id: scheduleId,
        userId,
        shiftName: shiftName || `班次 (${startTimeHM} - ${endTimeHM})`,
        startTimeHM,
        endTimeHM,
        breakStartHM: breakStartHM || "12:00",
        breakEndHM: breakEndHM || "13:00",
        weeklyOffDays: Array.isArray(weeklyOffDays) ? weeklyOffDays : [0],
        effectiveFrom,
        effectiveTo: effectiveTo || undefined,
        createdAtISO: existingIdx >= 0 ? nextDb.shiftSchedules[existingIdx].createdAtISO : nowTime,
        createdBy: sessionContext.userId,
      };

      if (existingIdx >= 0) {
        nextDb.shiftSchedules[existingIdx] = shiftItem;
      } else {
        nextDb.shiftSchedules.push(shiftItem);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: existingIdx >= 0 ? "update_shift_schedule" : "create_shift_schedule",
        entityType: "shiftSchedule",
        entityId: scheduleId,
        after: shiftItem,
      });

      return okResult(nextDb, shiftItem);
    }

    case "deleteShiftSchedule": {
      const { id } = command.payload;
      const nextDb = structuredClone(db);
      if (!nextDb.shiftSchedules) nextDb.shiftSchedules = [];
      const idx = nextDb.shiftSchedules.findIndex(s => s.id === id);
      if (idx < 0) {
        return { ok: false, message: "未找到指定的班次排班记录" };
      }
      const removed = nextDb.shiftSchedules.splice(idx, 1)[0];
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "delete_shift_schedule",
        entityType: "shiftSchedule",
        entityId: id,
        before: removed,
      });
      return okResult(nextDb, removed);
    }

    case "updateCompanyShiftConfig": {
      const { enabled, defaultShift } = command.payload;
      const nextDb = structuredClone(db);
      const before = nextDb.companyShiftConfig;
      nextDb.companyShiftConfig = {
        enabled: enabled !== false,
        defaultShift: defaultShift || {
          id: "shift_standard_default",
          shiftName: "标准班 / กะมาตรฐาน",
          startTimeHM: "08:00",
          endTimeHM: "17:00",
          breakStartHM: "12:00",
          breakEndHM: "13:00",
          lateGraceMinutes: 0,
          isActive: true,
        },
      };
      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "update_company_shift_config",
        entityType: "companyShiftConfig",
        before,
        after: nextDb.companyShiftConfig,
      });
      return okResult(nextDb, nextDb.companyShiftConfig);
    }

    case "updatePayrollItem": {
      const { id, patch } = command.payload;
      const targetItem = db.payrollItems.find(item => item.id === id);
      if (targetItem?.isLocked) {
        return { ok: false, message: "该工资条已被锁定，禁止修改" };
      }

      const nextDb = structuredClone(db);
      nextDb.payrollItems = nextDb.payrollItems.map(item => {
        if (item.id !== id) return item;

        const baseSalaryCents = typeof patch.baseSalaryCents === "number" ? patch.baseSalaryCents : item.baseSalaryCents;
        const overtimePayCents = typeof patch.overtimePayCents === "number" ? patch.overtimePayCents : item.overtimePayCents;
        const hasDeductions = typeof patch.deductionsCents === "number";
        const hasNet = typeof patch.netPayCents === "number";

        let deductionsCents = item.deductionsCents;
        let netPayCents = item.netPayCents;

        if (!hasDeductions && hasNet) {
          netPayCents = patch.netPayCents;
          deductionsCents = baseSalaryCents + overtimePayCents - netPayCents;
        } else if (hasDeductions && !hasNet) {
          deductionsCents = patch.deductionsCents;
          netPayCents = baseSalaryCents + overtimePayCents - deductionsCents;
        } else if (hasDeductions && hasNet) {
          deductionsCents = patch.deductionsCents;
          netPayCents = patch.netPayCents;
        } else {
          netPayCents = baseSalaryCents + overtimePayCents - deductionsCents;
        }

        return {
          ...item,
          baseSalaryCents,
          overtimePayCents,
          deductionsCents,
          netPayCents,
          paymentDate: patch.paymentDate !== undefined ? (patch.paymentDate || null) : item.paymentDate,
          isLocked: typeof patch.isLocked === "boolean" ? patch.isLocked : item.isLocked,
          lockReason: patch.lockReason !== undefined ? patch.lockReason : item.lockReason,
        };
      });

      if (patch.paymentDate !== undefined && patch.paymentDate !== (targetItem?.paymentDate || null)) {
        addAuditLog(nextDb, {
          actorUserId: sessionContext.userId,
          actorRole: sessionContext.role,
          action: targetItem?.paymentDate ? "payment_date_changed" : "payment_date_set",
          entityType: "payrollItem",
          entityId: id,
          employeeId: targetItem?.userId,
          before: { paymentDate: targetItem?.paymentDate || null },
          after: { paymentDate: patch.paymentDate || null, employeeId: targetItem?.userId, payrollItemId: id },
        });
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "update_payroll_item",
        entityType: "payrollItem",
        entityId: id,
        before: targetItem ? { baseSalaryCents: targetItem.baseSalaryCents, overtimePayCents: targetItem.overtimePayCents, deductionsCents: targetItem.deductionsCents, netPayCents: targetItem.netPayCents, paymentDate: targetItem.paymentDate || null } : null,
        after: patch,
      });

      return okResult(nextDb, null);
    }

    case "generatePayroll":
    case "recalculatePayroll": {
      const { monthISO } = command.payload;
      const nextDb = structuredClone(db);
      nextDb.payrollRuns = nextDb.payrollRuns || [];
      nextDb.payrollItems = nextDb.payrollItems || [];
      nextDb.payrollLineItems = nextDb.payrollLineItems || [];
      nextDb.leaveTransactions = nextDb.leaveTransactions || [];

      const employees = nextDb.users.filter(user => user.role === "employee" && user.status === "active");
      const lateRule = nextDb.deductionRules.find(rule => rule.type === "late" && rule.enabled);
      const customRules = nextDb.deductionRules.filter(rule => rule.type === "custom" && rule.enabled);

      const newGeneratedItems = [];
      const newGeneratedLineItems = [];

      for (const user of employees) {
        const existingItem = nextDb.payrollItems.find(p => p.userId === user.id && p.monthISO === monthISO);
        if (existingItem?.isLocked) {
          // Keep locked item and its line items untouched
          newGeneratedItems.push(existingItem);
          const existingLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === existingItem.id);
          newGeneratedLineItems.push(...existingLines);
          continue;
        }

        const payId = existingItem?.id || createId("pay");

        // 1. Approved Overtime calculation (Source of Truth: approved requests only)
        const approvedOtRequests = nextDb.overtimeRequests.filter(
          request => request.userId === user.id && request.status === "approved" && monthISOFromDateTimeISO(request.startISO) === monthISO
        );
        const totalApprovedOtMinutes = approvedOtRequests.reduce(
          (sum, request) => sum + (request.approvedMinutes ?? (request.hours ? Math.round(request.hours * 60) : 0)),
          0
        );
        const overtimePayCents = calculateOvertimePayCents(totalApprovedOtMinutes, 5000);

        // 2. Attendance & Leave data
        const attendanceForMonth = nextDb.attendanceDaily.filter(
          attendance => attendance.userId === user.id && monthMatchesDate(monthISO, attendance.dateISO)
        );
        const approvedFullDayLeaves = nextDb.leaveRequests.filter(
          request => request.userId === user.id && request.status === "approved" && !request.isTemporaryLeave && monthISOFromDateTimeISO(request.startISO) === monthISO
        );
        const approvedLeaveDays = approvedFullDayLeaves.reduce((sum, request) => sum + (request.hours || 8) / 8, 0);

        const missingDays = attendanceForMonth.filter(attendance => attendance.status === "missing").length;
        const dailySalaryCents = Math.round(user.baseSalaryCents / 26);
        const minuteSalaryRateCents = calculateMinuteSalaryRateCents(user.baseSalaryCents, 26, 8);

        const leaveBalance = ensureLeaveBalanceForMonth(nextDb, user, monthISO, approvedLeaveDays);
        upsertLeaveBalance(nextDb, leaveBalance);

        const unpaidLeaveDays = leaveBalance.usedUnpaidDays || 0;
        const unpaidLeaveDeductionCents = unpaidLeaveDays * dailySalaryCents;
        const missingDeductionCents = missingDays * dailySalaryCents;

        // 3. Late & Early Leave deductions based on policy
        const totalLateMinutes = attendanceForMonth.reduce((sum, a) => sum + (a.lateMinutes || 0), 0);
        const totalEarlyLeaveMinutes = attendanceForMonth.reduce((sum, a) => sum + (a.earlyLeaveMinutes || 0), 0);

        let lateDeductionCents = 0;
        let earlyLeaveDeductionCents = 0;

        const attendancePolicy = nextDb.payrollAttendancePolicy;
        if (attendancePolicy) {
          if (attendancePolicy.lateDeductionMode === "PER_MINUTE") {
            const rate = attendancePolicy.lateRatePerMinuteCents ?? minuteSalaryRateCents;
            lateDeductionCents = Math.round(totalLateMinutes * rate);
          } else if (attendancePolicy.lateDeductionMode === "FIXED_PER_OCCURRENCE") {
            const occurrences = attendanceForMonth.filter(a => (a.lateMinutes || 0) > 0).length;
            lateDeductionCents = occurrences * (lateRule?.amountCents ?? 5000);
          } else if (attendancePolicy.lateDeductionMode !== "NO_DEDUCTION") {
            lateDeductionCents = attendanceForMonth.filter(a => a.status === "late").length * (lateRule?.amountCents ?? 0);
          }

          if (attendancePolicy.earlyLeaveDeductionMode === "PER_MINUTE") {
            const rate = attendancePolicy.earlyLeaveRatePerMinuteCents ?? minuteSalaryRateCents;
            earlyLeaveDeductionCents = Math.round(totalEarlyLeaveMinutes * rate);
          } else if (attendancePolicy.earlyLeaveDeductionMode !== "NO_DEDUCTION") {
            earlyLeaveDeductionCents = attendanceForMonth.filter(a => a.status === "early_leave").length * (lateRule?.amountCents ?? 0);
          }
        } else {
          // Default rule-based
          if (lateRule && lateRule.enabled) {
            lateDeductionCents = attendanceForMonth.filter(a => a.status === "late" || (a.lateMinutes || 0) > 0).length * lateRule.amountCents;
            earlyLeaveDeductionCents = attendanceForMonth.filter(a => a.status === "early_leave" || (a.earlyLeaveMinutes || 0) > 0).length * lateRule.amountCents;
          }
        }

        // 4. Temporary Leave (intra-day) deduction for unpaid portion
        const tempLeaves = nextDb.leaveRequests.filter(
          r => r.userId === user.id && r.status === "approved" && r.isTemporaryLeave && monthISOFromDateTimeISO(r.startISO) === monthISO
        );
        const tempLeaveUnpaidMinutes = tempLeaves.reduce(
          (sum, r) => sum + (r.unpaidMinutes ?? (r.leaveType === "unpaid" ? (r.hours || 0) * 60 : 0)),
          0
        );
        const tempLeaveDeductionCents = Math.round(tempLeaveUnpaidMinutes * minuteSalaryRateCents);

        // 5. Generate AUTO Line Items
        const autoLineItems = [];

        // BASE_SALARY
        autoLineItems.push({
          id: createId("li"),
          payrollItemId: payId,
          userId: user.id,
          employeeId: user.id,
          monthISO,
          type: "BASE_SALARY",
          category: "EARNING",
          title: "基本工资",
          description: "基础月薪快照",
          amountCents: user.baseSalaryCents,
          isAutomatic: true,
          isAutoCalculated: true,
          isManual: false,
          sourceType: "BASE_SALARY",
          sourceId: user.id,
          createdAtISO: nowISO(),
        });

        // OVERTIME_PAY
        if (overtimePayCents > 0 || totalApprovedOtMinutes > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "OVERTIME_PAY",
            category: "EARNING",
            title: "加班费",
            description: `已审批加班 ${totalApprovedOtMinutes} 分钟 (50 ฿/小时)`,
            quantity: totalApprovedOtMinutes,
            unit: "MINUTE",
            rate: 5000,
            amountCents: overtimePayCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "OVERTIME",
            createdAtISO: nowISO(),
          });
        }

        // LATE_DEDUCTION
        if (lateDeductionCents > 0 || totalLateMinutes > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "LATE_DEDUCTION",
            category: "DEDUCTION",
            title: "迟到扣款",
            description: `迟到合计 ${totalLateMinutes} 分钟`,
            quantity: totalLateMinutes,
            unit: "MINUTE",
            amountCents: lateDeductionCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "ATTENDANCE",
            createdAtISO: nowISO(),
          });
        }

        // EARLY_LEAVE_DEDUCTION
        if (earlyLeaveDeductionCents > 0 || totalEarlyLeaveMinutes > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "EARLY_LEAVE_DEDUCTION",
            category: "DEDUCTION",
            title: "早退扣款",
            description: `早退合计 ${totalEarlyLeaveMinutes} 分钟`,
            quantity: totalEarlyLeaveMinutes,
            unit: "MINUTE",
            amountCents: earlyLeaveDeductionCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "ATTENDANCE",
            createdAtISO: nowISO(),
          });
        }

        // TEMPORARY_LEAVE_DEDUCTION
        if (tempLeaveDeductionCents > 0 || tempLeaveUnpaidMinutes > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "TEMPORARY_LEAVE_DEDUCTION",
            category: "DEDUCTION",
            title: "事假/临时无薪假扣款",
            description: `临时请假无薪时长 ${tempLeaveUnpaidMinutes} 分钟`,
            quantity: tempLeaveUnpaidMinutes,
            unit: "MINUTE",
            amountCents: tempLeaveDeductionCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "LEAVE",
            createdAtISO: nowISO(),
          });
        }

        // UNPAID_LEAVE_DEDUCTION
        if (unpaidLeaveDeductionCents > 0 || unpaidLeaveDays > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "UNPAID_LEAVE_DEDUCTION",
            category: "DEDUCTION",
            title: "无薪假扣款",
            description: `无薪假 ${unpaidLeaveDays} 天`,
            quantity: unpaidLeaveDays,
            unit: "DAY",
            rate: dailySalaryCents,
            amountCents: unpaidLeaveDeductionCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "LEAVE",
            createdAtISO: nowISO(),
          });
        }

        // ABSENCE_DEDUCTION
        if (missingDeductionCents > 0 || missingDays > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "ABSENCE_DEDUCTION",
            category: "DEDUCTION",
            title: "缺勤旷工扣款",
            description: `缺勤 ${missingDays} 天`,
            quantity: missingDays,
            unit: "DAY",
            rate: dailySalaryCents,
            amountCents: missingDeductionCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "ATTENDANCE",
            createdAtISO: nowISO(),
          });
        }

        // OTHER_DEDUCTION (custom rules)
        for (const rule of customRules) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "OTHER_DEDUCTION",
            category: "DEDUCTION",
            title: rule.name || "其他规定扣款",
            description: rule.reason || "公司规定扣款",
            amountCents: rule.amountCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            sourceType: "POLICY",
            sourceId: rule.id,
            createdAtISO: nowISO(),
          });
        }

        // 5. Thailand Social Security (SSO) Policy & Contribution
        const ssoPolicy = resolveSocialSecurityPolicy(nextDb.socialSecurityPolicies, {
          monthISO,
          user,
        });
        const ssoResult = calculateSocialSecurityContribution({
          baseSalaryCents: user.baseSalaryCents,
          policy: ssoPolicy,
        });

        if (ssoResult.employeeContributionCents > 0 && ssoPolicy) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "SOCIAL_SECURITY_EMPLOYEE",
            category: "DEDUCTION",
            title: `ประกันสังคม (SSO ${(ssoPolicy.employeeRate * 100).toFixed(0)}%)`,
            description: `ฐานค่าจ้าง ฿${(ssoResult.wageBaseCents / 100).toFixed(2)} (หัก ${(ssoPolicy.employeeRate * 100).toFixed(1)}% สูงสุด ฿${((ssoPolicy.maximumWageBaseCents * ssoPolicy.employeeRate) / 100).toFixed(2)})`,
            quantity: ssoResult.wageBaseCents / 100,
            unit: "THB",
            rate: Math.round(ssoPolicy.employeeRate * 10000),
            amountCents: ssoResult.employeeContributionCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            policyVersion: ssoPolicy.id,
            sourceType: "POLICY",
            sourceId: ssoPolicy.id,
            createdAtISO: nowISO(),
          });
        }

        // 6. Thailand Personal Income Tax (PIT) Withholding Engine (Phase 6)
        const currentPeriodTaxableEarningsCents = user.baseSalaryCents + overtimePayCents;
        const taxPolicy = resolveThailandTaxPolicy(nextDb.thailandTaxPolicies, { monthISO });
        const employeeTaxProfile = (nextDb.employeeTaxProfiles || []).find(p => p.userId === user.id);

        const currentYear = monthISO.split("-")[0];
        const ytdHistoricalPayrolls = (nextDb.payrollItems || []).filter(item => {
          if (item.userId !== user.id) return false;
          if (!item.monthISO.startsWith(currentYear)) return false;
          if (item.monthISO >= monthISO) return false;
          return true;
        }).map(item => ({
          monthISO: item.monthISO,
          taxableEarningsCents: (item.baseSalaryCents || 0) + (item.overtimePayCents || 0) + (item.allowancesCents || 0),
          ssoEmployeeCents: item.socialSecurityEmployeeCents || 0,
          taxWithheldCents: item.taxWithholdingCents || 0,
        }));

        const taxResultSnapshot = calculatePersonalIncomeTaxWithholding({
          monthISO,
          user,
          currentPeriodTaxableIncomeCents: currentPeriodTaxableEarningsCents,
          currentPeriodSsoEmployeeCents: ssoResult.employeeContributionCents,
          taxPolicy,
          employeeTaxProfile,
          ytdHistoricalPayrolls,
        });

        if (taxResultSnapshot.currentPeriodCalculatedTaxCents > 0) {
          autoLineItems.push({
            id: createId("li"),
            payrollItemId: payId,
            userId: user.id,
            employeeId: user.id,
            monthISO,
            type: "PERSONAL_INCOME_TAX_WITHHOLDING",
            category: "DEDUCTION",
            title: "ภาษีหัก ณ ที่จ่าย (PIT Withholding)",
            description: `预估年度应纳税额 ฿${(taxResultSnapshot.estimatedAnnualTaxCents / 100).toFixed(2)} (年化累计代扣计算)`,
            quantity: 1,
            unit: "MONTH",
            rate: 0,
            amountCents: taxResultSnapshot.currentPeriodCalculatedTaxCents,
            isAutomatic: true,
            isAutoCalculated: true,
            isManual: false,
            policyVersion: taxPolicy.id,
            sourceType: "POLICY",
            sourceId: taxPolicy.id,
            createdAtISO: nowISO(),
          });
        }

        // 7. Preserve existing MANUAL and overridden ADJUSTED line items for this employee
        const existingLines = nextDb.payrollLineItems.filter(
          li => li.payrollItemId === payId || (li.userId === user.id && li.monthISO === monthISO)
        );
        const preservedManualLines = existingLines.filter(
          li => li.isManual === true || li.isAutoCalculated === false
        );
        const preservedAdjustedLines = existingLines.filter(
          li => li.isAutomatic === true && (li.adjustedByUserId || li.originalAmountCents !== undefined)
        );

        // Deduplicate and combine
        const combinedLines = [...autoLineItems, ...preservedManualLines, ...preservedAdjustedLines];

        const generatedItem = {
          id: payId,
          payrollRunId: `run_${monthISO}`,
          userId: user.id,
          monthISO,
          status: existingItem?.status || "CALCULATED",
          baseSalaryCents: user.baseSalaryCents,
          baseSalarySnapshot: user.baseSalaryCents,
          salaryPolicyVersion: "V2-2026",
          overtimePayCents,
          approvedOtMinutes: totalApprovedOtMinutes,
          allowancesCents: 0,
          grossEarningsCents: 0,
          paidLeaveDays: leaveBalance.usedPaidDays,
          unpaidLeaveDays: leaveBalance.usedUnpaidDays,
          unpaidLeaveDeductionCents,
          missingDays,
          missingDeductionCents,
          lateMinutes: totalLateMinutes,
          lateDeductionCents,
          earlyLeaveMinutes: totalEarlyLeaveMinutes,
          earlyLeaveDeductionCents,
          tempLeaveUnpaidMinutes,
          tempLeaveDeductionCents,
          socialSecurityEmployeeCents: ssoResult.employeeContributionCents,
          socialSecurityEmployerCents: ssoResult.employerContributionCents,
          socialSecurityWageBaseCents: ssoResult.wageBaseCents,
          socialSecurityEligibleWageCents: ssoResult.eligibleWageCents,
          socialSecurityPolicyId: ssoPolicy?.id,
          socialSecurityPolicySnapshot: ssoResult.policySnapshot,
          taxWithholdingCents: taxResultSnapshot.currentPeriodCalculatedTaxCents,
          taxPolicyId: taxPolicy.id,
          taxPolicySnapshot: taxResultSnapshot.taxPolicySnapshot,
          taxCalculationSnapshot: taxResultSnapshot,
          deductionsCents: 0,
          netPayCents: 0,
          generatedAtISO: nowISO(),
          isLocked: false,
        };

        recalculatePayrollItemTotals(generatedItem, combinedLines);

        newGeneratedItems.push(generatedItem);
        newGeneratedLineItems.push(...combinedLines);
      }

      const otherMonthItems = nextDb.payrollItems.filter(item => item.monthISO !== monthISO);
      const otherMonthLineItems = nextDb.payrollLineItems.filter(li => li.monthISO !== monthISO);

      nextDb.payrollItems = [...newGeneratedItems, ...otherMonthItems];
      nextDb.payrollLineItems = [...newGeneratedLineItems, ...otherMonthLineItems];

      // Update or create PayrollRun
      const totalEmployees = newGeneratedItems.length;
      const totalGrossCents = newGeneratedItems.reduce((s, item) => s + (item.grossEarningsCents || item.baseSalaryCents + item.overtimePayCents), 0);
      const totalDeductionsCents = newGeneratedItems.reduce((s, item) => s + (item.deductionsCents || 0), 0);
      const totalNetPayCents = newGeneratedItems.reduce((s, item) => s + (item.netPayCents || 0), 0);

      const existingRunIndex = nextDb.payrollRuns.findIndex(r => r.monthISO === monthISO);
      const currentRun = existingRunIndex >= 0 ? nextDb.payrollRuns[existingRunIndex] : null;

      const payrollRun = {
        id: currentRun?.id || `run_${monthISO}`,
        monthISO,
        version: currentRun ? currentRun.version + 1 : 1,
        status: currentRun?.status === "LOCKED" || currentRun?.status === "PAID" ? currentRun.status : "CALCULATED",
        calculatedAtISO: nowISO(),
        calculatedByUserId: sessionContext.userId,
        totalEmployees,
        totalGrossCents,
        totalDeductionsCents,
        totalNetPayCents,
        createdAtISO: currentRun?.createdAtISO || nowISO(),
        updatedAtISO: nowISO(),
      };

      if (existingRunIndex >= 0) {
        nextDb.payrollRuns[existingRunIndex] = payrollRun;
      } else {
        nextDb.payrollRuns.push(payrollRun);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: command.type === "recalculatePayroll" ? "recalculate_payroll" : "generate_payroll",
        entityType: "payrollRun",
        entityId: monthISO,
        after: { monthISO, totalEmployees, totalGrossCents, totalNetPayCents, version: payrollRun.version },
      });

      return okResult(nextDb, newGeneratedItems);
    }

    case "reviewPayroll": {
      const { monthISO, reviewNote } = command.payload;
      const nextDb = structuredClone(db);
      const actorId = sessionContext.userId;

      nextDb.payrollRuns = (nextDb.payrollRuns || []).map(run => {
        if (run.monthISO === monthISO) {
          return {
            ...run,
            status: "REVIEWED",
            reviewedAtISO: nowISO(),
            reviewedByUserId: actorId,
            updatedAtISO: nowISO(),
          };
        }
        return run;
      });

      nextDb.payrollItems = nextDb.payrollItems.map(item => {
        if (item.monthISO === monthISO && !item.isLocked) {
          return { ...item, status: "REVIEWED" };
        }
        return item;
      });

      addAuditLog(nextDb, {
        actorUserId: actorId,
        actorRole: sessionContext.role,
        action: "review_payroll",
        entityType: "payrollRun",
        entityId: monthISO,
        reason: reviewNote,
        after: { status: "REVIEWED" },
      });

      return okResult(nextDb, { monthISO, status: "REVIEWED" });
    }

    case "approvePayroll": {
      const { monthISO, approvalNote } = command.payload;
      const nextDb = structuredClone(db);
      const actorId = sessionContext.userId;

      nextDb.payrollRuns = (nextDb.payrollRuns || []).map(run => {
        if (run.monthISO === monthISO) {
          return {
            ...run,
            status: "APPROVED",
            approvedAtISO: nowISO(),
            approvedByUserId: actorId,
            updatedAtISO: nowISO(),
          };
        }
        return run;
      });

      nextDb.payrollItems = nextDb.payrollItems.map(item => {
        if (item.monthISO === monthISO && !item.isLocked) {
          return { ...item, status: "APPROVED" };
        }
        return item;
      });

      addAuditLog(nextDb, {
        actorUserId: actorId,
        actorRole: sessionContext.role,
        action: "approve_payroll",
        entityType: "payrollRun",
        entityId: monthISO,
        reason: approvalNote,
        after: { status: "APPROVED" },
      });

      return okResult(nextDb, { monthISO, status: "APPROVED" });
    }

    case "lockPayroll": {
      const { monthISO, payrollItemId, lockReason } = command.payload;
      const nextDb = structuredClone(db);
      const actorId = sessionContext.userId;

      let lockedCount = 0;
      nextDb.payrollItems = nextDb.payrollItems.map(item => {
        if ((monthISO && item.monthISO === monthISO) || (payrollItemId && item.id === payrollItemId)) {
          lockedCount++;
          return {
            ...item,
            status: "LOCKED",
            isLocked: true,
            lockedAtISO: nowISO(),
            lockedByUserId: actorId,
            lockReason: lockReason || "工资已封盘锁定",
          };
        }
        return item;
      });

      if (monthISO) {
        nextDb.payrollRuns = (nextDb.payrollRuns || []).map(run => {
          if (run.monthISO === monthISO) {
            return {
              ...run,
              status: "LOCKED",
              lockedAtISO: nowISO(),
              lockedByUserId: actorId,
              lockReason: lockReason || "工资已封盘锁定",
              updatedAtISO: nowISO(),
            };
          }
          return run;
        });
      }

      addAuditLog(nextDb, {
        actorUserId: actorId,
        actorRole: sessionContext.role,
        action: "lock_payroll",
        entityType: "payrollRun",
        entityId: monthISO || payrollItemId || "all",
        reason: lockReason,
        after: { lockedCount, status: "LOCKED" },
      });

      return okResult(nextDb, { lockedCount });
    }

    case "unlockPayroll": {
      const { monthISO, payrollItemId, unlockReason } = command.payload;
      if (!unlockReason || !unlockReason.trim()) {
        return { ok: false, message: "解锁必须填写原因 (Unlock Reason Required)" };
      }
      const nextDb = structuredClone(db);
      const actorId = sessionContext.userId;

      let unlockedCount = 0;
      nextDb.payrollItems = nextDb.payrollItems.map(item => {
        if ((monthISO && item.monthISO === monthISO) || (payrollItemId && item.id === payrollItemId)) {
          unlockedCount++;
          return {
            ...item,
            status: "REVIEWED",
            isLocked: false,
            lockedAtISO: undefined,
            lockedByUserId: undefined,
            lockReason: undefined,
          };
        }
        return item;
      });

      if (monthISO) {
        nextDb.payrollRuns = (nextDb.payrollRuns || []).map(run => {
          if (run.monthISO === monthISO) {
            return {
              ...run,
              status: "REVIEWED",
              lockedAtISO: undefined,
              lockedByUserId: undefined,
              lockReason: undefined,
              updatedAtISO: nowISO(),
            };
          }
          return run;
        });
      }

      addAuditLog(nextDb, {
        actorUserId: actorId,
        actorRole: sessionContext.role,
        action: "unlock_payroll",
        entityType: "payrollRun",
        entityId: monthISO || payrollItemId || "all",
        reason: unlockReason,
        after: { unlockedCount, status: "REVIEWED" },
      });

      return okResult(nextDb, { unlockedCount });
    }

    case "payPayroll": {
      const { monthISO, paidNote } = command.payload;
      const nextDb = structuredClone(db);
      const actorId = sessionContext.userId;

      nextDb.payrollRuns = (nextDb.payrollRuns || []).map(run => {
        if (run.monthISO === monthISO) {
          return {
            ...run,
            status: "PAID",
            paidAtISO: nowISO(),
            paidByUserId: actorId,
            updatedAtISO: nowISO(),
          };
        }
        return run;
      });

      nextDb.payrollItems = nextDb.payrollItems.map(item => {
        if (item.monthISO === monthISO) {
          return {
            ...item,
            status: "PAID",
            isLocked: true,
          };
        }
        return item;
      });

      addAuditLog(nextDb, {
        actorUserId: actorId,
        actorRole: sessionContext.role,
        action: "pay_payroll",
        entityType: "payrollRun",
        entityId: monthISO,
        reason: paidNote,
        after: { status: "PAID" },
      });

      return okResult(nextDb, { monthISO, status: "PAID" });
    }

    case "addPayrollLineItem": {
      const {
        payrollItemId,
        type,
        title,
        description,
        amountCents,
        category,
        quantity,
        unit,
        rate,
        adjustmentReason,
        manualReason,
        sourceType,
        sourceId,
      } = command.payload;
      const nextDb = structuredClone(db);
      nextDb.payrollLineItems = nextDb.payrollLineItems || [];

      const targetItem = nextDb.payrollItems.find(p => p.id === payrollItemId);
      if (!targetItem) {
        return { ok: false, message: "找不到指定工资条" };
      }
      if (targetItem.isLocked) {
        return { ok: false, message: "该工资条已被锁定，禁止修改" };
      }

      const effectiveCategory = category || (type && type.includes("DEDUCTION") ? "DEDUCTION" : "EARNING");
      const newLineItem = {
        id: createId("li"),
        payrollItemId,
        userId: targetItem.userId,
        employeeId: targetItem.userId,
        monthISO: targetItem.monthISO,
        type: type || "OTHER_ALLOWANCE",
        category: effectiveCategory,
        title: title || "薪资项目",
        description: description || manualReason || adjustmentReason,
        quantity: typeof quantity === "number" ? quantity : undefined,
        unit: unit || "FIXED",
        rate: typeof rate === "number" ? rate : undefined,
        amountCents: Math.max(0, Math.round(Number(amountCents) || 0)),
        isAutomatic: false,
        isAutoCalculated: false,
        isManual: true,
        manualReason: manualReason || adjustmentReason || "手工添加细项",
        adjustmentReason: adjustmentReason || manualReason || "手工添加细项",
        sourceType: sourceType || "MANUAL",
        sourceId: sourceId || undefined,
        adjustedByUserId: sessionContext.userId,
        createdAtISO: nowISO(),
      };

      // Ensure targetItem has lineItems initialized in nextDb if previously empty
      const existingLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === payrollItemId);
      if (existingLines.length === 0) {
        const synthesized = synthesizeLineItemsForPayrollItem(targetItem, []);
        nextDb.payrollLineItems.push(...synthesized);
      }

      nextDb.payrollLineItems.push(newLineItem);

      // Recalculate targetItem totals
      const itemLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === payrollItemId);
      recalculatePayrollItemTotals(targetItem, itemLines);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "add_payroll_line_item",
        entityType: "payrollLineItem",
        entityId: newLineItem.id,
        reason: adjustmentReason || manualReason,
        after: newLineItem,
      });

      return okResult(nextDb, newLineItem);
    }

    case "updatePayrollLineItem": {
      const { lineItemId, amountCents, title, description, adjustmentReason } = command.payload;
      const nextDb = structuredClone(db);
      nextDb.payrollLineItems = nextDb.payrollLineItems || [];

      const targetLine = nextDb.payrollLineItems.find(li => li.id === lineItemId);
      if (!targetLine) {
        return { ok: false, message: "找不到指定工资细项" };
      }

      const targetItem = nextDb.payrollItems.find(p => p.id === targetLine.payrollItemId);
      if (targetItem?.isLocked) {
        return { ok: false, message: "该工资条已被锁定，禁止修改" };
      }

      const beforeCopy = { ...targetLine };

      if (targetLine.originalAmountCents === undefined) {
        targetLine.originalAmountCents = targetLine.amountCents;
      }

      if (typeof amountCents === "number") {
        targetLine.amountCents = Math.max(0, Math.round(amountCents));
      }
      if (title) {
        targetLine.title = title;
      }
      if (description) {
        targetLine.description = description;
      }
      targetLine.adjustmentReason = adjustmentReason || targetLine.adjustmentReason || "手工修改细项";
      targetLine.adjustedByUserId = sessionContext.userId;
      targetLine.updatedAtISO = nowISO();

      // Recalculate parent item
      if (targetItem) {
        const itemLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === targetItem.id);
        recalculatePayrollItemTotals(targetItem, itemLines);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "update_payroll_line_item",
        entityType: "payrollLineItem",
        entityId: lineItemId,
        reason: adjustmentReason,
        before: beforeCopy,
        after: targetLine,
      });

      return okResult(nextDb, targetLine);
    }

    case "deletePayrollLineItem": {
      const { lineItemId, adjustmentReason } = command.payload;
      const nextDb = structuredClone(db);
      nextDb.payrollLineItems = nextDb.payrollLineItems || [];

      const targetLine = nextDb.payrollLineItems.find(li => li.id === lineItemId);
      if (!targetLine) {
        return { ok: false, message: "找不到指定工资细项" };
      }

      const targetItem = nextDb.payrollItems.find(p => p.id === targetLine.payrollItemId);
      if (targetItem?.isLocked) {
        return { ok: false, message: "该工资条已被锁定，禁止修改" };
      }

      nextDb.payrollLineItems = nextDb.payrollLineItems.filter(li => li.id !== lineItemId);

      // Recalculate parent item
      if (targetItem) {
        const itemLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === targetItem.id);
        recalculatePayrollItemTotals(targetItem, itemLines);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "delete_payroll_line_item",
        entityType: "payrollLineItem",
        entityId: lineItemId,
        reason: adjustmentReason,
        before: targetLine,
      });

      return okResult(nextDb, null);
    }

    case "cashOutUnusedLeave": {
      const { employeeId, monthISO, days, ratePerDayCents, reason } = command.payload;
      const nextDb = structuredClone(db);
      nextDb.payrollItems = nextDb.payrollItems || [];
      nextDb.payrollLineItems = nextDb.payrollLineItems || [];
      nextDb.leaveTransactions = nextDb.leaveTransactions || [];

      const targetItem = nextDb.payrollItems.find(p => p.userId === employeeId && p.monthISO === monthISO);
      if (!targetItem) {
        return { ok: false, message: "未找到对应月份工资单，请先生成工资" };
      }
      if (targetItem.isLocked) {
        return { ok: false, message: "该工资单已被锁定，无法折算假期" };
      }

      const cashDays = Math.max(0.5, Number(days) || 1);
      const rate = typeof ratePerDayCents === "number" ? ratePerDayCents : Math.round(targetItem.baseSalaryCents / 26);
      const totalAmountCents = Math.round(cashDays * rate);

      // 1. Create Leave Transaction in Ledger
      const txnId = createId("ltxn");
      const leaveTxn = {
        id: txnId,
        userId: employeeId,
        leaveType: "annual",
        transactionType: "CASH_OUT",
        amountDays: -cashDays,
        amountMinutes: -Math.round(cashDays * 8 * 60),
        reason: reason || "假期折现发放工资 (Unused leave cash-out)",
        note: reason || "Unused leave cash-out",
        createdAtISO: nowISO(),
        createdBy: sessionContext.userId,
      };
      nextDb.leaveTransactions.push(leaveTxn);

      // 2. Adjust Leave Balance closingBalanceDays
      const userBalance = nextDb.leaveBalances?.find(b => b.userId === employeeId && b.month === monthISO);
      if (userBalance) {
        userBalance.closingBalanceDays = Math.max(0, (userBalance.closingBalanceDays || 0) - cashDays);
      }

      // 3. Add Line Item to Payroll
      const newLineItem = {
        id: createId("li"),
        payrollItemId: targetItem.id,
        userId: employeeId,
        employeeId,
        monthISO,
        type: "UNUSED_LEAVE_ALLOWANCE",
        category: "ALLOWANCE",
        title: "未休假津贴/折现",
        description: `未休年假折现 ${cashDays} 天 (单价 ฿${(rate / 100).toFixed(2)}/天)`,
        quantity: cashDays,
        unit: "DAY",
        rate,
        amountCents: totalAmountCents,
        isAutomatic: false,
        isAutoCalculated: false,
        isManual: true,
        manualReason: reason || "假期折现",
        sourceType: "LEAVE_LEDGER",
        sourceId: txnId,
        adjustedByUserId: sessionContext.userId,
        createdAtISO: nowISO(),
      };

      const existingLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === targetItem.id);
      if (existingLines.length === 0) {
        const synthesized = synthesizeLineItemsForPayrollItem(targetItem, []);
        nextDb.payrollLineItems.push(...synthesized);
      }
      nextDb.payrollLineItems.push(newLineItem);

      const itemLines = nextDb.payrollLineItems.filter(li => li.payrollItemId === targetItem.id);
      recalculatePayrollItemTotals(targetItem, itemLines);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "cash_out_unused_leave",
        entityType: "payrollLineItem",
        entityId: newLineItem.id,
        reason,
        after: { employeeId, days: cashDays, totalAmountCents, txnId },
      });

      return okResult(nextDb, { lineItem: newLineItem, leaveTransaction: leaveTxn });
    }

    case "updatePayrollAttendancePolicy": {
      const { policy } = command.payload;
      const nextDb = structuredClone(db);
      nextDb.payrollAttendancePolicy = policy;

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "update_payroll_attendance_policy",
        entityType: "payrollAttendancePolicy",
        entityId: "global",
        after: policy,
      });

      return okResult(nextDb, policy);
    }

    case "markAnnouncementRead": {
      const { announcementId } = command.payload;
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      const exists = db.announcementReads.some(item => item.announcementId === announcementId && item.userId === userId);
      if (exists) {
        return okResult(db, null);
      }

      const read = {
        id: createId("ar"),
        announcementId,
        userId,
        readAtISO: nowISO(),
      };

      return okResult(
        {
          ...db,
          announcementReads: [read, ...db.announcementReads],
        },
        read,
      );
    }

    case "markNotificationRead": {
      const { id } = command.payload;
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      const nextDb = structuredClone(db);
      const item = nextDb.notifications?.find(notification => notification.id === id && notification.userId === userId);
      if (!item && isSelfServiceRole(sessionContext.role)) {
        return { ok: false, message: "Forbidden: Notification does not belong to current employee", code: "EMPLOYEE_IDOR_BLOCKED" };
      }
      if (item) {
        item.isRead = true;
      }
      return okResult(nextDb, null);
    }

    case "markAllNotificationsRead": {
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      const nextDb = structuredClone(db);
      nextDb.notifications = (nextDb.notifications ?? []).map(notification =>
        notification.userId === userId ? { ...notification, isRead: true } : notification,
      );
      return okResult(nextDb, null);
    }

    case "upsertAnnouncement": {
      const input = command.payload;
      const announcement = {
        id: input.id ?? createId("ann"),
        title: input.title,
        content: input.content,
        pinned: input.pinned,
        createdAtISO: nowISO(),
      };
      const exists = db.announcements.some(item => item.id === announcement.id);
      const nextDb = {
        ...db,
        announcements: exists
          ? db.announcements.map(item => (item.id === announcement.id ? { ...item, ...announcement } : item))
          : [announcement, ...db.announcements],
      };
      if (!exists) {
        appendNotificationForActiveEmployees(nextDb, user => ({
          userId: user.id,
          type: "announcement_published",
          title: announcement.title,
          body: announcement.content,
          relatedType: "announcement",
          relatedId: announcement.id,
        }));
      }

      return okResult(
        nextDb,
        announcement,
      );
    }

    case "deleteAnnouncement": {
      const { id } = command.payload;
      return okResult(
        {
          ...db,
          announcements: db.announcements.filter(item => item.id !== id),
          announcementReads: db.announcementReads.filter(item => item.announcementId !== id),
        },
        null,
      );
    }

    case "upsertTask": {
      const input = command.payload;
      const task = {
        id: input.id ?? createId("tsk"),
        title: input.title,
        description: input.description,
        dueAtISO: input.dueAtISO,
        status: input.status,
        taskType: input.taskType,
        submittedAtISO: input.submittedAtISO,
        submittedByUserId: input.submittedByUserId,
        confirmedAtISO: input.confirmedAtISO,
        confirmedByUserId: input.confirmedByUserId,
        returnCount: input.returnCount,
        lastReturnedAtISO: input.lastReturnedAtISO,
        lastReturnReason: input.lastReturnReason,
        includeInPerformance: input.includeInPerformance,
        performanceEvaluated: input.performanceEvaluated,
        createdAtISO: nowISO(),
      };
      const exists = db.tasks.some(item => item.id === task.id);
      const nextDb = {
        ...db,
        tasks: exists ? db.tasks.map(item => (item.id === task.id ? { ...item, ...task } : item)) : [task, ...db.tasks],
      };
      if (!exists) {
        appendNotificationForActiveEmployees(nextDb, user => ({
          userId: user.id,
          type: "task_created",
          title: task.title,
          body: task.description || "请查看任务详情",
          relatedType: "task",
          relatedId: task.id,
        }));
      }

      return okResult(
        nextDb,
        task,
      );
    }

    case "deleteTask": {
      const { id } = command.payload;
      return okResult(
        {
          ...db,
          tasks: db.tasks.filter(item => item.id !== id),
        },
        null,
      );
    }

    case "submitTaskCompletion": {
      const { taskId, submittedAtISO } = command.payload;
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      const nextDb = structuredClone(db);
      const task = nextDb.tasks.find(item => item.id === taskId);
      if (!task) {
        throw new Error("task not found");
      }
      const isAssigned = (nextDb.taskAssignees || []).some(item => item.taskId === taskId && item.userId === userId);
      if (isSelfServiceRole(sessionContext.role) && !isAssigned) {
        return { ok: false, message: "Forbidden: Task does not belong to current employee", code: "EMPLOYEE_IDOR_BLOCKED" };
      }

      const fromStatus = task.status;
      task.status = "submitted";
      task.submittedByUserId = userId;
      task.submittedAtISO = submittedAtISO ?? nowISO();
      task.confirmedByUserId = undefined;
      task.confirmedAtISO = undefined;

      const operator = nextDb.users.find(item => item.id === userId);
      appendTaskReviewLog(nextDb, {
        taskId: task.id,
        userId,
        action: "submit",
        fromStatus,
        toStatus: "submitted",
        operatorUserId: userId,
        operatorRole: operator?.role ?? "employee",
        reason: undefined,
      });

      return okResult(nextDb, task);
    }

    case "reviewTaskCompletion": {
      const { taskId, reviewerId, action, reason } = command.payload;
      const nextDb = structuredClone(db);
      const task = nextDb.tasks.find(item => item.id === taskId);
      if (!task) {
        throw new Error("task not found");
      }

      const fromStatus = task.status;
      if (action === "confirm") {
        task.status = "confirmed";
        task.confirmedByUserId = reviewerId;
        task.confirmedAtISO = nowISO();
        task.lastReturnReason = undefined;
        task.lastReturnedAtISO = undefined;
      } else {
        task.status = "returned";
        task.returnCount = (task.returnCount ?? 0) + 1;
        task.lastReturnedAtISO = nowISO();
        task.lastReturnReason = reason ?? "";
        task.confirmedByUserId = undefined;
        task.confirmedAtISO = undefined;
      }

      const reviewer = nextDb.users.find(item => item.id === reviewerId);
      appendTaskReviewLog(nextDb, {
        taskId: task.id,
        userId: task.submittedByUserId ?? task.confirmedByUserId ?? reviewerId,
        action,
        fromStatus,
        toStatus: task.status,
        operatorUserId: reviewerId,
        operatorRole: reviewer?.role ?? "admin",
        reason: reason ?? undefined,
      });

      return okResult(nextDb, task);
    }

    case "evaluateSameDayTasksOnClockOut": {
      const scopedUser = resolveScopedUserId(sessionContext, command.payload?.userId);
      if (!scopedUser.ok) return scopedUser;
      const userId = scopedUser.userId;
      const { dateISO } = command.payload;
      const month = dateISO.slice(0, 7);
      const settings = getPerformanceSettings(db);
      const relevantTasks = db.tasks.filter(item => {
        if (item.taskType !== "same_day" || item.includeInPerformance === false || item.performanceEvaluated) {
          return false;
        }
        const taskDateISO = (item.dueAtISO ?? item.createdAtISO ?? "").slice(0, 10);
        return taskDateISO === dateISO;
      });

      if (relevantTasks.length === 0) {
        return okResult(db, null);
      }

      const unfinishedCount = relevantTasks.filter(item => !["submitted", "confirmed", "closed"].includes(item.status)).length;
      const penalty = countSameDayTaskPenalty(settings, unfinishedCount);
      const taskEvent = createPerformanceEvent({
        userId,
        date: dateISO,
        month,
        category: penalty.category,
        eventType: penalty.eventType,
        scoreDelta: penalty.scoreDelta,
        warningDelta: 0,
        sourceType: "system",
        sourceId: `${userId}:${dateISO}:clock_out`,
        title: penalty.title,
        detail: penalty.detail,
      });

      const performanceEvents = [];
      const performanceWarnings = [];
      if (unfinishedCount > 0) {
        const unfinishedEventCount =
          db.performanceEvents.filter(
            item =>
              item.userId === userId &&
              item.month === month &&
              /^task_unfinished_tier_/.test(item.eventType) &&
              !item.isReverted,
          ).length + 1;
        const warningArtifacts = createWarningsForThreshold(db, {
          userId,
          dateISO,
          month,
          warningType: "task_unfinished",
          triggerCount: unfinishedEventCount,
          threshold: settings.warningRules.taskUnfinishedThreshold,
          sourceEventIds: [taskEvent.id],
        });
        performanceWarnings.push(...warningArtifacts.warnings);
        performanceEvents.push(...warningArtifacts.events);
      }
      performanceEvents.push(taskEvent);

      return okResult(
        {
          ...db,
          tasks: db.tasks.map(item =>
            relevantTasks.some(task => task.id === item.id) ? { ...item, performanceEvaluated: true } : item,
          ),
          performanceEvents: [...performanceEvents, ...(db.performanceEvents ?? [])],
          performanceWarnings: [...performanceWarnings, ...(db.performanceWarnings ?? [])],
        },
        {
          taskEvent,
          warnings: performanceWarnings,
        },
      );
    }

    case "generatePerformanceMonthlySummary": {
      const { month } = command.payload;
      const settings = getPerformanceSettings(db);
      const users = db.users.filter(user => user.role === "employee" && user.status === "active");
      const summaries = users.map(user => {
        const events = (db.performanceEvents ?? []).filter(
          item => item.userId === user.id && item.month === month && !item.isReverted,
        );
        const warnings = (db.performanceWarnings ?? []).filter(
          item => item.userId === user.id && item.month === month && !item.resolved,
        );
        const taskScore = events.filter(item => item.category === "task").reduce((sum, item) => sum + item.scoreDelta, 0);
        const attendanceScore = events
          .filter(item => item.category === "attendance")
          .reduce((sum, item) => sum + item.scoreDelta, 0);
        const rewardScore = events.filter(item => item.category === "reward").reduce((sum, item) => sum + item.scoreDelta, 0);
        const warningPenaltyScore = events
          .filter(item => item.category === "warning")
          .reduce((sum, item) => sum + item.scoreDelta, 0);
        const manualAdjustmentScore = events
          .filter(item => item.category === "manual_adjustment")
          .reduce((sum, item) => sum + item.scoreDelta, 0);
        const finalScore =
          settings.scoreBase + taskScore + attendanceScore + rewardScore + warningPenaltyScore + manualAdjustmentScore;
        const kpiRate = resolveKpiRate(settings, finalScore);

        return {
          id: `pms_${user.id}_${month}`,
          userId: user.id,
          month,
          baseScore: settings.scoreBase,
          taskScore,
          attendanceScore,
          rewardScore,
          warningPenaltyScore,
          manualAdjustmentScore,
          finalScore,
          warningCount: warnings.length,
          kpiBaseCents: settings.kpiBaseDefaultCents,
          kpiRate,
          kpiPayoutCents: Math.round(settings.kpiBaseDefaultCents * kpiRate),
          generatedAtISO: nowISO(),
          status: "draft",
        };
      });
      const performanceMonthlySummaries = [
        ...summaries,
        ...(db.performanceMonthlySummaries ?? []).filter(item => item.month !== month),
      ];
      return okResult(
        {
          ...db,
          performanceMonthlySummaries,
        },
        summaries,
      );
    }

    case "loadPerformanceSummary": {
      const { month } = command.payload;
      return okResult(db, {
        month,
        settings: getPerformanceSettings(db),
        events: (db.performanceEvents ?? []).filter(item => item.month === month && !item.isReverted),
        warnings: (db.performanceWarnings ?? []).filter(item => item.month === month && !item.resolved),
        summaries: (db.performanceMonthlySummaries ?? []).filter(item => item.month === month),
      });
    }

    case "toggleTaskDone": {
      const { taskId } = command.payload;
      const isAssigned = (db.taskAssignees || []).some(item => item.taskId === taskId && item.userId === sessionContext.userId);
      if (isSelfServiceRole(sessionContext.role) && !isAssigned) {
        return { ok: false, message: "Forbidden: Task does not belong to current employee", code: "EMPLOYEE_IDOR_BLOCKED" };
      }
      let toggledTask = null;
      const tasks = db.tasks.map(item => {
        if (item.id !== taskId) {
          return item;
        }

        toggledTask = {
          ...item,
          status: item.status === "done" ? "open" : "done",
        };
        return toggledTask;
      });

      return okResult(
        {
          ...db,
          tasks,
        },
        toggledTask,
      );
    }

    case "updateAdminCredentials": {
      const { currentPassword, newUsername, newPassword } = command.payload;
      const trimmedUsername = newUsername.trim();
      if (!trimmedUsername || !newPassword) {
        return { ok: false, code: "invalid_input" };
      }

      const admin = db.users.find(user => user.id === sessionContext.userId && ["owner", "admin"].includes(user.role));
      if (!admin) {
        return { ok: false, code: "admin_not_found" };
      }

      const passwordCheck = await verifyPasswordAndMigrate(admin.passwordHash, currentPassword);
      if (!passwordCheck.valid) {
        return { ok: false, code: "bad_current_password" };
      }

      const usernameTaken = db.users.some(user => user.id !== admin.id && user.username === trimmedUsername);
      if (usernameTaken) {
        return { ok: false, code: "username_taken" };
      }

      const newPasswordHash = await hashPasswordArgon2(newPassword);
      const updatedAdmin = {
        ...admin,
        username: trimmedUsername,
        passwordHash: newPasswordHash,
      };

      const nextDb = {
        ...db,
        users: db.users.map(user => (user.id === admin.id ? updatedAdmin : user)),
      };
      revokeUserSessions(nextDb, admin.id);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: "admin",
        action: "update_admin_credentials",
        entityType: "user",
        entityId: admin.id,
        before: { username: admin.username },
        after: { username: trimmedUsername },
      });

      return okResult(nextDb, null);
    }

    case "upsertSocialSecurityPolicy": {
      const policy = command.payload;
      if (!policy || !policy.id || !policy.name) {
        return { ok: false, message: "Invalid policy data: id and name are required" };
      }

      const nextDb = structuredClone(db);
      nextDb.socialSecurityPolicies = nextDb.socialSecurityPolicies || [...DEFAULT_SSO_POLICIES];

      const existingIndex = nextDb.socialSecurityPolicies.findIndex(p => p.id === policy.id);
      const existing = existingIndex >= 0 ? nextDb.socialSecurityPolicies[existingIndex] : null;

      // Check if existing policy is in use by locked payrolls
      const isUsedByLockedPayroll = (nextDb.payrollItems || []).some(
        item => item.isLocked && item.socialSecurityPolicyId === policy.id
      );

      if (isUsedByLockedPayroll && existing) {
        if (
          existing.employeeRate !== policy.employeeRate ||
          existing.employerRate !== policy.employerRate ||
          existing.maximumWageBaseCents !== policy.maximumWageBaseCents ||
          existing.minimumWageBaseCents !== policy.minimumWageBaseCents
        ) {
          return {
            ok: false,
            message: "该社保政策已被已封盘的既往工资条使用，不可直接修改核心费率与基数上限。请创建新的版本（新 Policy ID）并配置生效时间区间。",
          };
        }
      }

      const nextPolicy = {
        ...policy,
        country: "TH",
        scheme: "SSO",
        section: policy.section || "SECTION_33",
        employeeRate: typeof policy.employeeRate === "number" ? policy.employeeRate : 0.05,
        employerRate: typeof policy.employerRate === "number" ? policy.employerRate : 0.05,
        minimumWageBaseCents: typeof policy.minimumWageBaseCents === "number" ? policy.minimumWageBaseCents : 165000,
        maximumWageBaseCents: typeof policy.maximumWageBaseCents === "number" ? policy.maximumWageBaseCents : 1750000,
        effectiveFrom: policy.effectiveFrom || "2026-01-01",
        updatedAtISO: nowISO(),
        createdAtISO: existing?.createdAtISO || policy.createdAtISO || nowISO(),
      };

      if (existingIndex >= 0) {
        nextDb.socialSecurityPolicies[existingIndex] = nextPolicy;
      } else {
        nextDb.socialSecurityPolicies.push(nextPolicy);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: existing ? "update_social_security_policy" : "create_social_security_policy",
        entityType: "social_security_policy",
        entityId: nextPolicy.id,
        before: existing,
        after: nextPolicy,
      });

      return okResult(nextDb, nextPolicy);
    }

    case "deleteSocialSecurityPolicy": {
      const { id } = command.payload || {};
      if (!id) {
        return { ok: false, message: "Policy ID is required" };
      }

      const nextDb = structuredClone(db);
      nextDb.socialSecurityPolicies = nextDb.socialSecurityPolicies || [...DEFAULT_SSO_POLICIES];

      const isUsedByLockedPayroll = (nextDb.payrollItems || []).some(
        item => item.isLocked && item.socialSecurityPolicyId === id
      );
      if (isUsedByLockedPayroll) {
        return {
          ok: false,
          message: "该社保政策已被已封盘的工资条引用，不可直接删除以维护历史可审计性。",
        };
      }

      const targetPolicy = nextDb.socialSecurityPolicies.find(p => p.id === id);
      nextDb.socialSecurityPolicies = nextDb.socialSecurityPolicies.filter(p => p.id !== id);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "delete_social_security_policy",
        entityType: "social_security_policy",
        entityId: id,
        before: targetPolicy,
      });

      return okResult(nextDb, null);
    }

    case "upsertEmployeeTaxProfile": {
      const profile = command.payload;
      if (!profile || !profile.userId) {
        return { ok: false, message: "User ID is required for tax profile" };
      }

      const nextDb = structuredClone(db);
      nextDb.employeeTaxProfiles = nextDb.employeeTaxProfiles || [];

      const existingIndex = nextDb.employeeTaxProfiles.findIndex(p => p.userId === profile.userId);
      const existing = existingIndex >= 0 ? nextDb.employeeTaxProfiles[existingIndex] : null;

      const nextProfile = {
        id: existing?.id || profile.id || createId("taxprof"),
        userId: profile.userId,
        taxIdNumber: profile.taxIdNumber || "",
        spouseStatus: profile.spouseStatus || "SINGLE",
        childrenCount: Math.max(0, parseInt(profile.childrenCount || 0, 10)),
        parentsCount: Math.max(0, parseInt(profile.parentsCount || 0, 10)),
        lifeInsuranceDeductionCents: Math.max(0, parseInt(profile.lifeInsuranceDeductionCents || 0, 10)),
        healthInsuranceDeductionCents: Math.max(0, parseInt(profile.healthInsuranceDeductionCents || 0, 10)),
        providentFundDeductionCents: Math.max(0, parseInt(profile.providentFundDeductionCents || 0, 10)),
        homeLoanInterestDeductionCents: Math.max(0, parseInt(profile.homeLoanInterestDeductionCents || 0, 10)),
        otherApprovedDeductionCents: Math.max(0, parseInt(profile.otherApprovedDeductionCents || 0, 10)),
        previousEmployerIncomeCents: Math.max(0, parseInt(profile.previousEmployerIncomeCents || 0, 10)),
        previousEmployerTaxWithheldCents: Math.max(0, parseInt(profile.previousEmployerTaxWithheldCents || 0, 10)),
        notes: profile.notes || "",
        updatedAtISO: nowISO(),
        createdAtISO: existing?.createdAtISO || profile.createdAtISO || nowISO(),
      };

      if (existingIndex >= 0) {
        nextDb.employeeTaxProfiles[existingIndex] = nextProfile;
      } else {
        nextDb.employeeTaxProfiles.push(nextProfile);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: existing ? "update_employee_tax_profile" : "create_employee_tax_profile",
        entityType: "employee_tax_profile",
        entityId: nextProfile.userId,
        before: existing,
        after: nextProfile,
      });

      return okResult(nextDb, nextProfile);
    }

    case "upsertThailandTaxPolicy": {
      const policy = command.payload;
      if (!policy || !policy.id || !policy.name) {
        return { ok: false, message: "Invalid policy data: id and name are required" };
      }

      const nextDb = structuredClone(db);
      nextDb.thailandTaxPolicies = nextDb.thailandTaxPolicies || [...DEFAULT_TAX_POLICIES];

      const existingIndex = nextDb.thailandTaxPolicies.findIndex(p => p.id === policy.id);
      const existing = existingIndex >= 0 ? nextDb.thailandTaxPolicies[existingIndex] : null;

      const isUsedByLockedPayroll = (nextDb.payrollItems || []).some(
        item => item.isLocked && item.taxPolicyId === policy.id
      );

      if (isUsedByLockedPayroll && existing) {
        if (
          existing.taxYear !== policy.taxYear ||
          existing.expenseDeductionRate !== policy.expenseDeductionRate ||
          existing.expenseDeductionMaximumCents !== policy.expenseDeductionMaximumCents ||
          existing.personalAllowanceCents !== policy.personalAllowanceCents
        ) {
          return {
            ok: false,
            message: "该个税政策已被已封盘的既往工资条使用，不可直接修改核心参数。请创建新的版本（新 Policy ID）并配置生效时间区间。",
          };
        }
      }

      const nextPolicy = {
        ...policy,
        taxYear: typeof policy.taxYear === "number" ? policy.taxYear : 2026,
        version: typeof policy.version === "number" ? policy.version : (existing ? (existing.version || 1) + 1 : 1),
        status: policy.status || "ACTIVE",
        expenseDeductionRate: typeof policy.expenseDeductionRate === "number" ? policy.expenseDeductionRate : 0.50,
        expenseDeductionMaximumCents: typeof policy.expenseDeductionMaximumCents === "number" ? policy.expenseDeductionMaximumCents : 10000000,
        personalAllowanceCents: typeof policy.personalAllowanceCents === "number" ? policy.personalAllowanceCents : 6000000,
        spouseAllowanceCents: typeof policy.spouseAllowanceCents === "number" ? policy.spouseAllowanceCents : 6000000,
        childAllowancePerPersonCents: typeof policy.childAllowancePerPersonCents === "number" ? policy.childAllowancePerPersonCents : 3000000,
        parentAllowancePerPersonCents: typeof policy.parentAllowancePerPersonCents === "number" ? policy.parentAllowancePerPersonCents : 3000000,
        taxBrackets: policy.taxBrackets || existing?.taxBrackets || DEFAULT_TAX_BRACKETS,
        roundingPolicy: policy.roundingPolicy || "ROUND_HALF_UP",
        effectiveFrom: policy.effectiveFrom || "2026-01-01",
        updatedAtISO: nowISO(),
        createdAtISO: existing?.createdAtISO || policy.createdAtISO || nowISO(),
      };

      if (existingIndex >= 0) {
        nextDb.thailandTaxPolicies[existingIndex] = nextPolicy;
      } else {
        nextDb.thailandTaxPolicies.push(nextPolicy);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: existing ? "update_thailand_tax_policy" : "create_thailand_tax_policy",
        entityType: "thailand_tax_policy",
        entityId: nextPolicy.id,
        before: existing,
        after: nextPolicy,
      });

      return okResult(nextDb, nextPolicy);
    }

    case "deleteThailandTaxPolicy": {
      const { id } = command.payload || {};
      if (!id) {
        return { ok: false, message: "Policy ID is required" };
      }

      const nextDb = structuredClone(db);
      nextDb.thailandTaxPolicies = nextDb.thailandTaxPolicies || [...DEFAULT_TAX_POLICIES];

      const isUsedByLockedPayroll = (nextDb.payrollItems || []).some(
        item => item.isLocked && item.taxPolicyId === id
      );
      if (isUsedByLockedPayroll) {
        return {
          ok: false,
          message: "该个税政策已被已封盘的工资条引用，不可直接删除以维护历史可审计性。",
        };
      }

      const targetPolicy = nextDb.thailandTaxPolicies.find(p => p.id === id);
      nextDb.thailandTaxPolicies = nextDb.thailandTaxPolicies.filter(p => p.id !== id);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "delete_thailand_tax_policy",
        entityType: "thailand_tax_policy",
        entityId: id,
        before: targetPolicy,
      });

      return okResult(nextDb, null);
    }

    case "issueOfficialPayslip": {
      const { payslip } = command.payload || {};
      if (!payslip || !payslip.userId || !payslip.monthISO) {
        return { ok: false, message: "Payslip payload is incomplete" };
      }

      const nextDb = structuredClone(db);
      nextDb.payslipItems = nextDb.payslipItems || [];

      // If previous official payslips exist for same user & monthISO, mark them as SUPERSEDED
      nextDb.payslipItems = nextDb.payslipItems.map(p => {
        if (p.userId === payslip.userId && p.monthISO === payslip.monthISO && (p.status === "ISSUED" || p.isOfficial)) {
          return {
            ...p,
            status: "SUPERSEDED",
            supersededByPayslipId: payslip.id,
            isOfficial: false,
          };
        }
        return p;
      });

      const officialPayslip = {
        ...payslip,
        status: "ISSUED",
        isOfficial: true,
        companySnapshot: payslip.companySnapshot || {
          name: nextDb.companyProfile?.companyNameZh || "CTHR 科技（泰国）有限公司",
          nameTh: nextDb.companyProfile?.companyNameTh || "บริษัท ซีทีเอชอาร์ เทคโนโลยี (ประเทศไทย) จำกัด",
          nameEn: nextDb.companyProfile?.companyNameEn || "CTHR Technology (Thailand) Co., Ltd.",
          taxId: nextDb.companyProfile?.taxId || "0105565012345",
          address: nextDb.companyProfile?.registeredAddressZh || "泰国曼谷孔提区素坤逸路 CTHR 大厦 18 层",
          addressTh: nextDb.companyProfile?.registeredAddressTh || "อาคาร ซีทีเอชอาร์ ทาวเวอร์ ชั้น 18 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพมหานคร 10110",
          branchName: nextDb.companyProfile?.branchType === "HEADQUARTERS"
            ? (nextDb.companyProfile?.branchNameZh || "曼谷总部")
            : (nextDb.companyProfile?.branchNameZh || `分店 ${nextDb.companyProfile?.branchNumber || ""}`),
          branchNameTh: nextDb.companyProfile?.branchType === "HEADQUARTERS"
            ? (nextDb.companyProfile?.branchNameTh || "สำนักงานใหญ่")
            : (nextDb.companyProfile?.branchNameTh || `สาขา ${nextDb.companyProfile?.branchNumber || ""}`),
          branchNumber: nextDb.companyProfile?.branchNumber,
          branchType: nextDb.companyProfile?.branchType,
          phone: nextDb.companyProfile?.phone,
          email: nextDb.companyProfile?.email,
          website: nextDb.companyProfile?.website,
          logoUrl: nextDb.companyProfile?.companyLogo || "",
          socialSecurityEmployerNumber: nextDb.companyProfile?.socialSecurityEmployerNumber,
        },
        issuedAtISO: nowISO(),
        createdAtISO: payslip.createdAtISO || nowISO(),
      };

      const existingIndex = nextDb.payslipItems.findIndex(p => p.id === officialPayslip.id);
      if (existingIndex >= 0) {
        nextDb.payslipItems[existingIndex] = officialPayslip;
      } else {
        nextDb.payslipItems.push(officialPayslip);
      }
      nextDb.payslips = nextDb.payslips || [];
      const psIndex = nextDb.payslips.findIndex(p => p.id === officialPayslip.id);
      if (psIndex >= 0) {
        nextDb.payslips[psIndex] = officialPayslip;
      } else {
        nextDb.payslips.push(officialPayslip);
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "issue_official_payslip",
        entityType: "payslip",
        entityId: officialPayslip.id,
        after: {
          payslipNumber: officialPayslip.payslipNumber,
          userId: officialPayslip.userId,
          monthISO: officialPayslip.monthISO,
          version: officialPayslip.payrollVersion,
        },
      });

      return okResult(nextDb, officialPayslip);
    }

    case "voidPayslip": {
      const { id, reason } = command.payload || {};
      if (!id) {
        return { ok: false, message: "Payslip ID is required" };
      }

      const nextDb = structuredClone(db);
      nextDb.payslipItems = nextDb.payslipItems || [];

      const target = nextDb.payslipItems.find(p => p.id === id);
      if (!target) {
        return { ok: false, message: "Payslip not found" };
      }

      target.status = "VOIDED";
      target.isOfficial = false;
      target.voidedAtISO = nowISO();
      target.voidedReason = reason || "财务作废";

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "void_payslip",
        entityType: "payslip",
        entityId: id,
        reason,
      });

      return okResult(nextDb, target);
    }

    case "batchIssuePayslips": {
      const { monthISO, defaultPaymentDate, companySnapshot } = command.payload || {};
      if (!monthISO) {
        return { ok: false, message: "monthISO is required" };
      }

      const nextDb = structuredClone(db);
      nextDb.payslipItems = nextDb.payslipItems || [];
      const monthItems = (nextDb.payrollItems || []).filter(item => item.monthISO === monthISO);

      let issuedCount = 0;
      for (const item of monthItems) {
        const user = (nextDb.users || []).find(u => u.id === item.userId);
        if (!user) continue;

        // Clean month & user code for payslip number
        const cleanMonth = monthISO.replace("-", "");
        const code = (user.username || user.id || "EMP").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const existingForMonth = nextDb.payslipItems.filter(p => p.userId === item.userId && p.monthISO === monthISO);
        const version = existingForMonth.length + 1;
        const payslipNumber = `PAYSLIP-${cleanMonth}-${code}-V${version}`;

        // Mark previous as SUPERSEDED
        for (const prev of existingForMonth) {
          if (prev.status === "ISSUED" || prev.isOfficial) {
            prev.status = "SUPERSEDED";
            prev.isOfficial = false;
          }
        }

        const lines = item.lineItems || [];
        const earnings = lines.filter(l => l.category === "EARNING" || l.category === "ALLOWANCE" || l.category === "earnings");
        const deductions = lines.filter(l => l.category === "DEDUCTION" || l.category === "deductions");

        const effectivePaymentDate = item.paymentDate || defaultPaymentDate || null;

        const effectiveCompanySnapshot = companySnapshot || {
          name: nextDb.companyProfile?.companyNameZh || "CTHR 科技（泰国）有限公司",
          nameTh: nextDb.companyProfile?.companyNameTh || "บริษัท ซีทีเอชอาร์ เทคโนโลยี (ประเทศไทย) จำกัด",
          nameEn: nextDb.companyProfile?.companyNameEn || "CTHR Technology (Thailand) Co., Ltd.",
          taxId: nextDb.companyProfile?.taxId || "0105565012345",
          address: nextDb.companyProfile?.registeredAddressZh || "泰国曼谷孔提区素坤逸路 CTHR 大厦 18 层",
          addressTh: nextDb.companyProfile?.registeredAddressTh || "อาคาร ซีทีเอชอาร์ ทาวเวอร์ ชั้น 18 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพมหานคร 10110",
          branchName: nextDb.companyProfile?.branchType === "HEADQUARTERS"
            ? (nextDb.companyProfile?.branchNameZh || "曼谷总部")
            : (nextDb.companyProfile?.branchNameZh || `分店 ${nextDb.companyProfile?.branchNumber || ""}`),
          branchNameTh: nextDb.companyProfile?.branchType === "HEADQUARTERS"
            ? (nextDb.companyProfile?.branchNameTh || "สำนักงานใหญ่")
            : (nextDb.companyProfile?.branchNameTh || `สาขา ${nextDb.companyProfile?.branchNumber || ""}`),
          branchNumber: nextDb.companyProfile?.branchNumber,
          branchType: nextDb.companyProfile?.branchType,
          phone: nextDb.companyProfile?.phone,
          email: nextDb.companyProfile?.email,
          website: nextDb.companyProfile?.website,
          logoUrl: nextDb.companyProfile?.companyLogo || "",
          socialSecurityEmployerNumber: nextDb.companyProfile?.socialSecurityEmployerNumber,
        };

        const newPayslip = {
          id: createId("pslip"),
          payslipNumber,
          payrollRunId: item.payrollRunId,
          payrollItemId: item.id,
          payrollVersion: version,
          monthISO,
          userId: item.userId,
          status: "ISSUED",
          companySnapshot: effectiveCompanySnapshot,
          employeeSnapshot: {
            userId: user.id,
            employeeCode: user.username || user.id,
            name: user.name,
            department: user.department,
            position: user.title,
            branchName: effectiveCompanySnapshot.branchName || "曼谷总部",
            socialSecurityNumberMasked: user.socialSecurityNumber ? `***${user.socialSecurityNumber.slice(-4)}` : "—",
            taxIdMasked: (user.taxId || user.socialSecurityNumber) ? `***${(user.taxId || user.socialSecurityNumber).slice(-4)}` : "—",
            bankAccountMasked: user.bankAccountNumber ? `***${user.bankAccountNumber.slice(-4)}` : "—",
          },
          baseSalaryCents: item.baseSalaryCents,
          overtimePayCents: item.overtimePayCents,
          allowancesCents: item.allowancesCents ?? 0,
          grossEarningsCents: item.grossEarningsCents ?? (item.baseSalaryCents + item.overtimePayCents + (item.allowancesCents ?? 0)),
          deductionsCents: item.deductionsCents,
          netPayCents: item.netPayCents,
          earnings,
          deductions,
          approvedOtMinutes: item.approvedOtMinutes ?? 0,
          overtimeHourlyRateCents: user.overtimeHourlyRateCents || 5000,
          attendanceDetails: {
            totalLateMinutes: item.lateMinutes ?? 0,
            lateCount: (item.lateMinutes ?? 0) > 0 ? 1 : 0,
            lateDeductionCents: item.lateDeductionCents ?? 0,
            totalEarlyLeaveMinutes: item.earlyLeaveMinutes ?? 0,
            earlyLeaveCount: (item.earlyLeaveMinutes ?? 0) > 0 ? 1 : 0,
            earlyLeaveDeductionCents: item.earlyLeaveDeductionCents ?? 0,
            tempLeaveTotalMinutes: item.tempLeaveUnpaidMinutes ?? 0,
            tempLeavePaidMinutes: 0,
            tempLeaveUnpaidMinutes: item.tempLeaveUnpaidMinutes ?? 0,
            tempLeaveDeductionCents: item.tempLeaveDeductionCents ?? 0,
            unpaidLeaveDays: item.unpaidLeaveDays ?? 0,
            unpaidLeaveDeductionCents: item.unpaidLeaveDeductionCents ?? 0,
            missingDays: item.missingDays ?? 0,
            missingDeductionCents: item.missingDeductionCents ?? 0,
          },
          socialSecurityEmployeeCents: item.socialSecurityEmployeeCents ?? 0,
          socialSecurityEmployerCents: item.socialSecurityEmployerCents ?? 0,
          socialSecurityWageBaseCents: item.socialSecurityWageBaseCents,
          socialSecurityPolicySnapshot: item.socialSecurityPolicySnapshot,
          taxWithholdingCents: item.taxWithholdingCents ?? 0,
          taxPolicySnapshot: item.taxPolicySnapshot,
          taxCalculationSnapshot: item.taxCalculationSnapshot,
          isOfficial: true,
          paymentDate: effectivePaymentDate,
          issuedAtISO: nowISO(),
          createdAtISO: nowISO(),
        };

        nextDb.payslipItems.push(newPayslip);
        issuedCount++;
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "batch_issue_payslips",
        entityType: "payslip",
        entityId: monthISO,
        after: { issuedCount },
      });

      return okResult(nextDb, { issuedCount, monthISO });
    }

    case "createAttendanceLocation": {
      const payload = command.payload || {};
      const { name, code, branchId, latitude, longitude, radiusMeters, maxAccuracyMeters, address, description } = payload;
      if (!name || typeof name !== "string" || !name.trim()) {
        return { ok: false, message: "地点名称不能为空 / Location name is required" };
      }
      if (typeof latitude !== "number" || isNaN(latitude) || latitude < -90 || latitude > 90) {
        return { ok: false, message: "纬度无效 (-90 ~ 90) / Latitude must be between -90 and 90" };
      }
      if (typeof longitude !== "number" || isNaN(longitude) || longitude < -180 || longitude > 180) {
        return { ok: false, message: "经度无效 (-180 ~ 180) / Longitude must be between -180 and 180" };
      }

      const nextDb = structuredClone(db);
      nextDb.attendanceLocations = nextDb.attendanceLocations || [];

      const newLocation = {
        id: createId("loc"),
        companyId: "cthr_corp",
        branchId: branchId || undefined,
        name: name.trim(),
        code: (code || `LOC-${nextDb.attendanceLocations.length + 1}`).trim().toUpperCase(),
        latitude,
        longitude,
        radiusMeters: typeof radiusMeters === "number" && radiusMeters >= 50 && radiusMeters <= 1000 ? radiusMeters : 100,
        maxAccuracyMeters: typeof maxAccuracyMeters === "number" && maxAccuracyMeters >= 10 && maxAccuracyMeters <= 500 ? maxAccuracyMeters : 100,
        isActive: true,
        address: address?.trim() || undefined,
        description: description?.trim() || undefined,
        createdAtISO: nowISO(),
      };

      nextDb.attendanceLocations.push(newLocation);

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "ATTENDANCE_LOCATION_CREATED",
        entityType: "attendanceLocation",
        entityId: newLocation.id,
        after: newLocation,
      });

      return okResult(nextDb, newLocation);
    }

    case "updateAttendanceLocation": {
      const payload = command.payload || {};
      const { id, name, code, branchId, latitude, longitude, radiusMeters, maxAccuracyMeters, address, description, isActive } = payload;
      if (!id) {
        return { ok: false, message: "缺少地点 ID / Location ID required" };
      }

      const nextDb = structuredClone(db);
      nextDb.attendanceLocations = nextDb.attendanceLocations || [];
      const targetIndex = nextDb.attendanceLocations.findIndex(l => l.id === id);
      if (targetIndex === -1) {
        return { ok: false, message: "未找到考勤地点 / Location not found" };
      }

      const before = { ...nextDb.attendanceLocations[targetIndex] };
      const updated = {
        ...before,
        name: name !== undefined ? String(name).trim() : before.name,
        code: code !== undefined ? String(code).trim().toUpperCase() : before.code,
        branchId: branchId !== undefined ? branchId : before.branchId,
        latitude: typeof latitude === "number" && !isNaN(latitude) ? latitude : before.latitude,
        longitude: typeof longitude === "number" && !isNaN(longitude) ? longitude : before.longitude,
        radiusMeters: typeof radiusMeters === "number" && radiusMeters >= 50 && radiusMeters <= 1000 ? radiusMeters : before.radiusMeters,
        maxAccuracyMeters: typeof maxAccuracyMeters === "number" && maxAccuracyMeters >= 10 && maxAccuracyMeters <= 500 ? maxAccuracyMeters : before.maxAccuracyMeters,
        isActive: typeof isActive === "boolean" ? isActive : before.isActive,
        address: address !== undefined ? (address?.trim() || undefined) : before.address,
        description: description !== undefined ? (description?.trim() || undefined) : before.description,
        updatedAtISO: nowISO(),
      };

      nextDb.attendanceLocations[targetIndex] = updated;

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "ATTENDANCE_LOCATION_UPDATED",
        entityType: "attendanceLocation",
        entityId: id,
        before,
        after: updated,
      });

      return okResult(nextDb, updated);
    }

    case "setAttendanceLocationStatus": {
      const { id, isActive } = command.payload || {};
      if (!id) {
        return { ok: false, message: "缺少地点 ID / Location ID required" };
      }

      const nextDb = structuredClone(db);
      nextDb.attendanceLocations = nextDb.attendanceLocations || [];
      const target = nextDb.attendanceLocations.find(l => l.id === id);
      if (!target) {
        return { ok: false, message: "未找到考勤地点 / Location not found" };
      }

      const before = { ...target };
      target.isActive = Boolean(isActive);
      target.updatedAtISO = nowISO();

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: isActive ? "ATTENDANCE_LOCATION_ENABLED" : "ATTENDANCE_LOCATION_DISABLED",
        entityType: "attendanceLocation",
        entityId: id,
        before: { isActive: before.isActive },
        after: { isActive: target.isActive },
      });

      return okResult(nextDb, target);
    }

    case "deleteAttendanceLocation": {
      const { id } = command.payload || {};
      if (!id) {
        return { ok: false, message: "缺少地点 ID / Location ID required" };
      }

      const nextDb = structuredClone(db);
      nextDb.attendanceLocations = nextDb.attendanceLocations || [];
      const target = nextDb.attendanceLocations.find(l => l.id === id);
      if (!target) {
        return { ok: false, message: "未找到考勤地点 / Location not found" };
      }

      target.isActive = false;
      target.updatedAtISO = nowISO();

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "ATTENDANCE_LOCATION_DISABLED",
        entityType: "attendanceLocation",
        entityId: id,
        reason: "Location disabled/deleted by admin",
      });

      return okResult(nextDb, target);
    }

    case "setEmployeeLocationAssignment": {
      const { userId, primaryAttendanceLocationId, allowedAttendanceLocationIds } = command.payload || {};
      if (!userId) {
        return { ok: false, message: "缺少员工 ID / User ID required" };
      }

      const nextDb = structuredClone(db);
      const targetUser = (nextDb.users || []).find(u => u.id === userId);
      if (!targetUser) {
        return { ok: false, message: "员工不存在 / User not found" };
      }

      const before = {
        primaryAttendanceLocationId: targetUser.primaryAttendanceLocationId,
        allowedAttendanceLocationIds: targetUser.allowedAttendanceLocationIds,
      };

      targetUser.primaryAttendanceLocationId = primaryAttendanceLocationId || undefined;
      targetUser.allowedAttendanceLocationIds = Array.isArray(allowedAttendanceLocationIds)
        ? allowedAttendanceLocationIds
        : undefined;

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "EMPLOYEE_LOCATION_ASSIGNMENT_CHANGED",
        entityType: "user",
        entityId: userId,
        before,
        after: {
          primaryAttendanceLocationId: targetUser.primaryAttendanceLocationId,
          allowedAttendanceLocationIds: targetUser.allowedAttendanceLocationIds,
        },
      });

      return okResult(nextDb, sanitizeUser(targetUser));
    }

    case "updateCompanyProfile": {
      const payload = command.payload || {};
      const {
        companyNameTh,
        companyNameZh,
        companyNameEn,
        taxId,
        branchType,
        branchNumber,
        branchNameTh,
        branchNameZh,
        registeredAddressTh,
        registeredAddressZh,
        phone,
        email,
        website,
        companyLogo,
        socialSecurityEmployerNumber,
      } = payload;

      if (!companyNameTh || !companyNameTh.trim()) {
        return { ok: false, message: "泰文公司名称不能为空 / Company name (Thai) is required" };
      }
      if (!companyNameZh || !companyNameZh.trim()) {
        return { ok: false, message: "中文公司名称不能为空 / Company name (Chinese) is required" };
      }
      if (!taxId || !taxId.trim()) {
        return { ok: false, message: "企业税号不能为空 / Tax ID is required" };
      }

      const nextDb = structuredClone(db);
      const before = nextDb.companyProfile || null;

      const updatedProfile = {
        companyNameTh: companyNameTh.trim(),
        companyNameZh: companyNameZh.trim(),
        companyNameEn: (companyNameEn || "").trim(),
        taxId: taxId.trim(),
        branchType: branchType === "BRANCH" ? "BRANCH" : "HEADQUARTERS",
        branchNumber: branchType === "BRANCH" ? (branchNumber || "00001").trim() : "00000",
        branchNameTh: branchNameTh?.trim() || (branchType === "BRANCH" ? `สาขา ${branchNumber || ""}` : "สำนักงานใหญ่"),
        branchNameZh: branchNameZh?.trim() || (branchType === "BRANCH" ? `分店 ${branchNumber || ""}` : "曼谷总部"),
        registeredAddressTh: (registeredAddressTh || "").trim(),
        registeredAddressZh: (registeredAddressZh || "").trim(),
        phone: (phone || "").trim(),
        email: (email || "").trim(),
        website: website?.trim() || undefined,
        companyLogo: companyLogo || undefined,
        socialSecurityEmployerNumber: socialSecurityEmployerNumber?.trim() || undefined,
        updatedAtISO: nowISO(),
        updatedByUserId: sessionContext.userId,
      };

      nextDb.companyProfile = updatedProfile;

      const changedFields = [];
      if (before) {
        for (const key of Object.keys(updatedProfile)) {
          if (key !== "updatedAtISO" && key !== "updatedByUserId") {
            if (before[key] !== updatedProfile[key]) {
              changedFields.push(key);
            }
          }
        }
      }

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: sessionContext.role,
        action: "COMPANY_PROFILE_UPDATED",
        entityType: "companyProfile",
        entityId: "main",
        before,
        after: updatedProfile,
        reason: changedFields.length > 0 ? `Updated fields: ${changedFields.join(", ")}` : "Company profile updated",
      });

      return okResult(nextDb, updatedProfile);
    }

    case "saveHandbookDraft": {
      const callerRole = sessionContext.role;
      if (callerRole !== "admin") {
        return { ok: false, message: "仅管理员有权编辑和保存员工守则草稿" };
      }

      const input = command.payload || {};
      const nextDb = structuredClone(db);
      if (!nextDb.handbookVersions || nextDb.handbookVersions.length === 0) {
        nextDb.handbookVersions = structuredClone(DEFAULT_HANDBOOK_VERSIONS);
      }

      const draft = {
        version: input.version || "V1.3",
        effectiveDate: input.effectiveDate || new Date().toISOString().slice(0, 10),
        changeSummary: input.changeSummary || "",
        changeSummaryTh: input.changeSummaryTh || "",
        sections: Array.isArray(input.sections) && input.sections.length > 0 ? input.sections : structuredClone(DEFAULT_HANDBOOK_SECTIONS),
        updatedAtISO: nowISO(),
        updatedByUserId: sessionContext.userId,
      };

      nextDb.handbookDraft = draft;

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: "admin",
        action: "HANDBOOK_DRAFT_UPDATED",
        entityType: "handbookDraft",
        entityId: draft.version,
        after: {
          version: draft.version,
          effectiveDate: draft.effectiveDate,
          changeSummary: draft.changeSummary,
          sectionCount: draft.sections.length,
        },
        reason: "Admin updated handbook draft",
      });

      return okResult(nextDb, draft);
    }

    case "publishHandbookVersion": {
      const callerRole = sessionContext.role;
      if (callerRole !== "admin") {
        return { ok: false, message: "仅管理员有权发布员工守则新版本" };
      }

      const { version, effectiveDate, changeSummary, changeSummaryTh, sections } = command.payload || {};
      if (!version || !version.trim()) {
        return { ok: false, message: "发布新版本必须指定版本号（如 V1.3）" };
      }
      if (!effectiveDate || !effectiveDate.trim()) {
        return { ok: false, message: "发布新版本必须指定生效日期" };
      }
      if (!changeSummary || !changeSummary.trim()) {
        return { ok: false, message: "发布新版本必须填写更新说明" };
      }
      if (!Array.isArray(sections) || sections.length === 0) {
        return { ok: false, message: "员工守则必须包含至少一个章节" };
      }

      const nextDb = structuredClone(db);
      if (!nextDb.handbookVersions || nextDb.handbookVersions.length === 0) {
        nextDb.handbookVersions = structuredClone(DEFAULT_HANDBOOK_VERSIONS);
      }

      // Archive previous active versions
      nextDb.handbookVersions = nextDb.handbookVersions.map(v => ({
        ...v,
        status: "ARCHIVED",
      }));

      const newVersion = {
        id: `hb_${version.toLowerCase().replace(/[^a-z0-9]/g, "_")}_${Date.now()}`,
        version: version.trim(),
        status: "ACTIVE",
        effectiveDate: effectiveDate.trim(),
        changeSummary: changeSummary.trim(),
        changeSummaryTh: changeSummaryTh?.trim() || undefined,
        sections: structuredClone(sections),
        publishedAtISO: nowISO(),
        publishedBy: sessionContext.userId,
        publishedByUserId: sessionContext.userId,
        createdAtISO: nowISO(),
      };

      nextDb.handbookVersions.unshift(newVersion);
      nextDb.handbookDraft = null;

      // Notify active employees
      appendNotificationForActiveEmployees(nextDb, user => ({
        userId: user.id,
        type: "announcement_published",
        title: `《员工守则》已发布新版本 (${newVersion.version})`,
        body: `生效日期：${newVersion.effectiveDate}。更新说明：${newVersion.changeSummary}。请及时前往员工守则模块阅读并确认。`,
        relatedType: "announcement",
        relatedId: newVersion.id,
      }));

      addAuditLog(nextDb, {
        actorUserId: sessionContext.userId,
        actorRole: "admin",
        action: "HANDBOOK_VERSION_PUBLISHED",
        entityType: "handbookVersion",
        entityId: newVersion.id,
        after: {
          version: newVersion.version,
          effectiveDate: newVersion.effectiveDate,
          changeSummary: newVersion.changeSummary,
          sectionCount: newVersion.sections.length,
          publishedAtISO: newVersion.publishedAtISO,
        },
        reason: `Published handbook version ${newVersion.version}`,
      });

      return okResult(nextDb, newVersion);
    }

    case "acknowledgeHandbook": {
      const { handbookVersionId, handbookVersion } = command.payload || {};
      if (!handbookVersionId && !handbookVersion) {
        return { ok: false, message: "确认员工守则须指定版本ID或版本号" };
      }

      const nextDb = structuredClone(db);
      if (!nextDb.handbookVersions || nextDb.handbookVersions.length === 0) {
        nextDb.handbookVersions = structuredClone(DEFAULT_HANDBOOK_VERSIONS);
      }
      if (!nextDb.handbookAcknowledgements) {
        nextDb.handbookAcknowledgements = [];
      }

      const targetVersion = nextDb.handbookVersions.find(
        v => v.id === handbookVersionId || v.version === handbookVersion
      ) || nextDb.handbookVersions.find(v => v.status === "ACTIVE") || nextDb.handbookVersions[0];

      if (!targetVersion) {
        return { ok: false, message: "未找到指定的员工守则版本" };
      }

      const currentUserId = sessionContext.userId;
      if (!currentUserId) {
        return { ok: false, message: "未登录用户无法确认员工守则" };
      }

      // Check if already acknowledged
      const existing = nextDb.handbookAcknowledgements.find(
        a => (a.userId === currentUserId || a.employeeId === currentUserId) &&
             (a.handbookVersionId === targetVersion.id || a.handbookVersion === targetVersion.version)
      );
      if (existing) {
        return okResult(nextDb, existing);
      }

      const ack = {
        id: createId("hback"),
        userId: currentUserId,
        employeeId: currentUserId,
        handbookVersionId: targetVersion.id,
        handbookVersion: targetVersion.version,
        acknowledgedAtISO: nowISO(),
        ip: sessionContext.ip || undefined,
        userAgent: sessionContext.userAgent || undefined,
      };

      nextDb.handbookAcknowledgements.unshift(ack);

      addAuditLog(nextDb, {
        actorUserId: currentUserId,
        actorRole: sessionContext.role,
        action: "HANDBOOK_ACKNOWLEDGED",
        entityType: "handbookAcknowledgement",
        entityId: ack.id,
        after: {
          userId: currentUserId,
          handbookVersionId: targetVersion.id,
          handbookVersion: targetVersion.version,
          acknowledgedAtISO: ack.acknowledgedAtISO,
        },
        reason: `Employee acknowledged handbook ${targetVersion.version}`,
      });

      return okResult(nextDb, ack);
    }

    default:
      throw new Error(`Unsupported command: ${command?.type ?? "unknown"}`);
  }
}

export const DEFAULT_HANDBOOK_SECTIONS = [
  {
    id: "work_hours",
    title: "1. 工作时间",
    titleTh: "1. เวลาทำงาน",
    content: "标准工作时间为周一至周五 09:00 - 18:00，午休时间 12:00 - 13:00。员工须按时出勤，保持良好工作秩序。",
    contentTh: "เวลาทำงานมาตรฐานคือ วันจันทร์ถึงวันศุกร์ 09:00 - 18:00 พักกลางวัน 12:00 - 13:00 พนักงานต้องมาทำงานตรงเวลาและรักษาความเป็นระเบียบเรียบร้อย",
  },
  {
    id: "clock_in",
    title: "2. 考勤打卡",
    titleTh: "2. การตอกบัตรเข้า-ออกงาน",
    content: "每日上下班须在公司允许的 GPS 有效范围内进行手机打卡。严禁代打卡，系统定期校验位置与出勤记录。",
    contentTh: "ต้องทำการลงเวลาเข้า-ออกงานทุกวันผ่านมือถือภายในรัศมี GPS ที่บริษัทกำหนด ห้ามลงเวลาแทนกันโดยเด็ดขาด ระบบจะตรวจสอบตำแหน่งและประวัติการเข้างานอย่างสม่ำเสมอ",
  },
  {
    id: "late_early",
    title: "3. 迟到与早退",
    titleTh: "3. การมาสายและการออกก่อนเวลา",
    content: "上班时间后 1-30 分钟视为迟到；下班前擅自离开视为早退。未办理请假手续缺勤超过 2 小时视为旷工。",
    contentTh: "การเข้างานหลังเวลาทำงาน 1-30 นาทีถือว่ามาสาย การออกจากงานก่อนเวลาโดยไม่ได้รับอนุญาตถือว่าออกก่อนเวลา การขาดงานเกิน 2 ชั่วโมงโดยไม่ได้ยื่นใบลาถือเป็นการขาดงาน (ละทิ้งหน้าที่)",
  },
  {
    id: "overtime",
    title: "4. 加班管理",
    titleTh: "4. การทำงานล่วงเวลา (OT)",
    content: "加班费按 50 THB/小时实际分钟核算（公式：分钟 / 60 × 50）。加班须事先申请并打卡记录，经管理员核准后结算。",
    contentTh: "ค่าล่วงเวลาคำนวณตามนาทีจริงในอัตรา 50 บาท/ชั่วโมง (สูตร: นาที / 60 × 50) ต้องยื่นขอทำ OT ล่วงหน้าและบันทึกเวลา และจะคำนวณเงินเมื่อผู้ดูแลอนุมัติแล้วเท่านั้น",
  },
  {
    id: "leave",
    title: "5. 请假制度",
    titleTh: "5. ระเบียบการลา",
    content: "包含年假、病假、事假与临时请假。带薪年假按月度额度计算并支持结转，事假与无薪假将依天数在当月工资中扣除。",
    contentTh: "ครอบคลุมการลาพักร้อน ลาป่วย ลากิจ และการลาชั่วคราว วันลาพักร้อนที่ได้รับค่าจ้างคำนวณเป็นโควตารายเดือนและสามารถยกยอดได้ การลากิจและการลาไม่รับค่าจ้างจะถูกหักตามจำนวนวันในเงินเดือนเดือนนั้น",
  },
  {
    id: "payroll",
    title: "6. 工资发放",
    titleTh: "6. การจ่ายเงินเดือน",
    content: "每月固定周期结算上一周期考勤与工资。实发工资 = 基本工资 + 加班费 + 补贴 - 考勤扣款 - 社保 - 个税代扣。",
    contentTh: "คำนวณรอบการเข้างานและเงินเดือนของรอบที่แล้วในรอบประจำเดือน เงินเดือนสุทธิ = เงินเดือนพื้นฐาน + ค่าล่วงเวลา + เบี้ยเลี้ยง/สวัสดิการ - เงินหักการเข้างาน - ประกันสังคม - ภาษีหัก ณ ที่จ่าย",
  },
  {
    id: "discipline",
    title: "7. 工作纪律",
    titleTh: "7. วินัยในการทำงาน",
    content: "工作时间内严禁从事与工作无关的活动，妥善保管公司财物及商业机密，积极协作维护团队氛围。",
    contentTh: "ห้ามทำกิจกรรมที่ไม่เกี่ยวข้องกับงานในเวลาทำงานโดยเด็ดขาด รักษาทรัพย์สินของบริษัทและความลับทางการค้าอย่างเหมาะสม ร่วมมือกันสร้างบรรยากาศที่ดีในการทำงาน",
  },
  {
    id: "rewards",
    title: "8. 奖惩条例",
    titleTh: "8. การให้รางวัลและการลงโทษ",
    content: "全勤表现优良者可获得全勤奖励；严重违纪或旷工者将按公司制度进行通报批评或依法扣发补贴。",
    contentTh: "พนักงานที่มาทำงานครบถ้วนไม่ขาดสายจะได้รับรางวัลเบี้ยขยัน ผู้ที่ฝ่าฝืนวินัยร้ายแรงหรือขาดงานจะถูกตักเตือนหรือหักเงินช่วยเหลือตามระเบียบของบริษัท",
  },
  {
    id: "resignation",
    title: "9. 离职手续",
    titleTh: "9. ระเบียบการลาออก",
    content: "员工主动离职须提前 30 天提交书面申请并完成工作交接与财务结算。",
    contentTh: "พนักงานที่ประสงค์จะลาออกต้องยื่นใบลาออกล่วงหน้าอย่างน้อย 30 วันเป็นลายลักษณ์อักษร พร้อมส่งมอบงานและเคลียร์บัญชีการเงินให้เรียบร้อย",
  },
];

export const DEFAULT_HANDBOOK_VERSIONS = [
  {
    id: "hb_v1_2",
    version: "V1.2",
    status: "ACTIVE",
    effectiveDate: "2026-08-01",
    changeSummary: "初始发布企业正式员工守则规范",
    changeSummaryTh: "ประกาศใช้คู่มือและระเบียบปฏิบัติสำหรับพนักงานอย่างเป็นทางการ",
    sections: DEFAULT_HANDBOOK_SECTIONS,
    publishedAtISO: "2026-08-01T00:00:00.000Z",
    publishedBy: "admin",
    publishedByUserId: "u_admin",
    createdAtISO: "2026-08-01T00:00:00.000Z",
  },
];

export {
  calculateOvertimePayCents,
  recalculatePayrollItemTotals,
  synthesizeLineItemsForPayrollItem,
  ensureLeaveBalanceForMonth,
};
