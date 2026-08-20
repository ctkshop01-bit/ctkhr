import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  LogIn,
  LogOut,
  Zap,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Calendar,
  Clock,
  Receipt,
  Megaphone,
  ArrowRight,
  MapPin,
  AlertTriangle,
  Loader2,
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
  formatDateCN,
  formatTimeHM,
  formatLocalizedDate,
  formatLocalizedMonth,
  monthISOFromDateTimeISO,
  toDateISO,
  toMonthISO,
  calculateHaversineDistanceMeters,
} from "@/utils/core";
import { useT } from "@/i18n/useT";
import { getClockPunchState } from "@/pages/employee/clockPunchState";
import type { ClockType, AttendanceLocation } from "@/types/domain";

type GeoStatus = "idle" | "requesting" | "granted" | "denied" | "unsupported";

interface GeoLocationInfo {
  lat: number;
  lng: number;
  accuracy: number;
  distanceMeters: number;
  inRange: boolean;
  addressText: string;
  matchedLocation?: AttendanceLocation;
  nearestLocation?: AttendanceLocation;
  nearestDistance?: number;
}

export default function EmployeeDashboard() {
  const { userId, name } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);

  const [now, setNow] = useState(() => new Date());
  const [showGpsDetail, setShowGpsDetail] = useState(false);
  const [announcementModalId, setAnnouncementModalId] = useState<string | null>(null);

  // GPS state - strictly on-demand, ZERO auto-request on page load
  const [geoStatus, setGeoStatus] = useState<GeoStatus>("idle");
  const [geoInfo, setGeoInfo] = useState<GeoLocationInfo | null>(null);
  const [gpsModalOpen, setGpsModalOpen] = useState(false);
  const [pendingPunch, setPendingPunch] = useState<{
    type: ClockType;
    title: string;
    confirmText: string;
  } | null>(null);
  const [submittingPunch, setSubmittingPunch] = useState(false);

  const [punchError, setPunchError] = useState<string | null>(null);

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
    canClockIn,
    canClockOut,
    canOtStart,
    canOtEnd,
    clockInISO,
    clockOutISO,
    otStart,
    otEnd,
  } = punchState;

  const authorizedLocations = useMemo(() => {
    const all = db.attendanceLocations || [];
    const active = all.filter(l => l.isActive);
    if (!me) return active;
    if (Array.isArray(me.allowedAttendanceLocationIds) && me.allowedAttendanceLocationIds.length > 0) {
      return active.filter(l => me.allowedAttendanceLocationIds?.includes(l.id));
    }
    if (me.primaryAttendanceLocationId) {
      const match = active.filter(l => l.id === me.primaryAttendanceLocationId);
      if (match.length > 0) return match;
    }
    return active;
  }, [db.attendanceLocations, me]);

  // On-demand GPS trigger
  const requestGpsLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoStatus("unsupported");
      return;
    }
    setGeoStatus("requesting");
    setPunchError(null);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy) || 15;

        const locList = authorizedLocations.length > 0 ? authorizedLocations : [
          {
            id: "loc_default",
            companyId: "cthr_corp",
            name: "Bangkok HQ Attendance Center",
            code: "HQ-01",
            latitude: 13.7563,
            longitude: 100.5018,
            radiusMeters: 100,
            maxAccuracyMeters: 500,
            isActive: true,
            address: "Sukhumvit Rd, Bangkok",
            createdAtISO: new Date().toISOString(),
          } as AttendanceLocation,
        ];

        const distances = locList.map(loc => {
          const dist = calculateHaversineDistanceMeters(lat, lng, loc.latitude, loc.longitude);
          const maxAcc = Math.max(loc.maxAccuracyMeters || 100, 500);
          const inRange = dist <= (loc.radiusMeters || 100);
          const accOk = accuracy <= maxAcc;
          return {
            loc,
            distanceMeters: Math.round(dist),
            inRange,
            accOk,
            valid: inRange && accOk,
          };
        }).sort((a, b) => a.distanceMeters - b.distanceMeters);

        const matched = distances.find(d => d.inRange && d.accOk) || distances.find(d => d.inRange);
        const nearest = distances[0];

        setGeoInfo({
          lat,
          lng,
          accuracy,
          distanceMeters: matched ? matched.distanceMeters : nearest.distanceMeters,
          inRange: Boolean(matched),
          addressText: matched
            ? (matched.loc.name || matched.loc.address || "HQ")
            : (nearest?.loc.name || "HQ"),
          matchedLocation: matched?.loc,
          nearestLocation: nearest?.loc,
          nearestDistance: nearest?.distanceMeters,
        });
        setGeoStatus("granted");
      },
      err => {
        console.warn("GPS permission denied or timed out:", err);
        setGeoStatus("denied");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Punch button click handler
  const handlePunchClick = (punch: { type: ClockType; title: string; confirmText: string }) => {
    setPendingPunch(punch);
    setPunchError(null);
    setGpsModalOpen(true);
    if (geoStatus === "idle" || geoStatus === "denied") {
      requestGpsLocation();
    }
  };

  // Confirm and execute punch
  const handleConfirmPunch = async () => {
    if (!userId || !pendingPunch) return;
    setSubmittingPunch(true);
    setPunchError(null);
    try {
      const capturedAtISO = new Date().toISOString();
      await db.clock(userId, pendingPunch.type, {
        location: geoInfo ? {
          lat: geoInfo.lat,
          lng: geoInfo.lng,
          accuracy: geoInfo.accuracy,
          addressText: geoInfo.addressText,
        } : undefined,
        timeISO: capturedAtISO,
      });

      if (pendingPunch.type === "out") {
        const dateISO = toDateISO(new Date(capturedAtISO));
        const month = toMonthISO(new Date(capturedAtISO));
        try {
          await db.evaluateSameDayTasksOnClockOut(userId, dateISO, capturedAtISO);
          await db.generatePerformanceMonthlySummary(month);
        } catch (evalErr) {
          console.warn("Clockout evaluation note:", evalErr);
        }
      }

      if (pendingPunch.type === "ot_end" && otStart) {
        try {
          await db.submitOvertime({
            userId,
            startISO: otStart.timeISO,
            endISO: capturedAtISO,
            reason: "Regular OT",
          });
        } catch (otErr) {
          console.warn("OT submit note:", otErr);
        }
      }

      setGpsModalOpen(false);
      setPendingPunch(null);
    } catch (err: unknown) {
      console.error("Punch error:", err);
      const msg = err instanceof Error ? err.message : String(err);
      setPunchError(msg || t("employee.clock.failed"));
    } finally {
      setSubmittingPunch(false);
    }
  };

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
        </CardContent>
      </Card>

      {/* 3. Core Quick Punch Action Area */}
      <Card className="border-blue-200 dark:border-blue-900/40 bg-blue-50/20 dark:bg-blue-950/10">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              {t("nav.clock")}
            </CardTitle>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {t("overtime.rateInfo")}
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-1">
          {/* Main Action Buttons Grid */}
          <div className="grid grid-cols-2 gap-3">
            {/* Clock In */}
            <Button
              size="lg"
              variant={canClockIn ? "primary" : "secondary"}
              disabled={!canClockIn}
              onClick={() =>
                handlePunchClick({
                  type: "in",
                  title: t("employee.clock.punchInTitle"),
                  confirmText: t("employee.clock.confirmClockIn"),
                })
              }
              className="h-14 font-semibold text-sm flex-col gap-0.5 justify-center"
            >
              <div className="flex items-center gap-1.5">
                <LogIn className="h-4 w-4" />
                <span>{t("attendance.clockIn")}</span>
              </div>
              {clockInISO ? (
                <span className="text-[10px] opacity-80">{formatTimeHM(clockInISO)}</span>
              ) : null}
            </Button>

            {/* Clock Out */}
            <Button
              size="lg"
              variant={canClockOut ? "primary" : "secondary"}
              disabled={!canClockOut}
              onClick={() =>
                handlePunchClick({
                  type: "out",
                  title: t("employee.clock.punchOutTitle"),
                  confirmText: t("employee.clock.confirmClockOut"),
                })
              }
              className="h-14 font-semibold text-sm flex-col gap-0.5 justify-center"
            >
              <div className="flex items-center gap-1.5">
                <LogOut className="h-4 w-4" />
                <span>{t("attendance.clockOut")}</span>
              </div>
              {clockOutISO ? (
                <span className="text-[10px] opacity-80">{formatTimeHM(clockOutISO)}</span>
              ) : null}
            </Button>

            {/* Start OT */}
            <Button
              size="lg"
              variant={canOtStart ? "outline" : "secondary"}
              disabled={!canOtStart}
              onClick={() =>
                handlePunchClick({
                  type: "ot_start",
                  title: t("employee.clock.otStartTitle"),
                  confirmText: t("employee.clock.confirmOtStart"),
                })
              }
              className="h-13 text-xs sm:text-sm font-medium flex-col gap-0.5 justify-center border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300"
            >
              <div className="flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                <span>{t("attendance.otStart")}</span>
              </div>
              {otStart ? <span className="text-[10px] opacity-80">{formatTimeHM(otStart.timeISO)}</span> : null}
            </Button>

            {/* End OT */}
            <Button
              size="lg"
              variant={canOtEnd ? "danger" : "secondary"}
              disabled={!canOtEnd}
              onClick={() =>
                handlePunchClick({
                  type: "ot_end",
                  title: t("employee.clock.otEndTitle"),
                  confirmText: t("employee.clock.confirmOtEnd"),
                })
              }
              className="h-13 text-xs sm:text-sm font-medium flex-col gap-0.5 justify-center"
            >
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t("attendance.otEnd")}</span>
              </div>
              {otEnd ? <span className="text-[10px] opacity-80">{formatTimeHM(otEnd.timeISO)}</span> : null}
            </Button>
          </div>

          {/* 4. GPS Status Badge & Quick Info (Non-blocking) */}
          <div className="mt-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-2.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                {geoStatus === "granted" && geoInfo ? (
                  geoInfo.inRange ? (
                    <>
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        {t("location.inRange")} · {geoInfo.matchedLocation?.name || geoInfo.addressText} ({geoInfo.distanceMeters}m)
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                      <span className="font-medium text-amber-700 dark:text-amber-400">
                        {t("location.outOfRange")} · {geoInfo.nearestLocation?.name || t("location.title")} ({geoInfo.nearestDistance ?? geoInfo.distanceMeters}m)
                      </span>
                    </>
                  )
                ) : geoStatus === "requesting" ? (
                  <>
                    <Loader2 className="h-3 w-3 text-blue-500 animate-spin" />
                    <span className="font-medium text-blue-600 dark:text-blue-400">
                      {t("action.loading")}
                    </span>
                  </>
                ) : geoStatus === "denied" ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                    <span className="font-medium text-rose-600 dark:text-rose-400">
                      {t("location.deniedTip")}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    <span className="text-slate-600 dark:text-slate-300">
                      {t("location.allowed")} ({authorizedLocations.length})
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowGpsDetail(!showGpsDetail)}
                className="text-[11px] text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-0.5 ml-2 shrink-0"
              >
                <span>{showGpsDetail ? t("action.close") : t("action.details")}</span>
                {showGpsDetail ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            </div>

            {showGpsDetail ? (
              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                {geoInfo ? (
                  <div className="text-slate-700 dark:text-slate-300 font-medium">
                    {t("location.accuracyVal", { acc: geoInfo.accuracy })} · ({geoInfo.lat.toFixed(4)}, {geoInfo.lng.toFixed(4)})
                  </div>
                ) : null}
                <div className="text-slate-600 dark:text-slate-400">{t("location.allowed")}：</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-1">
                  {authorizedLocations.map(loc => {
                    const dist = geoInfo
                      ? Math.round(calculateHaversineDistanceMeters(geoInfo.lat, geoInfo.lng, loc.latitude, loc.longitude))
                      : null;
                    const inRange = dist !== null ? dist <= loc.radiusMeters : null;
                    return (
                      <div
                        key={loc.id}
                        className={`p-1.5 rounded border text-[11px] flex items-center justify-between ${
                          inRange
                            ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                            : "bg-slate-50/70 dark:bg-slate-850/50 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        <div className="truncate mr-1">
                          <span className="font-semibold">{loc.name}</span>
                          <span className="ml-1 text-[10px] opacity-75">({loc.code})</span>
                        </div>
                        <div className="text-right shrink-0">
                          {dist !== null ? (
                            <span className={inRange ? "font-bold text-emerald-600" : ""}>
                              {dist}m / {loc.radiusMeters}m
                            </span>
                          ) : (
                            <span>{loc.radiusMeters}m</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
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

      {/* 6. Quick Portal Links Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/app/requests"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-700 transition group shadow-xs"
        >
          <div className="h-10 w-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">{t("nav.leave")}</div>
            <div className="text-[11px] text-slate-400">{t("action.create")}</div>
          </div>
        </Link>

        <Link
          to="/app/payroll"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-700 transition group shadow-xs"
        >
          <div className="h-10 w-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
            <Receipt className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">{t("nav.payslip")}</div>
            <div className="text-[11px] text-slate-400">{t("action.details")}</div>
          </div>
        </Link>
      </div>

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

      {/* Dedicated Isolated GPS Verification Dialog (Separate from Camera) */}
      <Dialog
        open={gpsModalOpen}
        title={pendingPunch?.title ?? t("location.title")}
        onClose={() => {
          if (!submittingPunch) {
            setGpsModalOpen(false);
            setPendingPunch(null);
            setPunchError(null);
          }
        }}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={submittingPunch}
              onClick={() => {
                setGpsModalOpen(false);
                setPendingPunch(null);
                setPunchError(null);
              }}
            >
              {t("action.cancel")}
            </Button>
            {geoStatus === "granted" && geoInfo ? (
              <Button
                variant={geoInfo.inRange ? "primary" : "secondary"}
                disabled={submittingPunch || !geoInfo.inRange}
                onClick={handleConfirmPunch}
              >
                {submittingPunch ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("action.submitting")}
                  </span>
                ) : punchError ? (
                  t("employee.clock.retry")
                ) : !geoInfo.inRange ? (
                  t("location.outOfRange")
                ) : (
                  pendingPunch?.confirmText ?? t("action.confirm")
                )}
              </Button>
            ) : geoStatus === "denied" ? (
              <Button onClick={requestGpsLocation}>
                {t("location.reauthorize")}
              </Button>
            ) : (
              <Button
                disabled={geoStatus === "requesting"}
                onClick={requestGpsLocation}
              >
                {geoStatus === "requesting" ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("action.loading")}
                  </span>
                ) : (
                  t("location.allow")
                )}
              </Button>
            )}
          </div>
        }
      >
        <div className="py-3 space-y-3 text-sm">
          {punchError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="text-xs sm:text-sm">
                <div className="font-semibold text-rose-900 dark:text-rose-200">
                  {t("employee.clock.failed")}
                </div>
                <div className="mt-0.5 text-rose-700 dark:text-rose-400">
                  {punchError}
                </div>
              </div>
            </div>
          )}

          {geoStatus === "granted" && geoInfo ? (
            <div className="space-y-3">
              {geoInfo.inRange ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="text-xs sm:text-sm">
                    <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                      {t("location.inRange")}
                    </div>
                    <div className="mt-0.5 text-emerald-700 dark:text-emerald-400">
                      {t("location.matchedPoint")}：<span className="font-bold">{geoInfo.matchedLocation?.name || geoInfo.addressText}</span>
                      （{geoInfo.distanceMeters}m / {geoInfo.matchedLocation?.radiusMeters ?? 100}m）
                    </div>
                    <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-500">
                      {t("location.accuracyVal", { acc: geoInfo.accuracy })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="text-xs sm:text-sm">
                    <div className="font-semibold text-amber-900 dark:text-amber-200">
                      {t("location.outOfRange")}
                    </div>
                    <div className="mt-0.5 text-amber-700 dark:text-amber-400">
                      {geoInfo.nearestLocation?.name || t("location.title")} ({geoInfo.nearestDistance ?? geoInfo.distanceMeters}m / {geoInfo.nearestLocation?.radiusMeters ?? 100}m)
                    </div>
                    <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-500">
                      {t("location.outOfRangeTip")}
                    </div>
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {geoInfo.inRange
                  ? t("punch.faceNoticeDesc")
                  : t("location.outOfRangeTip")}
              </p>
            </div>
          ) : geoStatus === "denied" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="text-xs sm:text-sm">
                  <div className="font-semibold text-rose-900 dark:text-rose-200">
                    {t("location.deniedTip")}
                  </div>
                </div>
              </div>
            </div>
          ) : geoStatus === "requesting" ? (
            <div className="py-6 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
              <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                {t("action.loading")}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <MapPin className="h-5 w-5" />
                </div>
                <div className="text-xs sm:text-sm">
                  <div className="font-semibold text-blue-950 dark:text-blue-200">
                    {t("location.title")}
                  </div>
                  <div className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t("location.allowed")} ({authorizedLocations.length})
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 px-1">
                {authorizedLocations.map(l => l.name).join(", ")}
              </div>
            </div>
          )}
        </div>
      </Dialog>

      {/* Announcement Detail Modal */}
      {selectedAnnouncement ? (
        <Dialog
          open={Boolean(selectedAnnouncement)}
          title={selectedAnnouncement.title}
          description={formatDateCN(selectedAnnouncement.createdAtISO)}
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
