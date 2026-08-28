import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Clock,
  Megaphone,
  ArrowRight,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import {
  formatTimeHM,
  formatLocalizedDate,
  formatLocalizedMonth,
  monthISOFromDateTimeISO,
  toDateISO,
  toMonthISO,
} from "@/utils/core";
import { useT } from "@/i18n/useT";
import { getClockPunchState } from "@/pages/employee/clockPunchState";

export default function EmployeeDashboard() {
  const { userId, name } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);

  const [now, setNow] = useState(() => new Date());
  const [announcementModalId, setAnnouncementModalId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayISO = toDateISO(now);
  const monthISO = toMonthISO(now);

  const me = useMemo(() => db.users.find(u => u.id === userId), [db.users, userId]);
  const today = useMemo(
    () => db.attendanceDaily.find(a => a.userId === userId && a.dateISO === todayISO),
    [db.attendanceDaily, todayISO, userId]
  );
  const todaysEvents = useMemo(
    () =>
      db.clockEvents
        .filter(e => e.userId === userId && toDateISO(e.timeISO) === todayISO)
        .sort((a, b) => (a.timeISO < b.timeISO ? 1 : -1)),
    [db.clockEvents, todayISO, userId]
  );

  const punchState = useMemo(
    () => getClockPunchState({ today, todaysEvents }),
    [today, todaysEvents]
  );

  const {
    clockInISO,
    clockOutISO,
    otStart,
    otEnd,
  } = punchState;

  // Monthly summary stats
  const monthAttendances = useMemo(
    () => db.attendanceDaily.filter(a => a.userId === userId && monthISOFromDateTimeISO(a.dateISO) === monthISO && a.status !== "missing"),
    [db.attendanceDaily, userId, monthISO]
  );

  const monthOtHours = useMemo(() => {
    const totalHours = db.overtimeRequests
      .filter(r => r.userId === userId && r.status === "approved" && monthISOFromDateTimeISO(r.startISO) === monthISO)
      .reduce((sum, r) => sum + r.hours, 0);
    return totalHours.toFixed(1);
  }, [db.overtimeRequests, userId, monthISO]);

  const remainingLeaveDays = useMemo(() => {
    const bal = db.leaveBalances.find(b => b.userId === userId && b.month === monthISO);
    return bal ? bal.closingBalanceDays : 6;
  }, [db.leaveBalances, userId, monthISO]);

  const unreadNotifications = useMemo(
    () => db.notifications.filter(n => !n.isRead).filter(n => n.userId === userId),
    [db.notifications, userId]
  );

  const pendingRequestsCount = useMemo(() => {
    const leaves = db.leaveRequests.filter(r => r.userId === userId && r.status === "pending").length;
    const ots = db.overtimeRequests.filter(r => r.userId === userId && r.status === "pending").length;
    return leaves + ots;
  }, [db.leaveRequests, db.overtimeRequests, userId]);

  // Announcements
  const recentAnnouncements = useMemo(() => {
    const list = db.announcements.slice();
    list.sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.createdAtISO < b.createdAtISO ? 1 : -1));
    return list.slice(0, 2);
  }, [db.announcements]);

  const selectedAnnouncement = announcementModalId ? db.announcements.find(a => a.id === announcementModalId) : null;

  // OT status determination
  let otStatusLabel = t("employee.home.otNotStarted");
  let otTone: "neutral" | "good" | "warn" = "neutral";
  if (otStart && !otEnd) {
    otStatusLabel = t("employee.home.otInProgress");
    otTone = "good";
  } else if (otEnd) {
    otStatusLabel = t("employee.home.otEnded");
    otTone = "neutral";
  }

  // Handbook acknowledgement status
  const activeHandbook = useMemo(() => {
    const versions = db.handbookVersions || [];
    return versions.find(v => v.status === "ACTIVE") || versions[0];
  }, [db.handbookVersions]);

  const isHandbookAcknowledged = useMemo(() => {
    if (!activeHandbook) return true;
    const acks = db.handbookAcknowledgements || [];
    return acks.some(
      a =>
        (a.userId === userId || a.employeeId === userId) &&
        (a.handbookVersionId === activeHandbook.id || a.handbookVersion === activeHandbook.version),
    );
  }, [db.handbookAcknowledgements, activeHandbook, userId]);

  return (
    <div className="pb-20 lg:pb-0 space-y-4 max-w-2xl mx-auto">
      {unreadNotifications.length > 0 ? (
        <Link
          to="/app/notifications"
          className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200"
        >
          <span>{t("employee.notifications.unreadCount", { count: unreadNotifications.length })}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      ) : null}
      {/* 0. Handbook Ack Non-blocking Reminder */}
      {!isHandbookAcknowledged && activeHandbook && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3.5 sm:p-4 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="text-xs truncate">
              <div className="font-semibold text-slate-900 dark:text-slate-100">{t("handbook.homeReminder")}</div>
              <div className="text-amber-800 dark:text-amber-300/80 text-[11px] mt-0.5">
                {t("handbook.versionLabel")}: {activeHandbook.version} · {t("handbook.effectiveDate")}: {activeHandbook.effectiveDate}
              </div>
            </div>
          </div>
          <Link
            to="/app/handbook"
            className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white transition-colors shadow-2xs"
          >
            {t("handbook.viewNow")}
          </Link>
        </div>
      )}

      {/* 1. Header Profile & Clock Card */}
      <div className="rounded-2xl border border-slate-200/50 dark:border-slate-800 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 text-white p-4 sm:p-5 shadow-xs relative overflow-hidden">
        {/* Subtle background ambient highlight */}
        <div className="absolute -top-12 -right-12 h-36 w-36 rounded-full bg-white/5 blur-2xl pointer-events-none" />

        {/* Top Profile & Time Row */}
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">{name ?? t("employee.roleEmployee")}</h1>
              <span className="rounded-md bg-white/20 px-2 py-0.5 text-[11px] font-medium backdrop-blur-xs">
                {me?.username ?? "EMP-001"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-blue-100/90">
              {me?.department ?? t("employee.roleEmployee")} · {me?.title ?? t("employee.roleEmployee")}
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs font-medium text-blue-100">{formatLocalizedDate(now, lang)}</div>
            <div className="mt-0.5 text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
              {formatTimeHM(now)}
            </div>
          </div>
        </div>

        {/* Company Motivation Motto Banner */}
        <div className="mt-3.5 pt-3 border-t border-white/15 sm:mt-4 sm:pt-3.5 flex items-center justify-between gap-2.5 relative z-10">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-white/10 text-amber-300 backdrop-blur-xs shrink-0 border border-white/10 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300 fill-amber-300/30" />
            </div>
            <p className="text-xs sm:text-sm font-semibold tracking-wide text-white/95 leading-relaxed break-words">
              <span>{t("employee.home.companyMottoPrefix")}</span>
              <span className="font-extrabold text-amber-300 tracking-normal inline-block bg-amber-400/15 px-1.5 py-0.5 rounded-md border border-amber-300/30 shadow-xs ml-1">
                {t("employee.home.companyMottoHighlight")}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* 2. Today's Status Card */}
      <Card>
        <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">{t("employee.home.todayStatus")}</CardTitle>
            <Badge tone={clockInISO ? (clockOutISO ? "neutral" : "good") : "warn"}>
              {clockInISO ? (clockOutISO ? t("status.clockedOut") : t("status.working")) : t("status.notStarted")}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-3 gap-2 text-center divide-x divide-slate-100 dark:divide-slate-800">
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.inTime")}</div>
              <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {clockInISO ? formatTimeHM(clockInISO) : t("attendance.none")}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.outTime")}</div>
              <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {clockOutISO ? formatTimeHM(clockOutISO) : t("attendance.none")}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.otStatus")}</div>
              <div className="mt-1">
                <Badge tone={otTone}>{otStatusLabel}</Badge>
              </div>
            </div>
          </div>
          <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <Link
              to="/app/clock"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-xl transition-colors shadow-2xs"
            >
              <Clock className="h-4 w-4" />
              <span>{t("nav.clock")}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 5. Month Attendance Stats Card */}
      <Card>
        <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">{t("employee.home.monthStats")}</CardTitle>
            <span className="text-xs text-slate-500 tabular-nums">{formatLocalizedMonth(monthISO, lang)}</span>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-4 gap-2 text-center divide-x divide-slate-100 dark:divide-slate-800">
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.actualDays")}</div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {monthAttendances.length} {t("common.days")}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.otHours")}</div>
              <div className="mt-1 text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {monthOtHours} h
              </div>
            </div>
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.leaveBalance")}</div>
              <div className="mt-1 text-base font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {remainingLeaveDays} {t("common.days")}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.home.pendingRequests")}</div>
              <div className="mt-1 text-base font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                {pendingRequestsCount}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 7. Latest Announcements Card */}
      <Card>
        <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <CardTitle className="text-sm">{t("employee.home.latestAnnouncements")}</CardTitle>
            </div>
            <Link to="/app/announcements" className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline">
              {t("action.viewAll")}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </CardHeader>
        <CardContent className="p-3">
          {recentAnnouncements.length ? (
            <div className="space-y-2">
              {recentAnnouncements.map(ann => (
                <button
                  key={ann.id}
                  type="button"
                  onClick={() => {
                    setAnnouncementModalId(ann.id);
                    if (userId) db.markAnnouncementRead(ann.id, userId);
                  }}
                  className="w-full text-left rounded-lg border border-slate-100 dark:border-slate-800 p-2.5 bg-slate-50/60 dark:bg-slate-850/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">{ann.title}</span>
                    {ann.pinned ? <Badge tone="good">{t("admin.announcements.pinned")}</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{ann.content}</p>
                </button>
              ))}
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-slate-400">{t("employee.home.noAnnouncements")}</div>
          )}
        </CardContent>
      </Card>

      {/* Announcement Detail Modal */}
      {selectedAnnouncement ? (
        <Dialog
          open={Boolean(selectedAnnouncement)}
          title={selectedAnnouncement.title}
          description={formatLocalizedDate(selectedAnnouncement.createdAtISO, lang)}
          onClose={() => setAnnouncementModalId(null)}
          footer={
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setAnnouncementModalId(null)}>
                {t("action.close")}
              </Button>
            </div>
          }
        >
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {selectedAnnouncement.content}
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
