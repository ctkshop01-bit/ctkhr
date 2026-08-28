import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock4,
  FileText,
  XCircle,
  Paperclip,
  Upload,
  AlertCircle,
  RotateCcw,
  Calendar,
  Sun,
  Moon,
  Clock,
  Filter,
} from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import Tabs from "@/components/ui/Tabs";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatLocalizedDate, formatTimeHM, toMonthISO, toDateISO } from "@/utils/core";
import { calculateLeaveDuration } from "@/utils/leaveReconciliation";
import { useT } from "@/i18n/useT";
import { LeaveType, LeavePaidStatus, LeaveDurationMode, LeaveHalfDayPeriod } from "@/types/domain";

function getRequestSubmitErrorKey(error: unknown) {
  if (error instanceof Error) {
    if (/APPROVER_NOT_CONFIGURED|reviewer is not configured|公司尚未配置审批人/i.test(error.message)) {
      return "employee.requests.submitErrorReviewerNotConfigured";
    }
    return "employee.requests.submitErrorGeneric";
  }
  return "employee.requests.submitErrorGeneric";
}

export default function EmployeeRequests() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);
  const [tab, setTab] = useState<"leave" | "overtime">("leave");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<string>("all");

  const todayStr = useMemo(() => toDateISO(new Date()), []);

  // Employee Official Schedule Lookup
  const currentUser = useMemo(() => db.users.find(u => u.id === userId), [db.users, userId]);
  const employeeSchedule = useMemo(() => {
    const custom = (db.shiftSchedules || []).find(
      s => s.userId === userId && s.effectiveFrom <= todayStr && (!s.effectiveTo || s.effectiveTo >= todayStr)
    );
    const defaultShift = db.companyShiftConfig?.enabled !== false ? db.companyShiftConfig?.defaultShift : null;
    const effective = custom || defaultShift;
    return {
      startTimeHM: effective?.startTimeHM || "08:00",
      endTimeHM: effective?.endTimeHM || "17:00",
      breakStartHM: effective?.breakStartHM || "12:00",
      breakEndHM: effective?.breakEndHM || "13:00",
      weeklyOffDays: currentUser?.weeklyOffDays || [0],
    };
  }, [db.shiftSchedules, db.companyShiftConfig, userId, todayStr, currentUser]);

  // Leave form state
  const [leaveType, setLeaveType] = useState<LeaveType>("annual");
  const [durationMode, setDurationMode] = useState<LeaveDurationMode>("DAY");
  const [halfDayPeriod, setHalfDayPeriod] = useState<LeaveHalfDayPeriod>("AM");

  // Mode: DAY
  const [dayStartDate, setDayStartDate] = useState(todayStr);
  const [dayEndDate, setDayEndDate] = useState(todayStr);

  // Mode: HALF_DAY
  const [halfDayDate, setHalfDayDate] = useState(todayStr);

  // Mode: HOURLY
  const [hourlyDate, setHourlyDate] = useState(todayStr);
  const [hourlyStartTime, setHourlyStartTime] = useState("08:00");
  const [hourlyEndTime, setHourlyEndTime] = useState("12:00");

  const [leaveReason, setLeaveReason] = useState("");
  const [paidStatus, setPaidStatus] = useState<LeavePaidStatus>("paid");
  const [attachment, setAttachment] = useState<{ fileName: string; fileUrl: string } | null>(null);
  const [attachmentLoading, setAttachmentLoading] = useState(false);

  // Overtime form state
  const [otStart, setOtStart] = useState("");
  const [otEnd, setOtEnd] = useState("");
  const [otReason, setOtReason] = useState("");
  const [otHourlyRate, setOtHourlyRate] = useState("");

  // Construct startISO and endISO based on active durationMode
  const { startISO, endISO, formattedDateRange } = useMemo(() => {
    if (durationMode === "DAY") {
      const s = dayStartDate || todayStr;
      const e = dayEndDate || s;
      const start = new Date(`${s}T${employeeSchedule.startTimeHM}:00`);
      const end = new Date(`${e}T${employeeSchedule.endTimeHM}:00`);
      return {
        startISO: Number.isNaN(start.getTime()) ? null : start.toISOString(),
        endISO: Number.isNaN(end.getTime()) ? null : end.toISOString(),
        formattedDateRange: s === e ? s : `${s} ~ ${e}`,
      };
    }

    if (durationMode === "HALF_DAY") {
      const d = halfDayDate || todayStr;
      const startTime = halfDayPeriod === "AM" ? employeeSchedule.startTimeHM : employeeSchedule.breakEndHM;
      const endTime = halfDayPeriod === "AM" ? employeeSchedule.breakStartHM : employeeSchedule.endTimeHM;
      const start = new Date(`${d}T${startTime}:00`);
      const end = new Date(`${d}T${endTime}:00`);
      return {
        startISO: Number.isNaN(start.getTime()) ? null : start.toISOString(),
        endISO: Number.isNaN(end.getTime()) ? null : end.toISOString(),
        formattedDateRange: `${d} (${halfDayPeriod === "AM" ? t("leave.halfDay.am") : t("leave.halfDay.pm")} ${startTime}-${endTime})`,
      };
    }

    // HOURLY
    const d = hourlyDate || todayStr;
    const start = new Date(`${d}T${hourlyStartTime || "08:00"}:00`);
    const end = new Date(`${d}T${hourlyEndTime || "17:00"}:00`);
    return {
      startISO: Number.isNaN(start.getTime()) ? null : start.toISOString(),
      endISO: Number.isNaN(end.getTime()) ? null : end.toISOString(),
      formattedDateRange: `${d} ${hourlyStartTime}-${hourlyEndTime}`,
    };
  }, [
    durationMode,
    dayStartDate,
    dayEndDate,
    halfDayDate,
    halfDayPeriod,
    hourlyDate,
    hourlyStartTime,
    hourlyEndTime,
    employeeSchedule,
    todayStr,
    t,
  ]);

  const targetDateForBalance =
    durationMode === "DAY" ? dayStartDate : durationMode === "HALF_DAY" ? halfDayDate : hourlyDate;
  const leaveMonthISO = targetDateForBalance ? targetDateForBalance.slice(0, 7) : toMonthISO(new Date());
  const currentBalance = db.leaveBalances.find(b => b.userId === userId && b.month === leaveMonthISO);
  const availablePaidLeaveDays = currentBalance?.closingBalanceDays ?? 0;

  // Duration calculation with full schedule context
  const durationInfo = useMemo(() => {
    if (!startISO || !endISO) return null;
    return calculateLeaveDuration({
      leaveType,
      startISO,
      endISO,
      mode: durationMode,
      halfDayPeriod,
      shiftConfig: employeeSchedule,
      weeklyOffDays: employeeSchedule.weeklyOffDays,
    });
  }, [startISO, endISO, leaveType, durationMode, halfDayPeriod, employeeSchedule]);

  const leaveDays = durationInfo ? durationInfo.durationDays : 0;
  const expectedPaidDays = paidStatus === "paid" ? Math.min(availablePaidLeaveDays, leaveDays) : 0;
  const expectedUnpaidDays = Math.max(0, leaveDays - expectedPaidDays);
  const postRequestPaidBalance = Math.max(0, availablePaidLeaveDays - expectedPaidDays);

  const leaveList = useMemo(() => {
    let list = db.leaveRequests.filter(r => r.userId === userId);
    if (leaveStatusFilter !== "all") {
      list = list.filter(r => r.status === leaveStatusFilter);
    }
    return list.slice().sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1));
  }, [db.leaveRequests, userId, leaveStatusFilter]);

  const otList = useMemo(() => {
    return db.overtimeRequests
      .filter(r => r.userId === userId)
      .slice()
      .sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1));
  }, [db.overtimeRequests, userId]);

  const overtimeEstimate = useMemo(() => {
    if (!otStart || !otEnd) return 0;
    const start = new Date(otStart);
    const end = new Date(otEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
    const me = db.users.find(u => u.id === userId);
    const baseSalaryCents = me?.baseSalaryCents ?? 0;
    const monthHours = 21.75 * 8;
    const baseHourlyRateCents = Math.round(baseSalaryCents / monthHours);
    const defaultHourlyRateCents = Math.round(baseHourlyRateCents * 1.5);
    const parsed = Number(otHourlyRate);
    const hourlyRateCents =
      Number.isFinite(parsed) && parsed > 0
        ? Math.round(parsed * 100)
        : typeof me?.overtimeHourlyRateCents === "number" && me.overtimeHourlyRateCents > 0
          ? me.overtimeHourlyRateCents
          : defaultHourlyRateCents;
    const hours = Math.max(0, Math.round(((end.getTime() - start.getTime()) / 36e5) * 2) / 2);
    return Math.round(hours * hourlyRateCents);
  }, [db.users, otEnd, otHourlyRate, otStart, userId]);

  const statusTone = (status: string) => {
    if (status === "approved") return { tone: "good" as const, label: t("status.approved"), icon: CheckCircle2 };
    if (status === "rejected") return { tone: "bad" as const, label: t("status.rejected"), icon: XCircle };
    if (status === "pending") return { tone: "warn" as const, label: t("status.pending"), icon: Clock4 };
    if (status === "cancellation_requested")
      return { tone: "warn" as const, label: t("leave.status.cancellationRequested"), icon: RotateCcw };
    if (status === "cancelled")
      return { tone: "neutral" as const, label: t("employee.requests.statusCancelled"), icon: XCircle };
    return { tone: "neutral" as const, label: status, icon: FileText };
  };

  const getLeaveTypeLabel = (type: string) => {
    switch (type) {
      case "annual":
      case "ANNUAL_LEAVE":
        return t("leave.type.annual");
      case "sick":
      case "SICK_LEAVE":
        return t("leave.type.sick");
      case "personal":
      case "PERSONAL_LEAVE":
        return t("leave.type.personal");
      case "temporary":
      case "TEMPORARY_LEAVE":
        return t("leave.type.temporary");
      case "unpaid":
      case "UNPAID_LEAVE":
        return t("leave.type.unpaid");
      case "maternity":
        return t("leave.type.maternity");
      case "paternity":
        return t("leave.type.paternity");
      case "bereavement":
        return t("leave.type.bereavement");
      default:
        return t("leave.type.other");
    }
  };

  const getPaidStatusLabel = (status?: string) => {
    switch (status) {
      case "paid":
        return t("leave.paid.paid");
      case "unpaid":
        return t("leave.paid.unpaid");
      case "partial":
        return t("leave.paid.partial");
      default:
        return t("leave.paid.paid");
    }
  };

  // Quick preset for hourly/temporary leave
  const applyHourlyPreset = (minutes: number) => {
    setDurationMode("HOURLY");
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const currentHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    setHourlyStartTime(currentHM);
    const end = new Date(now.getTime() + minutes * 60000);
    const endHM = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
    setHourlyEndTime(endHM);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAttachmentLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment({
        fileName: file.name,
        fileUrl: reader.result as string,
      });
      setAttachmentLoading(false);
    };
    reader.onerror = () => {
      setAttachmentLoading(false);
      alert(t("action.failed"));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="pb-24 lg:pb-0 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            {t("employee.requests.title")}
          </div>
          <div className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            {t("employee.requests.subtitle")}
          </div>
        </div>
        <Tabs
          options={[
            { key: "leave", label: t("admin.approvals.leave") },
            { key: "overtime", label: t("admin.approvals.overtime") },
          ]}
          value={tab}
          onChange={k => setTab(k as "leave" | "overtime")}
        />
      </div>

      {tab === "leave" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* LEAVE SUBMISSION FORM */}
          <Card className="border-slate-200 dark:border-zinc-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800">
              <CardTitle className="text-base font-semibold">{t("employee.requests.leaveSubmit")}</CardTitle>
              <CardDescription className="text-xs">{t("employee.requests.leaveSubmitDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="grid gap-4">
                {/* 1. Leave Type */}
                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("employee.requests.leaveType")}
                  </div>
                  <Select
                    value={leaveType}
                    onChange={e => {
                      const newType = e.target.value as LeaveType;
                      setLeaveType(newType);
                      // Set default paid status
                      if (newType === "unpaid") setPaidStatus("unpaid");
                      else if (newType === "personal") setPaidStatus("unpaid");
                      else setPaidStatus("paid");
                      // If temporary, default mode to HOURLY
                      if (newType === "temporary") setDurationMode("HOURLY");
                    }}
                  >
                    <option value="annual">{t("leave.type.annual")}</option>
                    <option value="sick">{t("leave.type.sick")}</option>
                    <option value="personal">{t("leave.type.personal")}</option>
                    <option value="temporary">{t("leave.type.temporary")}</option>
                    <option value="unpaid">{t("leave.type.unpaid")}</option>
                    <option value="maternity">{t("leave.type.maternity")}</option>
                    <option value="paternity">{t("leave.type.paternity")}</option>
                    <option value="bereavement">{t("leave.type.bereavement")}</option>
                    <option value="other">{t("leave.type.other")}</option>
                  </Select>
                </div>

                {/* 2. Leave Duration Mode Selector (DAY, HALF_DAY, HOURLY) */}
                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("leave.mode.title")}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setDurationMode("DAY")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                        durationMode === "DAY"
                          ? "bg-blue-50 dark:bg-blue-950/40 border-blue-600 text-blue-700 dark:text-blue-300 shadow-sm"
                          : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{t("leave.mode.day")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDurationMode("HALF_DAY")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                        durationMode === "HALF_DAY"
                          ? "bg-blue-50 dark:bg-blue-950/40 border-blue-600 text-blue-700 dark:text-blue-300 shadow-sm"
                          : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <Sun className="h-3.5 w-3.5" />
                      <span>{t("leave.mode.halfDay")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDurationMode("HOURLY")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                        durationMode === "HOURLY"
                          ? "bg-blue-50 dark:bg-blue-950/40 border-blue-600 text-blue-700 dark:text-blue-300 shadow-sm"
                          : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{t("leave.mode.hourly")}</span>
                    </button>
                  </div>
                </div>

                {/* 3. Conditional Mode-Specific Inputs */}
                {/* 3.A: DAY MODE */}
                {durationMode === "DAY" && (
                  <div className="grid sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-100 dark:border-zinc-800/80">
                    <div className="grid gap-1.5">
                      <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                        {t("leave.day.start")}
                      </div>
                      <Input
                        type="date"
                        value={dayStartDate}
                        onChange={e => {
                          setDayStartDate(e.target.value);
                          if (!dayEndDate || dayEndDate < e.target.value) {
                            setDayEndDate(e.target.value);
                          }
                        }}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                        {t("leave.day.end")}
                      </div>
                      <Input
                        type="date"
                        value={dayEndDate}
                        min={dayStartDate}
                        onChange={e => setDayEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {/* 3.B: HALF DAY MODE */}
                {durationMode === "HALF_DAY" && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-100 dark:border-zinc-800/80 space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="grid gap-1.5">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                          {t("leave.halfDay.date")}
                        </div>
                        <Input
                          type="date"
                          value={halfDayDate}
                          onChange={e => setHalfDayDate(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                          {t("leave.halfDay.period")}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setHalfDayPeriod("AM")}
                            className={`py-1.5 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1 transition-colors ${
                              halfDayPeriod === "AM"
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700"
                            }`}
                          >
                            <Sun className="h-3 w-3" />
                            <span>{t("leave.halfDay.am")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setHalfDayPeriod("PM")}
                            className={`py-1.5 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1 transition-colors ${
                              halfDayPeriod === "PM"
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700"
                            }`}
                          >
                            <Moon className="h-3 w-3" />
                            <span>{t("leave.halfDay.pm")}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <span>{t("attendance.thShift")}:</span>
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">
                        {halfDayPeriod === "AM"
                          ? t("leave.halfDay.amTime", {
                              start: employeeSchedule.startTimeHM,
                              end: employeeSchedule.breakStartHM,
                            })
                          : t("leave.halfDay.pmTime", {
                              start: employeeSchedule.breakEndHM,
                              end: employeeSchedule.endTimeHM,
                            })}
                      </span>
                    </div>
                  </div>
                )}

                {/* 3.C: HOURLY MODE */}
                {durationMode === "HOURLY" && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-100 dark:border-zinc-800/80 space-y-3">
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      <div className="grid gap-1.5">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                          {t("leave.hourly.date")}
                        </div>
                        <Input
                          type="date"
                          value={hourlyDate}
                          onChange={e => setHourlyDate(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                          {t("leave.time.start")}
                        </div>
                        <Input
                          type="time"
                          value={hourlyStartTime}
                          onChange={e => setHourlyStartTime(e.target.value)}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                          {t("leave.time.end")}
                        </div>
                        <Input
                          type="time"
                          value={hourlyEndTime}
                          onChange={e => setHourlyEndTime(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Quick presets */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-slate-500 text-[11px]">{t("leave.quickDuration")}</span>
                      {[30, 45, 60, 90, 120].map(mins => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => applyHourlyPreset(mins)}
                          className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-blue-50 dark:hover:bg-blue-900/40 hover:border-blue-300 transition-colors"
                        >
                          +{mins}m
                        </button>
                      ))}
                    </div>

                    {leaveType === "temporary" && (
                      <div className="text-[11px] text-blue-700 dark:text-blue-300 flex items-center gap-1 pt-0.5">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{t("leave.tempLeaveTip")}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Paid Status */}
                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("leave.paidStatus")}
                  </div>
                  <Select
                    value={paidStatus}
                    onChange={e => setPaidStatus(e.target.value as LeavePaidStatus)}
                  >
                    <option value="paid">{t("leave.paid.paid")}</option>
                    <option value="unpaid">{t("leave.paid.unpaid")}</option>
                    <option value="partial">{t("leave.paid.partial")}</option>
                  </Select>
                </div>

                {/* 5. Reason */}
                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("employee.requests.leaveReason")}
                  </div>
                  <Textarea
                    value={leaveReason}
                    onChange={e => setLeaveReason(e.target.value)}
                    placeholder={t("employee.requests.leaveReasonPH")}
                    className="min-h-[60px]"
                  />
                </div>

                {/* 6. Attachment Upload */}
                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("employee.requests.attachmentLabel")}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{attachmentLoading ? t("action.loading") : t("leave.selectAttachment")}</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    {attachment && (
                      <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded-md">
                        <Paperclip className="h-3 w-3" />
                        <span className="max-w-[150px] truncate">{attachment.fileName}</span>
                        <button
                          type="button"
                          onClick={() => setAttachment(null)}
                          className="text-slate-400 hover:text-rose-500 ml-1"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 7. REAL-TIME LIVE SUMMARY COMPONENT */}
                {durationInfo && (
                  <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-blue-100 dark:border-blue-900/40 pb-2">
                      <span className="text-xs font-bold text-blue-950 dark:text-blue-200">
                        {t("leave.summary.title")}
                      </span>
                      <Badge tone="info" className="text-[11px]">
                        {durationMode === "DAY"
                          ? t("leave.mode.day")
                          : durationMode === "HALF_DAY"
                            ? t("leave.mode.halfDay")
                            : t("leave.mode.hourly")}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 dark:text-zinc-300">
                      <div>
                        <span className="text-slate-500">{t("leave.summary.leaveType")}:</span>{" "}
                        <span className="font-semibold">{getLeaveTypeLabel(leaveType)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">{t("leave.summary.paidNature")}:</span>{" "}
                        <span className="font-semibold">{getPaidStatusLabel(paidStatus)}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500">{t("leave.summary.timeRange")}:</span>{" "}
                        <span className="font-medium text-slate-900 dark:text-zinc-100">{formattedDateRange}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">{t("leave.summary.requestedDuration")}:</span>{" "}
                        <span className="font-bold text-blue-600 dark:text-blue-400">
                          {durationMode === "DAY"
                            ? t("leave.summary.daysUnit", { days: durationInfo.durationDays })
                            : durationMode === "HALF_DAY"
                              ? t("leave.summary.halfDayDesc", { hours: durationInfo.hours })
                              : t("leave.summary.hourlyDesc", {
                                  hours: durationInfo.hours,
                                  minutes: durationInfo.durationMinutes,
                                })}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">{t("leave.summary.workingDays")}:</span>{" "}
                        <span className="font-bold text-slate-900 dark:text-zinc-100">
                          {t("leave.summary.workingDaysUnit", { days: durationInfo.durationDays })}
                        </span>
                      </div>
                    </div>

                    {durationMode === "DAY" && (
                      <div className="text-[11px] text-slate-500">
                        {t("leave.summary.restDaysExcluded")}
                      </div>
                    )}

                    {/* Balance Preview Grid */}
                    <div className="pt-2 border-t border-blue-100 dark:border-blue-900/40 grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white/80 dark:bg-zinc-900/80 p-2 rounded-lg border border-blue-100/60 dark:border-blue-900/30">
                        <div className="text-slate-500 text-[11px]">{t("leave.summary.currentBalance")}</div>
                        <div className="font-bold text-slate-900 dark:text-zinc-100 text-sm">
                          {t("leave.summary.daysUnit", { days: availablePaidLeaveDays })}
                        </div>
                      </div>
                      <div className="bg-white/80 dark:bg-zinc-900/80 p-2 rounded-lg border border-blue-100/60 dark:border-blue-900/30">
                        <div className="text-slate-500 text-[11px]">{t("leave.summary.postBalance")}</div>
                        <div className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                          {t("leave.summary.daysUnit", { days: postRequestPaidBalance })}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t("employee.payroll.paidLeaveDays")}: {expectedPaidDays} · {t("employee.payroll.unpaidLeaveDays")}: {expectedUnpaidDays}
                    </div>
                  </div>
                )}

                {submitError ? <div className="text-sm text-rose-300">{t(submitError)}</div> : null}

                <div className="flex justify-end pt-2">
                  <Button
                    onClick={async () => {
                      if (!startISO || !endISO || !durationInfo) return;

                      setSubmitError(null);
                      try {
                        await db.submitLeave({
                          userId: userId!,
                          leaveType,
                          durationMode,
                          halfDayPeriod: durationMode === "HALF_DAY" ? halfDayPeriod : undefined,
                          startISO,
                          endISO,
                          startDate: startISO.slice(0, 10),
                          endDate: endISO.slice(0, 10),
                          startTime: startISO.slice(11, 16),
                          endTime: endISO.slice(11, 16),
                          durationMinutes: durationInfo.durationMinutes,
                          durationDays: durationInfo.durationDays,
                          hours: durationInfo.hours,
                          paidStatus,
                          reason: leaveReason.trim() || "—",
                          attachment: attachment?.fileUrl,
                          attachmentName: attachment?.fileName,
                        });

                        setLeaveReason("");
                        setAttachment(null);
                      } catch (error) {
                        setSubmitError(getRequestSubmitErrorKey(error));
                      }
                    }}
                    disabled={!startISO || !endISO || !durationInfo}
                    className="w-full sm:w-auto"
                  >
                    {t("action.submit")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* LEAVE HISTORY LIST */}
          <Card className="border-slate-200 dark:border-zinc-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">{t("employee.requests.leaveMine")}</CardTitle>
                  <CardDescription className="text-xs">{t("employee.requests.leaveMineDesc")}</CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={leaveStatusFilter}
                    onChange={e => setLeaveStatusFilter(e.target.value)}
                    className="text-xs px-2 py-1 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-200"
                  >
                    <option value="all">{t("employee.requests.filterAll")}</option>
                    <option value="pending">{t("employee.requests.filterPending")}</option>
                    <option value="approved">{t("employee.requests.filterApproved")}</option>
                    <option value="rejected">{t("employee.requests.filterRejected")}</option>
                    <option value="cancelled">{t("employee.requests.filterCancelled")}</option>
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="space-y-3">
                {leaveList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">{t("employee.requests.noRecords")}</div>
                ) : (
                  leaveList.map(r => {
                    const st = statusTone(r.status);
                    const Icon = st.icon;
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3.5 bg-white dark:bg-zinc-900/60 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                                {getLeaveTypeLabel(r.leaveType)}
                              </span>
                              {r.durationMode && (
                                <Badge tone="info" className="text-[10px] py-0 px-1.5">
                                  {r.durationMode === "DAY"
                                    ? t("leave.mode.day")
                                    : r.durationMode === "HALF_DAY"
                                      ? t("leave.mode.halfDay")
                                      : t("leave.mode.hourly")}
                                </Badge>
                              )}
                              <Badge tone="neutral" className="text-[10px] py-0 px-1.5">
                                {getPaidStatusLabel(r.paidStatus)}
                              </Badge>
                              <span className="text-xs text-slate-500">
                                {r.durationMinutes
                                  ? `${r.durationMinutes}m (${r.hours}h / ${r.durationDays ?? r.hours / 8}d)`
                                  : `${r.hours}h`}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {formatLocalizedDate(r.startISO, lang)} {formatTimeHM(r.startISO)} ~ {formatLocalizedDate(r.endISO, lang)}{" "}
                              {formatTimeHM(r.endISO)}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-zinc-400 pt-0.5">
                              {r.reason}
                            </div>
                            {r.attachmentName && (
                              <div className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 pt-0.5">
                                <Paperclip className="h-3 w-3" />
                                <span>{r.attachmentName}</span>
                              </div>
                            )}
                            {r.reviewNote && (
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 pt-0.5">
                                {t("employee.requests.reviewNote", { note: r.reviewNote })}
                              </div>
                            )}
                          </div>
                          <Badge tone={st.tone} className="flex items-center gap-1 shrink-0">
                            <Icon className="h-3 w-3" />
                            <span>{st.label}</span>
                          </Badge>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        /* OVERTIME SUBMISSION & HISTORY */
        <div className="grid gap-6 lg:grid-cols-2">
          {/* OT SUBMIT CARD */}
          <Card className="border-slate-200 dark:border-zinc-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800">
              <CardTitle className="text-base font-semibold">{t("employee.requests.overtimeSubmit")}</CardTitle>
              <CardDescription className="text-xs">{t("employee.requests.overtimeSubmitDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="grid gap-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      {t("employee.requests.overtimeStart")}
                    </div>
                    <Input
                      type="datetime-local"
                      value={otStart}
                      onChange={e => setOtStart(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      {t("employee.requests.overtimeEnd")}
                    </div>
                    <Input
                      type="datetime-local"
                      value={otEnd}
                      onChange={e => setOtEnd(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("employee.requests.overtimeReason")}
                  </div>
                  <Textarea
                    value={otReason}
                    onChange={e => setOtReason(e.target.value)}
                    placeholder={t("employee.requests.overtimeReasonPH")}
                    className="min-h-[70px]"
                  />
                </div>

                <div className="grid gap-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    {t("employee.requests.overtimeHourlyRate")}
                  </div>
                  <Input
                    type="number"
                    value={otHourlyRate}
                    onChange={e => setOtHourlyRate(e.target.value)}
                    placeholder={t("employee.requests.overtimeHourlyRatePH")}
                  />
                  <div className="text-[11px] text-slate-500">{t("employee.requests.overtimeHourlyRateHint")}</div>
                </div>

                {otStart && otEnd && (
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40 p-3.5 space-y-1">
                    <div className="text-xs text-slate-500">{t("employee.requests.overtimeEstimate")}</div>
                    <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                      ≈ {(overtimeEstimate / 100).toFixed(2)} THB
                    </div>
                    <div className="text-xs text-slate-500">{t("employee.requests.overtimeEstimateHint")}</div>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    onClick={async () => {
                      if (!otStart || !otEnd) return;
                      const start = new Date(otStart);
                      const end = new Date(otEnd);
                      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
                      const parsed = Number(otHourlyRate);
                      const rate = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : undefined;
                      setSubmitError(null);
                      try {
                        await db.submitOvertime({
                          userId: userId!,
                          startISO: start.toISOString(),
                          endISO: end.toISOString(),
                          reason: otReason.trim() || "—",
                          hourlyRateCents: rate,
                        });
                        setOtStart("");
                        setOtEnd("");
                        setOtReason("");
                        setOtHourlyRate("");
                      } catch (error) {
                        setSubmitError(getRequestSubmitErrorKey(error));
                      }
                    }}
                    disabled={!otStart || !otEnd}
                    className="w-full sm:w-auto"
                  >
                    {t("action.submit")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* OT HISTORY LIST */}
          <Card className="border-slate-200 dark:border-zinc-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800">
              <CardTitle className="text-base font-semibold">{t("employee.requests.overtimeMine")}</CardTitle>
              <CardDescription className="text-xs">{t("employee.requests.overtimeMineDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="space-y-3">
                {otList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">{t("employee.requests.noRecords")}</div>
                ) : (
                  otList.map(r => {
                    const st = statusTone(r.status);
                    const Icon = st.icon;
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3.5 bg-white dark:bg-zinc-900/60"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="text-xs text-slate-500">
                              {formatLocalizedDate(r.startISO, lang)} {formatTimeHM(r.startISO)} ~ {formatLocalizedDate(r.endISO, lang)}{" "}
                              {formatTimeHM(r.endISO)}
                            </div>
                            <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                              {r.reason}
                            </div>
                            {r.reviewNote && (
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {t("employee.requests.reviewNote", { note: r.reviewNote })}
                              </div>
                            )}
                          </div>
                          <Badge tone={st.tone} className="flex items-center gap-1 shrink-0">
                            <Icon className="h-3 w-3" />
                            <span>{st.label}</span>
                          </Badge>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
