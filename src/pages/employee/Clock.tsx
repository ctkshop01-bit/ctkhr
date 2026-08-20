import { useEffect, useMemo, useState } from "react";
import {
  LogIn,
  LogOut,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Info,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Dialog from "@/components/ui/Dialog";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import {
  formatTimeHM,
  formatLocalizedDate,
  formatLocalizedMonth,
  toDateISO,
  toMonthISO,
  calcOtPayTHB,
  minutesBetween,
  calculateHaversineDistanceMeters,
} from "@/utils/core";
import { useT } from "@/i18n/useT";
import type { ClockType, AttendanceLocation } from "@/types/domain";
import { getClockPunchState } from "@/pages/employee/clockPunchState";

type GeoStatus = "idle" | "requesting" | "granted" | "denied" | "unsupported";

type GeoInfo = {
  lat: number;
  lng: number;
  accuracy: number;
  distanceMeters: number;
  inRange: boolean;
  addressText: string;
  matchedLocation?: AttendanceLocation;
  nearestLocation?: AttendanceLocation;
  nearestDistance?: number;
};

export default function EmployeeClock() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);
  const [now, setNow] = useState(() => new Date());

  const [selectedMonth, setSelectedMonth] = useState(() => toMonthISO(new Date()));
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // GPS state for on-demand punch actions
  const [geoStatus, setGeoStatus] = useState<GeoStatus>("idle");
  const [geoInfo, setGeoInfo] = useState<GeoInfo | null>(null);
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
  const me = useMemo(() => db.users.find(u => u.id === userId), [db.users, userId]);

  // Today's attendance
  const todayRecord = useMemo(
    () => db.attendanceDaily.find(a => a.userId === userId && a.dateISO === todayISO),
    [db.attendanceDaily, todayISO, userId],
  );

  const todaysEvents = useMemo(
    () =>
      db.clockEvents
        .filter(e => e.userId === userId && toDateISO(e.timeISO) === todayISO)
        .slice()
        .sort((a, b) => (a.timeISO < b.timeISO ? 1 : -1)),
    [db.clockEvents, todayISO, userId],
  );

  const punchState = useMemo(
    () =>
      getClockPunchState({
        today: todayRecord,
        todaysEvents,
      }),
    [todayRecord, todaysEvents],
  );

  const { canClockIn, canClockOut, canOtStart, canOtEnd, clockInISO, clockOutISO, otStart, otEnd } = punchState;

  // Today's OT Request
  const todayOtRequest = useMemo(
    () =>
      db.overtimeRequests.find(
        r => r.userId === userId && (toDateISO(r.startISO) === todayISO || (otStart && r.startISO === otStart.timeISO)),
      ),
    [db.overtimeRequests, userId, todayISO, otStart],
  );

  // Shift & Rest day info
  const officialSchedule = useMemo(() => {
    const custom = (db.shiftSchedules || []).find(
      s => s.userId === userId && s.effectiveFrom <= todayISO && (!s.effectiveTo || s.effectiveTo >= todayISO),
    );
    const defaultShift = db.companyShiftConfig?.enabled !== false ? db.companyShiftConfig?.defaultShift : null;
    const effectiveSchedule = custom || defaultShift;
    const weeklyOff = me?.weeklyOffDays ?? [0];
    const isRestDay = weeklyOff.includes(now.getDay());

    if (!effectiveSchedule) {
      return {
        hasOfficialSchedule: false,
        startTimeHM: undefined,
        endTimeHM: undefined,
        shiftName: t("schedule.noSchedule"),
        isRestDay,
      };
    }

    return {
      hasOfficialSchedule: true,
      startTimeHM: effectiveSchedule.startTimeHM,
      endTimeHM: effectiveSchedule.endTimeHM,
      shiftName: effectiveSchedule.shiftName || t("schedule.officialShift"),
      isRestDay,
    };
  }, [db.shiftSchedules, db.companyShiftConfig, userId, todayISO, me?.weeklyOffDays, now, t]);

  // Overall attendance status
  const currentStatus = useMemo(() => {
    if (officialSchedule.isRestDay && !clockInISO) {
      return { key: "employee.status.restDay", text: t("employee.status.restDay"), tone: "neutral" as const };
    }
    if (!officialSchedule.hasOfficialSchedule && !clockInISO) {
      return { key: "employee.status.noSchedule", text: t("schedule.noSchedule"), tone: "warn" as const };
    }
    if (todayRecord?.status === "leave") {
      return { key: "employee.status.onLeave", text: t("employee.status.onLeave"), tone: "neutral" as const };
    }
    if (!clockInISO) {
      return { key: "employee.status.notStarted", text: t("employee.status.notStarted"), tone: "warn" as const };
    }
    if (clockInISO && !clockOutISO) {
      return { key: "employee.status.working", text: t("employee.status.working"), tone: "good" as const };
    }
    if (otStart && !otEnd) {
      return { key: "employee.status.otWorking", text: t("employee.status.otWorking"), tone: "warn" as const };
    }
    if (clockOutISO) {
      return { key: "employee.status.completed", text: t("employee.status.completed"), tone: "good" as const };
    }
    return { key: "employee.status.notStarted", text: t("employee.status.notStarted"), tone: "neutral" as const };
  }, [officialSchedule.isRestDay, officialSchedule.hasOfficialSchedule, clockInISO, clockOutISO, otStart, otEnd, todayRecord?.status, t]);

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

  // Request GPS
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
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handlePunchClick = (punch: { type: ClockType; title: string; confirmText: string }) => {
    setPendingPunch(punch);
    setPunchError(null);
    setGpsModalOpen(true);
    if (geoStatus === "idle" || geoStatus === "denied") {
      requestGpsLocation();
    }
  };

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

  // Month attendance history
  const monthlyHistory = useMemo(() => {
    return db.attendanceDaily
      .filter(a => a.userId === userId && toMonthISO(a.dateISO) === selectedMonth)
      .slice()
      .sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1));
  }, [db.attendanceDaily, userId, selectedMonth]);

  const filteredHistory = useMemo(() => {
    if (statusFilter === "all") return monthlyHistory;
    return monthlyHistory.filter(item => item.status === statusFilter);
  }, [monthlyHistory, statusFilter]);

  // Live OT elapsed minutes calculation
  const otElapsedMinutes = useMemo(() => {
    if (otStart && !otEnd) {
      return minutesBetween(otStart.timeISO, now.toISOString());
    }
    if (otStart && otEnd) {
      return minutesBetween(otStart.timeISO, otEnd.timeISO);
    }
    return 0;
  }, [otStart, otEnd, now]);

  return (
    <div className="pb-20 lg:pb-8 space-y-5 max-w-4xl mx-auto">
      {/* 1. Header & Live Server Time */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              {t("attendance.historyTitle")}
            </h1>
            <Badge tone="good">{me?.name || me?.username || t("employee.roleEmployee")}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t("attendance.officialShift")}：
            {officialSchedule.hasOfficialSchedule ? (
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {officialSchedule.startTimeHM} - {officialSchedule.endTimeHM} ({officialSchedule.shiftName})
              </span>
            ) : (
              <span className="font-semibold text-rose-600 dark:text-rose-400">
                {t("schedule.unassignedNotice")}
              </span>
            )}
            {officialSchedule.isRestDay ? (
              <span className="ml-2 text-amber-600 dark:text-amber-400 font-medium">（{t("schedule.restDayNotice")}）</span>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-center">
          <div className="text-right">
            <div className="text-[11px] text-slate-400 dark:text-slate-500">{t("attendance.serverTime")}</div>
            <div className="text-lg sm:text-xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {now.toTimeString().slice(0, 8)}
            </div>
          </div>
        </div>
      </div>

      {!officialSchedule.hasOfficialSchedule && !officialSchedule.isRestDay && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 flex items-start gap-3">
          <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-sm">{t("schedule.unassignedNotice")}</div>
            <div className="text-slate-600 dark:text-slate-300">
              {t("schedule.noSchedule")}
            </div>
          </div>
        </div>
      )}

      {/* 2. Today's Attendance Detail Card */}
      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base">{t("attendance.todayDetail")}</CardTitle>
              <span className="text-xs text-slate-500 font-medium">{formatLocalizedDate(now, lang)}</span>
            </div>
            <Badge tone={currentStatus.tone}>{currentStatus.text}</Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-4">
          {/* Detail Metric Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Clock In */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("attendance.colIn")}</div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {clockInISO ? formatTimeHM(clockInISO) : "--:--"}
              </div>
              <div className="mt-0.5 text-[11px]">
                {todayRecord?.lateMinutes && todayRecord.lateMinutes > 0 ? (
                  <span className="text-rose-600 dark:text-rose-400 font-medium tabular-nums">
                    {t("attendance.lateMinutes", { minutes: todayRecord.lateMinutes })}
                  </span>
                ) : clockInISO ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{t("attendance.normal")}</span>
                ) : (
                  <span className="text-slate-400">{t("attendance.none")}</span>
                )}
              </div>
            </div>

            {/* Clock Out */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("attendance.colOut")}</div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {clockOutISO ? formatTimeHM(clockOutISO) : "--:--"}
              </div>
              <div className="mt-0.5 text-[11px]">
                {todayRecord?.earlyLeaveMinutes && todayRecord.earlyLeaveMinutes > 0 ? (
                  <span className="text-amber-600 dark:text-amber-400 font-medium tabular-nums">
                    {t("attendance.earlyMinutes", { minutes: todayRecord.earlyLeaveMinutes })}
                  </span>
                ) : clockOutISO ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{t("status.clockedOut")}</span>
                ) : (
                  <span className="text-slate-400">{t("attendance.none")}</span>
                )}
              </div>
            </div>

            {/* Regular Hours */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("attendance.regularHours")}</div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {todayRecord?.regularMinutes ? `${(todayRecord.regularMinutes / 60).toFixed(1)} ${t("common.hours")}` : (officialSchedule.hasOfficialSchedule ? `8.0 ${t("common.hours")}` : "--")}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {officialSchedule.hasOfficialSchedule
                  ? `${t("schedule.officialShift")} ${officialSchedule.startTimeHM}-${officialSchedule.endTimeHM}`
                  : t("schedule.noSchedule")}
              </div>
            </div>

            {/* Overtime Info */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-100 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("attendance.colOt")}</div>
              <div className="mt-1 text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {otStart && !otEnd
                  ? `${otElapsedMinutes} ${t("common.minutes")}`
                  : todayOtRequest
                    ? `${todayOtRequest.actualMinutes ?? Math.round(todayOtRequest.hours * 60)} ${t("common.minutes")}`
                    : `0 ${t("common.minutes")}`}
              </div>
              <div className="mt-0.5 text-[11px]">
                {todayOtRequest ? (
                  <Badge tone={todayOtRequest.status === "approved" ? "good" : "warn"}>
                    {todayOtRequest.status === "approved" ? t("status.approved") : t("status.pending")}
                  </Badge>
                ) : otStart && !otEnd ? (
                  <span className="text-blue-600 dark:text-blue-400 font-medium animate-pulse">{t("status.working")}</span>
                ) : (
                  <span className="text-slate-400">{t("common.none")}</span>
                )}
              </div>
            </div>
          </div>

          {/* OT Detailed Calculation Note if active or finished */}
          {(otStart || todayOtRequest) && (
            <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <Info className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">{t("overtime.title")}：</span>
                <span className="ml-1">
                  {t("overtime.rateInfo")}
                  {todayOtRequest ? (
                    <>
                      {t("overtime.actualMinutes")}：
                      <span className="font-bold">
                        {todayOtRequest.actualMinutes ?? Math.round(todayOtRequest.hours * 60)} {t("common.minutes")}
                      </span>
                      ，{t("overtime.estimatedPayTag", { amount: calcOtPayTHB(todayOtRequest.actualMinutes ?? Math.round(todayOtRequest.hours * 60)) })}
                      {todayOtRequest.status === "approved" && (
                        <span className="ml-1 font-bold text-emerald-700 dark:text-emerald-300">
                          （{t("overtime.approvedMinutesTag", { minutes: todayOtRequest.approvedMinutes ?? todayOtRequest.actualMinutes })} · {" "}
                          {(todayOtRequest.overtimePayCents / 100).toFixed(2)} THB）
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      {t("status.working")}：
                      <span className="font-bold">{otElapsedMinutes} {t("common.minutes")}</span>，{t("overtime.estimatedPayTag", { amount: calcOtPayTHB(otElapsedMinutes) })}
                      {t("overtime.payDisclaimer")}
                    </>
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Quick Punch Bar on Attendance Page */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-slate-500 font-medium mr-1">{t("nav.clock")}：</span>
            <Button
              size="sm"
              variant={canClockIn ? "primary" : "secondary"}
              disabled={!canClockIn}
              onClick={() =>
                handlePunchClick({
                  type: "in",
                  title: t("employee.clock.punchInTitle"),
                  confirmText: t("employee.clock.confirmClockIn"),
                })
              }
              className="gap-1 text-xs"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{t("attendance.clockIn")}</span>
            </Button>

            <Button
              size="sm"
              variant={canClockOut ? "primary" : "secondary"}
              disabled={!canClockOut}
              onClick={() =>
                handlePunchClick({
                  type: "out",
                  title: t("employee.clock.punchOutTitle"),
                  confirmText: t("employee.clock.confirmClockOut"),
                })
              }
              className="gap-1 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t("attendance.clockOut")}</span>
            </Button>

            <Button
              size="sm"
              variant={canOtStart ? "outline" : "secondary"}
              disabled={!canOtStart}
              onClick={() =>
                handlePunchClick({
                  type: "ot_start",
                  title: t("employee.clock.otStartTitle"),
                  confirmText: t("employee.clock.confirmOtStart"),
                })
              }
              className="gap-1 text-xs text-amber-700 dark:text-amber-300 border-amber-300"
            >
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              <span>{t("attendance.otStart")}</span>
            </Button>

            <Button
              size="sm"
              variant={canOtEnd ? "danger" : "secondary"}
              disabled={!canOtEnd}
              onClick={() =>
                handlePunchClick({
                  type: "ot_end",
                  title: t("employee.clock.otEndTitle"),
                  confirmText: t("employee.clock.confirmOtEnd"),
                })
              }
              className="gap-1 text-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{t("attendance.otEnd")}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 3. Monthly Attendance History */}
      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <CardTitle className="text-base">{t("attendance.historyTitle")}</CardTitle>
              <CardDescription className="text-xs">{formatLocalizedMonth(selectedMonth, lang)}</CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              />

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value="all">{t("common.all")}</option>
                <option value="normal">{t("attendance.normal")}</option>
                <option value="late">{t("attendance.late")}</option>
                <option value="early_leave">{t("attendance.early_leave")}</option>
                <option value="leave">{t("attendance.leave")}</option>
                <option value="missing">{t("attendance.missing")}</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">{t("admin.analytics.noData")}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-850/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <th className="py-2.5 px-4 font-semibold">{t("attendance.colDate")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colShift")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colIn")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colOut")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colRegular")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colLate")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colEarly")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("attendance.colOt")}</th>
                    <th className="py-2.5 px-4 font-semibold text-right">{t("attendance.colStatus")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredHistory.map(item => {
                    const statusTone =
                      item.status === "normal"
                        ? "good"
                        : item.status === "late" || item.status === "early_leave"
                          ? "warn"
                          : item.status === "missing"
                            ? "bad"
                            : "neutral";

                    const statusLabel =
                      item.status === "normal"
                        ? t("attendance.normal")
                        : item.status === "late"
                          ? t("attendance.late")
                          : item.status === "early_leave"
                            ? t("attendance.early_leave")
                            : item.status === "leave"
                              ? t("attendance.leave")
                              : item.status === "missing"
                                ? t("attendance.missing")
                                : item.status;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/40">
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatLocalizedDate(item.dateISO, lang)}
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {item.scheduledStartHM && item.scheduledEndHM
                            ? `${item.scheduledStartHM}-${item.scheduledEndHM}`
                            : "08:00-17:00"}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {item.clockInISO ? formatTimeHM(item.clockInISO) : "--:--"}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {item.clockOutISO ? formatTimeHM(item.clockOutISO) : "--:--"}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          {item.regularMinutes ? `${(item.regularMinutes / 60).toFixed(1)}h` : "--"}
                        </td>
                        <td className="py-3 px-3">
                          {item.lateMinutes && item.lateMinutes > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-medium">
                              +{item.lateMinutes}m
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {item.earlyLeaveMinutes && item.earlyLeaveMinutes > 0 ? (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              -{item.earlyLeaveMinutes}m
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {item.otMinutes && item.otMinutes > 0 ? (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              {item.otMinutes}m
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Badge tone={statusTone}>{statusLabel}</Badge>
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

      {/* 4. GPS Confirmation Modal */}
      <Dialog
        open={gpsModalOpen}
        title={pendingPunch?.title ?? t("attendance.clockNow")}
        onClose={() => {
          if (!submittingPunch) {
            setGpsModalOpen(false);
            setPendingPunch(null);
            setPunchError(null);
          }
        }}
        footer={
          <div className="flex justify-end gap-2.5">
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

            <Button
              variant={geoInfo && !geoInfo.inRange ? "secondary" : "primary"}
              disabled={submittingPunch || (geoInfo !== null && !geoInfo.inRange)}
              onClick={handleConfirmPunch}
              className="gap-1.5"
            >
              {submittingPunch ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>
                {punchError ? t("employee.clock.retry") : geoInfo && !geoInfo.inRange ? t("location.outOfRange") : (pendingPunch?.confirmText ?? t("action.confirm"))}
              </span>
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {punchError && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
              <div className="flex-1">
                <div className="font-semibold">{t("employee.clock.failed")}</div>
                <div className="mt-0.5">{punchError}</div>
              </div>
            </div>
          )}

          <p className="text-slate-600 dark:text-slate-400">
            {t("punch.faceNoticeDesc")}
          </p>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-850 p-3 text-xs space-y-2 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between">
              <span className="text-slate-500">{t("common.status")}：</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {pendingPunch?.type === "in"
                  ? t("attendance.clockIn")
                  : pendingPunch?.type === "out"
                    ? t("attendance.clockOut")
                    : pendingPunch?.type === "ot_start"
                      ? t("attendance.otStart")
                      : t("attendance.otEnd")}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t("attendance.serverTime")}：</span>
              <span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {now.toTimeString().slice(0, 8)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">{t("location.title")}：</span>
              <div className="flex items-center gap-1.5">
                {geoStatus === "granted" && geoInfo ? (
                  geoInfo.inRange ? (
                    <span className="text-emerald-600 font-medium">
                      ✓ {t("location.inRange")}（{geoInfo.matchedLocation?.name || geoInfo.addressText} · {geoInfo.distanceMeters}m）
                    </span>
                  ) : (
                    <span className="text-amber-600 font-medium">
                      ✕ {t("location.outOfRange")}（{geoInfo.nearestLocation?.name || t("location.title")} {geoInfo.nearestDistance ?? geoInfo.distanceMeters}m）
                    </span>
                  )
                ) : geoStatus === "requesting" ? (
                  <span className="text-blue-600 flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" /> {t("action.loading")}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={requestGpsLocation}
                    className="text-blue-600 underline font-medium"
                  >
                    {t("location.located")}
                  </button>
                )}
              </div>
            </div>
            {geoInfo && (
              <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-500">
                {t("location.accuracyVal", { acc: geoInfo.accuracy })} · {t("location.allowed")}：{authorizedLocations.map(l => l.name).join(", ")}
              </div>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
