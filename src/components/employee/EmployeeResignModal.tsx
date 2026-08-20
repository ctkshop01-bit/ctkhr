import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import type { PublicUser } from "@/types/domain";
import { useDbStore } from "@/stores/dbStore";
import { toDateISO } from "@/utils/core";
import { useT } from "@/i18n/useT";

interface Props {
  open: boolean;
  user: PublicUser | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function EmployeeResignModal({ open, user, onClose, onSuccess }: Props) {
  const { terminateEmployee, loadSharedSnapshot } = useDbStore();
  const t = useT();

  const [resignType, setResignType] = useState<string>("voluntary");
  const [lastWorkDate, setLastWorkDate] = useState<string>(toDateISO(new Date()));
  const [terminationDate, setTerminationDate] = useState<string>(toDateISO(new Date()));
  const [reason, setReason] = useState<string>("");
  const [confirmed, setConfirmed] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  if (!user) return null;

  const handleSubmit = async () => {
    if (!lastWorkDate || !terminationDate) {
      setError(t("validation.required"));
      return;
    }
    if (!confirmed) {
      setError(t("validation.confirmRequired"));
      return;
    }

    setError("");
    setSubmitting(true);

    const terminationReason = `${resignType}${reason.trim() ? ` - ${reason.trim()}` : ""}`;

    try {
      await terminateEmployee({
        userId: user.id,
        lastWorkDate,
        terminationDate,
        terminationReason,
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
      title={t("admin.employees.resignAction")}
      description={`${user.name} (@${user.username})`}
      onClose={onClose}
      containerClassName="max-w-[520px]"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("action.cancel")}
          </Button>
          <Button
            variant="danger"
            onClick={handleSubmit}
            disabled={submitting || !confirmed || !lastWorkDate || !terminationDate}
          >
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

        {/* Employee Summary Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{user.name}</span>
            <span className="font-mono text-xs text-slate-500">{user.employeeNo || user.username}</span>
          </div>
          <div className="flex justify-between">
            <span>{t("admin.employees.colDeptTitle")}：</span>
            <span className="text-slate-800 dark:text-slate-200">{user.department || "—"} / {user.title || "—"}</span>
          </div>
          <div className="flex justify-between">
            <span>{t("employee.startDate")}：</span>
            <span className="font-mono text-slate-800 dark:text-slate-200">{user.employmentStartDate || "—"}</span>
          </div>
        </div>

        {/* Offboarding Form */}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              {t("employee.resignReason")} <span className="text-rose-500">*</span>
            </label>
            <Select
              value={resignType}
              onChange={e => setResignType(e.target.value)}
            >
              <option value="voluntary">{t("employee.voluntaryResign")}</option>
              <option value="mutual">{t("employee.mutualAgreement")}</option>
              <option value="termination">{t("employee.involuntaryTermination")}</option>
              <option value="probation_failed">{t("employee.probationFailed")}</option>
              <option value="contract_expired">{t("employee.contractExpired")}</option>
              <option value="other">{t("reason.other")}</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {t("employee.lastWorkDate")} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                value={lastWorkDate}
                onChange={e => setLastWorkDate(e.target.value)}
                className="font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {t("employee.resignDate")} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                value={terminationDate}
                onChange={e => setTerminationDate(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              {t("employee.notes")}
            </label>
            <Textarea
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="..."
              className="h-20 text-xs"
            />
          </div>
        </div>

        {/* Compliance and Data Protection Notice */}
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-[11px] text-amber-800 dark:text-amber-300 space-y-1.5">
          <div className="font-semibold flex items-center gap-1.5 text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600 flex-shrink-0" />
            {t("settings.security")}
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            {t("status.resigned")}
          </p>
        </div>

        <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={e => setConfirmed(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
            {t("action.confirm")}
          </span>
        </label>
      </div>
    </Dialog>
  );
}
