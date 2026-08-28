import { useMemo } from "react";
import { Activity, AlertTriangle, BadgePercent, Wallet } from "lucide-react";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";
import { formatTHBFromCents, formatLocalizedDateTime, toMonthISO } from "@/utils/core";

function resolveKpiRate(
  rules: Array<{ minScore: number; rate: number }>,
  finalScore: number,
) {
  return [...rules].sort((a, b) => b.minScore - a.minScore).find(rule => finalScore >= rule.minScore)?.rate ?? 0.5;
}

export default function EmployeePerformance() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);
  const month = toMonthISO(new Date());

  const events = useMemo(
    () => db.performanceEvents.filter(item => item.userId === userId && item.month === month && !item.isReverted),
    [db.performanceEvents, month, userId],
  );
  const warnings = useMemo(
    () => db.performanceWarnings.filter(item => item.userId === userId && item.month === month && !item.resolved),
    [db.performanceWarnings, month, userId],
  );
  const summary = db.performanceMonthlySummaries.find(item => item.userId === userId && item.month === month);

  const derived = useMemo(() => {
    const scoreBase = Number(db.performanceSettings?.scoreBase ?? 100);
    const kpiRateRules = Array.isArray(db.performanceSettings?.kpiRateRules) && db.performanceSettings.kpiRateRules.length
      ? db.performanceSettings.kpiRateRules
      : [{ minScore: 95, rate: 1 }, { minScore: 90, rate: 0.9 }, { minScore: 80, rate: 0.8 }, { minScore: 70, rate: 0.6 }, { minScore: 0, rate: 0.5 }];
    const kpiBaseDefaultCents = Number(db.performanceSettings?.kpiBaseDefaultCents ?? 100000);

    const taskScore = events.filter(item => item.category === "task").reduce((sum, item) => sum + item.scoreDelta, 0);
    const attendanceScore = events.filter(item => item.category === "attendance").reduce((sum, item) => sum + item.scoreDelta, 0);
    const rewardScore = events.filter(item => item.category === "reward").reduce((sum, item) => sum + item.scoreDelta, 0);
    const warningPenaltyScore = events.filter(item => item.category === "warning").reduce((sum, item) => sum + item.scoreDelta, 0);
    const manualAdjustmentScore = events.filter(item => item.category === "manual_adjustment").reduce((sum, item) => sum + item.scoreDelta, 0);
    const finalScore = scoreBase + taskScore + attendanceScore + rewardScore + warningPenaltyScore + manualAdjustmentScore;
    const kpiRate = resolveKpiRate(kpiRateRules, finalScore);
    const kpiPayoutCents = Math.round(kpiBaseDefaultCents * kpiRate);
    return {
      finalScore,
      warningCount: warnings.length,
      kpiRate,
      kpiPayoutCents,
    };
  }, [db.performanceSettings, events, warnings.length]);

  const current = summary ?? {
    finalScore: derived.finalScore,
    warningCount: derived.warningCount,
    kpiRate: derived.kpiRate,
    kpiPayoutCents: derived.kpiPayoutCents,
    kpiBaseCents: Number(db.performanceSettings?.kpiBaseDefaultCents ?? 100000),
  };

  const statCards = [
    { key: "score", icon: Activity, label: t("employee.performance.currentScore"), value: current.finalScore },
    { key: "warnings", icon: AlertTriangle, label: t("employee.performance.warningCount"), value: current.warningCount },
    { key: "rate", icon: BadgePercent, label: t("employee.performance.kpiRate"), value: `${Math.round(current.kpiRate * 100)}%` },
    { key: "payout", icon: Wallet, label: t("employee.performance.kpiPayout"), value: formatTHBFromCents(current.kpiPayoutCents) },
  ];

  return (
    <div className="space-y-6 pb-24 lg:pb-0 max-w-7xl mx-auto">
      <div>
        <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t("employee.performance.title")}</div>
        <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("employee.performance.subtitle")}</div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map(item => {
          const Icon = item.icon;
          return (
            <Card key={item.key} className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800/80">
                <CardTitle className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  {item.label}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3">
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{item.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("employee.performance.kpiForecast")}</CardTitle>
          <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
            {t("employee.performance.kpiForecastDesc", {
              base: formatTHBFromCents(current.kpiBaseCents),
              payout: formatTHBFromCents(current.kpiPayoutCents),
            })}
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("employee.performance.eventList")}</CardTitle>
            <CardDescription className="text-xs text-slate-600 dark:text-slate-400">{t("employee.performance.eventListDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 pt-4">
            {events.length ? (
              events
                .slice()
                .sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1))
                .map(item => (
                  <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</div>
                      <Badge tone={item.scoreDelta >= 0 ? "good" : "warn"}>
                        {item.scoreDelta >= 0 ? `+${item.scoreDelta}` : item.scoreDelta}
                      </Badge>
                    </div>
                    <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.detail}</div>
                    <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{formatLocalizedDateTime(item.createdAtISO, lang)}</div>
                  </div>
                ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {t("employee.performance.noEvents")}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("employee.performance.warningList")}</CardTitle>
            <CardDescription className="text-xs text-slate-600 dark:text-slate-400">{t("employee.performance.warningListDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 pt-4">
            {warnings.length ? (
              warnings.map(item => (
                <div key={item.id} className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">{t(`employee.performance.warning.${item.warningType}`)}</div>
                    <Badge tone="warn">{t("employee.performance.warningBadge", { count: item.triggerCount })}</Badge>
                  </div>
                  <div className="mt-2 text-xs text-amber-800 dark:text-amber-300">
                    {t("employee.performance.warningThreshold", { threshold: item.threshold })}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {t("employee.performance.noWarnings")}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
