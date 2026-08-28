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
import { useI18nStore } from "@/stores/i18nStore";
import {
  localizeDepartment,
  localizePosition,
  localizeNationality,
  localizeRelationship,
  localizeEmploymentType,
  localizeShiftName,
  localizeBankName,
  localizeSalaryReason,
} from "@/utils/masterDataLocalization";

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
  const { lang } = useI18nStore();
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

  const salaryHistoryList: SalaryHistoryItem[] = user.salaryHistory && user.salaryHistory.length > 0
    ? [...user.salaryHistory].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
    : [
        {
          id: "init",
          effectiveDate: user.employmentStartDate || "2026-01-01",
          baseSalaryCents: user.baseSalaryCents,
          overtimeHourlyRateCents: user.overtimeHourlyRateCents,
          otMethod: user.otMethod || "default",
          changeReason: t("employeeProfile.initialSalary") || "初始入职薪资",
          createdAtISO: user.createdAtISO || new Date().toISOString(),
        },
      ];

  const profileTabs = [
    { key: "overview" as ProfileTabKey, label: t("employeeProfile.tabOverview") || "概览", icon: Briefcase },
    { key: "profile" as ProfileTabKey, label: t("employeeProfile.tabProfile") || "主档案明细", icon: UserIcon },
    { key: "salary" as ProfileTabKey, label: t("employeeProfile.tabSalary") || "薪资与变动履历", icon: DollarSign, count: salaryHistoryList.length },
    { key: "attendance" as ProfileTabKey, label: t("employeeProfile.tabAttendance") || "考勤排班", icon: Clock },
    { key: "leaves" as ProfileTabKey, label: t("employeeProfile.tabLeaves") || "假期档案", icon: Calendar, count: userLeaves.length },
    { key: "payslips" as ProfileTabKey, label: t("employeeProfile.tabPayslips") || "薪资单", icon: FileText, count: userPayslips.length },
    { key: "audit" as ProfileTabKey, label: t("employeeProfile.tabAudit") || "安全与审计", icon: Shield },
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
                  <span>{localizeDepartment(user.department, lang) || t("employeeProfile.unassignedDept")}</span>
                  <span>/</span>
                  <span>{localizePosition(user.title, lang) || t("employeeProfile.unassignedTitle")}</span>
                  <span className="text-[11px] text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded">
                    {localizeEmploymentType(user.employmentType, lang)}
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
                {t("employeeProfile.btnEdit")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="text-xs h-7 px-2.5"
                onClick={() => onAdjustSalary(user)}
              >
                <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                {t("employeeProfile.btnAdjustSalary")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="text-xs h-7 px-2.5"
                onClick={() => onResetPassword(user)}
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                {t("employeeProfile.btnResetPassword")}
              </Button>
              {user.status !== "resigned" && user.status !== "terminated" ? (
                <Button
                  variant="danger"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => onResign(user)}
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  {t("employeeProfile.btnResign")}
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
                  {t("employeeProfile.btnReactivate")}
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
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">{t("employeeProfile.kpiBaseSalary")}</span>
                <span className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 block tabular-nums">
                  {formatTHBFromCents(user.baseSalaryCents)}
                </span>
                <span className="text-[10px] text-slate-400">
                  {user.otMethod === "override" && user.overtimeHourlyRateCents
                    ? t("employeeProfile.kpiOtCustom", { rate: user.overtimeHourlyRateCents / 100 })
                    : t("employeeProfile.kpiOtDefault")}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">{t("employeeProfile.kpiRemainingLeaves")}</span>
                <span className="mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400 block tabular-nums">
                  {currentLeaveBalance?.closingBalanceDays ?? user.monthlyPaidLeaveDays ?? 4} {t("employeeProfile.daysUnit")}
                </span>
                <span className="text-[10px] text-slate-400">
                  {t("employeeProfile.kpiCarriedDays", { days: currentLeaveBalance?.carriedDays ?? 0 })}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">{t("employeeProfile.kpiOfficialShift")}</span>
                <span className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100 block truncate">
                  {effectiveShift?.startTimeHM}-{effectiveShift?.endTimeHM}
                </span>
                <span className="text-[10px] text-slate-400 truncate block">
                  {localizeShiftName(effectiveShift?.shiftName, lang)}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xs">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">{t("employeeProfile.kpiAttendance")}</span>
                <span className="mt-1 text-base font-bold text-blue-600 dark:text-blue-400 block tabular-nums">
                  {workedDays} {t("employeeProfile.daysUnit")}
                </span>
                <span className="text-[10px] text-slate-400">
                  {t("employeeProfile.kpiLateCount", { late: lateDays, missing: missingDays })}
                </span>
              </div>
            </div>

            {/* Quick Contact & Info Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                {t("employeeProfile.contactTitle")}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">{t("employeeProfile.contactPhone")}</span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{user.phone || t("employeeProfile.unregistered")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">{t("employeeProfile.contactEmail")}</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{user.email || t("employeeProfile.unregistered")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Building className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">{t("employeeProfile.contactLineId")}</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{user.lineId || t("employeeProfile.unregistered")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-500">{t("employeeProfile.contactLocation")}</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{primaryLocation?.name || t("employeeProfile.defaultAllLocations")}</span>
                </div>
              </div>
            </div>

            {/* Resignation Notice if Resigned */}
            {user.status === "resigned" && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-1.5 text-xs text-rose-800 dark:text-rose-300">
                <div className="font-bold flex items-center gap-1.5 text-rose-900 dark:text-rose-200">
                  <UserMinus className="h-4 w-4 text-rose-600" />
                  {t("employeeProfile.resignationNoticeTitle")}
                </div>
                <div>{t("employeeProfile.lastWorkDate")} <span className="font-mono font-semibold">{user.lastWorkDate || "—"}</span></div>
                <div>{t("employeeProfile.terminationDate")} <span className="font-mono font-semibold">{user.terminationDate || "—"}</span></div>
                {user.terminationReason && <div>{t("employeeProfile.terminationReason")} {user.terminationReason}</div>}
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
                {t("employeeProfile.personalInfoTitle")}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.empNo")}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.employeeNo || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.nameTh")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.nameTh || user.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.nameZh")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.nameZh || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.nameEn")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.nameEn || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.gender")}</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {user.gender === "female" ? t("employee.genderFemale") || "女" : user.gender === "other" ? t("employee.genderOther") || "其他" : t("employee.genderMale") || "男"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.birthDate")}</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.birthDate || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.nationality")}</span>
                  <span className="text-slate-900 dark:text-slate-100">{localizeNationality(user.nationality, lang)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.taxId")}</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.taxId || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.ssoNumber")}</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.socialSecurityNumber || "—"}</span>
                </div>
              </div>
            </div>

            {/* Employment Details */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-blue-600" />
                {t("employeeProfile.orgInfoTitle")}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.company")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.company || "CTHR Holding"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.dept")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{localizeDepartment(user.department, lang)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.title")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{localizePosition(user.title, lang)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.startDate")}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.employmentStartDate || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.probationEnd")}</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.probationEndDate || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.directReport")}</span>
                  <span className="text-slate-900 dark:text-slate-100">{user.directReportTo || "—"}</span>
                </div>
              </div>
            </div>

            {/* Emergency Contact */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-rose-600" />
                {t("employeeProfile.emergencyTitle")}
              </h3>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.emergencyName")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{user.emergencyContactName || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.emergencyRelation")}</span>
                  <span className="text-slate-900 dark:text-slate-100">{localizeRelationship(user.emergencyContactRelation, lang)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.emergencyPhone")}</span>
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
                  {t("employeeProfile.salaryTitle")}
                </h3>
                <Button size="sm" variant="secondary" onClick={() => onAdjustSalary(user)} className="h-7 text-xs">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                  {t("employeeProfile.btnRegisterSalaryAdjust")}
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.baseSalary")}</span>
                  <span className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatTHBFromCents(user.baseSalaryCents)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.otCalculation")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {user.otMethod === "override" && user.overtimeHourlyRateCents
                      ? `${user.overtimeHourlyRateCents / 100} ฿/h`
                      : "50 ฿/h"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.paymentMethod")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {user.paymentMethod === "cash" ? t("employeeProfile.paymentCash") : t("employeeProfile.paymentBank")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.bankName")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{localizeBankName(user.bankName, lang)}</span>
                </div>
              </div>

              {user.paymentMethod !== "cash" && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">{t("employeeProfile.bankAccountName")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{user.bankAccountName || user.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t("employeeProfile.bankAccountNumber")}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.bankAccountNumber || t("employeeProfile.unregistered")}</span>
                  </div>
                </div>
              )}
              {/* Tax & Statutory Deduction Profile */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                  {t("employeeProfile.statutoryDeductionsTitle")}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">{t("employeeProfile.taxSpouse")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{taxProfile?.spouseStatus || "single"}</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">{t("employeeProfile.taxChildren")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{taxProfile?.childrenCount || 0} {t("employeeProfile.personsUnit")}</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">{t("employeeProfile.taxParents")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{taxProfile?.parentsCount || 0} {t("employeeProfile.personsUnit")}</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
                    <span className="text-slate-500 text-[10px] block">{t("employeeProfile.ssoSec33")}</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {user.socialSecurityEnabled !== false ? t("employeeProfile.ssoEnrolled") : t("employeeProfile.ssoNotEnrolled")}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Salary History Table */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <History className="h-4 w-4 text-blue-600" />
                {t("employeeProfile.salaryHistoryTitle")}
              </h3>

              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("employeeProfile.colEffectiveDate")}</Th>
                      <Th className="text-right">{t("employeeProfile.colBaseSalary")}</Th>
                      <Th className="text-right">{t("employeeProfile.colOtRate")}</Th>
                      <Th>{t("employeeProfile.colReason")}</Th>
                      <Th>{t("employeeProfile.colRecordTime")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryHistoryList.map((item, idx) => (
                      <Tr key={item.id || idx}>
                        <Td className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {item.effectiveDate}
                          {idx === 0 && (
                            <span className="ml-1.5 text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold">
                              {t("employeeProfile.currentEffective")}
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
                          {localizeSalaryReason(item.changeReason, lang)}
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
                {t("employeeProfile.shiftScheduleTitle")}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.colShiftName")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{localizeShiftName(effectiveShift?.shiftName, lang)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.colWorkHours")}</span>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    {effectiveShift?.startTimeHM} - {effectiveShift?.endTimeHM}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.colBreakHours")}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {effectiveShift?.breakStartHM || "12:00"} - {effectiveShift?.breakEndHM || "13:00"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.colWeeklyOff")}</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{t("employeeProfile.daySunday")}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-blue-600" />
                {t("employeeProfile.monthlyAttendanceTitle")}
              </h3>
              <div className="overflow-x-auto max-h-64">
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("employeeProfile.colDate")}</Th>
                      <Th>{t("employeeProfile.colClockIn")}</Th>
                      <Th>{t("employeeProfile.colClockOut")}</Th>
                      <Th>{t("employeeProfile.colLateEarly")}</Th>
                      <Th>{t("employeeProfile.colStatus")}</Th>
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
                              <span className="text-rose-600 font-medium mr-1">{t("employeeProfile.lateMin", { min: att.lateMinutes })}</span>
                            )}
                            {(att.earlyLeaveMinutes || 0) > 0 && (
                              <span className="text-amber-600 font-medium">{t("employeeProfile.earlyMin", { min: att.earlyLeaveMinutes })}</span>
                            )}
                            {!(att.lateMinutes || 0) && !(att.earlyLeaveMinutes || 0) && <span className="text-slate-400">{t("employeeProfile.normal")}</span>}
                          </Td>
                          <Td>
                            <Badge tone={att.status === "normal" ? "good" : att.status === "missing" ? "danger" : "neutral"}>
                              {att.status === "normal" ? t("status.normal") || "正常" : att.status === "late" ? t("status.late") || "迟到" : att.status === "early_leave" ? t("status.earlyLeave") || "早退" : att.status === "missing" ? t("status.missing") || "缺卡" : att.status}
                            </Badge>
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={5} className="text-center text-slate-400 py-6">
                          {t("employeeProfile.noAttendanceRecords")}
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
                <span className="text-[11px] text-slate-500 block">{t("employeeProfile.closingBalance")}</span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {currentLeaveBalance?.closingBalanceDays ?? 4} {t("employeeProfile.daysUnit")}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <span className="text-[11px] text-slate-500 block">{t("employeeProfile.carriedDays")}</span>
                <span className="text-lg font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                  {currentLeaveBalance?.carriedDays ?? 0} {t("employeeProfile.daysUnit")}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <span className="text-[11px] text-slate-500 block">{t("employeeProfile.usedDays")}</span>
                <span className="text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {currentLeaveBalance?.usedPaidDays ?? 0} {t("employeeProfile.daysUnit")}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                {t("employeeProfile.leaveHistoryTitle")}
              </h3>
              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("employeeProfile.colLeaveType")}</Th>
                      <Th>{t("employeeProfile.colStartTime")}</Th>
                      <Th>{t("employeeProfile.colEndTime")}</Th>
                      <Th>{t("employeeProfile.colDuration")}</Th>
                      <Th>{t("employeeProfile.colApprovalStatus")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {userLeaves.length > 0 ? (
                      userLeaves.map(leave => (
                        <Tr key={leave.id}>
                          <Td className="font-medium text-slate-900 dark:text-slate-100">{leave.leaveType}</Td>
                          <Td className="font-mono text-xs">{leave.startISO.slice(0, 16).replace("T", " ")}</Td>
                          <Td className="font-mono text-xs">{leave.endISO.slice(0, 16).replace("T", " ")}</Td>
                          <Td className="text-xs font-medium">{leave.hours || 8} h</Td>
                          <Td>
                            <Badge tone={leave.status === "approved" ? "good" : leave.status === "rejected" ? "danger" : "warn"}>
                              {leave.status === "approved" ? t("employeeProfile.statusApproved") : leave.status === "rejected" ? t("employeeProfile.statusRejected") : t("employeeProfile.statusPending")}
                            </Badge>
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={5} className="text-center text-slate-400 py-6">
                          {t("employeeProfile.noLeaveRecords")}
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
                {t("employeeProfile.payslipHistoryTitle")}
              </h3>

              <div className="overflow-x-auto">
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("employeeProfile.colMonth")}</Th>
                      <Th className="text-right">{t("employeeProfile.colBaseSalary")}</Th>
                      <Th className="text-right">{t("employeeProfile.colOtRate")}</Th>
                      <Th className="text-right">{t("employeeProfile.colStatutoryDeductions")}</Th>
                      <Th className="text-right">{t("employeeProfile.colNetPay")}</Th>
                      <Th>{t("employeeProfile.colApprovalStatus")}</Th>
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
                              {pay.status === "PAID" ? t("employeeProfile.statusPaid") : pay.isLocked ? t("employeeProfile.statusLocked") : t("employeeProfile.statusDraft")}
                            </Badge>
                          </Td>
                        </Tr>
                      ))
                    ) : (
                      <Tr>
                        <Td colSpan={6} className="text-center text-slate-400 py-6">
                          {t("employeeProfile.noPayslips")}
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
                {t("employeeProfile.securityTitle")}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.username")}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">@{user.username}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.failedLogins")}</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{user.failedLoginCount || 0}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t("employeeProfile.lockStatus")}</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {user.lockedUntilISO ? t("employeeProfile.lockUntil", { time: user.lockedUntilISO.slice(11, 16) }) : t("employeeProfile.unlocked")}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                <History className="h-4 w-4 text-blue-600" />
                {t("employeeProfile.auditTitle")}
              </h3>
              <div className="overflow-x-auto max-h-64">
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("employeeProfile.colRecordTime")}</Th>
                      <Th>{t("employeeProfile.colAction")}</Th>
                      <Th>{t("employeeProfile.colActor")}</Th>
                      <Th>{t("employeeProfile.colDetails")}</Th>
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
                          {t("employeeProfile.noAuditLogs")}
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
