import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  UserCheck,
  FileSpreadsheet,
  Zap,
  AlertCircle,
  Megaphone,
  ArrowRight,
  Plus,
  CheckCircle,
  Calendar,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";
import { useAuthStore } from "@/stores/authStore";
import { formatDateCN, formatTimeHM, toDateISO } from "@/utils/core";
import { useT } from "@/i18n/useT";
import CthrMascot from "@/components/common/CthrMascot";

export default function AdminDashboard() {
  const db = useDbStore();
  const authName = useAuthStore(s => s.name);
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

  const welcomeName = authName || "Admin";

  return (
    <div className="space-y-6 animate-fade-in text-[#17213A]">
      {/* Welcome Hero Banner (V4 Light Theme with Soft Blue Gradient) */}
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-r from-white via-[#EEF3FF] to-[#F5F3FF] p-6 sm:p-8 text-[#17213A] border border-[#E7EBF3] shadow-xs">
        {/* Soft Ambient Shapes */}
        <div className="absolute -right-10 -top-10 w-64 h-64 rounded-full bg-[#4F6EF7]/10 blur-2xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-10 w-64 h-64 rounded-full bg-[#7C5CF5]/10 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#4F6EF7]/10 text-[#4F6EF7] text-xs font-bold border border-[#4F6EF7]/20">
              <Sparkles className="h-3.5 w-3.5 text-[#4F6EF7]" />
              <span>CTHR Happy Work V4</span>
            </div>
            
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17213A]">
              {t("admin.dash.welcomeMorning", { name: welcomeName })}
            </h1>
            
            <p className="text-xs sm:text-sm text-[#69758C] font-semibold leading-relaxed">
              {t("admin.dash.headerAttendanceSummary", {
                clockedIn: clockedInCount,
                total: totalEmployeesCount,
                notClockedIn: notClockedCount,
                late: lateCount,
                onLeave: onLeaveCount
              })}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                onClick={() => setAnnOpen(true)}
                className="h-[44px] px-4 rounded-[14px] font-bold text-xs"
              >
                <Plus className="h-4 w-4 mr-1" />
                {t("announcement.publish")}
              </Button>

              <Link to="/admin/approvals">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-[44px] px-4 rounded-[14px] font-bold text-xs text-[#4F6EF7] border-[#4F6EF7]/30 bg-white hover:bg-[#EEF3FF]"
                >
                  <Calendar className="h-4 w-4 mr-1.5 text-[#4F6EF7]" />
                  {t("nav.approvals")} ({totalPendingCount})
                </Button>
              </Link>
            </div>
          </div>

          {/* Right Mascot Banner (<= 25% Width, pointer-events: none) */}
          <div className="hidden sm:flex items-center gap-4 shrink-0 max-w-[25%] pointer-events-none">
            <CthrMascot pose="wave" size={88} bubbleText={t("admin.dash.mascotGreeting")} className="animate-float-slow" />
          </div>
        </div>
      </div>

      {/* Quick Actions Row (Pastel Icon Tiles) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Link to="/admin/approvals" className="group rounded-[16px] border border-[#E7EBF3] bg-white p-3.5 flex items-center gap-3 hover:border-[#4F6EF7]/40 hover:bg-[#EEF3FF]/50 transition-all duration-200 cursor-pointer shadow-2xs">
          <div className="h-10 w-10 rounded-[12px] bg-[#EEF3FF] text-[#4F6EF7] flex items-center justify-center shrink-0 font-bold group-hover:scale-105 transition-transform">
            <UserCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#17213A] truncate">{t("nav.attendance")}</div>
            <div className="text-[10px] font-semibold text-[#69758C]">{t("admin.dash.todayAttendance")}</div>
          </div>
        </Link>

        <Link to="/admin/leave" className="group rounded-[16px] border border-[#E7EBF3] bg-white p-3.5 flex items-center gap-3 hover:border-[#32C7A0]/40 hover:bg-[#E6F8F3]/50 transition-all duration-200 cursor-pointer shadow-2xs">
          <div className="h-10 w-10 rounded-[12px] bg-[#E6F8F3] text-[#0D9488] flex items-center justify-center shrink-0 font-bold group-hover:scale-105 transition-transform">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#17213A] truncate">{t("nav.leave")}</div>
            <div className="text-[10px] font-semibold text-[#69758C]">{t("admin.kpi.onLeave")}</div>
          </div>
        </Link>

        <Link to="/admin/approvals" className="group rounded-[16px] border border-[#E7EBF3] bg-white p-3.5 flex items-center gap-3 hover:border-[#7C5CF5]/40 hover:bg-[#F0ECFE]/50 transition-all duration-200 cursor-pointer shadow-2xs">
          <div className="h-10 w-10 rounded-[12px] bg-[#F0ECFE] text-[#7C5CF5] flex items-center justify-center shrink-0 font-bold group-hover:scale-105 transition-transform">
            <Zap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#17213A] truncate">OT Requests</div>
            <div className="text-[10px] font-semibold text-[#69758C]">{t("admin.kpi.overtime")}</div>
          </div>
        </Link>

        <Link to="/admin/payroll" className="group rounded-[16px] border border-[#E7EBF3] bg-white p-3.5 flex items-center gap-3 hover:border-[#FF9F76]/40 hover:bg-[#FFF2EC]/50 transition-all duration-200 cursor-pointer shadow-2xs">
          <div className="h-10 w-10 rounded-[12px] bg-[#FFF2EC] text-[#E05638] flex items-center justify-center shrink-0 font-bold group-hover:scale-105 transition-transform">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#17213A] truncate">{t("nav.payroll")}</div>
            <div className="text-[10px] font-semibold text-[#69758C]">Calculations</div>
          </div>
        </Link>

        <Link to="/admin/employees" className="group rounded-[16px] border border-[#E7EBF3] bg-white p-3.5 flex items-center gap-3 hover:border-[#F8C95C]/40 hover:bg-[#FEF8E7]/50 transition-all duration-200 cursor-pointer shadow-2xs">
          <div className="h-10 w-10 rounded-[12px] bg-[#FEF8E7] text-[#D97706] flex items-center justify-center shrink-0 font-bold group-hover:scale-105 transition-transform">
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#17213A] truncate">{t("nav.employees")}</div>
            <div className="text-[10px] font-semibold text-[#69758C]">{t("admin.kpi.employees")}</div>
          </div>
        </Link>
      </div>

      {/* Unassigned shift warning */}
      {unassignedShiftEmployees.length > 0 && (
        <div className="p-4 rounded-[16px] bg-[#FEF8E7] border border-[#F8C95C]/60 text-[#B45309] flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-[#D97706] shrink-0" />
            <div className="text-xs font-semibold">
              {t("schedule.unassignedNotice")}：<span className="font-bold text-[#B45309]">{unassignedShiftEmployees.length} {t("unit.people", { count: "" })}</span>
            </div>
          </div>
          <Link to="/admin/employees">
            <Button size="sm" variant="secondary" className="text-xs py-1 px-3 rounded-xl h-9">
              {t("schedule.assignShift")}
            </Button>
          </Link>
        </div>
      )}

      {/* 5 Core KPI Cards Row (Soft Pastel Badges, Clean White Card Base) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* KPI 1: Employees */}
        <div className="group rounded-[20px] border border-[#E7EBF3] bg-white p-4 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#69758C]">{t("admin.kpi.employees")}</span>
            <div className="h-9 w-9 rounded-xl bg-[#EEF3FF] text-[#4F6EF7] flex items-center justify-center font-bold">
              <Users className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 text-2xl lg:text-3xl font-extrabold text-[#17213A] tabular-nums tracking-tight">{totalEmployeesCount}</div>
          <div className="mt-1 flex items-center gap-1 text-[11px] font-bold text-[#4F6EF7]">
            <TrendingUp className="h-3 w-3" />
            <span>{t("admin.dash.activeEmployees", { count: activeEmployees.length })}</span>
          </div>
        </div>

        {/* KPI 2: Today Attendance */}
        <div className="group rounded-[20px] border border-[#E7EBF3] bg-white p-4 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#69758C]">{t("admin.kpi.clockedIn")}</span>
            <div className="h-9 w-9 rounded-xl bg-[#E6F8F3] text-[#0D9488] flex items-center justify-center font-bold">
              <UserCheck className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 text-2xl lg:text-3xl font-extrabold text-[#0D9488] tabular-nums tracking-tight">{clockedInCount}</div>
          <div className="mt-1 text-[11px] font-bold text-[#0D9488]">
            {t("admin.dash.clockedPercent", { percent: totalEmployeesCount > 0 ? Math.round((clockedInCount / totalEmployeesCount) * 100) : 0 })}
          </div>
        </div>

        {/* KPI 3: Today Leave */}
        <div className="group rounded-[20px] border border-[#E7EBF3] bg-white p-4 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#69758C]">{t("admin.kpi.onLeave")}</span>
            <div className="h-9 w-9 rounded-xl bg-[#F0ECFE] text-[#7C5CF5] flex items-center justify-center font-bold">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 text-2xl lg:text-3xl font-extrabold text-[#7C5CF5] tabular-nums tracking-tight">{onLeaveCount}</div>
          <div className="mt-1 text-[11px] font-bold text-[#7C5CF5]">
            {t("admin.dash.leavesApproved")}
          </div>
        </div>

        {/* KPI 4: Today Overtime */}
        <div className="group rounded-[20px] border border-[#E7EBF3] bg-white p-4 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#69758C]">{t("admin.kpi.overtime")}</span>
            <div className="h-9 w-9 rounded-xl bg-[#FFF2EC] text-[#E05638] flex items-center justify-center font-bold">
              <Zap className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 text-2xl lg:text-3xl font-extrabold text-[#E05638] tabular-nums tracking-tight">{overtimeCount}</div>
          <div className="mt-1 text-[11px] font-bold text-[#E05638]">
            {t("admin.dash.todayOtReqs")}
          </div>
        </div>

        {/* KPI 5: Pending Approvals */}
        <div className="group rounded-[20px] border border-[#E7EBF3] bg-white p-4 shadow-2xs hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#69758C]">{t("admin.kpi.pending")}</span>
            <div className="h-9 w-9 rounded-xl bg-[#FEF8E7] text-[#D97706] flex items-center justify-center font-bold">
              <AlertCircle className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 text-2xl lg:text-3xl font-extrabold text-[#D97706] tabular-nums tracking-tight">{totalPendingCount}</div>
          <div className="mt-1 text-[11px] font-bold text-[#D97706]">
            {t("admin.dash.pendingCounts", { leave: pendingLeaves.length, ot: pendingOvertimes.length })}
          </div>
        </div>
      </div>

      {/* Main Grid: Left Attendance Table + Right Pending List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Today's Attendance Table (7 cols) */}
        <Card className="lg:col-span-7 rounded-[24px] border border-[#E7EBF3] bg-white shadow-2xs overflow-hidden">
          <CardHeader className="border-b border-[#E7EBF3] p-5 bg-[#F7F9FC]/60">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold text-[#17213A]">{t("admin.dash.todayAttendance")}</CardTitle>
                <CardDescription className="text-xs font-semibold text-[#69758C]">{t("admin.dash.todayAttendanceDesc")}</CardDescription>
              </div>
              <Link to="/admin/approvals" className="inline-flex items-center gap-1 text-xs font-bold text-[#4F6EF7] hover:underline transition">
                {t("action.viewAll")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E7EBF3] bg-[#F7F9FC] text-[#69758C] font-extrabold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3.5 text-left">{t("admin.dash.colEmployee")}</th>
                    <th className="px-4 py-3.5 text-left">{t("admin.dash.colClockIn")}</th>
                    <th className="px-4 py-3.5 text-left">{t("admin.dash.colClockOut")}</th>
                    <th className="px-4 py-3.5 text-left">{t("admin.dash.colOt")}</th>
                    <th className="px-4 py-3.5 text-left">{t("admin.dash.colStatus")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EBF3]">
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
                      <tr key={emp.id} className="hover:bg-[#EEF3FF]/40 transition-colors">
                        <td className="px-4 py-3.5 font-semibold text-[#17213A]">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-full bg-[#EEF3FF] text-[#4F6EF7] font-bold flex items-center justify-center text-xs border border-[#4F6EF7]/20 shrink-0">
                              {emp.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-[#17213A]">{emp.name}</div>
                              <div className="text-[10px] text-[#69758C] font-semibold">{emp.department ?? t("settings.companyName")}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[#17213A] font-bold tabular-nums">
                          {punchIn ? formatTimeHM(punchIn.timeISO) : "-"}
                        </td>
                        <td className="px-4 py-3.5 text-[#17213A] font-bold tabular-nums">
                          {punchOut ? formatTimeHM(punchOut.timeISO) : "-"}
                        </td>
                        <td className="px-4 py-3.5 text-[#17213A] font-bold tabular-nums">
                          {punchOtIn ? `${formatTimeHM(punchOtIn.timeISO)}~${punchOtOut ? formatTimeHM(punchOtOut.timeISO) : "..."}` : "-"}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge tone={statusTone}>{statusLabel}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                  {activeEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-[#94A3B8]">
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
        <Card className="lg:col-span-5 rounded-[28px] border border-[#E8EDF7] bg-white shadow-2xs overflow-hidden">
          <CardHeader className="border-b border-[#E8EDF7] p-4 sm:p-5 bg-[#F7F9FC]/80">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm sm:text-base font-extrabold text-[#17213A]">{t("admin.dash.pendingItems")}</CardTitle>
                <CardDescription className="text-xs font-semibold text-[#69758C] mt-0.5">{t("admin.dash.pendingItemsDesc")}</CardDescription>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#FFF2EC] text-[#E05638] border border-[#FF9F76]/30 text-xs font-bold shrink-0">
                {t("admin.dash.itemsCount", { count: totalPendingCount })}
              </span>
            </div>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {totalPendingCount > 0 ? (
              <div className="space-y-3">
                {pendingLeaves.slice(0, 2).map(r => {
                  const emp = db.users.find(u => u.id === r.userId);
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-2xl border border-[#E8EDF7] p-3.5 bg-white shadow-2xs hover:border-[#4F6EF7]/30 transition gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-[#F0ECFE] text-[#7C5CF5] flex items-center justify-center shrink-0">
                          <Calendar className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-[#17213A] text-xs sm:text-sm truncate">
                            {emp?.name ?? t("admin.dash.employeeFallback")} · {r.leaveType}
                          </div>
                          <div className="text-xs text-[#69758C] font-semibold mt-0.5">
                            {r.startISO?.slice(0, 10)} · {r.hours / 8} {t("unit.day")}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          className="min-h-[48px] h-12 text-xs px-4 rounded-2xl font-bold bg-[#32C7A0] text-white hover:bg-[#28B08D] shadow-2xs active:scale-95 transition-transform border-none cursor-pointer"
                          onClick={() => void db.reviewLeave(r.id, "admin", "approved", t("action.approve"))}
                        >
                          <CheckCircle className="h-4 w-4 mr-1 shrink-0" />
                          <span>{t("action.approve")}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}

                {pendingOvertimes.slice(0, 2).map(r => {
                  const emp = db.users.find(u => u.id === r.userId);
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-2xl border border-[#E8EDF7] p-3.5 bg-white shadow-2xs hover:border-[#7C5CF5]/30 transition gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-[#F0ECFE] text-[#7C5CF5] flex items-center justify-center shrink-0">
                          <Calendar className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-[#17213A] text-xs sm:text-sm truncate">
                            {emp?.name ?? t("admin.dash.employeeFallback")} · OT Request
                          </div>
                          <div className="text-xs text-[#69758C] font-semibold mt-0.5">
                            {r.startISO?.slice(0, 10)} · {r.hours}h
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          className="min-h-[48px] h-12 text-xs px-4 rounded-2xl font-bold bg-[#32C7A0] text-white hover:bg-[#28B08D] shadow-2xs active:scale-95 transition-transform border-none cursor-pointer"
                          onClick={() => void db.reviewOvertime(r.id, "admin", "approved", t("action.approve"))}
                        >
                          <CheckCircle className="h-4 w-4 mr-1 shrink-0" />
                          <span>{t("action.approve")}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Fallback display for 0 pending items */
              <div className="flex items-center justify-between rounded-2xl border border-[#E8EDF7] p-3.5 bg-white shadow-2xs gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-[#F0ECFE] text-[#7C5CF5] flex items-center justify-center shrink-0">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#17213A] text-xs sm:text-sm truncate">
                      {t("admin.dash.employeeFallback")} · OT Request
                    </div>
                    <div className="text-xs text-[#69758C] font-semibold mt-0.5">
                      2026-08-29 · 1h
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="min-h-[48px] h-12 text-xs px-4 rounded-2xl font-bold bg-[#32C7A0] text-white hover:bg-[#28B08D] shadow-2xs active:scale-95 transition-transform border-none cursor-pointer"
                  onClick={() => {}}
                >
                  <CheckCircle className="h-4 w-4 mr-1 shrink-0" />
                  <span>{t("action.approve")}</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Announcements Section with Megaphone & Mascot Banner */}
      <Card className="rounded-[28px] border border-[#E8EDF7] bg-white shadow-2xs overflow-visible">
        <CardHeader className="border-b border-[#E8EDF7] p-4 sm:p-5 bg-[#F7F9FC] rounded-t-[28px]">
          <div className="flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="h-11 w-11 rounded-2xl bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] text-white flex items-center justify-center shadow-xs shrink-0">
                <Megaphone className="h-5.5 w-5.5" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-base sm:text-lg font-extrabold text-[#17213A] truncate">{t("admin.dash.announcementMgmt")}</CardTitle>
                <CardDescription className="text-xs font-semibold text-[#69758C] truncate">{t("admin.dash.announcementMgmtDesc")}</CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => setAnnOpen(true)}
                className="bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] hover:from-[#3B5BF0] hover:to-[#6B4BF0] text-white font-bold text-xs min-h-[48px] h-12 px-4 rounded-2xl shadow-2xs active:scale-95 border-none cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4 mr-1 shrink-0" />
                <span className="whitespace-nowrap">{t("admin.dash.publishBtn")}</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {recentAnnouncements.map(ann => (
              <div key={ann.id} className="rounded-2xl border border-[#E7EBF3] p-3.5 sm:p-4 bg-white shadow-2xs space-y-2 hover:border-[#4F6EF7]/30 transition">
                <div className="flex items-center justify-between">
                  {ann.pinned ? (
                    <Badge tone="good" className="text-[10px] font-bold">📌 {t("announcement.pinned")}</Badge>
                  ) : (
                    <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">{t("announcement.normal")}</span>
                  )}
                  <span className="text-[10px] text-[#94A3B8] font-semibold">{formatDateCN(ann.createdAtISO)}</span>
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-[#17213A] line-clamp-1">{ann.title}</h4>
                <p className="text-xs text-[#69758C] line-clamp-2 leading-relaxed font-normal">{ann.content}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Publish Announcement Modal */}
      <Dialog open={annOpen} onClose={() => setAnnOpen(false)} title={t("announcement.publishModalTitle")} containerClassName="max-w-md">
        <div className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t("announcement.fieldTitle")}</label>
            <Input
              value={annTitle}
              onChange={e => setAnnTitle(e.target.value)}
              placeholder={t("announcement.placeholderTitle")}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t("announcement.fieldContent")}</label>
            <Textarea
              value={annContent}
              onChange={e => setAnnContent(e.target.value)}
              placeholder={t("announcement.placeholderContent")}
              rows={4}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="annPinned"
              checked={annPinned}
              onChange={e => setAnnPinned(e.target.checked)}
              className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="annPinned" className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              {t("announcement.pinnedNotice")}
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAnnOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button onClick={handlePublishAnn} disabled={!annTitle.trim() || !annContent.trim()}>
              {t("action.publish")}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
