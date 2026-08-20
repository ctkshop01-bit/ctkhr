import { useMemo, useState } from "react";
import {
  CheckCircle2,
  FileText,
  XCircle,
  Edit3,
  CalendarCheck,
  Zap,
  Search,
  Paperclip,
} from "lucide-react";
import Tabs from "@/components/ui/Tabs";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { formatDateCN, formatTimeHM, calcOtPayTHB } from "@/utils/core";
import { useT } from "@/i18n/useT";

type ReviewTarget =
  | { type: "leave"; id: string }
  | { type: "overtime"; id: string }
  | { type: "attendance"; id: string }
  | { type: "task"; id: string };

type ApprovalTab = "leave" | "overtime" | "attendance" | "task";

function toISOFromLocal(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export default function AdminApprovals() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const [tab, setTab] = useState<ApprovalTab>("leave");
  const [target, setTarget] = useState<ReviewTarget | null>(null);

  // Review states
  const [note, setNote] = useState("");

  // Overtime review & adjustment states
  const [otAdjustMode, setOtAdjustMode] = useState(false);
  const [approvedMinutesInput, setApprovedMinutesInput] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");

  // Attendance correction states
  const [fixIn, setFixIn] = useState("");
  const [fixOut, setFixOut] = useState("");
  const [fixReason, setFixReason] = useState("");

  // Search & Filter
  const [searchUser, setSearchUser] = useState("");
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<"all" | "pending" | "approved" | "rejected" | "cancelled" | "cancellation_requested">("all");
  const [otStatusFilter, setOtStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [attStatusFilter, setAttStatusFilter] = useState<string>("all");

  const pendingLeave = useMemo(
    () => db.leaveRequests.filter(r => r.status === "pending" || r.status === "cancellation_requested"),
    [db.leaveRequests]
  );
  const allLeave = useMemo(
    () => (db.leaveRequests || []).slice().sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1)),
    [db.leaveRequests],
  );
  const pendingOvertime = useMemo(() => db.overtimeRequests.filter(r => r.status === "pending"), [db.overtimeRequests]);
  const allOvertime = useMemo(
    () => db.overtimeRequests.slice().sort((a, b) => (a.startISO < b.startISO ? 1 : -1)),
    [db.overtimeRequests],
  );

  const pendingTasks = useMemo(
    () =>
      db.tasks
        .filter(task => task.status === "submitted")
        .slice()
        .sort((a, b) => ((a.submittedAtISO ?? "") < (b.submittedAtISO ?? "") ? 1 : -1)),
    [db.tasks],
  );

  const allAttendance = useMemo(
    () => db.attendanceDaily.slice().sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1)),
    [db.attendanceDaily],
  );

  const abnormalAttendance = useMemo(
    () =>
      db.attendanceDaily
        .filter(a => ["late", "early_leave", "missing"].includes(a.status) && !a.confirmed)
        .slice()
        .sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1)),
    [db.attendanceDaily],
  );

  const reviewerId =
    tab === "leave"
      ? db.approvalSettings.leaveReviewerUserId
      : tab === "overtime"
        ? db.approvalSettings.overtimeReviewerUserId
        : tab === "attendance"
          ? db.approvalSettings.attendanceReviewerUserId
          : userId ?? null;

  const recentLogs = useMemo(
    () =>
      db.approvalLogs
        .filter(log => log.requestType === tab)
        .slice()
        .sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1))
        .slice(0, 5),
    [db.approvalLogs, tab],
  );

  const openLeave = target?.type === "leave" ? db.leaveRequests.find(r => r.id === target.id) : undefined;
  const openOvertime = target?.type === "overtime" ? db.overtimeRequests.find(r => r.id === target.id) : undefined;
  const openAttendance = target?.type === "attendance" ? db.attendanceDaily.find(r => r.id === target.id) : undefined;
  const openTask = target?.type === "task" ? db.tasks.find(task => task.id === target.id) : undefined;

  const userName = (id: string) => {
    const user = db.users.find(u => u.id === id);
    return user ? `${user.name} (${user.username})` : "—";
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

  // Filtered lists
  const filteredLeave = useMemo(() => {
    return allLeave.filter(r => {
      const u = db.users.find(user => user.id === r.userId);
      const matchesSearch =
        !searchUser ||
        (u?.name && u.name.toLowerCase().includes(searchUser.toLowerCase())) ||
        (u?.username && u.username.toLowerCase().includes(searchUser.toLowerCase()));
      const matchesStatus = leaveStatusFilter === "all" || r.status === leaveStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [allLeave, searchUser, leaveStatusFilter, db.users]);
  const filteredOvertime = useMemo(() => {
    return allOvertime.filter(r => {
      const u = db.users.find(user => user.id === r.userId);
      const matchesSearch =
        !searchUser ||
        (u?.name && u.name.toLowerCase().includes(searchUser.toLowerCase())) ||
        (u?.username && u.username.toLowerCase().includes(searchUser.toLowerCase()));
      const matchesStatus = otStatusFilter === "all" || r.status === otStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [allOvertime, searchUser, otStatusFilter, db.users]);

  const filteredAttendance = useMemo(() => {
    return allAttendance.filter(a => {
      const u = db.users.find(user => user.id === a.userId);
      const matchesSearch =
        !searchUser ||
        (u?.name && u.name.toLowerCase().includes(searchUser.toLowerCase())) ||
        (u?.username && u.username.toLowerCase().includes(searchUser.toLowerCase()));
      const matchesStatus = attStatusFilter === "all" || a.status === attStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [allAttendance, searchUser, attStatusFilter, db.users]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-page-title text-slate-900 dark:text-slate-100">
            {t("admin.approvals.title")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("admin.approvals.subtitle")}
          </p>
        </div>
        <Tabs
          options={[
            { key: "leave", label: `${t("admin.approvals.leave")} (${pendingLeave.length})` },
            { key: "overtime", label: `${t("admin.approvals.overtime")} (${pendingOvertime.length})` },
            { key: "attendance", label: `${t("attendance.historyTitle")} (${abnormalAttendance.length})` },
            { key: "task", label: `${t("admin.approvals.tasks")} (${pendingTasks.length})` },
          ]}
          value={tab}
          onChange={k => setTab(k as ApprovalTab)}
        />
      </div>

      {/* Reviewer & Logs cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">{t("admin.approvals.reviewerTitle")}</CardTitle>
            <CardDescription className="text-xs">{t("admin.approvals.reviewerDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">{t("admin.approvals.reviewerLabel")}</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {reviewerId ? userName(reviewerId) : t("admin.approvals.reviewerUnset")}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">{t("admin.approvals.logSummaryTitle")}</CardTitle>
            <CardDescription className="text-xs">{t("admin.approvals.logSummaryDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-1.5">
            {recentLogs.length ? (
              recentLogs.slice(0, 2).map(log => (
                <div
                  key={log.id}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-2 text-xs flex justify-between items-center"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">{userName(log.submitterUserId)}</span>
                  <Badge tone={log.decision === "approved" ? "good" : "bad"}>
                    {log.decision === "approved" ? t("admin.approvals.logApproved") : t("admin.approvals.logRejected")}
                  </Badge>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400 py-2 text-center">{t("admin.approvals.logSummaryEmpty")}</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 1. LEAVE TAB */}
      {tab === "leave" && (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  <span>{t("admin.approvals.leave")}</span>
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {t("admin.approvals.pendingLeaveDesc", { count: pendingLeave.length })}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder={t("admin.approvals.searchEmpPH")}
                    value={searchUser}
                    onChange={e => setSearchUser(e.target.value)}
                    className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>

                <select
                  value={leaveStatusFilter}
                  onChange={e => setLeaveStatusFilter(e.target.value as "all" | "pending" | "approved" | "rejected" | "cancelled" | "cancellation_requested")}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="all">{t("admin.approvals.filterAll")}</option>
                  <option value="pending">{t("admin.approvals.filterPending")}</option>
                  <option value="cancellation_requested">{t("admin.approvals.filterCancelReq")}</option>
                  <option value="approved">{t("admin.approvals.filterApproved")}</option>
                  <option value="rejected">{t("admin.approvals.filterRejected")}</option>
                  <option value="cancelled">{t("admin.approvals.filterCancelled")}</option>
                </select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid gap-3">
              {filteredLeave.length ? (
                filteredLeave.map(r => {
                  const mins = r.durationMinutes ?? Math.round(r.hours * 60);
                  const isPending = r.status === "pending" || r.status === "cancellation_requested";
                  const metaTone =
                    r.status === "approved"
                      ? "good"
                      : r.status === "rejected"
                        ? "bad"
                        : r.status === "pending" || r.status === "cancellation_requested"
                          ? "warn"
                          : "neutral";

                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setNote(r.reviewNote || r.cancellationReason || "");
                        setTarget({ type: "leave", id: r.id });
                      }}
                      className={`text-left rounded-xl border p-4 transition-all ${
                        isPending
                          ? "border-amber-300 dark:border-amber-700/60 bg-amber-50/30 dark:bg-amber-950/20 hover:border-amber-400"
                          : "border-slate-200/60 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/30 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {userName(r.userId)}
                            </span>
                            <span className="text-xs px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium">
                              {getLeaveTypeLabel(r.leaveType)}
                            </span>
                            {r.durationMode && (
                              <Badge tone="info" className="text-[10px] px-1.5 py-0.2">
                                {r.durationMode === "DAY"
                                  ? t("leave.mode.day")
                                  : r.durationMode === "HALF_DAY"
                                    ? `${t("leave.mode.halfDay")}${r.halfDayPeriod ? ` (${r.halfDayPeriod === "AM" ? t("leave.halfDay.am") : t("leave.halfDay.pm")})` : ""}`
                                    : t("leave.mode.hourly")}
                              </Badge>
                            )}
                            <Badge tone="neutral" className="text-[10px] px-1.5 py-0.2">
                              {getPaidStatusLabel(r.paidStatus)}
                            </Badge>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {mins} {t("admin.approvals.minsUnit")} ({r.hours} {t("admin.approvals.hoursUnit")} / {r.durationDays ?? (r.hours / 8)} {t("common.days")})
                            </span>
                          </div>

                          <div className="mt-1 text-xs text-slate-500">
                            {formatDateCN(r.startISO)} {formatTimeHM(r.startISO)} - {formatDateCN(r.endISO)} {formatTimeHM(r.endISO)}
                          </div>

                          <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {t("admin.approvals.reasonPrefix")}{r.reason}
                          </div>

                          {r.cancellationReason && (
                            <div className="mt-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200 dark:border-amber-900/60">
                              {t("admin.approvals.cancelReasonPrefix")}{r.cancellationReason}
                            </div>
                          )}

                          {r.attachmentName && (
                            <div className="mt-2 flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                              <Paperclip className="h-3 w-3" />
                              <span>{t("admin.approvals.attachmentPrefix")}{r.attachmentName}</span>
                            </div>
                          )}

                          {r.reviewNote && (
                            <div className="mt-2 text-xs text-slate-500 bg-white dark:bg-slate-950/50 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                              {t("admin.approvals.reviewNotePrefix")}{r.reviewNote}
                            </div>
                          )}
                        </div>

                        <Badge tone={metaTone} className="shrink-0">
                          {r.status === "approved"
                            ? t("status.approved")
                            : r.status === "rejected"
                              ? t("status.rejected")
                              : r.status === "cancelled"
                                ? t("employee.requests.statusCancelled")
                                : r.status === "cancellation_requested"
                                  ? t("admin.approvals.cancelPendingBadge")
                                  : t("status.pending")}
                        </Badge>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">{t("admin.approvals.noLeave")}</div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 2. OVERTIME TAB (Production-grade OT workflow with 50 THB/hr policy & duration adjustment) */}
      {tab === "overtime" && (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-500" />
                  <span>{t("admin.ot.title")}</span>
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {t("admin.approvals.otStandardSub")}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder={t("admin.approvals.searchEmpPH")}
                    value={searchUser}
                    onChange={e => setSearchUser(e.target.value)}
                    className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>

                <select
                  value={otStatusFilter}
                  onChange={e => setOtStatusFilter(e.target.value as "all" | "pending" | "approved" | "rejected")}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="all">{t("admin.approvals.filterAll")}</option>
                  <option value="pending">{t("admin.approvals.filterPending")}</option>
                  <option value="approved">{t("admin.approvals.filterApproved")}</option>
                  <option value="rejected">{t("admin.approvals.filterRejected")}</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4">
            <div className="grid gap-3">
              {filteredOvertime.length ? (
                filteredOvertime.map(r => {
                  const actualMins = r.actualMinutes ?? Math.round(r.hours * 60);
                  const approvedMins = r.approvedMinutes ?? actualMins;
                  const isAdjusted = Boolean(r.adjustedAt || (r.approvedMinutes && r.approvedMinutes !== actualMins));

                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-amber-300 dark:hover:border-amber-700/60 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {userName(r.userId)}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {formatDateCN(r.startISO)} · {formatTimeHM(r.startISO)} - {formatTimeHM(r.endISO)}
                          </span>
                          {isAdjusted && <Badge tone="warn">{t("admin.ot.adjustedBadge")}</Badge>}
                        </div>

                        <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-3 flex-wrap">
                          <span>
                            {t("admin.approvals.claimedDuration")}<span className="font-semibold text-slate-900 dark:text-slate-100">{actualMins} {t("admin.approvals.minsUnit")}</span> ({(actualMins / 60).toFixed(2)}h)
                          </span>
                          {r.status === "approved" && (
                            <span>
                              {t("admin.approvals.approvedDuration")}<span className="font-bold text-emerald-600 dark:text-emerald-400">{approvedMins} {t("admin.approvals.minsUnit")}</span>
                            </span>
                          )}
                          <span>
                            {t("admin.approvals.otPay")}
                            <span className="font-bold text-amber-600 dark:text-amber-400">
                              {calcOtPayTHB(r.status === "approved" ? approvedMins : actualMins)} THB
                            </span>
                          </span>
                        </div>

                        {r.reason ? (
                          <div className="text-xs text-slate-500">
                            {t("admin.approvals.otClaimReason")}{r.reason}
                          </div>
                        ) : null}

                        {r.adjustmentReason ? (
                          <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                            {t("admin.approvals.adjustNote")}{r.adjustmentReason}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <Badge tone={r.status === "approved" ? "good" : r.status === "rejected" ? "bad" : "warn"}>
                          {r.status === "approved" ? t("admin.approvals.filterApproved") : r.status === "rejected" ? t("admin.approvals.filterRejected") : t("admin.approvals.filterPending")}
                        </Badge>

                        {r.status === "pending" ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setNote("");
                              setOtAdjustMode(false);
                              setApprovedMinutesInput(String(actualMins));
                              setAdjustmentReason("");
                              setTarget({ type: "overtime", id: r.id });
                            }}
                            className="text-xs gap-1"
                          >
                            <span>{t("admin.approvals.reviewBtn")}</span>
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setNote("");
                              setOtAdjustMode(false);
                              setApprovedMinutesInput(String(approvedMins));
                              setAdjustmentReason(r.adjustmentReason || "");
                              setTarget({ type: "overtime", id: r.id });
                            }}
                            className="text-xs"
                          >
                            <span>{t("admin.approvals.reReviewBtn")}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">{t("admin.approvals.noOtRecords")}</div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. ATTENDANCE & CORRECTION TAB */}
      {tab === "attendance" && (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <CalendarCheck className="h-4 w-4 text-blue-600" />
                  <span>{t("attendance.historyTitle")}</span>
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {t("admin.approvals.attSub")}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder={t("admin.approvals.searchEmp")}
                    value={searchUser}
                    onChange={e => setSearchUser(e.target.value)}
                    className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  />
                </div>

                <select
                  value={attStatusFilter}
                  onChange={e => setAttStatusFilter(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="all">{t("admin.approvals.attAll")}</option>
                  <option value="late">{t("admin.approvals.attLate")}</option>
                  <option value="early_leave">{t("admin.approvals.attEarly")}</option>
                  <option value="missing">{t("admin.approvals.attMissing")}</option>
                  <option value="normal">{t("admin.approvals.attNormal")}</option>
                  <option value="leave">{t("admin.approvals.attLeave")}</option>
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {filteredAttendance.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">{t("admin.approvals.noAttRecords")}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-850/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="py-2.5 px-4 font-semibold">{t("admin.approvals.thEmp")}</th>
                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thDate")}</th>
                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thShift")}</th>
                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thClockIn")}</th>
                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thClockOut")}</th>
                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thAbnormal")}</th>
                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thStatus")}</th>
                      <th className="py-2.5 px-4 font-semibold text-right">{t("admin.approvals.thActions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAttendance.map(a => {
                      const tone =
                        a.status === "normal"
                          ? "good"
                          : a.status === "late" || a.status === "early_leave"
                            ? "warn"
                            : a.status === "missing"
                              ? "bad"
                              : "neutral";

                      return (
                        <tr key={a.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/40">
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {userName(a.userId)}
                          </td>
                          <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{a.dateISO}</td>
                          <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                            {a.scheduledStartHM && a.scheduledEndHM
                              ? `${a.scheduledStartHM}-${a.scheduledEndHM}`
                              : "08:00-17:00"}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                            {a.clockInISO ? formatTimeHM(a.clockInISO) : "--:--"}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                            {a.clockOutISO ? formatTimeHM(a.clockOutISO) : "--:--"}
                          </td>
                          <td className="py-3 px-3">
                            {a.lateMinutes && a.lateMinutes > 0 ? (
                              <span className="text-rose-600 font-medium">{t("admin.approvals.lateMin")} {a.lateMinutes}m </span>
                            ) : null}
                            {a.earlyLeaveMinutes && a.earlyLeaveMinutes > 0 ? (
                              <span className="text-amber-600 font-medium">{t("admin.approvals.earlyMin")} {a.earlyLeaveMinutes}m</span>
                            ) : null}
                            {!a.lateMinutes && !a.earlyLeaveMinutes && <span className="text-slate-400">-</span>}
                          </td>
                          <td className="py-3 px-3">
                            <Badge tone={tone}>{a.status}</Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setTarget({ type: "attendance", id: a.id });
                                const empSchedule = (db.shiftSchedules || []).find(
                                  s => s.userId === a.userId && s.effectiveFrom <= a.dateISO && (!s.effectiveTo || s.effectiveTo >= a.dateISO)
                                );
                                const defaultShift = db.companyShiftConfig?.enabled !== false ? db.companyShiftConfig?.defaultShift : null;
                                const shiftStart = empSchedule?.startTimeHM || defaultShift?.startTimeHM || "";
                                const shiftEnd = empSchedule?.endTimeHM || defaultShift?.endTimeHM || "";
                                setFixIn(a.clockInISO ? a.clockInISO.slice(0, 16) : (shiftStart ? `${a.dateISO}T${shiftStart}` : ""));
                                setFixOut(a.clockOutISO ? a.clockOutISO.slice(0, 16) : (shiftEnd ? `${a.dateISO}T${shiftEnd}` : ""));
                                setFixReason(a.abnormalReason ?? "");
                              }}
                              className="text-xs gap-1"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>{t("admin.approvals.correctBtn")}</span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. TASK APPROVAL TAB */}
      {tab === "task" && (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                <span>{t("admin.approvals.taskPending")}</span>
              </CardTitle>
              <Badge tone="warn">{pendingTasks.length} {t("admin.approvals.tasksPendingCount")}</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid gap-3">
              {pendingTasks.length ? (
                pendingTasks.map(task => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setNote(task.lastReturnReason ?? "");
                      setTarget({ type: "task", id: task.id });
                    }}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-400 dark:hover:border-blue-700 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {task.title}
                        </div>
                        {task.description ? (
                          <div className="mt-1 line-clamp-2 text-xs text-slate-500">{task.description}</div>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span>{task.taskType === "same_day" ? t("admin.approvals.sameDayTask") : t("admin.approvals.regularTask")}</span>
                          <span>{task.submittedAtISO ? formatDateCN(task.submittedAtISO) : "—"}</span>
                        </div>
                      </div>
                      <Badge tone="warn">{t("employee.tasks.submitted")}</Badge>
                    </div>
                  </button>
                ))
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">{t("admin.approvals.noTasks")}</div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* DIALOG 1: Leave Approval Dialog */}
      <Dialog
        open={Boolean(openLeave)}
        title={t("admin.approvals.leaveDialog")}
        description={
          openLeave
            ? `${userName(openLeave.userId)} · ${formatDateCN(openLeave.startISO)} - ${formatDateCN(openLeave.endISO)}`
            : undefined
        }
        onClose={() => setTarget(null)}
        footer={
          openLeave ? (
            <div className="flex flex-wrap justify-end gap-2">
              {openLeave.status === "cancellation_requested" ? (
                <>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (openLeave.userId === userId) {
                        alert(t("admin.approvals.selfReviewErr"));
                        return;
                      }
                      db.reviewLeaveCancellation(openLeave.id, "rejected", note.trim() || t("admin.approvals.rejectCancelBtn"));
                      setTarget(null);
                    }}
                    disabled={openLeave.userId === userId}
                  >
                    <XCircle className="h-4 w-4" />
                    {t("admin.approvals.rejectCancelBtn")}
                  </Button>
                  <Button
                    onClick={() => {
                      if (openLeave.userId === userId) {
                        alert(t("admin.approvals.selfReviewErr"));
                        return;
                      }
                      db.reviewLeaveCancellation(openLeave.id, "approved", note.trim() || undefined);
                      setTarget(null);
                    }}
                    disabled={openLeave.userId === userId}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {t("admin.approvals.approveCancelBtn")}
                  </Button>
                </>
              ) : openLeave.status === "pending" ? (
                <>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (!note.trim()) {
                        alert(t("admin.approvals.rejectReasonReq"));
                        return;
                      }
                      db.reviewLeave(openLeave.id, userId!, "rejected", note.trim());
                      setTarget(null);
                    }}
                  >
                    <XCircle className="h-4 w-4" />
                    {t("action.reject")}
                  </Button>
                  <Button
                    onClick={() => {
                      if (openLeave.userId === userId) {
                        alert(t("admin.approvals.selfLeaveErr"));
                        return;
                      }
                      db.reviewLeave(openLeave.id, userId!, "approved", note.trim() || undefined);
                      setTarget(null);
                    }}
                    disabled={openLeave.userId === userId}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {t("action.approve")}
                  </Button>
                </>
              ) : openLeave.status === "approved" ? (
                <Button
                  variant="danger"
                  onClick={() => {
                    if (window.confirm(t("admin.approvals.forceCancelConfirm"))) {
                      db.cancelLeave(openLeave.id, note.trim() || t("admin.approvals.forceCancelDefault"));
                      setTarget(null);
                    }
                  }}
                >
                  <XCircle className="h-4 w-4" />
                  {t("admin.approvals.forceCancelBtn")}
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {openLeave ? (
          <div className="grid gap-3">
            {openLeave.userId === userId && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
                {t("admin.approvals.selfViewWarning")}
              </div>
            )}

            {openLeave.status === "cancellation_requested" && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-3.5 space-y-1 text-xs">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  {t("admin.approvals.cancelReqBanner")}
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  {t("admin.approvals.cancelReasonTitle")}<span className="font-medium text-amber-800 dark:text-amber-300">{openLeave.cancellationReason || t("admin.approvals.notFilled")}</span>
                </div>
                {openLeave.cancellationRequestedAt && (
                  <div className="text-slate-500 text-[11px]">
                    {t("admin.approvals.submitTimeTitle")}{formatDateCN(openLeave.cancellationRequestedAt)}
                  </div>
                )}
                <div className="text-slate-600 dark:text-slate-400 text-[11px] pt-1">
                  {t("admin.approvals.reversalNote")}
                </div>
              </div>
            )}

            {/* Leave Details Grid */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-4 space-y-3 text-xs text-slate-700 dark:text-slate-300">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-slate-500 font-semibold">{t("admin.approvals.leaveType")}：</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 ml-1">
                    {getLeaveTypeLabel(openLeave.leaveType)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">{t("leave.summary.mode")}：</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 ml-1">
                    {openLeave.durationMode === "DAY"
                      ? t("leave.mode.day")
                      : openLeave.durationMode === "HALF_DAY"
                        ? `${t("leave.mode.halfDay")}${openLeave.halfDayPeriod ? ` (${openLeave.halfDayPeriod === "AM" ? t("leave.halfDay.am") : t("leave.halfDay.pm")})` : ""}`
                        : openLeave.durationMode === "HOURLY"
                          ? t("leave.mode.hourly")
                          : t("leave.mode.day")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">{t("admin.approvals.paidStatus")}：</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 ml-1">
                    {getPaidStatusLabel(openLeave.paidStatus)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">{t("leave.summary.workingDays")}：</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 ml-1">
                    {openLeave.durationDays ?? (openLeave.hours / 8)} {t("common.days")}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 font-semibold">{t("leave.summary.timeRange")}：</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 ml-1">
                    {formatDateCN(openLeave.startISO)} {formatTimeHM(openLeave.startISO)} ~ {formatDateCN(openLeave.endISO)} {formatTimeHM(openLeave.endISO)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">{t("admin.approvals.leaveDuration")}：</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400 ml-1">
                    {openLeave.durationMinutes ?? Math.round(openLeave.hours * 60)} {t("admin.approvals.minsUnit")} ({openLeave.hours} {t("admin.approvals.hoursUnit")})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold">{t("admin.approvals.applyTimeTitle")}</span>
                  <span className="ml-1 text-slate-600 dark:text-slate-400">
                    {formatDateCN(openLeave.createdAtISO)}
                  </span>
                </div>
              </div>

              <div>
                <div className="text-slate-500 font-semibold">{t("admin.approvals.reason")}</div>
                <div className="mt-1 whitespace-pre-wrap leading-5 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-800">
                  {openLeave.reason}
                </div>
              </div>

              {openLeave.attachmentName && (
                <div className="pt-1">
                  <div className="text-slate-500 font-semibold">{t("admin.approvals.attachment")}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200/60 dark:border-slate-800">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{openLeave.attachmentName}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Reconciliation Explanation */}
            <div className="rounded-xl border border-blue-100 dark:border-blue-950 bg-blue-50/50 dark:bg-blue-950/20 p-3 text-xs text-blue-800 dark:text-blue-300">
              <div className="font-semibold">{t("admin.approvals.ledgerImpact")}</div>
              <div className="mt-0.5 text-slate-600 dark:text-slate-400">
                {t("admin.approvals.ledgerImpactDesc")}
              </div>
            </div>

            {/* Review Note */}
            <div className="grid gap-1.5">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.approvals.reviewNote")}</div>
              <Textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t("admin.approvals.reviewNotePH")}
              />
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* DIALOG 2: Overtime Review & Adjustment Dialog */}
      <Dialog
        open={Boolean(openOvertime)}
        title={t("admin.ot.title")}
        description={
          openOvertime
            ? `${userName(openOvertime.userId)} · ${formatDateCN(openOvertime.startISO)}`
            : undefined
        }
        onClose={() => setTarget(null)}
        footer={
          openOvertime ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="danger"
                onClick={() => {
                  if (!note.trim()) {
                    alert(t("admin.approvals.rejectReasonReq"));
                    return;
                  }
                  db.reviewOvertime(openOvertime.id, userId!, "rejected", note.trim());
                  setTarget(null);
                }}
              >
                <XCircle className="h-4 w-4" />
                {t("admin.ot.reject")}
              </Button>

              {otAdjustMode ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    const mins = Number(approvedMinutesInput);
                    if (!Number.isFinite(mins) || mins <= 0) {
                      alert(t("admin.approvals.otApprovedMinReq"));
                      return;
                    }
                    if (!adjustmentReason.trim()) {
                      alert(t("admin.approvals.otAdjustReasonReq"));
                      return;
                    }
                    db.reviewOvertime(openOvertime.id, userId!, "approved", note.trim() || undefined, mins, {
                      adjustmentReason: adjustmentReason.trim(),
                    });
                    setTarget(null);
                  }}
                  className="gap-1"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("admin.approvals.confirmAdjustApprove")}</span>
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => {
                    const actualMins = openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60);
                    db.reviewOvertime(openOvertime.id, userId!, "approved", note.trim() || undefined, actualMins);
                    setTarget(null);
                  }}
                  className="gap-1"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("admin.ot.approve")}{t("admin.approvals.approveOriginal")}</span>
                </Button>
              )}
            </div>
          ) : null
        }
      >
        {openOvertime ? (
          <div className="grid gap-3 text-xs">
            {/* Info Box */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.claimTimeTitle")}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {formatTimeHM(openOvertime.startISO)} - {formatTimeHM(openOvertime.endISO)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.claimActualTitle")}</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60)} {t("admin.approvals.minsUnit")} (
                  {((openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60)) / 60).toFixed(2)} {t("admin.approvals.hoursUnit")})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.otRateTitle")}</span>
                <span className="font-semibold text-blue-600">{t("admin.approvals.otRateVal")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.estOtPayTitle")}</span>
                <span className="font-bold text-amber-600">
                  {calcOtPayTHB(openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60))} THB
                </span>
              </div>
              {openOvertime.reason && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">{t("admin.approvals.otClaimReason")}</span>
                  <span className="text-slate-800 dark:text-slate-200 ml-1">{openOvertime.reason}</span>
                </div>
              )}
            </div>

            {/* Toggle Duration Adjustment Mode */}
            <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="font-medium text-slate-700 dark:text-slate-300">{t("admin.approvals.isAdjustTitle")}</span>
              <Button
                size="sm"
                variant={otAdjustMode ? "secondary" : "outline"}
                onClick={() => setOtAdjustMode(!otAdjustMode)}
                className="text-xs h-7"
              >
                {otAdjustMode ? t("admin.approvals.cancelAdjust") : t("admin.approvals.enableAdjust")}
              </Button>
            </div>

            {/* Adjust Inputs */}
            {otAdjustMode && (
              <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-amber-900 dark:text-amber-300">
                    {t("admin.ot.approvedMinutes")}：
                  </span>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={approvedMinutesInput}
                    onChange={e => setApprovedMinutesInput(e.target.value)}
                    className="w-28 text-xs font-bold"
                  />
                  <span className="text-xs text-slate-500">{t("admin.approvals.minsUnit")}</span>
                </div>

                <div className="text-xs text-amber-800 dark:text-amber-300">
                  {t("admin.approvals.calcFormula")}{approvedMinutesInput || 0} / 60 × 50 ={" "}
                  <span className="font-bold">{calcOtPayTHB(Number(approvedMinutesInput) || 0)} THB</span>
                </div>

                <div>
                  <div className="text-xs font-semibold text-amber-900 dark:text-amber-300 mb-1">
                    {t("admin.ot.adjustmentReason")}
                  </div>
                  <Input
                    type="text"
                    value={adjustmentReason}
                    onChange={e => setAdjustmentReason(e.target.value)}
                    placeholder={t("admin.approvals.otAdjustPH")}
                    className="text-xs"
                  />
                </div>
              </div>
            )}

            {/* Note Input */}
            <div className="grid gap-1">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t("admin.approvals.reviewNoteOrReject")}
              </div>
              <Textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t("admin.approvals.reviewNotePH")}
                className="text-xs"
              />
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* DIALOG 3: Attendance Manual Correction Dialog */}
      <Dialog
        open={Boolean(openAttendance)}
        title={t("attendance.correctTitle")}
        description={
          openAttendance
            ? `${userName(openAttendance.userId)} · ${openAttendance.dateISO}`
            : undefined
        }
        onClose={() => setTarget(null)}
        footer={
          openAttendance ? (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTarget(null)}>
                {t("action.cancel")}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (!fixReason.trim()) {
                    alert(t("admin.approvals.attFixReasonReq"));
                    return;
                  }
                  const clockInISO = fixIn ? toISOFromLocal(fixIn) : null;
                  const clockOutISO = fixOut ? toISOFromLocal(fixOut) : null;

                  db.correctAttendance({
                    attendanceId: openAttendance.id,
                    clockInISO: clockInISO ?? undefined,
                    clockOutISO: clockOutISO ?? undefined,
                    reason: fixReason.trim(),
                    actorUserId: userId ?? "admin",
                  });
                  setTarget(null);
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{t("admin.approvals.confirmFixAtt")}</span>
              </Button>
            </div>
          ) : null
        }
      >
        {openAttendance ? (
          <div className="grid gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.currClockStatus")}</span>
                <Badge tone="warn">{openAttendance.status}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.origClockIn")}</span>
                <span className="tabular-nums">{openAttendance.clockInISO ? formatTimeHM(openAttendance.clockInISO) : t("admin.approvals.none")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t("admin.approvals.origClockOut")}</span>
                <span className="tabular-nums">{openAttendance.clockOutISO ? formatTimeHM(openAttendance.clockOutISO) : t("admin.approvals.none")}</span>
              </div>
            </div>

            <div className="grid gap-1">
              <div className="font-medium text-slate-700 dark:text-slate-300">{t("attendance.correctIn")}</div>
              <Input type="datetime-local" value={fixIn} onChange={e => setFixIn(e.target.value)} />
            </div>

            <div className="grid gap-1">
              <div className="font-medium text-slate-700 dark:text-slate-300">{t("attendance.correctOut")}</div>
              <Input type="datetime-local" value={fixOut} onChange={e => setFixOut(e.target.value)} />
            </div>

            <div className="grid gap-1">
              <div className="font-semibold text-slate-700 dark:text-slate-300">{t("attendance.correctReason")}</div>
              <Textarea
                value={fixReason}
                onChange={e => setFixReason(e.target.value)}
                placeholder={t("admin.approvals.attFixPH")}
                className="text-xs"
              />
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* DIALOG 4: Task Completion Review Dialog */}
      <Dialog
        open={Boolean(openTask)}
        title={t("admin.approvals.taskDialog")}
        description={
          openTask
            ? `${openTask.title} · ${openTask.taskType === "same_day" ? t("employee.tasks.sameDay") : t("employee.tasks.normalTask")}`
            : undefined
        }
        onClose={() => setTarget(null)}
        footer={
          openTask ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="danger"
                onClick={() => {
                  db.reviewTaskCompletion(openTask.id, userId!, "return", note.trim() || undefined);
                  setTarget(null);
                }}
              >
                <XCircle className="h-4 w-4" />
                {t("action.reject")}
              </Button>
              <Button
                onClick={() => {
                  db.reviewTaskCompletion(openTask.id, userId!, "confirm", note.trim() || undefined);
                  setTarget(null);
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                {t("action.approve")}
              </Button>
            </div>
          ) : null
        }
      >
        {openTask ? (
          <div className="grid gap-3 text-xs">
            {openTask.description ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-3 text-slate-700 dark:text-slate-300">
                <div className="font-semibold text-slate-500 mb-1">{t("common.description")}</div>
                <div className="whitespace-pre-wrap leading-5">{openTask.description}</div>
              </div>
            ) : null}

            {/* Task Review History Logs */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-3 space-y-2">
              <div className="font-semibold text-slate-600 dark:text-slate-300">
                {t("admin.approvals.taskReviewHistory")}
              </div>
              {(() => {
                const logs = (db.taskReviewLogs || []).filter(l => l.taskId === openTask.id);
                if (logs.length === 0) {
                  return (
                    <div className="text-slate-400 text-[11px]">
                      {t("admin.approvals.taskReviewEmpty")}
                    </div>
                  );
                }
                return (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {logs.map(log => (
                      <div key={log.id} className="text-[11px] p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center text-slate-500">
                          <span>{userName(log.operatorUserId)} ({log.action})</span>
                          <span>{formatDateCN(log.createdAtISO)}</span>
                        </div>
                        {log.reason ? (
                          <div className="mt-1 text-slate-700 dark:text-slate-300">{log.reason}</div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="grid gap-1">
              <div className="font-medium text-slate-700 dark:text-slate-300">{t("admin.approvals.reviewNote")}</div>
              <Textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t("admin.approvals.reviewNotePH")}
                className="text-xs"
              />
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
