import { useState } from "react";
import { TrendingUp, TrendingDown, History } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import type { PublicUser } from "@/types/domain";
import { useDbStore } from "@/stores/dbStore";
import { formatTHBFromCents, toDateISO } from "@/utils/core";
import { useT } from "@/i18n/useT";

interface Props {
  open: boolean;
  user: PublicUser | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function EmployeeSalaryModal({ open, user, onClose, onSuccess }: Props) {
  const { upsertEmployee, loadSharedSnapshot } = useDbStore();
  const t = useT();

  const currentSalary = user ? user.baseSalaryCents / 100 : 0;
  const currentOtRate = user && typeof user.overtimeHourlyRateCents === "number" && user.overtimeHourlyRateCents > 0
    ? user.overtimeHourlyRateCents / 100
    : "";

  const [newSalary, setNewSalary] = useState<string>(String(currentSalary || 15000));
  const [otMethod, setOtMethod] = useState<"default" | "override">(user?.otMethod || "default");
  const [newOtRate, setNewOtRate] = useState<string>(String(currentOtRate || ""));
  const [effectiveDate, setEffectiveDate] = useState<string>(toDateISO(new Date()));
  const [reasonPreset, setReasonPreset] = useState<string>("annual");
  const [customReason, setCustomReason] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>("");

  if (!user) return null;

  const parsedNewSalary = Number(newSalary) || 0;
  const salaryDiff = parsedNewSalary - currentSalary;
  const percentDiff = currentSalary > 0 ? ((salaryDiff / currentSalary) * 100).toFixed(1) : "0.0";

  const handlePresetSelect = (preset: string) => {
    setReasonPreset(preset);
    if (preset !== "other") {
      setCustomReason("");
    }
  };

  const setNextMonthFirstDay = () => {
    const d = new Date();
    const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    setEffectiveDate(toDateISO(nextMonth));
  };

  const setToday = () => {
    setEffectiveDate(toDateISO(new Date()));
  };

  const handleSubmit = async () => {
    if (parsedNewSalary <= 0) {
      setError(t("validation.invalidNumber"));
      return;
    }
    const finalReason = reasonPreset === "other" ? (customReason.trim() || t("employee.salaryAdjustment")) : reasonPreset;
    
    setError("");
    setSubmitting(true);

    try {
      const baseSalaryCents = Math.round(parsedNewSalary * 100);
      const overtimeHourlyRateCents = otMethod === "override" && Number(newOtRate) > 0
        ? Math.round(Number(newOtRate) * 100)
        : undefined;

      await upsertEmployee({
        id: user.id,
        username: user.username,
        name: user.name,
        baseSalaryCents,
        overtimeHourlyRateCents,
        otMethod,
        salaryEffectiveDate: effectiveDate,
        salaryChangeReason: finalReason,
      });

      await loadSharedSnapshot();
      onSuccess?.();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("errors.systemError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={t("admin.employees.editSalary")}
      description={`${user.name} (@${user.username})`}
      onClose={onClose}
      containerClassName="max-w-[520px]"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("action.cancel")}
          </Button>
          <Button onClick={handleSubmit} disabled={submitting || parsedNewSalary <= 0}>
            {submitting ? t("action.saving") : t("action.confirm")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 py-1">
        {error && (
          <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            {error}
          </div>
        )}

        {/* Current Salary vs New Salary Card */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t("employee.baseSalary")}</span>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatTHBFromCents(user.baseSalaryCents)}
            </div>
            <div className="text-[11px] text-slate-400">
              {user.otMethod === "override" && user.overtimeHourlyRateCents ? `${user.overtimeHourlyRateCents / 100} ฿/h` : "50 ฿/h"}
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/20 p-3">
            <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">{t("employee.baseSalary")}</span>
            <div className="mt-1 text-lg font-bold text-blue-700 dark:text-blue-300 tabular-nums">
              ฿ {parsedNewSalary.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="flex items-center gap-1 text-[11px] font-medium mt-0.5">
              {salaryDiff > 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                  <TrendingUp className="h-3 w-3" /> +฿{salaryDiff.toLocaleString()} (+{percentDiff}%)
                </span>
              ) : salaryDiff < 0 ? (
                <span className="text-rose-600 dark:text-rose-400 flex items-center gap-0.5">
                  <TrendingDown className="h-3 w-3" /> -฿{Math.abs(salaryDiff).toLocaleString()} ({percentDiff}%)
                </span>
              ) : (
                <span className="text-slate-500">0.0%</span>
              )}
            </div>
          </div>
        </div>

        {/* Input Fields */}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              {t("employee.baseSalary")} (THB) <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-semibold">฿</span>
              <Input
                type="number"
                min="0"
                step="100"
                value={newSalary}
                onChange={e => setNewSalary(e.target.value)}
                placeholder="25000"
                className="pl-7 font-mono font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {t("payroll.otMethod")}
              </label>
              <Select
                value={otMethod}
                onChange={e => setOtMethod(e.target.value as "default" | "override")}
              >
                <option value="default">{t("payroll.companyStandard")}</option>
                <option value="override">{t("payroll.customRate")}</option>
              </Select>
            </div>

            {otMethod === "override" ? (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("payroll.hourlyRate")} (THB/h)
                </label>
                <Input
                  type="number"
                  min="0"
                  value={newOtRate}
                  onChange={e => setNewOtRate(e.target.value)}
                  placeholder="120"
                  className="font-mono"
                />
              </div>
            ) : (
              <div className="flex items-center text-xs text-slate-500 pt-6">
                50 ฿/h
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t("employee.effectiveDate")} <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={setToday}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {t("common.today")}
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={setNextMonthFirstDay}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {t("common.nextMonth")}
                </button>
              </div>
            </div>
            <Input
              type="date"
              value={effectiveDate}
              onChange={e => setEffectiveDate(e.target.value)}
              className="font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
              {t("employee.changeReason")}
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {[
                { id: "annual", label: t("employee.annualAdjustment") },
                { id: "promotion", label: t("employee.promotion") },
                { id: "probation_pass", label: t("employee.probationPassed") },
                { id: "performance", label: t("employee.performance") },
                { id: "other", label: t("reason.other") },
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePresetSelect(p.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                    reasonPreset === p.id
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {reasonPreset === "other" && (
              <Input
                value={customReason}
                onChange={e => setCustomReason(e.target.value)}
                placeholder="..."
                className="text-xs"
              />
            )}
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
            <History className="h-3.5 w-3.5 text-blue-600" />
            {t("employee.salaryHistory")}
          </div>
          <p>{t("employee.salaryHistoryDesc") || "Salary changes are automatically recorded in history."}</p>
        </div>
      </div>
    </Dialog>
  );
}
