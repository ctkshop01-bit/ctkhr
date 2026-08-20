/**
 * CTHR V2.1 — Cloud SQL PostgreSQL Migration Readiness & Reconciliation Engine
 * PHASE 1 ARTIFACT (Design & Verification Mode — No live execution)
 */

import { createHash } from "node:crypto";

export const MIGRATION_ORDER = [
  "1_company_profiles",
  "2_attendance_locations",
  "3_users",
  "4_company_shift_configs",
  "5_shift_schedules",
  "6_deduction_rules",
  "7_social_security_policies",
  "8_thailand_tax_policies",
  "9_employee_tax_profiles",
  "10_leave_policy_settings",
  "11_leave_balances",
  "12_leave_requests",
  "13_overtime_requests",
  "14_clock_events",
  "15_attendance_daily",
  "16_payroll_runs",
  "17_payroll_items",
  "18_payroll_line_items",
  "19_payslips",
  "20_tasks",
  "21_task_assignees",
  "22_performance_monthly_summaries",
  "23_announcements",
  "24_announcement_reads",
  "25_notifications",
  "26_sessions",
  "27_audit_logs",
];

export function computeDbChecksums(db) {
  const users = db.users || [];
  const employees = users.filter(u => u.role === "employee");
  const locations = db.attendanceLocations || [];
  const auditLogs = db.auditLogs || [];
  const leaveBalances = db.leaveBalances || [];
  const payrollRuns = db.payrollRuns || [];
  const payrollItems = db.payrollItems || [];

  const employeeIds = employees.map(e => e.id).sort();
  const employeeHash = createHash("sha256").update(JSON.stringify(employeeIds)).digest("hex");

  const totalBaseSalaryCents = users.reduce((sum, u) => sum + (BigInt(u.baseSalaryCents || 0)), 0n);
  const totalPayrollGrossCents = payrollItems.reduce((sum, p) => sum + (BigInt(p.grossEarningsCents || 0)), 0n);
  const totalPayrollDeductionCents = payrollItems.reduce((sum, p) => sum + (BigInt(p.deductionsCents || 0)), 0n);
  const totalPayrollNetCents = payrollItems.reduce((sum, p) => sum + (BigInt(p.netPayCents || 0)), 0n);

  return {
    usersCount: users.length,
    employeesCount: employees.length,
    locationsCount: locations.length,
    auditLogsCount: auditLogs.length,
    leaveBalancesCount: leaveBalances.length,
    payrollRunsCount: payrollRuns.length,
    payrollItemsCount: payrollItems.length,
    clockEventsCount: (db.clockEvents || []).length,
    dailyAttendanceCount: (db.attendanceDaily || []).length,
    leaveRequestsCount: (db.leaveRequests || []).length,
    overtimeRequestsCount: (db.overtimeRequests || []).length,
    employeeIdHash: employeeHash,
    totalBaseSalaryCents: totalBaseSalaryCents.toString(),
    totalPayrollGrossCents: totalPayrollGrossCents.toString(),
    totalPayrollDeductionCents: totalPayrollDeductionCents.toString(),
    totalPayrollNetCents: totalPayrollNetCents.toString(),
  };
}

export function validateReconciliation(sourceMetrics, targetMetrics) {
  const failures = [];

  if (sourceMetrics.usersCount !== targetMetrics.usersCount) {
    failures.push(`Users count mismatch: source=${sourceMetrics.usersCount}, target=${targetMetrics.usersCount}`);
  }
  if (sourceMetrics.employeesCount !== targetMetrics.employeesCount) {
    failures.push(`Employees count mismatch: source=${sourceMetrics.employeesCount}, target=${targetMetrics.employeesCount}`);
  }
  if (sourceMetrics.locationsCount !== targetMetrics.locationsCount) {
    failures.push(`Locations count mismatch: source=${sourceMetrics.locationsCount}, target=${targetMetrics.locationsCount}`);
  }
  if (sourceMetrics.employeeIdHash !== targetMetrics.employeeIdHash) {
    failures.push(`Employee ID Hash mismatch: source=${sourceMetrics.employeeIdHash}, target=${targetMetrics.employeeIdHash}`);
  }
  if (sourceMetrics.totalBaseSalaryCents !== targetMetrics.totalBaseSalaryCents) {
    failures.push(`Base salary total mismatch: source=${sourceMetrics.totalBaseSalaryCents}, target=${targetMetrics.totalBaseSalaryCents}`);
  }
  if (sourceMetrics.auditLogsCount !== targetMetrics.auditLogsCount) {
    failures.push(`Audit log count mismatch: source=${sourceMetrics.auditLogsCount}, target=${targetMetrics.auditLogsCount}`);
  }

  return {
    passed: failures.length === 0,
    failures,
  };
}
