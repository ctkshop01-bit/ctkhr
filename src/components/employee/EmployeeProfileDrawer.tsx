import { useState } from "react";
import {
  User as UserIcon,
  Briefcase,
  DollarSign,
  Phone,
  Clock,
  Calendar,
  Shield,
  FileText,
  History,
  KeyRound,
  UserMinus,
  Edit3,
  Building,
  CreditCard,
  Mail,
  MapPin,
  TrendingUp,
} from "lucide-react";
import Drawer from "@/components/ui/Drawer";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Table, Th, Tr, Td } from "@/components/ui/Table";
import type { PublicUser, SalaryHistoryItem } from "@/types/domain";
import { useDbStore } from "@/stores/dbStore";
import { formatTHBFromCents, toMonthISO } from "@/utils/core";
import { useT } from "@/i18n/useT";

export type ProfileTabKey = "overview" | "profile" | "salary" | "attendance" | "leaves" | "payslips" | "audit";

interface Props {
  open: boolean;
  user: PublicUser | null;
  onClose: () => void;
  onEdit: (user: PublicUser) => void;
  onAdjustSalary: (user: PublicUser) => void;
  onResetPassword: (user: PublicUser) => void;
  onResign: (user: PublicUser) => void;
}

export default function EmployeeProfileDrawer({
  open,
  user,
  onClose,
  onEdit,
  onAdjustSalary,
  onResetPassword,
  onResign,
}: Props) {
  const db = useDbStore();
  const t = useT();
  const {
    payrollItems,
    leaveBalances,
    leaveRequests,
    attendanceDaily,
    shiftSchedules,
    companyShiftConfig,
    employeeTaxProfiles,
    attendanceLocations,
    auditLogs,
    setUserStatus,
    loadSharedSnapshot,
  } = db;

  const [activeTab, setActiveTab] = useState<ProfileTabKey>("overview");
  const currentMonthISO = toMonthISO(new Date());

  if (!user) return null;

  // Derived user statistics
  const currentLeaveBalance = leaveBalances.find(b => b.userId === user.id && b.month === currentMonthISO);
  const taxProfile = employeeTaxProfiles.find(p => p.userId === user.id);
  const shiftSchedule = shiftSchedules.find(s => s.userId === user.id);
  const defaultShift = companyShiftConfig?.defaultShift;
  const effectiveShift = shiftSchedule || defaultShift;

  const userPayslips = (payrollItems || [])
    .filter(p => p.userId === user.id)
    .sort((a, b) => b.monthISO.localeCompare(a.monthISO));

  const userLeaves = (leaveRequests || [])
    .filter(l => l.userId === user.id)
    .sort((a, b) => b.startISO.localeCompare(a.startISO));

  const userAttendanceMonth = (attendanceDaily || []).filter(
    a => a.userId === user.id && a.dateISO.startsWith(currentMonthISO)
  );

  const workedDays = userAttendanceMonth.filter(a => a.clockInISO && a.clockOutISO).length;
  const lateDays = userAttendanceMonth.filter(a => (a.lateMinutes || 0) > 0).length;
  const missingDays = userAttendanceMonth.filter(a => a.status === "missing").length;

  const userAuditLogs = (auditLogs || [])
    .filter(log => log.entityId === user.id || log.actorUserId === user.id)
    .slice(0, 30);

  const primaryLocation = (attendanceLocations || []).find(l => l.id === user.primaryAttendanceLocationId);

  const statusToneMap: Record<string, "good" | "warn" | "danger" | "neutral"> = {
    active: "good",
    probation: "warn",
    suspended: "danger",
    inactive: "neutral",
    resigned: "neutral",
    terminated: "danger",
  };

  const statusLabelMap: Record<string, string> = {
    active: t("status.active"),
    probation: t("status.probation"),
    suspended: t("status.suspended"),
    inactive: t("status.inactive"),
    resigned: t("status.resigned"),
    terminated: t("status.terminated"),
  };

  const employmentTypeLabelMap: Record<string, string> = {
    regular: t("employmentType.regular"),
    probation: t("employmentType.probation"),
    temporary: t("employmentType.temporary"),
    part_time: t("employmentType.part_time"),
  };

  const salaryHistoryList: SalaryHistoryItem[] = user.salaryHistory && user.salaryHistory.length > 0
    ? [...user.salaryHistory].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
    : [
        {
          id: "init",
          effectiveDate: user.employmentStartDate || "2026-01-01",
          baseSalaryCents: user.baseSalaryCents,
          overtimeHourlyRateCents: user.overtimeHourlyRateCents,
          otMethod: user.otMethod || "default",
          changeReason: "初始入职薪资",
          createdAtISO: user.createdAtISO || new Date().toISOString(),
        },
      ];

  const profileTabs = [
    { key: "overview" as ProfileTabKey, label: "概览", icon: Briefcase },
    { key: "profile" as ProfileTabKey, label: "主档案明细", icon: UserIcon },
    { key: "salary" as ProfileTabKey, label: "薪资与变动履历", icon: DollarSign, count: salaryHistoryList.length },
    { key: "attendance" as ProfileTabKey, label: "考勤排班", icon: Clock },
    { key: "leaves" as ProfileTabKey, label: "假期档案", icon: Calendar, count: userLeaves.length },
    { key: "payslips" as ProfileTabKey, label: "薪资单", icon: FileText, count: userPayslips.length },
    { key: "audit" as ProfileTabKey, label: "安全与审计", icon: Shield },
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title=""
      className="max-w-2xl"
    >
      <div className="flex flex-col space-y-4 -mt-2">
        {/* Profile Hero Header Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-50 to-blue-50/40 dark:from-slate-900 dark:to-slate-800/60 p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-14 w-14 rounded-2xl bg-blue-600 text-white font-bold text-xl flex items-center justify-center shadow-md overflow-hidden flex-shrink-0">
                {user.photoUrl ? (
                  <img src={user.photoUrl} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  <span>{(user.name || user.username).slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                    {user.nameTh || user.name}
                  </h2>
                  {user.nickname && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 font-medium text-slate-700 dark:text-slate-300">
                      ({user.nickname})
                    </span>
                  )}
                  <Badge tone={statusToneMap[user.status] || "neutral"}>
                    {statusLabelMap[user.status] || user.status}
                  </Badge>
                </div>

                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                  <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                    {user.employeeNo || `EMP-${user.id.slice(-4)}`}
                  </span>
                  <span>•</span>
                  <span>@{user.username}</span>
                  {user.nameZh && <span>• {user.nameZh}</span>}
                  {user.nameEn && <span>• {user.nameEn}</span>}
                </div>

                <div className="mt-1.5 flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>{user.department || "未分部门"}</span>
                  <span>/</span>
                  <span>{user.title || "未设职位"}</span>
                  <span className="text-[11px] text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded">
                    {employmentTypeLabelMap[user.employmentType || "regular"]}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap sm:flex-col gap-1.5 flex-shrink-0">
              <Button
                variant="primary"
                size="sm"
                className="text-xs h-7 px-2.5"
                onClick={() => onEdit(user)}
              >
                <Edit3 className="h-3.5 w-3.5" />
                编辑主档案
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="text-xs h-7 px-2.5"
                onClick={() => onAdjustSalary(user)}
              >
                <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                薪资调整
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="text-xs h-7 px-2.5"
                onClick={() => onResetPassword(user)}
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                重置密码
              </Button>
              {user.status !== "resigned" && user.status !== "terminated" ? (
                <Button
                  variant="danger"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => onResign(user)}
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  办理离职
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={async () => {
                    await setUserStatus(user.id, "active");
                    await loadSharedSnapshot();
                  }}
                >
                  重新入职激活
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 -mx-5 px-5 gap-1 overflow-x-auto">
          {profileTabs.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                  active
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20"
                    : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 1. OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-4 pt-1">
            {/* Metric KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">当前基础月薪</span>
                <span className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 block tabular-nums">
                  {formatTHBFromCents(user.baseSalaryCents)}
                </span>
                <span className="text-[10px] text-slate-400">
                  {user.otMethod === "override" && user.overtimeHourlyRateCents
                    ? `加班: ${user.overtimeHourlyRateCents / 100}฿/h`
                    : "加班: 50฿/h"}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">剩余带薪假期</span>
                <span className="mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400 block tabular-nums">
                  {currentLeaveBalance?.closingBalanceDays ?? user.monthlyPaidLeaveDays ?? 4} 天
                </span>
                <span className="text-[10px] text-slate-400">
                  上月结转: {currentLeaveBalance?.carriedDays ?? 0}天
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">官方排班工时</span>
                <span className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                  {effectiveShift?.startTimeHM}-{effectiveShift?.endTimeHM}
                </span>
                <span className="text-[10px] text-slate-400 truncate block">
                  {effectiveShift?.shiftName || "标准班"}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">本月考勤出勤</span>
                <span className="mt-1 text-base font-bold text-blue-600 dark:text-blue-400 block tabular-nums">
                  {workedDays} 天
                </span>
                <span className="text-[10px] text-slate-400">
                  迟到: {lateDays} 次 · 缺卡: {missingDays}
                </span>
              </div>
            </div>

            {/* Quick Contact & Info Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                联系方式与常用信息
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">电话：</span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{user.phone || "未登记"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">邮箱：</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{user.email || "未登记"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Building className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">LINE ID：</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{user.lineId || "未登记"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">考勤区域：</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{primaryLocation?.name || "默认全区域"}</span>
                </div>
              </div>
            </div>

            {/* Resignation Notice if Resigned */}
            {user.status === "resigned" && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-1.5 text-xs text-rose-800 dark:text-rose-300">
                <div className="font-bold flex items-center gap-1.5 text-rose-900 dark:text-rose-200">
                  <UserMinus className="h-4 w-4 text-rose-600" />
                  员工离职归档备忘
                </div>
                <div>最后工作日：<span className="font-mono font-semibold">{user.lastWorkDate || "—"}</span></div>
                <div>正式离职日期：<span className="font-mono font-semibold">{user.terminationDate || "—"}</span></div>
                {user.terminationReason && <div>离职原因：{user.terminationReason}</div>}
              </div>
            )}
          </div>
        )}

        {/* 2. MASTER PROFILE DETAILS TAB */}
        {activeTab === "profile" && (
          <div className="space-y-4 pt-1">
            {/* Personal Details */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <UserIcon className="h-4 w-4 text-blue-600" />
                个人基础档案
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">员工编号</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.employeeNo || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">泰文全名</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.nameTh || user.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">中文姓名</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.nameZh || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">英文姓名</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.nameEn || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">性别</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {user.gender === "female" ? t("employee.genderFemale") || "女" : user.gender === "other" ? "其他" : t("employee.genderMale") || "男"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">出生日期</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.birthDate || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">国籍</span>
                  <span className="text-slate-900 dark:text-slate-100">{user.nationality || "Thai / 泰国"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">个人税号 / 身份证</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.taxId || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">社保卡号</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.socialSecurityNumber || "—"}</span>
                </div>
              </div>
            </div>

            {/* Employment Details */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-blue-600" />
                雇佣与组织信息
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">所属公司</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.company || "CTHR Holding"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">部门</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.department || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">岗位职位</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.title || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">入职日期</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.employmentStartDate || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">试用期截止日</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.probationEndDate || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">直属上级</span>
                  <span className="text-slate-900 dark:text-slate-100">{user.directReportTo || "—"}</span>
                </div>
              </div>
            </div>

            {/* Emergency Contact */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-rose-600" />
                紧急联系人档案
              </h3>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">联系人姓名</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.emergencyContactName || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">与员工关系</span>
                  <span className="text-slate-900 dark:text-slate-100">{user.emergencyContactRelation || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">紧急电话</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.emergencyContactPhone || "—"}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. SALARY & STATUTORY TAB */}
        {activeTab === "salary" && (
          <div className="space-y-4 pt-1">
            {/* Current Salary & Bank Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  当前薪酬与发放账户
                </h3>
                <Button size="sm" variant="secondary" onClick={() => onAdjustSalary(user)} className="h-7 text-xs">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                  登记薪资调整
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">基础月薪</span>
                  <span className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatTHBFromCents(user.baseSalaryCents)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">加班计提标准</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {user.otMethod === "override" && user.overtimeHourlyRateCents
                      ? `${user.overtimeHourlyRateCents / 100} ฿/h (自定义)`
                      : "50 ฿/h (公司统一标准)"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">发放方式</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {user.paymentMethod === "cash" ? "现金发放" : "银行转账"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">开户银行</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.bankName || "开泰银行 (KBANK)"}</span>
                </div>
              </div>

              {user.paymentMethod !== "cash" && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">银行户名</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{user.bankAccountName || user.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">银行账号</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.bankAccountNumber || "未登记"}</span>
                  </div>
                </div>
              )}
              {/* Tax & Statutory Deduction Profile */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                  法定社保与个税抵扣配置 (Tax Deductions & Allowances)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">婚姻个税状态</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{taxProfile?.spouseStatus || "未婚"}</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">受抚养子女数量</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{taxProfile?.childrenCount || 0} 人</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">赡养父母数量</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{taxProfile?.parentsCount || 0} 人</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">法定社保 (Section 33)</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {user.socialSecurityEnabled !== false ? "已参保" : "未参保"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Salary History Table */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <History className="h-4 w-4 text-blue-600" />
                薪资变动历史台账
              </h3>

              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>生效日期</Th>
                      <Th className="text-right">基础月薪</Th>
                      <Th className="text-right">加班标准</Th>
                      <Th>变动事由</Th>
                      <Th>记录时间</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryHistoryList.map((item, idx) => (
                      <Tr key={item.id || idx}>
                        <Td className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {item.effectiveDate}
                          {idx === 0 && (
                            <span className="ml-1.5 text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold">
                              当前执行
                            </span>
                          )}
                        </Td>
                        <Td className="text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatTHBFromCents(item.baseSalaryCents)}
                        </Td>
                        <Td className="text-right text-slate-600 dark:text-slate-400 text-xs">
                          {item.otMethod === "override" && item.overtimeHourlyRateCents
                            ? `${item.overtimeHourlyRateCents / 100} ฿/h`
                            : "50 ฿/h"}
                        </Td>
                        <Td className="text-slate-800 dark:text-slate-200 text-xs font-medium">
                          {item.changeReason || "薪资调整"}
                        </Td>
                        <Td className="text-slate-400 text-[11px] font-mono">
                          {item.createdAtISO ? item.createdAtISO.slice(0, 10) : "—"}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            </div>
          </div>
        )}

        {/* 4. ATTENDANCE & SHIFTS TAB */}
        {activeTab === "attendance" && (
          <div className="space-y-4 pt-1">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-blue-600" />
                排班与打卡基准
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">当前班次</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{effectiveShift?.shiftName || "标准班次"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">工作时间</span>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    {effectiveShift?.startTimeHM} - {effectiveShift?.endTimeHM}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">午休时间</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {effectiveShift?.breakStartHM || "12:00"} - {effectiveShift?.breakEndHM || "13:00"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">每周公休日</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">周日</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-blue-600" />
                本月出勤明细 (This Month's Attendance)
              </h3>
              <div className="overflow-x-auto max-h-64">
                <Table>
                  <thead>
                    <tr>
                      <Th>日期</Th>
                      <Th>上班打卡</Th>
                      <Th>下班打卡</Th>
                      <Th>迟到/早退</Th>
                      <Th>状态</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {userAttendanceMonth.length > 0 ? (
                      userAttendanceMonth.map(att => (
                        <Tr key={att.id}>
                          <Td className="font-mono text-xs">{att.dateISO}</Td>
                          <Td className="font-mono text-xs text-slate-800 dark:text-slate-200">
                            {att.clockInISO ? att.clockInISO.slice(11, 16) : "—"}
                          </Td>
                          <Td className="font-mono text-xs text-slate-800 dark:text-slate-200">
                            {att.clockOutISO ? att.clockOutISO.slice(11, 16) : "—"}
                          </Td>
                          <Td className="text-xs">
                            {(att.lateMinutes || 0) > 0 && (
                              <span className="text-rose-600 font-medium mr-1">迟到{att.lateMinutes}m</span>
                            )}
                            {(att.earlyLeaveMinutes || 0) > 0 && (
                              <span className="text-amber-600 font-medium">早退{att.earlyLeaveMinutes}m</span>
                            )}
                            {!(att.lateMinutes || 0) && !(att.earlyLeaveMinutes || 0) && <span className="text-slate-400">正常</span>}
                          </Td>
                          <Td>
                            <Badge tone={att.status === "normal" ? "good" : att.status === "missing" ? "danger" : "neutral"}>
                              {att.status === "normal" ? "正常" : att.status === "late" ? "迟到" : att.status === "early_leave" ? "早退" : att.status === "missing" ? "缺卡" : att.status}
                            </Badge>
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={5} className="text-center text-slate-400 py-6">
                          本月暂无考勤打卡记录
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </div>
            </div>
          </div>
        )}

        {/* 5. LEAVES TAB */}
        {activeTab === "leaves" && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <span className="text-[11px] text-slate-500 block">本月期末额度</span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {currentLeaveBalance?.closingBalanceDays ?? 4} 天
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <span className="text-[11px] text-slate-500 block">上月结转天数</span>
                <span className="text-lg font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                  {currentLeaveBalance?.carriedDays ?? 0} 天
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <span className="text-[11px] text-slate-500 block">本月已请天数</span>
                <span className="text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {currentLeaveBalance?.usedPaidDays ?? 0} 天
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                请假申请历史
              </h3>
              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>类型</Th>
                      <Th>开始时间</Th>
                      <Th>结束时间</Th>
                      <Th>时长</Th>
                      <Th>审批状态</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {userLeaves.length > 0 ? (
                      userLeaves.map(leave => (
                        <Tr key={leave.id}>
                          <Td className="font-medium text-slate-900 dark:text-slate-100">{leave.leaveType}</Td>
                          <Td className="font-mono text-xs">{leave.startISO.slice(0, 16).replace("T", " ")}</Td>
                          <Td className="font-mono text-xs">{leave.endISO.slice(0, 16).replace("T", " ")}</Td>
                          <Td className="text-xs font-medium">{leave.hours || 8} 小时</Td>
                          <Td>
                            <Badge tone={leave.status === "approved" ? "good" : leave.status === "rejected" ? "danger" : "warn"}>
                              {leave.status === "approved" ? "已批准" : leave.status === "rejected" ? "已驳回" : "审批中"}
                            </Badge>
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={5} className="text-center text-slate-400 py-6">
                          暂无请假申请记录
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </div>
            </div>
          </div>
        )}

        {/* 6. PAYSLIPS TAB */}
        {activeTab === "payslips" && (
          <div className="space-y-4 pt-1">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                已生成工资单历史
              </h3>

              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>月份</Th>
                      <Th className="text-right">基础工资</Th>
                      <Th className="text-right">加班费</Th>
                      <Th className="text-right">法定扣款</Th>
                      <Th className="text-right">实发净薪</Th>
                      <Th>状态</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {userPayslips.length > 0 ? (
                      userPayslips.map(pay => (
                        <Tr key={pay.id}>
                          <Td className="font-mono font-bold text-blue-600 dark:text-blue-400">
                            {pay.monthISO}
                          </Td>
                          <Td className="text-right font-medium tabular-nums">
                            {formatTHBFromCents(pay.baseSalaryCents)}
                          </Td>
                          <Td className="text-right text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                            {formatTHBFromCents(pay.overtimePayCents || 0)}
                          </Td>
                          <Td className="text-right text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                            {formatTHBFromCents((pay.socialSecurityEmployeeCents || 0) + (pay.taxWithholdingCents || 0))}
                          </Td>
                          <Td className="text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatTHBFromCents(pay.netPayCents)}
                          </Td>
                          <Td>
                            <Badge tone={pay.status === "PAID" ? "good" : pay.isLocked ? "warn" : "neutral"}>
                              {pay.status === "PAID" ? "已发放" : pay.isLocked ? "已归档锁定" : "草稿"}
                            </Badge>
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={6} className="text-center text-slate-400 py-6">
                          暂无历史工资单记录
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </div>
            </div>
          </div>
        )}

        {/* 7. SECURITY & AUDIT TAB */}
        {activeTab === "audit" && (
          <div className="space-y-4 pt-1">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-blue-600" />
                账号安全概况
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">登录用户名</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">@{user.username}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">连续登录失败</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.failedLoginCount || 0} 次</span>
                </div>
                <div>
                  <span className="text-slate-500 block">账号锁定状态</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {user.lockedUntilISO ? `锁定至 ${user.lockedUntilISO.slice(11, 16)}` : "正常未锁定"}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <History className="h-4 w-4 text-blue-600" />
                员工专属审计追踪日志
              </h3>
              <div className="overflow-x-auto max-h-64">
                <Table>
                  <thead>
                    <tr>
                      <Th>时间</Th>
                      <Th>操作动作</Th>
                      <Th>执行人</Th>
                      <Th>详情说明</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {userAuditLogs.length > 0 ? (
                      userAuditLogs.map((log, idx) => (
                        <Tr key={log.id || idx}>
                          <Td className="font-mono text-[11px] text-slate-400">
                            {log.createdAtISO ? log.createdAtISO.slice(0, 19).replace("T", " ") : "—"}
                          </Td>
                          <Td className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {log.action}
                          </Td>
                          <Td className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                            {log.actorUserId || "admin"}
                          </Td>
                          <Td className="text-xs text-slate-500 max-w-xs truncate">
                            {log.reason || JSON.stringify(log.after || log.before || "—")}
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={4} className="text-center text-slate-400 py-6">
                          暂无审计日志记录
                        </Td>
                      </Tr>
                    )}
                  </tbody>
                </Table>
              </div>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
