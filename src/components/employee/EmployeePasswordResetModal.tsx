import { useState } from "react";
import { Copy, Check, KeyRound, RefreshCw, Eye, EyeOff } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import type { PublicUser } from "@/types/domain";
import { useDbStore } from "@/stores/dbStore";
import { useT } from "@/i18n/useT";

interface Props {
  open: boolean;
  user: PublicUser | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function EmployeePasswordResetModal({ open, user, onClose, onSuccess }: Props) {
  const { resetEmployeePassword, loadSharedSnapshot } = useDbStore();
  const t = useT();
  const [password, setPassword] = useState("123456");
  const [showPassword, setShowPassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!user) return null;

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let res = "";
    for (let i = 0; i < 8; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(res);
    setCopied(false);
  };

  const handleCopy = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSubmit = async () => {
    if (!password.trim() || password.length < 6) {
      setError(t("validation.passwordMinLength"));
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await resetEmployeePassword(user.id, password.trim());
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
      title={t("admin.employees.resetPwd")}
      description={`${user.name} (@${user.username})`}
      onClose={onClose}
      containerClassName="max-w-[480px]"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            {t("action.cancel")}
          </Button>
          <Button onClick={handleSubmit} disabled={submitting || !password.trim()}>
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

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-2 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex justify-between">
            <span>{t("employee.name")}：</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{user.name}</span>
          </div>
          <div className="flex justify-between">
            <span>{t("employee.username")}：</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{user.username}</span>
          </div>
          {user.employeeNo && (
            <div className="flex justify-between">
              <span>{t("employee.employeeNo")}：</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">{user.employeeNo}</span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
            <span>{t("auth.password")} <span className="text-rose-500">*</span></span>
            <button
              type="button"
              onClick={generateRandomPassword}
              className="inline-flex items-center gap-1 text-[11px] font-normal text-blue-600 dark:text-blue-400 hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              {t("action.generate")}
            </button>
          </label>

          <div className="relative flex items-center">
            <Input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={e => {
                setPassword(e.target.value);
                setError("");
              }}
              placeholder="••••••••"
              className="pr-20 font-mono tracking-wider"
            />
            <div className="absolute right-2 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded"
                title={showPassword ? t("action.close") : t("action.viewDetail")}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded"
                title="Copy"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {copied && <p className="text-[11px] text-emerald-600 dark:text-emerald-400">{t("common.saved")}</p>}
        </div>

        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-3 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
          <div className="font-semibold flex items-center gap-1">
            <KeyRound className="h-3.5 w-3.5" />
            {t("settings.security")}
          </div>
          <p>{t("admin.account.securityDesc") || "Password reset will unlock the account immediately."}</p>
        </div>
      </div>
    </Dialog>
  );
}
