import { LeaveRequest, LeaveType, LeavePaidStatus } from "@/types/domain";

export function parseHMToMinutes(hm: string): number {
  if (!hm || typeof hm !== "string") return 0;
  const [hStr, mStr] = hm.split(":");
  const h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  return h * 60 + m;
}

export function formatMinutesToHM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function getMinutesFromDate(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Checks if a requested leave time window overlaps with any existing pending or approved leave request.
 * Requests with "rejected" or "cancelled" status do not trigger conflicts.
 */
export function checkLeaveOverlap(
  existingRequests: LeaveRequest[],
  employeeId: string,
  startISO: string,
  endISO: string,
  excludeRequestId?: string
): { hasOverlap: boolean; conflictingRequest?: LeaveRequest } {
  const reqStart = new Date(startISO).getTime();
  const reqEnd = new Date(endISO).getTime();

  if (Number.isNaN(reqStart) || Number.isNaN(reqEnd) || reqStart >= reqEnd) {
    return { hasOverlap: false };
  }

  const activeLeaves = existingRequests.filter(
    r =>
      r.userId === employeeId &&
      (r.status === "pending" || r.status === "approved") &&
      r.id !== excludeRequestId
  );

  for (const existing of activeLeaves) {
    const exStart = new Date(existing.startISO).getTime();
    const exEnd = new Date(existing.endISO).getTime();
    if (Number.isNaN(exStart) || Number.isNaN(exEnd)) continue;

    // Overlap condition: max(start1, start2) < min(end1, end2)
    if (Math.max(reqStart, exStart) < Math.min(reqEnd, exEnd)) {
      return { hasOverlap: true, conflictingRequest: existing };
    }
  }

  return { hasOverlap: false };
}

export interface LeaveScheduleConfig {
  startTimeHM?: string;
  endTimeHM?: string;
  breakStartHM?: string;
  breakEndHM?: string;
  weeklyOffDays?: number[];
}

/**
 * Calculates leave duration in exact minutes and days based on official employee shift schedule.
 * Accurately excludes rest days, handles AM/PM half-day splits, and accounts for lunch breaks in hourly mode.
 */
export function calculateLeaveDuration({
  leaveType,
  startISO,
  endISO,
  mode,
  halfDayPeriod,
  shiftConfig,
  weeklyOffDays = [0],
}: {
  leaveType: LeaveType;
  startISO: string;
  endISO: string;
  mode?: "DAY" | "HALF_DAY" | "HOURLY";
  halfDayPeriod?: "AM" | "PM";
  shiftConfig?: LeaveScheduleConfig;
  weeklyOffDays?: number[];
}): { durationMinutes: number; durationDays: number; hours: number; workingDays: number } {
  const start = new Date(startISO);
  const end = new Date(endISO);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
    return { durationMinutes: 0, durationDays: 0, hours: 0, workingDays: 0 };
  }

  const effWeeklyOffDays = shiftConfig?.weeklyOffDays ?? weeklyOffDays;
  const shiftStartMin = parseHMToMinutes(shiftConfig?.startTimeHM || "08:00");
  const shiftEndMin = parseHMToMinutes(shiftConfig?.endTimeHM || "17:00");
  const breakStartMin = parseHMToMinutes(shiftConfig?.breakStartHM || "12:00");
  const breakEndMin = parseHMToMinutes(shiftConfig?.breakEndHM || "13:00");
  const breakDuration = Math.max(0, breakEndMin - breakStartMin);
  const standardDailyWorkingMinutes = Math.max(60, (shiftEndMin - shiftStartMin) - breakDuration);

  // 1. Explicit HALF_DAY Mode
  if (mode === "HALF_DAY") {
    let halfDayMinutes = Math.round(standardDailyWorkingMinutes / 2);
    if (halfDayPeriod === "AM") {
      halfDayMinutes = Math.max(60, breakStartMin - shiftStartMin);
    } else if (halfDayPeriod === "PM") {
      halfDayMinutes = Math.max(60, shiftEndMin - breakEndMin);
    }
    const hours = Math.round((halfDayMinutes / 60) * 100) / 100;
    return {
      durationMinutes: halfDayMinutes,
      durationDays: 0.5,
      hours,
      workingDays: 0.5,
    };
  }

  // 2. Explicit HOURLY Mode or Temporary Leave
  if (mode === "HOURLY" || leaveType === "temporary") {
    const sMin = start.getHours() * 60 + start.getMinutes();
    const eMin = end.getHours() * 60 + end.getMinutes();

    // Calculate working minutes overlap excluding lunch break
    const leaveStartClamped = Math.max(shiftStartMin, Math.min(shiftEndMin, sMin));
    const leaveEndClamped = Math.max(shiftStartMin, Math.min(shiftEndMin, eMin));

    const totalClampedSpan = Math.max(0, leaveEndClamped - leaveStartClamped);
    const breakOverlap = Math.max(
      0,
      Math.min(leaveEndClamped, breakEndMin) - Math.max(leaveStartClamped, breakStartMin)
    );
    const netWorkingMinutes = Math.max(0, totalClampedSpan - breakOverlap);

    const rawDiffMinutes = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000));
    const durationMinutes = netWorkingMinutes > 0 ? netWorkingMinutes : rawDiffMinutes;
    const hours = Math.round((durationMinutes / 60) * 100) / 100;
    const durationDays = Math.round((durationMinutes / standardDailyWorkingMinutes) * 100) / 100;
    return {
      durationMinutes,
      durationDays,
      hours,
      workingDays: durationDays,
    };
  }

  // 3. Explicit DAY Mode or Multi-day Calculation
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const dayMs = 24 * 3600 * 1000;
  const totalCalendarDays = Math.round((endDay.getTime() - startDay.getTime()) / dayMs) + 1;

  let workingDays = 0;
  const current = new Date(startDay);
  while (current <= endDay) {
    const dayOfWeek = current.getDay();
    if (!effWeeklyOffDays.includes(dayOfWeek)) {
      workingDays++;
    }
    current.setDate(current.getDate() + 1);
  }

  // Single-day partial shift fallback if mode was not explicitly DAY
  const totalHours = (end.getTime() - start.getTime()) / 3600000;
  if (!mode && totalCalendarDays === 1 && totalHours < 8 && totalHours > 0) {
    const durationMinutes = Math.round((end.getTime() - start.getTime()) / 60000);
    const durationDays = Math.round((durationMinutes / standardDailyWorkingMinutes) * 100) / 100;
    const hours = Math.round((durationMinutes / 60) * 100) / 100;
    return { durationMinutes, durationDays, hours, workingDays: durationDays };
  }

  const effectiveDays = Math.max(0, workingDays);
  const durationMinutes = effectiveDays * standardDailyWorkingMinutes;
  const hours = effectiveDays * (standardDailyWorkingMinutes / 60);

  return { durationMinutes, durationDays: effectiveDays, hours, workingDays: effectiveDays };
}

export interface ReconciledAttendance {
  status: "normal" | "late" | "early_leave" | "missing" | "leave";
  abnormalReason?: "reason.missing" | "reason.late" | "reason.early_leave";
  lateMinutes: number;
  earlyLeaveMinutes: number;
  regularMinutes: number;
  approvedLeaveMinutes: number;
  isCoveredByLeave: boolean;
}

/**
 * Attendance + Leave Domain Reconciliation Service (No Double Penalty).
 * 
 * Reconciles an employee's daily attendance record against all approved leave requests
 * for that day, ensuring that approved temporary/partial leaves cover tardiness/early departure
 * periods and prevent double penalization.
 */
export function reconcileAttendanceWithApprovedLeave({
  dateISO,
  clockInISO,
  clockOutISO,
  scheduledStartHM = "08:00",
  scheduledEndHM = "17:00",
  isRestDay = false,
  approvedLeaves = [],
}: {
  dateISO: string;
  clockInISO?: string;
  clockOutISO?: string;
  scheduledStartHM?: string;
  scheduledEndHM?: string;
  isRestDay?: boolean;
  approvedLeaves?: LeaveRequest[];
}): ReconciledAttendance {
  const shiftStartMin = parseHMToMinutes(scheduledStartHM || "08:00");
  const shiftEndMin = parseHMToMinutes(scheduledEndHM || "17:00");

  // Filter leaves that cover this specific date
  const dayLeaves = approvedLeaves.filter(l => {
    if (l.status !== "approved") return false;
    const sDate = l.startDate || l.startISO.slice(0, 10);
    const eDate = l.endDate || l.endISO.slice(0, 10);
    return sDate <= dateISO && dateISO <= eDate;
  });

  // Calculate total approved leave minutes covering this day's shift
  let totalApprovedLeaveShiftMinutes = 0;
  let hasFullDayLeave = false;

  for (const leave of dayLeaves) {
    if (leave.leaveType !== "temporary" && (leave.durationDays >= 1 || leave.durationMinutes >= 480)) {
      hasFullDayLeave = true;
      break;
    }

    const leaveStart = new Date(leave.startISO);
    const leaveEnd = new Date(leave.endISO);
    const leaveDateStr = leave.startISO.slice(0, 10);

    let lStartMin = 0;
    let lEndMin = 1440;

    if (leaveDateStr === dateISO) {
      lStartMin = leaveStart.getHours() * 60 + leaveStart.getMinutes();
      lEndMin = leaveEnd.getHours() * 60 + leaveEnd.getMinutes();
    }

    const overlapShiftMin = Math.max(0, Math.min(shiftEndMin, lEndMin) - Math.max(shiftStartMin, lStartMin));
    totalApprovedLeaveShiftMinutes += overlapShiftMin;

    if (overlapShiftMin >= (shiftEndMin - shiftStartMin)) {
      hasFullDayLeave = true;
    }
  }

  // 1. Full-day approved leave: attendance status must be LEAVE, never ABSENT/MISSING
  if (hasFullDayLeave) {
    return {
      status: "leave",
      abnormalReason: undefined,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes: 0,
      approvedLeaveMinutes: shiftEndMin - shiftStartMin,
      isCoveredByLeave: true,
    };
  }

  // 2. Official Rest Day without clocks: must be NORMAL, never ABSENT
  if (isRestDay && !clockInISO && !clockOutISO) {
    return {
      status: "normal",
      abnormalReason: undefined,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes: 0,
      approvedLeaveMinutes: 0,
      isCoveredByLeave: false,
    };
  }

  // 3. No clock-in and no clock-out on working day
  if (!clockInISO && !clockOutISO) {
    if (totalApprovedLeaveShiftMinutes >= (shiftEndMin - shiftStartMin)) {
      return {
        status: "leave",
        abnormalReason: undefined,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        regularMinutes: 0,
        approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
        isCoveredByLeave: true,
      };
    }
    return {
      status: "missing",
      abnormalReason: "reason.missing",
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes: 0,
      approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
      isCoveredByLeave: false,
    };
  }

  // 4. Calculate raw late and early leave minutes based on actual punches
  let rawLateMinutes = 0;
  let rawEarlyLeaveMinutes = 0;
  let regularMinutes = 0;
  let inMin = shiftStartMin;
  let outMin = shiftEndMin;

  if (clockInISO) {
    const inDate = new Date(clockInISO);
    inMin = inDate.getHours() * 60 + inDate.getMinutes();
    rawLateMinutes = Math.max(0, inMin - shiftStartMin);
  }

  if (clockOutISO) {
    const outDate = new Date(clockOutISO);
    outMin = outDate.getHours() * 60 + outDate.getMinutes();
    rawEarlyLeaveMinutes = Math.max(0, shiftEndMin - outMin);
  }

  if (clockInISO && clockOutISO) {
    regularMinutes = Math.max(0, Math.min(outMin, shiftEndMin) - Math.max(inMin, shiftStartMin));
  }

  // 5. Calculate coverage of late interval [shiftStartMin, inMin] by approved leaves
  let coveredLateMinutes = 0;
  if (rawLateMinutes > 0) {
    for (const leave of dayLeaves) {
      const leaveStart = new Date(leave.startISO);
      const leaveEnd = new Date(leave.endISO);
      const lStartMin = leaveStart.getHours() * 60 + leaveStart.getMinutes();
      const lEndMin = leaveEnd.getHours() * 60 + leaveEnd.getMinutes();

      const overlap = Math.max(0, Math.min(inMin, lEndMin) - Math.max(shiftStartMin, lStartMin));
      coveredLateMinutes += overlap;
    }
  }

  // 6. Calculate coverage of early leave interval [outMin, shiftEndMin] by approved leaves
  let coveredEarlyMinutes = 0;
  if (rawEarlyLeaveMinutes > 0) {
    for (const leave of dayLeaves) {
      const leaveStart = new Date(leave.startISO);
      const leaveEnd = new Date(leave.endISO);
      const lStartMin = leaveStart.getHours() * 60 + leaveStart.getMinutes();
      const lEndMin = leaveEnd.getHours() * 60 + leaveEnd.getMinutes();

      const overlap = Math.max(0, Math.min(shiftEndMin, lEndMin) - Math.max(outMin, lStartMin));
      coveredEarlyMinutes += overlap;
    }
  }

  const netLateMinutes = Math.max(0, rawLateMinutes - coveredLateMinutes);
  const netEarlyLeaveMinutes = Math.max(0, rawEarlyLeaveMinutes - coveredEarlyMinutes);

  // 7. Final status determination without double penalty
  if (netLateMinutes > 0) {
    return {
      status: "late",
      abnormalReason: "reason.late",
      lateMinutes: netLateMinutes,
      earlyLeaveMinutes: netEarlyLeaveMinutes,
      regularMinutes,
      approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
      isCoveredByLeave: coveredLateMinutes > 0 || coveredEarlyMinutes > 0,
    };
  }

  if (netEarlyLeaveMinutes > 0) {
    return {
      status: "early_leave",
      abnormalReason: "reason.early_leave",
      lateMinutes: 0,
      earlyLeaveMinutes: netEarlyLeaveMinutes,
      regularMinutes,
      approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
      isCoveredByLeave: coveredLateMinutes > 0 || coveredEarlyMinutes > 0,
    };
  }

  if (!clockInISO || !clockOutISO) {
    return {
      status: "normal",
      abnormalReason: undefined,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      regularMinutes,
      approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
      isCoveredByLeave: true,
    };
  }

  return {
    status: "normal",
    abnormalReason: undefined,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    regularMinutes,
    approvedLeaveMinutes: totalApprovedLeaveShiftMinutes,
    isCoveredByLeave: totalApprovedLeaveShiftMinutes > 0,
  };
}

/**
 * Standard Payroll Handoff Record (read strictly by future payroll engine).
 */
export interface PayrollLeaveHandoffRecord {
  employeeId: string;
  leaveRequestId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  durationMinutes: number;
  durationDays: number;
  paidStatus: LeavePaidStatus;
  approvalStatus: "approved";
  approvedAt: string;
}

export function preparePayrollHandoffSource(leaveRequests: LeaveRequest[]): PayrollLeaveHandoffRecord[] {
  return leaveRequests
    .filter(r => r.status === "approved")
    .map(r => ({
      employeeId: r.userId || r.employeeId || "",
      leaveRequestId: r.id,
      leaveType: r.leaveType,
      startDate: r.startDate || r.startISO.slice(0, 10),
      endDate: r.endDate || r.endISO.slice(0, 10),
      startTime: r.startTime ?? null,
      endTime: r.endTime ?? null,
      durationMinutes: r.durationMinutes,
      durationDays: r.durationDays,
      paidStatus: r.paidStatus || (r.leaveType === "unpaid" ? "unpaid" : "paid"),
      approvalStatus: "approved" as const,
      approvedAt: r.reviewedAtISO || r.reviewedAt || r.createdAtISO,
    }));
}
