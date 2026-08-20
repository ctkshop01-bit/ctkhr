import { synthesizeLineItemsForPayrollItem } from "./security.mjs";

export function transformAppDbToPgSchema(db) {
  if (!db) {
    throw new Error("AppDb snapshot is required");
  }

  const rawUsers = db.users || [];
  const rawPayrollItems = db.payrollItems || [];
  const rawPayrollLineItems = db.payrollLineItems || [];

  const pgUsers = rawUsers.map(u => ({
    id: u.id,
    username: u.username,
    password_hash: u.passwordHash || null,
    name: u.name,
    role: u.role,
    department: u.department || null,
    title: u.title || null,
    base_salary_cents: u.baseSalaryCents || 0,
    overtime_hourly_rate_cents: u.overtimeHourlyRateCents ?? null,
    weekly_off_days: u.weeklyOffDays || [],
    employment_type: u.employmentType || null,
    monthly_paid_leave_days: u.monthlyPaidLeaveDays ?? null,
    status: u.status || "active",
    created_at_iso: u.createdAtISO || new Date().toISOString(),
    failed_login_count: u.failedLoginCount || 0,
    locked_until_iso: u.lockedUntilISO || null,
  }));

  const pgPayrollItems = rawPayrollItems.map(p => ({
    id: p.id,
    user_id: p.userId,
    month_iso: p.monthISO,
    base_salary_cents: p.baseSalaryCents,
    overtime_pay_cents: p.overtimePayCents,
    paid_leave_days: p.paidLeaveDays ?? 0,
    unpaid_leave_days: p.unpaidLeaveDays ?? 0,
    unpaid_leave_deduction_cents: p.unpaidLeaveDeductionCents ?? 0,
    missing_days: p.missingDays ?? 0,
    missing_deduction_cents: p.missingDeductionCents ?? 0,
    deductions_cents: p.deductionsCents,
    net_pay_cents: p.netPayCents,
    generated_at_iso: p.generatedAtISO,
    is_locked: Boolean(p.isLocked),
    locked_at_iso: p.lockedAtISO || null,
    locked_by_user_id: p.lockedByUserId || null,
    lock_reason: p.lockReason || null,
  }));

  const pgPayrollLineItems = [];
  for (const item of rawPayrollItems) {
    const lineItems = synthesizeLineItemsForPayrollItem(item, rawPayrollLineItems);
    for (const li of lineItems) {
      pgPayrollLineItems.push({
        id: li.id,
        payroll_item_id: item.id,
        user_id: item.userId,
        month_iso: item.monthISO,
        type: li.type,
        category: li.category,
        title: li.title,
        amount_cents: li.amountCents,
        is_auto_calculated: li.isAutoCalculated,
        adjustment_reason: li.adjustmentReason || null,
        adjusted_by_user_id: li.adjustedByUserId || null,
        created_at_iso: li.createdAtISO || item.generatedAtISO,
        updated_at_iso: li.updatedAtISO || null,
      });
    }
  }

  return {
    usersCount: pgUsers.length,
    payrollItemsCount: pgPayrollItems.length,
    payrollLineItemsCount: pgPayrollLineItems.length,
    pgUsers,
    pgPayrollItems,
    pgPayrollLineItems,
  };
}
