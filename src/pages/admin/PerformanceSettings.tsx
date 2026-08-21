import { useEffect, useMemo, useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";
import { useT } from "@/i18n/useT";

type Draft = { enabled: boolean; scoreBase: string; kpiBaseDefault: string; fullAttendanceBonus: string; allCompletedBonus: string; unfinishedTier1Penalty: string; unfinishedTier2Penalty: string; unfinishedTier3Penalty: string; taskUnfinishedThreshold: string; secondWarningPenalty: string; thirdWarningPenalty: string };
const penaltyKeys = ["unfinishedTier1Penalty", "unfinishedTier2Penalty", "unfinishedTier3Penalty", "secondWarningPenalty", "thirdWarningPenalty"] as const;

function createDraft(db: ReturnType<typeof useDbStore.getState>): Draft {
  return {
    enabled: db.performanceSettings.enabled,
    scoreBase: String(db.performanceSettings.scoreBase),
    kpiBaseDefault: (db.performanceSettings.kpiBaseDefaultCents / 100).toFixed(2),
    fullAttendanceBonus: String(db.performanceSettings.fullAttendanceBonus),
    allCompletedBonus: String(db.performanceSettings.taskRules.allCompletedBonus),
    unfinishedTier1Penalty: String(Math.abs(db.performanceSettings.taskRules.unfinishedTier1Penalty)),
    unfinishedTier2Penalty: String(Math.abs(db.performanceSettings.taskRules.unfinishedTier2Penalty)),
    unfinishedTier3Penalty: String(Math.abs(db.performanceSettings.taskRules.unfinishedTier3Penalty)),
    taskUnfinishedThreshold: String(db.performanceSettings.warningRules.taskUnfinishedThreshold),
    secondWarningPenalty: String(Math.abs(db.performanceSettings.warningRules.secondWarningPenalty)),
    thirdWarningPenalty: String(Math.abs(db.performanceSettings.warningRules.thirdWarningPenalty)),
  };
}

function NumberField({ label, unit, value, onChange, decimal = false }: { label: string; unit: string; value: string; onChange: (value: string) => void; decimal?: boolean }) {
  return <label className="grid gap-1.5"><span className="text-sm font-medium text-slate-700">{label}</span><div className="relative max-w-xs"><Input type="number" min="0" step={decimal ? "0.01" : "1"} inputMode="decimal" value={value} onChange={event => onChange(event.target.value)} className="bg-white pr-14"/><span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-slate-400">{unit}</span></div></label>;
}

export default function PerformanceSettings() {
  const db = useDbStore();
  const t = useT();
  const [draft, setDraft] = useState(() => createDraft(useDbStore.getState()));
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "invalid">("idle");
  useEffect(() => setDraft(createDraft(db)), [db.performanceSettings]);
  const update = (key: keyof Draft, value: string | boolean) => { setDraft(current => ({ ...current, [key]: value })); setSaveState("idle"); };
  const values = useMemo(() => Object.fromEntries(Object.entries(draft).filter(([key]) => key !== "enabled").map(([key, value]) => [key, Number(value)])) as Record<Exclude<keyof Draft, "enabled">, number>, [draft]);
  const valid = Object.values(values).every(value => Number.isFinite(value) && value >= 0)
    && Object.entries(values).every(([key, value]) => key === "kpiBaseDefault" || Number.isInteger(value));
  const sectionClass = `grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${draft.enabled ? "" : "opacity-75"}`;
  const points = t("admin.performanceSettings.unitPoints");

  const save = async () => {
    if (!valid) { setSaveState("invalid"); return; }
    setSaveState("saving");
    try {
      await db.updatePerformanceSettings({
        enabled: draft.enabled, scoreBase: values.scoreBase, kpiBaseDefaultCents: Math.round(values.kpiBaseDefault * 100), fullAttendanceBonus: values.fullAttendanceBonus,
        taskRules: { ...db.performanceSettings.taskRules, allCompletedBonus: values.allCompletedBonus, unfinishedTier1Penalty: -values.unfinishedTier1Penalty, unfinishedTier2Penalty: -values.unfinishedTier2Penalty, unfinishedTier3Penalty: -values.unfinishedTier3Penalty },
        warningRules: { ...db.performanceSettings.warningRules, taskUnfinishedThreshold: values.taskUnfinishedThreshold, secondWarningPenalty: -values.secondWarningPenalty, thirdWarningPenalty: -values.thirdWarningPenalty },
      });
      setSaveState("saved");
    } catch { setSaveState("error"); }
  };

  const field = (key: Exclude<keyof Draft, "enabled">, unit = points, decimal = false) => <NumberField label={t(`admin.performanceSettings.${key}`)} unit={unit} value={draft[key]} decimal={decimal} onChange={value => update(key, value)}/>;

  return <div className="grid gap-5 pb-24 lg:pb-0"><Card className="overflow-hidden bg-slate-50">
    <CardHeader className="border-b border-slate-200 bg-white"><div><CardTitle className="text-lg">{t("admin.performanceSettings.title")}</CardTitle><CardDescription>{t("admin.performanceSettings.subtitle")}</CardDescription></div></CardHeader>
    <CardContent className="grid gap-4 bg-slate-50 pt-5">
      <section className="flex flex-col gap-4 rounded-xl border border-blue-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5"><div><h2 className="font-semibold text-slate-900">{t("admin.performanceSettings.engineGroup")}</h2><p className="mt-1 text-sm text-slate-500">{t("admin.performanceSettings.enabledDesc")}</p><span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${draft.enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{draft.enabled ? t("admin.performanceSettings.statusEnabled") : t("admin.performanceSettings.statusDisabled")}</span></div><label className="inline-flex cursor-pointer items-center gap-3 self-start rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 sm:self-auto"><input type="checkbox" checked={draft.enabled} onChange={event => update("enabled", event.target.checked)} className="h-5 w-5 accent-blue-600"/><span className="text-sm font-semibold text-slate-800">{t("admin.performanceSettings.enabled")}</span></label></section>
      <div className="grid gap-4 xl:grid-cols-2"><section className={sectionClass}><h2 className="font-semibold text-slate-900">{t("admin.performanceSettings.scoreGroup")}</h2>{field("scoreBase")}{field("fullAttendanceBonus")}{field("kpiBaseDefault", "THB", true)}</section><section className={sectionClass}><h2 className="font-semibold text-slate-900">{t("admin.performanceSettings.taskGroup")}</h2>{field("allCompletedBonus")}{penaltyKeys.slice(0, 3).map(key => <div key={key}>{field(key)}</div>)}<p className="text-xs text-slate-500">{t("admin.performanceSettings.penaltyPositiveHint")}</p></section></div>
      <section className={sectionClass}><h2 className="font-semibold text-slate-900">{t("admin.performanceSettings.warningGroup")}</h2><div className="grid gap-4 md:grid-cols-3">{field("taskUnfinishedThreshold", t("admin.performanceSettings.unitItems"))}{field("secondWarningPenalty")}{field("thirdWarningPenalty")}</div></section>
      <div className="sticky bottom-3 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between"><p className={`text-sm ${saveState === "error" || saveState === "invalid" ? "text-rose-600" : saveState === "saved" ? "text-emerald-700" : "text-slate-500"}`}>{saveState === "saved" ? t("admin.performanceSettings.saved") : saveState === "error" ? t("admin.performanceSettings.saveError") : saveState === "invalid" ? t("admin.performanceSettings.validationError") : t("admin.performanceSettings.saveHint")}</p><Button disabled={saveState === "saving"} onClick={save} className="min-w-32 bg-blue-600 hover:bg-blue-700">{saveState === "saving" ? t("admin.performanceSettings.saving") : t("action.save")}</Button></div>
    </CardContent>
  </Card></div>;
}
