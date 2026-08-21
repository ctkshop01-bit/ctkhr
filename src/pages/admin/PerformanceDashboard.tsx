import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Gauge, TriangleAlert, Wallet, X } from "lucide-react";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useDbStore } from "@/stores/dbStore";
import { useT } from "@/i18n/useT";
import { formatTHBFromCents, toMonthISO } from "@/utils/core";
import type { AppDb } from "@/types/domain";

export function buildPerformanceDashboardRows(db: AppDb, month: string) {
  const activeEmployeeIds = new Set(db.users.filter(user => user.role === "employee" && user.status === "active").map(user => user.id));
  return db.performanceMonthlySummaries
    .filter(summary => summary.month === month && activeEmployeeIds.has(summary.userId))
    .map(summary => {
      const user = db.users.find(item => item.id === summary.userId)!;
      const events = db.performanceEvents.filter(item => item.userId === user.id && item.month === month && !item.isReverted);
      const warnings = db.performanceWarnings.filter(item => item.userId === user.id && item.month === month && !item.resolved);
      const fullAttendanceBonus = events.filter(item => item.eventType === "full_attendance_bonus").reduce((sum, item) => sum + item.scoreDelta, 0);
      const taskCompletionBonus = events.filter(item => item.eventType === "task_all_completed").reduce((sum, item) => sum + item.scoreDelta, 0);
      const unfinishedTaskPenalty = events.filter(item => item.category === "task" && item.scoreDelta < 0).reduce((sum, item) => sum + item.scoreDelta, 0);
      const warningPenalty = summary.warningPenaltyScore;
      const explained = summary.baseScore + fullAttendanceBonus + taskCompletionBonus + unfinishedTaskPenalty + warningPenalty;
      const otherAdjustment = summary.finalScore - explained;
      const attentionReasons = [
        ...warnings.map(item => item.warningType),
        ...(summary.finalScore < 80 ? ["low_score"] : []),
      ];
      return { user, summary, fullAttendanceBonus, taskCompletionBonus, unfinishedTaskPenalty, warningPenalty, otherAdjustment, attentionReasons };
    });
}

export default function PerformanceDashboard() {
  const db = useDbStore();
  const t = useT();
  const month = toMonthISO(new Date());
  const rows = useMemo(() => buildPerformanceDashboardRows(db, month), [db, month]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const selected = rows.find(item => item.user.id === selectedUserId) ?? null;
  const hasData = rows.length > 0;
  const attentionCount = rows.filter(item => item.attentionReasons.length > 0).length;
  const averageScore = hasData ? Math.round(rows.reduce((sum, item) => sum + item.summary.finalScore, 0) / rows.length) : null;
  const estimatedPayout = rows.reduce((sum, item) => sum + item.summary.kpiPayoutCents, 0);

  const attentionReason = (reasons: string[]) => reasons.map(reason => t(`admin.performance.reason.${reason}`)).join("、");
  const statClass = "rounded-xl border border-slate-200 bg-white shadow-sm";

  return <div className="grid gap-5 pb-24 lg:pb-0">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("admin.performance.title")}</h1><p className="mt-1 text-sm text-slate-500">{t("admin.performance.subtitle")}</p></div><Link to="/admin/performance-settings"><Button variant="secondary">{t("nav.performanceSettings")}<ArrowRight className="h-4 w-4"/></Button></Link></div>

    {!db.performanceSettings.enabled && <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="font-semibold text-amber-900">{t("admin.performance.engineDisabled")}</div><div className="mt-1 text-sm text-amber-700">{t("admin.performance.engineDisabledDesc")}</div></div><Link to="/admin/performance-settings"><Button variant="secondary">{t("admin.performance.openSettings")}</Button></Link></div>}

    <div className="grid gap-4 lg:grid-cols-3">
      {[{ icon: Gauge, label: t("admin.performance.avgScore"), value: averageScore === null ? "—" : averageScore }, { icon: TriangleAlert, label: t("admin.performance.highRiskCount"), value: hasData ? attentionCount : "—" }, { icon: Wallet, label: t("admin.performance.projectedPayout"), value: hasData ? formatTHBFromCents(estimatedPayout) : "—" }].map(item => <Card key={item.label} className={statClass}><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><item.icon className="h-4 w-4 text-blue-600"/>{item.label}</CardTitle></CardHeader><CardContent className="pt-0"><div className="text-3xl font-semibold text-slate-900">{item.value}</div></CardContent></Card>)}
    </div>

    <p className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">{t("admin.performance.estimateDisclaimer")}</p>

    <Card className="bg-white"><CardHeader className="pb-3"><div><CardTitle>{t("admin.performance.tableTitle")}</CardTitle><CardDescription>{t("admin.performance.tableDesc")}</CardDescription></div></CardHeader><CardContent className="pt-0">
      {!hasData ? <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center"><div className="font-semibold text-slate-800">{t("admin.performance.emptyTitle")}</div><div className="mx-auto mt-2 max-w-lg text-sm text-slate-500">{t("admin.performance.emptyDesc")}</div></div> : <div className="overflow-x-auto"><Table><thead><tr><Th>{t("admin.performance.colEmployee")}</Th><Th>{t("admin.performance.colScore")}</Th><Th>{t("admin.performance.colWarnings")}</Th><Th>{t("admin.performance.colRate")}</Th><Th>{t("admin.performance.colPayout")}</Th><Th>{t("admin.performance.colFocus")}</Th></tr></thead><tbody>{rows.map(item => <Tr key={item.user.id} className="cursor-pointer hover:bg-blue-50" onClick={() => setSelectedUserId(item.user.id)}><Td><div className="font-medium text-slate-900">{item.user.name}</div><div className="text-xs text-slate-500">{item.user.username}</div></Td><Td>{item.summary.finalScore}</Td><Td>{item.summary.warningCount}</Td><Td>{Math.round(item.summary.kpiRate * 100)}%</Td><Td>{formatTHBFromCents(item.summary.kpiPayoutCents)}</Td><Td><Badge tone={item.attentionReasons.length ? "warn" : "good"}>{item.attentionReasons.length ? attentionReason(item.attentionReasons) : t("admin.performance.focusNo")}</Badge></Td></Tr>)}</tbody></Table></div>}
    </CardContent></Card>

    {selected && <Card className="border-blue-200 bg-white"><CardHeader><div><CardTitle>{selected.user.name} · {t("admin.performance.detailTitle")}</CardTitle><CardDescription>{t("admin.performance.detailDesc")}</CardDescription></div><button type="button" aria-label={t("action.close")} onClick={() => setSelectedUserId(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4"/></button></CardHeader><CardContent className="grid gap-2 pt-0 sm:grid-cols-2 lg:grid-cols-4">
      {[["baseScore", selected.summary.baseScore], ["fullAttendanceBonus", selected.fullAttendanceBonus], ["taskCompletionBonus", selected.taskCompletionBonus], ["unfinishedTaskPenalty", selected.unfinishedTaskPenalty], ["warningPenalty", selected.warningPenalty], ["otherAdjustment", selected.otherAdjustment], ["finalScore", selected.summary.finalScore], ["kpiRate", `${Math.round(selected.summary.kpiRate * 100)}%`], ["estimatedKpi", formatTHBFromCents(selected.summary.kpiPayoutCents)]].map(([key, value]) => <div key={key} className="rounded-lg border border-slate-200 p-3"><div className="text-xs text-slate-500">{t(`admin.performance.detail.${key}`)}</div><div className="mt-1 font-semibold text-slate-900">{value}</div></div>)}
    </CardContent></Card>}
  </div>;
}
