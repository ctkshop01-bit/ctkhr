import type { EmploymentType } from "../types/domain.js";

export const COMPANY_OT_HOURLY_RATE_THB = 50;
export const COMPANY_OT_HOURLY_RATE_CENTS = 5000;

/**
 * Official Company Overtime Pay calculation:
 * Formula: OT_PAY = (approvedOtMinutes / 60) * 50 THB (5000 cents/hr)
 */
export function calculateOvertimePayCents(approvedOtMinutes: number, hourlyRateCents = COMPANY_OT_HOURLY_RATE_CENTS): number {
  if (!approvedOtMinutes || approvedOtMinutes <= 0) return 0;
  return Math.round((approvedOtMinutes / 60) * hourlyRateCents);
}

/**
 * Temporary Leave deduction calculation for unpaid minutes
 */
export function calculateTemporaryLeaveDeductionCents(
  unpaidMinutes: number,
  dailySalaryCents: number,
  workMinutesPerDay = 480,
): number {
  if (!unpaidMinutes || unpaidMinutes <= 0) return 0;
  return Math.round(unpaidMinutes * (dailySalaryCents / workMinutesPerDay));
}

export type ComputeMonthlyLeaveDeductionInput = {
  baseSalaryCents: number;
  employmentType: EmploymentType;
  monthlyPaidLeaveDays: number;
  approvedLeaveDays: number;
  missingDays: number;
};

export function computeMonthlyLeaveDeduction(input: ComputeMonthlyLeaveDeductionInput) {
  const dailySalaryCents = Math.round(input.baseSalaryCents / 26);
  const paidQuota = input.employmentType === "regular" ? Math.max(0, input.monthlyPaidLeaveDays) : 0;
  const paidLeaveDays = Math.min(input.approvedLeaveDays, paidQuota);
  const unpaidLeaveDays = Math.max(0, input.approvedLeaveDays - paidLeaveDays);
  const unpaidLeaveDeductionCents = unpaidLeaveDays * dailySalaryCents;
  const missingDeductionCents = input.missingDays * dailySalaryCents;

  return {
    dailySalaryCents,
    paidLeaveDays,
    unpaidLeaveDays,
    unpaidLeaveDeductionCents,
    missingDeductionCents,
    deductionCents: unpaidLeaveDeductionCents + missingDeductionCents,
  };
}

