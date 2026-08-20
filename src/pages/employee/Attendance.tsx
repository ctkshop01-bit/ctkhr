import { useCallback, useMemo } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { formatTimeHM, formatLocalizedDate, toDateISO } from "@/utils/core";
import { useT } from "@/i18n/useT";
import type { DeductionRule } from "@/types/domain";

export default function EmployeeAttendance() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);

  const meta = (status: string) => {
    if (status === "normal") return { tone: "good" as const, label: t("attendance.normal") };
    if (status === "late") return { tone: "warn" as const, label: t("attendance.late") };
    if (status === "early_leave") return { tone: "warn" as const, label: t("attendance.early_leave") };
    if (status === "missing") return { tone: "bad" as const, label: t("attendance.missing") };
    if (status === "leave") return { tone: "neutral" as const, label: t("attendance.leave") };
    if (status === "overtime") return { tone: "good" as const, label: t("attendance.overtime") };
    return { tone: "neutral" as const, label: status };
  };

  const getRuleLabel = useCallback((r: DeductionRule) => {
    if (r.type === "late" || r.name === "หักเงินมาสาย" || r.name.includes("迟到") || r.name.includes("มาสาย")) {
      return t("employee.attendance.ruleLate");
    }
    if (r.name.includes("早退") || r.name.includes("ออกก่อน")) {
      return t("employee.attendance.ruleEarlyLeave");
    }
    if (r.type === "missing" || r.name === "หักเงินขาดตอกบัตร" || r.name.includes("缺卡") || r.name.includes("ขาดตอกบัตร")) {
      return t("employee.attendance.ruleMissing");
    }
    if (r.name && r.name.startsWith("rule.")) {
      return t(r.name);
    }
    return r.name;
  }, [t]);

  const list = useMemo(() => {
    const items = db.attendanceDaily.filter(a => a.userId === userId).slice();
    items.sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1));
    return items.slice(0, 45);
  }, [db.attendanceDaily, userId]);

  const displayRules = useMemo(() => {
    if (db.deductionRules && db.deductionRules.length > 0) {
      return db.deductionRules.map(r => ({
        id: r.id,
        label: getRuleLabel(r),
        enabled: r.enabled !== false,
      }));
    }
    return [
      { id: "late", label: t("employee.attendance.ruleLate"), enabled: true },
      { id: "early_leave", label: t("employee.attendance.ruleEarlyLeave"), enabled: true },
    ];
  }, [db.deductionRules, getRuleLabel, t]);

  const todayISO = toDateISO(new Date());

  return (
    <div className="space-y-6 pb-24 lg:pb-0">
      {/* Page Header */}
      <div>
        <h1 className="text-page-title text-slate-900 dark:text-slate-100">{t("employee.attendance.title")}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("employee.attendance.subtitle")}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Attendance Records Card */}
        <Card className="lg:col-span-2 border-slate-200 dark:border-zinc-800">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800/60">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <CalendarDays className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t("employee.attendance.list")}
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
              {t("employee.attendance.listDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid gap-3">
              {list.length ? (
                list.map(a => {
                  const m = meta(a.status);
                  return (
                    <div
                      key={a.id}
                      className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <Badge tone={m.tone}>{m.label}</Badge>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {formatLocalizedDate(a.dateISO, lang)}
                          </div>
                          {a.dateISO === todayISO ? (
                            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              {t("common.today")}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                          {t("employee.dashboard.clockDesc", {
                            in: formatTimeHM(a.clockInISO),
                            out: formatTimeHM(a.clockOutISO),
                          })}
                        </div>
                      </div>
                      {a.abnormalReason ? (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {t("common.note", {
                            note: a.abnormalReason.startsWith("reason.")
                              ? t(a.abnormalReason)
                              : a.abnormalReason,
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/30 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t("employee.attendance.noData")}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Payroll Impact Card */}
        <Card className="border-slate-200 dark:border-zinc-800 self-start">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800/60">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Clock3 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              {t("employee.attendance.payrollImpactTitle")}
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mt-1.5">
              {t("employee.attendance.payrollImpactDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/50 p-4">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                {t("employee.attendance.rules")}
              </div>
              <div className="space-y-2.5">
                {displayRules.map(r => (
                  <div key={r.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{r.label}</span>
                    <Badge tone={r.enabled ? "good" : "neutral"} className="shrink-0">
                      {r.enabled ? t("common.enabled") : t("common.disabled")}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
