import type {
  PayrollItem,
  User,
  PayslipItem,
  PayslipStatus,
  PayslipCompanySnapshot,
  PayslipEmployeeSnapshot,
  PayslipAttendanceDetailSnapshot,
  PayslipOvertimeDetailItem,
  OvertimeRequest,
  CompanyProfile,
} from "../types/domain.js";
import { createId, nowISO } from "../utils/core.js";

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  companyNameTh: "บริษัท ซีทีเอชอาร์ เทคโนโลยี (ประเทศไทย) จำกัด",
  companyNameZh: "CTHR 科技（泰国）有限公司",
  companyNameEn: "CTHR Technology (Thailand) Co., Ltd.",
  taxId: "0105565012345",
  branchType: "HEADQUARTERS",
  branchNumber: "00000",
  branchNameTh: "สำนักงานใหญ่",
  branchNameZh: "曼谷总部",
  registeredAddressTh: "อาคาร ซีทีเอชอาร์ ทาวเวอร์ ชั้น 18 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพมหานคร 10110",
  registeredAddressZh: "泰国曼谷孔提区素坤逸路 CTHR 大厦 18 层 邮编 10110",
  phone: "+66 2 123 4567",
  email: "contact@ctkhr.co.th",
  website: "https://www.ctkhronline.com",
  companyLogo: "",
  socialSecurityEmployerNumber: "1055650123",
};

export function companyProfileToSnapshot(profile?: CompanyProfile): PayslipCompanySnapshot {
  const p = profile || DEFAULT_COMPANY_PROFILE;
  return {
    name: p.companyNameZh || p.companyNameEn || "CTHR 科技（泰国）有限公司",
    nameTh: p.companyNameTh || "บริษัท ซีทีเอชอาร์ เทคโนโลยี (ประเทศไทย) จำกัด",
    nameEn: p.companyNameEn || "CTHR Technology (Thailand) Co., Ltd.",
    taxId: p.taxId || "0105565012345",
    address: p.registeredAddressZh || "泰国曼谷孔提区素坤逸路 CTHR 大厦 18 层",
    addressTh: p.registeredAddressTh || "อาคาร ซีทีเอชอาร์ ทาวเวอร์ ชั้น 18 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพมหานคร 10110",
    branchName: p.branchType === "HEADQUARTERS"
      ? (p.branchNameZh || "曼谷总部")
      : (p.branchNameZh || `分店 ${p.branchNumber || ""}`),
    branchNameTh: p.branchType === "HEADQUARTERS"
      ? (p.branchNameTh || "สำนักงานใหญ่")
      : (p.branchNameTh || `สาขา ${p.branchNumber || ""}`),
    branchNumber: p.branchNumber,
    branchType: p.branchType,
    phone: p.phone,
    email: p.email,
    website: p.website,
    logoUrl: p.logoUrl || p.companyLogo || "",
    socialSecurityEmployerNumber: p.socialSecurityEmployerNumber,
  };
}

export const DEFAULT_COMPANY_SNAPSHOT: PayslipCompanySnapshot = companyProfileToSnapshot(DEFAULT_COMPANY_PROFILE);

/**
 * Mask sensitive data for privacy (Section 34, 35)
 */
export function maskIdentifier(val?: string, visibleDigits: number = 4): string {
  if (!val) return "—";
  const clean = val.trim();
  if (clean.length <= visibleDigits) return clean;
  const maskedLength = clean.length - visibleDigits;
  return "*".repeat(maskedLength) + clean.slice(-visibleDigits);
}

/**
 * Generates authoritative Payslip number: PAYSLIP-{YEAR}{MONTH}-{EMP_CODE}-V{VERSION}
 */
export function generatePayslipNumber(
  monthISO: string,
  user: Partial<User>,
  version: number = 1
): string {
  const cleanMonth = monthISO.replace("-", "");
  const code = (user.username || user.id || "EMP").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `PAYSLIP-${cleanMonth}-${code}-V${version}`;
}

/**
 * Build snapshot from existing locked/approved or preview PayrollItem
 * Strictly reads from payroll item and line items without recalculating attendance/OT/SSO/tax
 */
export function buildPayslipSnapshot(params: {
  payrollItem: PayrollItem;
  user: User;
  payrollVersion?: number;
  payrollRunId?: string;
  isOfficial?: boolean;
  status?: PayslipStatus;
  companySnapshot?: PayslipCompanySnapshot;
  overtimeRequests?: OvertimeRequest[];
}): PayslipItem {
  const {
    payrollItem,
    user,
    payrollVersion = 1,
    payrollRunId = payrollItem.payrollRunId,
    isOfficial = Boolean(payrollItem.isLocked || payrollItem.status === "LOCKED" || payrollItem.status === "PAID"),
    status = isOfficial ? "ISSUED" : "PREVIEW",
    companySnapshot = DEFAULT_COMPANY_SNAPSHOT,
    overtimeRequests = [],
  } = params;

  const lines = payrollItem.lineItems || [];
  const earnings = lines.filter(
    l => l.category === "EARNING" || l.category === "ALLOWANCE" || l.category === "earnings"
  );
  const deductions = lines.filter(
    l => l.category === "DEDUCTION" || l.category === "deductions"
  );

  const employeeSnapshot: PayslipEmployeeSnapshot = {
    userId: user.id,
    employeeCode: user.username || user.id,
    name: user.name,
    department: user.department,
    position: user.title,
    branchName: companySnapshot.branchName,
    socialSecurityNumberMasked: maskIdentifier(user.socialSecurityNumber, 4),
    taxIdMasked: maskIdentifier(user.socialSecurityNumber, 4),
    bankAccountMasked: maskIdentifier(user.bankAccountNumber, 4),
  };

  // Build attendance detail snapshot from PayrollItem properties
  const attendanceDetails: PayslipAttendanceDetailSnapshot = {
    totalLateMinutes: payrollItem.lateMinutes ?? 0,
    lateCount: (payrollItem.lateMinutes ?? 0) > 0 ? 1 : 0,
    lateDeductionCents: payrollItem.lateDeductionCents ?? 0,
    totalEarlyLeaveMinutes: payrollItem.earlyLeaveMinutes ?? 0,
    earlyLeaveCount: (payrollItem.earlyLeaveMinutes ?? 0) > 0 ? 1 : 0,
    earlyLeaveDeductionCents: payrollItem.earlyLeaveDeductionCents ?? 0,
    tempLeaveTotalMinutes: payrollItem.tempLeaveUnpaidMinutes ?? 0,
    tempLeavePaidMinutes: 0,
    tempLeaveUnpaidMinutes: payrollItem.tempLeaveUnpaidMinutes ?? 0,
    tempLeaveDeductionCents: payrollItem.tempLeaveDeductionCents ?? 0,
    unpaidLeaveDays: payrollItem.unpaidLeaveDays ?? 0,
    unpaidLeaveDeductionCents: payrollItem.unpaidLeaveDeductionCents ?? 0,
    missingDays: payrollItem.missingDays ?? 0,
    missingDeductionCents: payrollItem.missingDeductionCents ?? 0,
  };

  // Map overtime request breakdown
  const monthOTs = overtimeRequests.filter(
    r => r.userId === user.id && r.status === "approved"
  );
  const overtimeDetails: PayslipOvertimeDetailItem[] = monthOTs.map(r => ({
    id: r.id,
    dateISO: r.startISO.split("T")[0] || payrollItem.monthISO,
    startHM: r.startISO.split("T")[1]?.slice(0, 5) || "18:00",
    endHM: r.endISO.split("T")[1]?.slice(0, 5) || "19:00",
    actualMinutes: r.actualMinutes || (r.hours ? Math.round(r.hours * 60) : 0),
    approvedMinutes: r.approvedMinutes || (r.hours ? Math.round(r.hours * 60) : 0),
    rateCentsPerHour: r.hourlyRateCents || 5000,
    amountCents: r.overtimePayCents || 0,
    reason: r.reason,
  }));

  const payslipNumber = generatePayslipNumber(payrollItem.monthISO, user, payrollVersion);

  return {
    id: createId("pslip"),
    payslipNumber,
    payrollRunId,
    payrollItemId: payrollItem.id,
    payrollVersion,
    monthISO: payrollItem.monthISO,
    userId: user.id,
    status,
    companySnapshot,
    employeeSnapshot,
    baseSalaryCents: payrollItem.baseSalaryCents,
    overtimePayCents: payrollItem.overtimePayCents,
    allowancesCents: payrollItem.allowancesCents ?? 0,
    grossEarningsCents: payrollItem.grossEarningsCents ?? (payrollItem.baseSalaryCents + payrollItem.overtimePayCents + (payrollItem.allowancesCents ?? 0)),
    deductionsCents: payrollItem.deductionsCents,
    netPayCents: payrollItem.netPayCents,
    earnings,
    deductions,
    approvedOtMinutes: payrollItem.approvedOtMinutes ?? 0,
    overtimeHourlyRateCents: user.overtimeHourlyRateCents || 5000,
    overtimeDetails,
    attendanceDetails,
    socialSecurityEmployeeCents: payrollItem.socialSecurityEmployeeCents ?? 0,
    socialSecurityEmployerCents: payrollItem.socialSecurityEmployerCents ?? 0,
    socialSecurityWageBaseCents: payrollItem.socialSecurityWageBaseCents,
    socialSecurityPolicySnapshot: payrollItem.socialSecurityPolicySnapshot,
    taxWithholdingCents: payrollItem.taxWithholdingCents ?? 0,
    taxPolicySnapshot: payrollItem.taxPolicySnapshot,
    taxCalculationSnapshot: payrollItem.taxCalculationSnapshot,
    isOfficial,
    paymentDate: payrollItem.paymentDate || null,
    issuedAtISO: isOfficial ? nowISO() : undefined,
    createdAtISO: nowISO(),
  };
}
