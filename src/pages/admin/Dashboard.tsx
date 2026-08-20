import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  FileSpreadsheet,
  Zap,
  AlertCircle,
  Megaphone,
  ArrowRight,
  Plus,
  CheckCircle,
  XCircle,
  Calendar,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";
import { formatDateCN, formatTimeHM, toDateISO } from "@/utils/core";
import { useT } from "@/i18n/useT";

export default function AdminDashboard() {
  const db = useDbStore();
  const t = useT();
  const todayISO = toDateISO(new Date());

  // Employees
  const totalEmployees = useMemo(() => db.users.filter(u => u.role === "employee"), [db.users]);
  const activeEmployees = useMemo(() => totalEmployees.filter(u => u.status === "active"), [totalEmployees]);
  const totalEmployeesCount = totalEmployees.length;

  // Today's attendance records
  const todayAttendances = useMemo(() => db.attendanceDaily.filter(a => a.dateISO === todayISO), [db.attendanceDaily, todayISO]);
  
  // Today's clock events
  const todayEvents = useMemo(() => db.clockEvents.filter(e => e.timeISO.slice(0, 10) === todayISO), [db.clockEvents, todayISO]);

  // KPIs
  const clockedInEmployees = useMemo(() => {
    const userIds = new Set(todayEvents.map(e => e.userId));
    return activeEmployees.filter(e => userIds.has(e.id));
  }, [activeEmployees, todayEvents]);

  const clockedInCount = clockedInEmployees.length;
  const notClockedCount = Math.max(0, totalEmployeesCount - clockedInCount);

  // Late employees
  const lateCount = useMemo(() => todayAttendances.filter(a => a.status === "late").length, [todayAttendances]);

  // Today approved leave
  const onLeaveCount = useMemo(() => {
    return db.leaveRequests.filter(
      r => r.status === "approved" && r.startISO.slice(0, 10) <= todayISO && r.endISO.slice(0, 10) >= todayISO
    ).length;
  }, [db.leaveRequests, todayISO]);

  // Today overtime count
  const overtimeCount = useMemo(() => {
    const todayOtEvents = todayEvents.filter(e => e.type === "ot_start" || e.type === "ot_end");
    return new Set(todayOtEvents.map(e => e.userId)).size;
  }, [todayEvents]);

  // Pending items
  const pendingLeaves = useMemo(() => db.leaveRequests.filter(r => r.status === "pending"), [db.leaveRequests]);
  const pendingOvertimes = useMemo(() => db.overtimeRequests.filter(r => r.status === "pending"), [db.overtimeRequests]);
  const pendingTasks = useMemo(() => db.tasks.filter(task => task.status === "submitted"), [db.tasks]);
  const totalPendingCount = pendingLeaves.length + pendingOvertimes.length + pendingTasks.length;

  // Active employees without an effective official shift schedule
  const unassignedShiftEmployees = useMemo(() => {
    return activeEmployees.filter(emp => {
      const hasCustom = (db.shiftSchedules || []).some(
        s => s.userId === emp.id && s.effectiveFrom <= todayISO && (!s.effectiveTo || s.effectiveTo >= todayISO)
      );
      const hasCompanyDefault = Boolean(db.companyShiftConfig?.enabled !== false && db.companyShiftConfig?.defaultShift);
      return !hasCustom && !hasCompanyDefault;
    });
  }, [activeEmployees, db.shiftSchedules, db.companyShiftConfig, todayISO]);

  // Latest Announcements
  const recentAnnouncements = useMemo(() => {
    const list = db.announcements.slice();
    list.sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.createdAtISO < b.createdAtISO ? 1 : -1));
    return list.slice(0, 3);
  }, [db.announcements]);

  // Quick announcement modal
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [annPinned, setAnnPinned] = useState(false);

  const handlePublishAnn = () => {
    if (!annTitle.trim() || !annContent.trim()) return;
    db.upsertAnnouncement({
      title: annTitle.trim(),
      content: annContent.trim(),
      pinned: annPinned,
    });
    setAnnTitle("");
    setAnnContent("");
    setAnnPinned(false);
    setAnnOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Header info */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t("nav.dashboard")}</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {formatDateCN(new Date().toISOString())} · {t("admin.dash.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setAnnOpen(true)}>
            <Megaphone className="h-3.5 w-3.5" />
            {t("announcement.publish")}
          </Button>
          <Link to="/admin/approvals">
            <Button size="sm">
              <Calendar className="h-3.5 w-3.5" />
              {t("nav.approvals")} ({totalPendingCount})
            </Button>
          </Link>
        </div>
      </div>

      {/* Warning if any active employees do not have an official schedule */}
      {unassignedShiftEmployees.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="text-xs font-medium">
              {t("schedule.unassignedNotice")}：<span className="font-bold text-amber-700 dark:text-amber-300">{unassignedShiftEmployees.length} {t("unit.people", { count: "" })}</span>
            </div>
          </div>
          <Link to="/admin/employees">
            <Button size="sm" variant="secondary" className="text-xs py-1 px-2.5 h-auto">
              {t("schedule.assignShift")}
            </Button>
          </Link>
        </div>
      )}

      {/* KPI Cards Row (7 Compact Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.employees")}</span>
            <Users className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{totalEmployeesCount}</div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            {t("admin.dashboard.employeesMeta", { total: totalEmployees.length, active: activeEmployees.length })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.clockedIn")}</span>
            <UserCheck className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{clockedInCount}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.notClocked")}</span>
            <UserX className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-700 dark:text-slate-300 tabular-nums">{notClockedCount}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.late")}</span>
            <Clock className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">{lateCount}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.onLeave")}</span>
            <FileSpreadsheet className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1 text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">{onLeaveCount}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.overtime")}</span>
            <Zap className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">{overtimeCount}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-2xs">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
            <span className="text-[11px] font-medium">{t("admin.kpi.pending")}</span>
            <AlertCircle className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">{totalPendingCount}</div>
        </div>
      </div>

      {/* Main Grid: Left Attendance Table + Right Pending List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Today's Attendance Table (7 cols) */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold">{t("admin.dash.todayAttendance")}</CardTitle>
                <CardDescription className="text-xs">{t("admin.dash.todayAttendanceDesc")}</CardDescription>
              </div>
              <Link to="/admin/approvals" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
                {t("action.viewAll")}
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/50 text-slate-500 dark:text-slate-400 font-medium">
                    <th className="px-3.5 py-2.5 text-left">{t("admin.dash.colEmployee")}</th>
                    <th className="px-3.5 py-2.5 text-left">{t("admin.dash.colClockIn")}</th>
                    <th className="px-3.5 py-2.5 text-left">{t("admin.dash.colClockOut")}</th>
                    <th className="px-3.5 py-2.5 text-left">{t("admin.dash.colOt")}</th>
                    <th className="px-3.5 py-2.5 text-left">{t("admin.dash.colStatus")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {activeEmployees.slice(0, 6).map(emp => {
                    const punchIn = todayEvents.find(p => p.userId === emp.id && p.type === "in");
                    const punchOut = todayEvents.find(p => p.userId === emp.id && p.type === "out");
                    const punchOtIn = todayEvents.find(p => p.userId === emp.id && p.type === "ot_start");
                    const punchOtOut = todayEvents.find(p => p.userId === emp.id && p.type === "ot_end");

                    let statusTone: "good" | "warn" | "neutral" = "neutral";
                    let statusLabel = t("status.notStarted");

                    if (punchIn) {
                      statusTone = "good";
                      statusLabel = t("status.working");
                    }

                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="px-3.5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <div>{emp.name}</div>
                          <div className="text-[10px] text-slate-400">{emp.department ?? t("settings.companyName")}</div>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 tabular-nums">
                          {punchIn ? formatTimeHM(punchIn.timeISO) : "-"}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 tabular-nums">
                          {punchOut ? formatTimeHM(punchOut.timeISO) : "-"}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 tabular-nums">
                          {punchOtIn ? `${formatTimeHM(punchOtIn.timeISO)}~${punchOtOut ? formatTimeHM(punchOtOut.timeISO) : "..."}` : "-"}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <Badge tone={statusTone}>{statusLabel}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                  {activeEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-4 text-center text-slate-400">
                        {t("admin.dash.emptyToday")}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Right: Pending Items (5 cols) */}
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold">{t("admin.dash.pendingItems")}</CardTitle>
                <CardDescription className="text-xs">{t("admin.dash.pendingItemsDesc")}</CardDescription>
              </div>
              <Badge tone={totalPendingCount > 0 ? "warn" : "good"}>
                {t("unit.items", { count: totalPendingCount })}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-3">
            {totalPendingCount > 0 ? (
              <div className="space-y-2">
                {pendingLeaves.slice(0, 3).map(r => {
                  const emp = db.users.find(u => u.id === r.userId);
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 p-2.5 bg-slate-50/50 dark:bg-slate-850/50 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {emp?.name ?? t("employee.roleEmployee")} · {t("nav.requests")}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {r.leaveType} · {r.hours / 8}{t("common.days")} ({r.startISO.slice(0, 10)})
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-xs px-2 text-emerald-700 dark:text-emerald-400"
                          onClick={() => void db.reviewLeave(r.id, "admin", "approved", t("action.approve"))}
                        >
                          <CheckCircle className="h-3.5 w-3.5 sm:mr-1" />
                          <span className="hidden sm:inline">{t("action.approve")}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs px-2 text-rose-600 dark:text-rose-400"
                          onClick={() => void db.reviewLeave(r.id, "admin", "rejected", t("action.reject"))}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}

                    {pendingOvertimes.slice(0, 2).map(o => {
                  const emp = db.users.find(u => u.id === o.userId);
                  return (
                    <div
                      key={o.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 p-2.5 bg-slate-50/50 dark:bg-slate-850/50 text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {emp?.name ?? t("employee.roleEmployee")} · {t("overtime.title")}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {o.hours}{t("common.hours")} (50 THB/hr)
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-7 text-xs px-2 text-emerald-700 dark:text-emerald-400"
                          onClick={() => void db.reviewOvertime(o.id, "admin", "approved", t("action.approve"))}
                        >
                          <CheckCircle className="h-3.5 w-3.5 sm:mr-1" />
                          <span className="hidden sm:inline">{t("action.approve")}</span>
                        </Button>
                      </div>
                    </div>
                  );
                    })}
                    {pendingTasks.slice(0, 2).map(task => (
                      <Link
                        key={task.id}
                        to="/admin/approvals"
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-850/50"
                      >
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{task.title}</span>
                        <Badge tone="warn">
                          {task.taskType === "same_day" ? t("admin.approvals.sameDayTask") : t("admin.approvals.regularTask")}
                        </Badge>
                      </Link>
                    ))}
                  </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                <CheckCircle className="mx-auto h-7 w-7 text-emerald-500/60 mb-1" />
                {t("admin.dash.emptyPending")}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Recent Announcements */}
      <Card>
        <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <CardTitle className="text-sm font-semibold">{t("admin.dash.latestAnnouncements")}</CardTitle>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setAnnOpen(true)} className="h-7 text-xs">
              <Plus className="h-3.5 w-3.5" />
              {t("announcement.publish")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-3 sm:p-4">
          {recentAnnouncements.length ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {recentAnnouncements.map(a => (
                <div
                  key={a.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/50 dark:bg-slate-850/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">{a.title}</span>
                    {a.pinned ? <Badge tone="good">{t("announcement.pinned")}</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{a.content}</p>
                  <div className="mt-2 text-[10px] text-slate-400">{formatDateCN(a.createdAtISO)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-slate-400">{t("admin.dash.emptyAnn")}</div>
          )}
        </CardContent>
      </Card>

      {/* Fast Announce Modal */}
      <Dialog
        open={annOpen}
        title={t("announcement.createModalTitle")}
        onClose={() => setAnnOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAnnOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button onClick={handlePublishAnn}>
              {t("action.publish")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t("announcement.titleLabel")}</label>
            <Input value={annTitle} onChange={e => setAnnTitle(e.target.value)} placeholder={t("announcement.titlePH")} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t("announcement.contentLabel")}</label>
            <Textarea value={annContent} onChange={e => setAnnContent(e.target.value)} placeholder={t("announcement.contentPH")} />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="annPinned"
              checked={annPinned}
              onChange={e => setAnnPinned(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="annPinned" className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              {t("announcement.pinLabel")}
            </label>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
