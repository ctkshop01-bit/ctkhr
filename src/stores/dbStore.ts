import { create } from "zustand";
import type {
  Announcement,
  ApprovalSettings,
  AppDb,
  AttendanceLocation,
  AttendanceStatus,
  ClockType,
  DailyAttendance,
  DeductionRule,
  LeaveRequest,
  LeavePolicySettings,
  OvertimeRequest,
  PayrollItem,
  PayrollLineItem,
  PayrollLineItemCategory,
  PayrollLineItemType,
  PayrollAttendancePolicy,
  PerformanceEventItem,
  PerformanceMonthlySummaryItem,
  PerformanceSettings,
  PerformanceWarningItem,
  SocialSecurityPolicy,
  ThailandTaxPolicy,
  EmployeeTaxProfile,
  PayslipItem,
  PayslipCompanySnapshot,
  ShiftScheduleItem,
  CompanyShiftConfig,
  CompanyProfile,
  HandbookAcknowledgement,
  HandbookDraft,
  HandbookSection,
  HandbookVersion,
  TaskItem,
  User,
  UserRole,
  UserStatus,
} from "../types/domain.js";
import { createSeedDb } from "../data/seedDb.js";
import { clearBuiltInDemoUserData } from "../data/seedUserIds.js";
import { loadSharedSnapshot as loadSharedSnapshotFromApi, runSharedCommand } from "../lib/sharedApi.js";
import { nowISO, sha256Hex } from "../utils/core.js";

type DbActions = {
  resetDb: () => void;
  clearBuiltInDemoData: () => void;
  loadSharedSnapshot: () => Promise<void>;
  login: (username: string, password: string) => Promise<User | null>;
  updateAdminCredentials: (input: {
    currentPassword: string;
    newUsername: string;
    newPassword: string;
  }) => Promise<{ ok: true } | { ok: false; code: string }>;
  upsertAdminAccount: (input: { id?: string; username: string; name: string; password?: string; status?: UserStatus; role?: "admin" | "accountant" }) => Promise<User>;
  setPrivilegedAccountStatus: (userId: string, status: UserStatus) => Promise<User>;
  changePrivilegedAccountRole: (userId: string, role: "owner" | "admin" | "accountant") => Promise<User>;
  resetPrivilegedAccountPassword: (userId: string, newPassword: string) => Promise<void>;
  getUserById: (userId: string) => User | undefined;
  listEmployees: () => User[];
  upsertEmployee: (
    input: Partial<User> & {
      id: string;
      username: string;
      name: string;
      password?: string;
      salaryEffectiveDate?: string;
      salaryChangeReason?: string;
    },
  ) => Promise<User>;
  resetEmployeePassword: (userId: string, newPassword: string) => Promise<void>;
  terminateEmployee: (payload: {
    userId: string;
    lastWorkDate?: string;
    terminationDate?: string;
    terminationReason?: string;
  }) => Promise<void>;
  setUserWeeklyOffDays: (userId: string, weeklyOffDays: number[]) => Promise<void>;
  setUserStatus: (userId: string, status: UserStatus) => Promise<void>;
  clock: (
    userId: string,
    type: ClockType,
    payload?: {
      location?: { lat: number; lng: number; accuracy?: number; addressText?: string };
      photoDataUrl?: string;
      timeISO?: string;
    },
  ) => Promise<DailyAttendance>;
  createAttendanceLocation: (input: Omit<AttendanceLocation, "id" | "createdAtISO" | "updatedAtISO">) => Promise<AttendanceLocation>;
  updateAttendanceLocation: (input: Partial<AttendanceLocation> & { id: string }) => Promise<AttendanceLocation>;
  setAttendanceLocationStatus: (id: string, isActive: boolean) => Promise<AttendanceLocation>;
  deleteAttendanceLocation: (id: string) => Promise<AttendanceLocation>;
  setEmployeeLocationAssignment: (payload: {
    userId: string;
    primaryAttendanceLocationId?: string;
    allowedAttendanceLocationIds?: string[];
  }) => Promise<User>;
  upsertShiftSchedule: (input: Omit<ShiftScheduleItem, "createdAtISO" | "createdBy"> & { id?: string }) => Promise<ShiftScheduleItem>;
  deleteShiftSchedule: (id: string) => Promise<ShiftScheduleItem>;
  updateCompanyShiftConfig: (payload: { enabled: boolean; defaultShift?: CompanyShiftConfig["defaultShift"] }) => Promise<CompanyShiftConfig>;
  submitLeave: (input: Omit<LeaveRequest, "id" | "status" | "createdAtISO">) => Promise<LeaveRequest>;
  cancelLeave: (id: string, reason?: string) => Promise<void>;
  requestLeaveCancellation: (id: string, reason: string) => Promise<void>;
  reviewLeaveCancellation: (id: string, action: "approved" | "rejected", note?: string) => Promise<void>;
  submitOvertime: (
    input: Omit<OvertimeRequest, "id" | "status" | "createdAtISO" | "hourlyRateCents" | "overtimePayCents" | "hours"> & {
      hourlyRateCents?: number;
    },
  ) => Promise<OvertimeRequest>;
  reviewLeave: (id: string, reviewerId: string, status: "approved" | "rejected", note?: string) => Promise<void>;
  reviewOvertime: (
    id: string,
    reviewerId: string,
    status: "approved" | "rejected",
    note?: string,
    approvedMinutes?: number,
    override?: Partial<Pick<OvertimeRequest, "hourlyRateCents" | "overtimePayCents" | "adjustmentReason">>,
  ) => Promise<void>;
  correctAttendance: (payload: {
    attendanceId: string;
    clockInISO?: string;
    clockOutISO?: string;
    status?: AttendanceStatus;
    reason: string;
    actorUserId?: string;
  }) => Promise<DailyAttendance>;
  confirmAttendance: (attendanceId: string, patch: Partial<Pick<DailyAttendance, "clockInISO" | "clockOutISO" | "status" | "abnormalReason">>) => Promise<void>;
  upsertDeductionRule: (rule: DeductionRule) => Promise<void>;
  deleteDeductionRule: (id: string) => Promise<void>;
  updatePayrollItem: (
    id: string,
    patch: Partial<Pick<PayrollItem, "baseSalaryCents" | "overtimePayCents" | "deductionsCents" | "netPayCents" | "isLocked" | "lockReason" | "paymentDate">>,
  ) => Promise<void>;
  addPayrollLineItem: (payload: {
    payrollItemId: string;
    type?: PayrollLineItemType;
    title?: string;
    description?: string;
    amountCents: number;
    category?: PayrollLineItemCategory;
    quantity?: number;
    unit?: "HOUR" | "DAY" | "MINUTE" | "PIECE" | "FIXED";
    rate?: number;
    adjustmentReason?: string;
    manualReason?: string;
    sourceType?: "OFFICIAL_SCHEDULE" | "ATTENDANCE" | "OVERTIME" | "LEAVE" | "LEAVE_LEDGER" | "BASE_SALARY" | "MANUAL" | "POLICY";
    sourceId?: string;
  }) => Promise<PayrollLineItem>;
  updatePayrollLineItem: (payload: {
    lineItemId: string;
    amountCents?: number;
    title?: string;
    description?: string;
    adjustmentReason?: string;
  }) => Promise<PayrollLineItem>;
  deletePayrollLineItem: (lineItemId: string, adjustmentReason?: string) => Promise<void>;
  lockPayroll: (payload: { monthISO?: string; payrollItemId?: string; lockReason?: string }) => Promise<void>;
  unlockPayroll: (payload: { monthISO?: string; payrollItemId?: string; unlockReason?: string }) => Promise<void>;
  generatePayroll: (monthISO: string) => Promise<PayrollItem[]>;
  recalculatePayroll: (monthISO: string) => Promise<PayrollItem[]>;
  reviewPayroll: (payload: { monthISO: string; reviewNote?: string }) => Promise<void>;
  approvePayroll: (payload: { monthISO: string; approvalNote?: string }) => Promise<void>;
  payPayroll: (payload: { monthISO: string; paidNote?: string }) => Promise<void>;
  cashOutUnusedLeave: (payload: { employeeId: string; monthISO: string; days: number; ratePerDayCents?: number; reason?: string }) => Promise<void>;
  updatePayrollAttendancePolicy: (policy: PayrollAttendancePolicy) => Promise<void>;
  upsertSocialSecurityPolicy: (policy: SocialSecurityPolicy) => Promise<SocialSecurityPolicy>;
  deleteSocialSecurityPolicy: (id: string) => Promise<void>;
  upsertThailandTaxPolicy: (policy: ThailandTaxPolicy) => Promise<ThailandTaxPolicy>;
  deleteThailandTaxPolicy: (id: string) => Promise<void>;
  upsertEmployeeTaxProfile: (profile: Partial<EmployeeTaxProfile> & { userId: string }) => Promise<EmployeeTaxProfile>;
  issueOfficialPayslip: (payload: { payslip: PayslipItem }) => Promise<PayslipItem>;
  voidPayslip: (payload: { id: string; reason?: string }) => Promise<PayslipItem>;
  batchIssuePayslips: (payload: { monthISO: string; defaultPaymentDate?: string; companySnapshot?: PayslipCompanySnapshot }) => Promise<{ issuedCount: number; monthISO: string }>;
  updateCompanyProfile: (profile: CompanyProfile) => Promise<CompanyProfile>;
  markAnnouncementRead: (announcementId: string, userId: string) => Promise<void>;
  markNotificationRead: (userId: string, id: string) => Promise<void>;
  markAllNotificationsRead: (userId: string) => Promise<void>;
  updateApprovalSettings: (patch: Partial<ApprovalSettings>) => Promise<void>;
  updateLeavePolicySettings: (patch: Partial<LeavePolicySettings>) => Promise<void>;
  upsertAnnouncement: (input: Omit<Announcement, "id" | "createdAtISO"> & { id?: string }) => Promise<Announcement>;
  deleteAnnouncement: (id: string) => Promise<void>;
  upsertTask: (input: Omit<TaskItem, "id" | "createdAtISO"> & { id?: string }) => Promise<TaskItem>;
  deleteTask: (id: string) => Promise<void>;
  submitTaskCompletion: (taskId: string, userId: string, submittedAtISO?: string) => Promise<void>;
  reviewTaskCompletion: (taskId: string, reviewerId: string, action: "confirm" | "return", reason?: string) => Promise<void>;
  updatePerformanceSettings: (patch: Partial<PerformanceSettings>) => Promise<void>;
  evaluateSameDayTasksOnClockOut: (
    userId: string,
    dateISO: string,
    clockOutAtISO?: string,
  ) => Promise<{
    event: PerformanceEventItem;
    warnings: PerformanceWarningItem[];
  }>;
  generatePerformanceMonthlySummary: (month: string) => Promise<PerformanceMonthlySummaryItem[]>;
  loadPerformanceSummary: (month: string) => Promise<{
    month: string;
    settings: PerformanceSettings;
    events: PerformanceEventItem[];
    warnings: PerformanceWarningItem[];
    summaries: PerformanceMonthlySummaryItem[];
  }>;
  toggleTaskDone: (taskId: string) => Promise<void>;
  saveHandbookDraft: (draft: Partial<HandbookDraft> & { sections: HandbookSection[] }) => Promise<HandbookDraft>;
  publishHandbookVersion: (payload: {
    version: string;
    effectiveDate: string;
    changeSummary: string;
    changeSummaryTh?: string;
    sections: HandbookSection[];
  }) => Promise<HandbookVersion>;
  acknowledgeHandbook: (payload: { handbookVersionId: string; handbookVersion?: string }) => Promise<HandbookAcknowledgement>;
};

export type DbStore = AppDb & DbActions;

async function verifyPassword(stored: string, input: string) {
  if (stored.length === 64 && /^[a-f0-9]+$/i.test(stored)) {
    return (await sha256Hex(input)) === stored;
  }
  return stored === input;
}

async function hashIfNeeded(input: string) {
  try {
    return await sha256Hex(input);
  } catch {
    // HTTP/IP deployments may lack crypto.subtle; keep a plaintext fallback so employee saves still persist.
    return input;
  }
}

export const useDbStore = create<DbStore>()((set, get) => {
  const replaceDbData = (nextDb: AppDb) => {
    set(current => {
      const actions = Object.fromEntries(
        Object.entries(current).filter(([, value]) => typeof value === "function"),
      ) as DbActions;
      return { ...actions, ...nextDb } as DbStore;
    }, true);
  };

  const syncDbFromCommand = async <T>(command: unknown, fallbackMessage = "共享命令执行失败") => {
    const result = await runSharedCommand<T>(command);
    if (!result.ok) {
      throw new Error(("message" in result ? result.message : undefined) ?? fallbackMessage);
    }

    if (result.db) {
      replaceDbData(result.db);
    } else {
      const snapshot = await loadSharedSnapshotFromApi(undefined, true);
      if (!snapshot.ok) {
        throw new Error(("message" in snapshot ? snapshot.message : undefined) ?? fallbackMessage);
      }
      replaceDbData(snapshot.db);
    }
    return result.result;
  };

  return {
      ...createSeedDb(),

      resetDb: () => set(() => ({ ...createSeedDb() })),
      clearBuiltInDemoData: () => set(state => clearBuiltInDemoUserData(state)),
      loadSharedSnapshot: async () => {
        const snapshot = await loadSharedSnapshotFromApi(undefined, true);
        if (!snapshot.ok) {
          throw new Error(("message" in snapshot ? snapshot.message : undefined) ?? "共享数据未初始化");
        }
        replaceDbData(snapshot.db);
      },

      login: async (username, password) => {
        const user = get().users.find(u => u.username === username && u.status === "active");
        if (!user) return null;
        const ok = await verifyPassword(user.passwordHash, password);
        return ok ? user : null;
      },

      updateAdminCredentials: async input => {
        const res = await runSharedCommand<null>({
          type: "updateAdminCredentials",
          payload: input,
        });
        if (!res.ok) {
          return { ok: false, code: ("code" in res ? res.code : undefined) ?? "invalid_input" };
        }
        set(() => res.db);
        return { ok: true };
      },

      upsertAdminAccount: async input => syncDbFromCommand<User>(
        { type: "upsertAdminAccount", payload: input },
        "管理员账号保存失败",
      ),

      setPrivilegedAccountStatus: async (userId, status) => syncDbFromCommand<User>(
        { type: "setPrivilegedAccountStatus", payload: { userId, status } },
        "管理员状态更新失败",
      ),

      changePrivilegedAccountRole: async (userId, role) => syncDbFromCommand<User>(
        { type: "changePrivilegedAccountRole", payload: { userId, role } },
        "最高权限角色更新失败",
      ),

      resetPrivilegedAccountPassword: async (userId, newPassword) => {
        await syncDbFromCommand<{ success: boolean }>(
          { type: "resetPrivilegedAccountPassword", payload: { userId, newPassword } },
          "管理员密码重置失败",
        );
      },

      getUserById: (userId: string) => get().users.find(u => u.id === userId),

      listEmployees: () => get().users.filter(u => u.role === "employee"),

      upsertEmployee: async input => {
        const passwordHash = input.password ? await hashIfNeeded(input.password) : undefined;
        const existing = get().users.find(u => u.id === input.id);
        
        const payloadData: Record<string, unknown> = {
          ...(existing || {}),
          ...input,
          role: "employee",
          passwordHash: passwordHash ?? existing?.passwordHash,
          createdAtISO: existing?.createdAtISO || nowISO(),
        };

        if (input.password) {
          payloadData.password = input.password;
        }

        if (input.salaryEffectiveDate) {
          payloadData.salaryEffectiveDate = input.salaryEffectiveDate;
        }
        if (input.salaryChangeReason) {
          payloadData.salaryChangeReason = input.salaryChangeReason;
        }

        return syncDbFromCommand<User>(
          {
            type: "upsertEmployee",
            payload: payloadData,
          },
          "员工保存失败",
        );
      },

      resetEmployeePassword: async (userId, newPassword) => {
        await syncDbFromCommand<{ success: boolean }>(
          {
            type: "resetEmployeePassword",
            payload: { userId, newPassword },
          },
          "重置密码失败",
        );
      },

      terminateEmployee: async payload => {
        await syncDbFromCommand<{ success: boolean }>(
          {
            type: "terminateEmployee",
            payload,
          },
          "办理离职失败",
        );
      },

      setUserWeeklyOffDays: async (userId, weeklyOffDays) => {
        await syncDbFromCommand<null>(
          {
            type: "setUserWeeklyOffDays",
            payload: { userId, weeklyOffDays },
          },
          "休息日更新失败",
        );
      },

      setUserStatus: async (userId, status) => {
        await syncDbFromCommand<null>(
          {
            type: "setUserStatus",
            payload: { userId, status },
          },
          "员工状态更新失败",
        );
      },

      clock: (userId, type, payload) =>
        syncDbFromCommand<DailyAttendance>(
          {
            type: "clock",
            payload: { userId, type, payload },
          },
          "打卡失败",
        ),

      submitLeave: input =>
        syncDbFromCommand<LeaveRequest>(
          {
            type: "submitLeave",
            payload: input,
          },
          "请假提交失败",
        ),

      cancelLeave: async (id, reason) => {
        await syncDbFromCommand<null>(
          {
            type: "cancelLeave",
            payload: { id, reason },
          },
          "取消请假失败",
        );
      },

      requestLeaveCancellation: async (id, reason) => {
        await syncDbFromCommand<null>(
          {
            type: "requestLeaveCancellation",
            payload: { id, reason },
          },
          "提交撤销申请失败",
        );
      },

      reviewLeaveCancellation: async (id, action, note) => {
        await syncDbFromCommand<null>(
          {
            type: "reviewLeaveCancellation",
            payload: { id, action, note },
          },
          "审批撤销申请失败",
        );
      },

      submitOvertime: input =>
        syncDbFromCommand<OvertimeRequest>(
          {
            type: "submitOvertime",
            payload: input,
          },
          "加班提交失败",
        ),

      reviewLeave: async (id, reviewerId, status, note) => {
        await syncDbFromCommand<null>(
          {
            type: "reviewLeave",
            payload: { id, reviewerId, status, note },
          },
          "请假审批失败",
        );
      },

      reviewOvertime: async (id, reviewerId, status, note, approvedMinutes, override) => {
        await syncDbFromCommand<null>(
          {
            type: "reviewOvertime",
            payload: { id, reviewerId, status, note, approvedMinutes, override },
          },
          "加班审批失败",
        );
      },

      correctAttendance: async payload => {
        return syncDbFromCommand<DailyAttendance>(
          {
            type: "correctAttendance",
            payload,
          },
          "考勤更正失败",
        );
      },

      confirmAttendance: async (attendanceId, patch) => {
        await syncDbFromCommand<null>(
          {
            type: "confirmAttendance",
            payload: { attendanceId, patch },
          },
          "考勤确认失败",
        );
      },

      upsertDeductionRule: async rule => {
        await syncDbFromCommand<null>(
          {
            type: "upsertDeductionRule",
            payload: rule,
          },
          "扣款规则保存失败",
        );
      },

      deleteDeductionRule: async id => {
        await syncDbFromCommand<null>(
          {
            type: "deleteDeductionRule",
            payload: { id },
          },
          "扣款规则删除失败",
        );
      },

      updatePayrollItem: async (id, patch) => {
        await syncDbFromCommand<null>(
          {
            type: "updatePayrollItem",
            payload: { id, patch },
          },
          "工资项更新失败",
        );
      },

      addPayrollLineItem: payload =>
        syncDbFromCommand<PayrollLineItem>(
          {
            type: "addPayrollLineItem",
            payload,
          },
          "添加工资细项失败",
        ),

      updatePayrollLineItem: payload =>
        syncDbFromCommand<PayrollLineItem>(
          {
            type: "updatePayrollLineItem",
            payload,
          },
          "更新工资细项失败",
        ),

      deletePayrollLineItem: async (lineItemId, adjustmentReason) => {
        await syncDbFromCommand<null>(
          {
            type: "deletePayrollLineItem",
            payload: { lineItemId, adjustmentReason },
          },
          "删除工资细项失败",
        );
      },

      lockPayroll: async payload => {
        await syncDbFromCommand<null>(
          {
            type: "lockPayroll",
            payload,
          },
          "锁定工资失败",
        );
      },

      unlockPayroll: async payload => {
        await syncDbFromCommand<null>(
          {
            type: "unlockPayroll",
            payload,
          },
          "解锁工资失败",
        );
      },

      generatePayroll: monthISO =>
        syncDbFromCommand<PayrollItem[]>(
          {
            type: "generatePayroll",
            payload: { monthISO },
          },
          "工资生成失败",
        ),

      recalculatePayroll: monthISO =>
        syncDbFromCommand<PayrollItem[]>(
          {
            type: "recalculatePayroll",
            payload: { monthISO },
          },
          "工资重新核算失败",
        ),

      reviewPayroll: async payload => {
        await syncDbFromCommand<null>(
          {
            type: "reviewPayroll",
            payload,
          },
          "工资复核状态更新失败",
        );
      },

      approvePayroll: async payload => {
        await syncDbFromCommand<null>(
          {
            type: "approvePayroll",
            payload,
          },
          "工资审批失败",
        );
      },

      payPayroll: async payload => {
        await syncDbFromCommand<null>(
          {
            type: "payPayroll",
            payload,
          },
          "工资发放确认失败",
        );
      },

      cashOutUnusedLeave: async payload => {
        await syncDbFromCommand<null>(
          {
            type: "cashOutUnusedLeave",
            payload,
          },
          "假期折现发放失败",
        );
      },

      updatePayrollAttendancePolicy: async policy => {
        await syncDbFromCommand<null>(
          {
            type: "updatePayrollAttendancePolicy",
            payload: { policy },
          },
          "考勤扣款策略更新失败",
        );
      },

      upsertSocialSecurityPolicy: async policy => {
        return await syncDbFromCommand<SocialSecurityPolicy>(
          {
            type: "upsertSocialSecurityPolicy",
            payload: policy,
          },
          "社保政策保存失败",
        );
      },

      deleteSocialSecurityPolicy: async id => {
        await syncDbFromCommand<null>(
          {
            type: "deleteSocialSecurityPolicy",
            payload: { id },
          },
          "社保政策删除失败",
        );
      },

      upsertThailandTaxPolicy: async policy => {
        return await syncDbFromCommand<ThailandTaxPolicy>(
          {
            type: "upsertThailandTaxPolicy",
            payload: policy,
          },
          "个税政策保存失败",
        );
      },

      deleteThailandTaxPolicy: async id => {
        await syncDbFromCommand<null>(
          {
            type: "deleteThailandTaxPolicy",
            payload: { id },
          },
          "个税政策删除失败",
        );
      },

      upsertEmployeeTaxProfile: async profile => {
        return await syncDbFromCommand<EmployeeTaxProfile>(
          {
            type: "upsertEmployeeTaxProfile",
            payload: profile,
          },
          "员工个税申报档案保存失败",
        );
      },

      issueOfficialPayslip: async payload => {
        return await syncDbFromCommand<PayslipItem>(
          {
            type: "issueOfficialPayslip",
            payload,
          },
          "工资单签发失败",
        );
      },

      voidPayslip: async payload => {
        return await syncDbFromCommand<PayslipItem>(
          {
            type: "voidPayslip",
            payload,
          },
          "工资单作废失败",
        );
      },

      batchIssuePayslips: async payload => {
        return await syncDbFromCommand<{ issuedCount: number; monthISO: string }>(
          {
            type: "batchIssuePayslips",
            payload,
          },
          "批量签发工资单失败",
        );
      },

      markAnnouncementRead: async (announcementId, userId) => {
        await syncDbFromCommand<null>(
          {
            type: "markAnnouncementRead",
            payload: { announcementId, userId },
          },
          "公告已读状态更新失败",
        );
      },

      markNotificationRead: async (userId, id) => {
        await syncDbFromCommand<null>(
          {
            type: "markNotificationRead",
            payload: { userId, id },
          },
          "消息已读状态更新失败",
        );
      },

      markAllNotificationsRead: async userId => {
        await syncDbFromCommand<null>(
          {
            type: "markAllNotificationsRead",
            payload: { userId },
          },
          "全部消息已读状态更新失败",
        );
      },

      updateApprovalSettings: async patch => {
        await syncDbFromCommand<null>(
          {
            type: "updateApprovalSettings",
            payload: patch,
          },
          "审批设置更新失败",
        );
      },

      updateLeavePolicySettings: async patch => {
        await syncDbFromCommand<null>(
          {
            type: "updateLeavePolicySettings",
            payload: patch,
          },
          "假期策略更新失败",
        );
      },

      upsertAnnouncement: input =>
        syncDbFromCommand<Announcement>(
          {
            type: "upsertAnnouncement",
            payload: input,
          },
          "公告保存失败",
        ),

      deleteAnnouncement: async id => {
        await syncDbFromCommand<null>(
          {
            type: "deleteAnnouncement",
            payload: { id },
          },
          "公告删除失败",
        );
      },

      upsertTask: input =>
        syncDbFromCommand<TaskItem>(
          {
            type: "upsertTask",
            payload: input,
          },
          "任务保存失败",
        ),

      deleteTask: async id => {
        await syncDbFromCommand<null>(
          {
            type: "deleteTask",
            payload: { id },
          },
          "任务删除失败",
        );
      },

      submitTaskCompletion: async (taskId, userId, submittedAtISO) => {
        await syncDbFromCommand<null>(
          {
            type: "submitTaskCompletion",
            payload: { taskId, userId, submittedAtISO },
          },
          "任务提交失败",
        );
      },

      reviewTaskCompletion: async (taskId, reviewerId, action, reason) => {
        await syncDbFromCommand<null>(
          {
            type: "reviewTaskCompletion",
            payload: { taskId, reviewerId, action, reason },
          },
          "任务审核失败",
        );
      },

      updatePerformanceSettings: async patch => {
        await syncDbFromCommand<PerformanceSettings>(
          {
            type: "updatePerformanceSettings",
            payload: patch,
          },
          "绩效规则更新失败",
        );
      },

      evaluateSameDayTasksOnClockOut: async (userId, dateISO, clockOutAtISO) =>
        syncDbFromCommand<{
          event: PerformanceEventItem;
          warnings: PerformanceWarningItem[];
        }>(
          {
            type: "evaluateSameDayTasksOnClockOut",
            payload: { userId, dateISO, clockOutAtISO },
          },
          "下班绩效评估失败",
        ),

      generatePerformanceMonthlySummary: async month =>
        syncDbFromCommand<PerformanceMonthlySummaryItem[]>(
          {
            type: "generatePerformanceMonthlySummary",
            payload: { month },
          },
          "绩效月汇总生成失败",
        ),

      loadPerformanceSummary: async month =>
        syncDbFromCommand<{
          month: string;
          settings: PerformanceSettings;
          events: PerformanceEventItem[];
          warnings: PerformanceWarningItem[];
          summaries: PerformanceMonthlySummaryItem[];
        }>(
          {
            type: "loadPerformanceSummary",
            payload: { month },
          },
          "绩效汇总加载失败",
        ),

      toggleTaskDone: async taskId => {
        await syncDbFromCommand<null>(
          {
            type: "toggleTaskDone",
            payload: { taskId },
          },
          "任务状态更新失败",
        );
      },

      createAttendanceLocation: async input =>
        syncDbFromCommand<AttendanceLocation>(
          {
            type: "createAttendanceLocation",
            payload: input,
          },
          "创建考勤地点失败",
        ),

      updateAttendanceLocation: async input =>
        syncDbFromCommand<AttendanceLocation>(
          {
            type: "updateAttendanceLocation",
            payload: input,
          },
          "更新考勤地点失败",
        ),

      setAttendanceLocationStatus: async (id, isActive) =>
        syncDbFromCommand<AttendanceLocation>(
          {
            type: "setAttendanceLocationStatus",
            payload: { id, isActive },
          },
          "切换考勤地点状态失败",
        ),

      deleteAttendanceLocation: async id =>
        syncDbFromCommand<AttendanceLocation>(
          {
            type: "deleteAttendanceLocation",
            payload: { id },
          },
          "删除考勤地点失败",
        ),

      setEmployeeLocationAssignment: async payload =>
        syncDbFromCommand<User>(
          {
            type: "setEmployeeLocationAssignment",
            payload,
          },
          "员工考勤地点分配失败",
        ),

      upsertShiftSchedule: async input =>
        syncDbFromCommand<ShiftScheduleItem>(
          {
            type: "upsertShiftSchedule",
            payload: input,
          },
          "保存员工排班失败",
        ),

      deleteShiftSchedule: async id =>
        syncDbFromCommand<ShiftScheduleItem>(
          {
            type: "deleteShiftSchedule",
            payload: { id },
          },
          "删除排班记录失败",
        ),

      updateCompanyShiftConfig: async payload =>
        syncDbFromCommand<CompanyShiftConfig>(
          {
            type: "updateCompanyShiftConfig",
            payload,
          },
          "更新公司班次配置失败",
        ),

      updateCompanyProfile: async (profile: CompanyProfile) =>
        syncDbFromCommand<CompanyProfile>(
          {
            type: "updateCompanyProfile",
            payload: profile,
          },
          "更新公司资料失败",
        ),

      saveHandbookDraft: async draft =>
        syncDbFromCommand<HandbookDraft>(
          {
            type: "saveHandbookDraft",
            payload: draft,
          },
          "保存员工守则草稿失败",
        ),

      publishHandbookVersion: async payload =>
        syncDbFromCommand<HandbookVersion>(
          {
            type: "publishHandbookVersion",
            payload,
          },
          "发布员工守则新版本失败",
        ),

      acknowledgeHandbook: async payload =>
        syncDbFromCommand<HandbookAcknowledgement>(
          {
            type: "acknowledgeHandbook",
            payload,
          },
          "确认员工守则失败",
        ),
    };
});

export function canAccess(role: UserRole, path: string) {
  if (path.startsWith("/admin/admin-management") || path.startsWith("/admin/audit-log")) return role === "owner";
  if (role === "accountant") {
    return path === "/admin" || path === "/admin/" || path.startsWith("/admin/payroll") || path.startsWith("/admin/employees");
  }
  if (path.startsWith("/admin")) return role === "owner" || role === "admin";
  if (path.startsWith("/app")) return role === "employee" || role === "manager";
  return true;
}
