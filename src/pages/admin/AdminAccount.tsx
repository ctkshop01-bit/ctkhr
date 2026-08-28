import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useT } from "@/i18n/useT";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";

type FormState = {
  currentPassword: string;
  newUsername: string;
  newPassword: string;
  confirmPassword: string;
};

const initialForm: FormState = {
  currentPassword: "",
  newUsername: "",
  newPassword: "",
  confirmPassword: "",
};

export default function AdminAccount() {
  const t = useT();
  const navigate = useNavigate();
  const { role, logout } = useAuthStore();
  const updateAdminCredentials = useDbStore(state => state.updateAdminCredentials);
  const [form, setForm] = useState<FormState>(initialForm);
  const [saving, setSaving] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.newPassword !== form.confirmPassword) {
      setErrorKey("admin.account.err.mismatch");
      return;
    }

    setSaving(true);
    setErrorKey(null);

    try {
      const result = await updateAdminCredentials({
        currentPassword: form.currentPassword,
        newUsername: form.newUsername.trim(),
        newPassword: form.newPassword,
      });

      if (result.ok === false) {
        const errorMap: Record<string, string> = {
          bad_current_password: "admin.account.err.badCurrentPwd",
          username_taken: "admin.account.err.usernameTaken",
          invalid_input: "admin.account.err.invalidInput",
          admin_not_found: "admin.account.err.adminNotFound",
        };
        setErrorKey(errorMap[result.code] ?? "auth.error");
        return;
      }

      logout();
      navigate("/login", { replace: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-page-title text-slate-900 dark:text-slate-100">{t("admin.account.title")}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("admin.account.subtitle")}</p>
      </div>

      {role === "owner" && (
        <Card className="max-w-2xl border-indigo-200 bg-indigo-50/50 dark:border-indigo-900 dark:bg-indigo-950/20">
          <CardContent className="p-4 flex items-center justify-between gap-4">
            <div>
              <div className="font-bold text-xs text-indigo-900 dark:text-indigo-200 uppercase tracking-wider">
                {t("nav.adminManagement")}
              </div>
              <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-0.5">
                {t("adminMgmt.desc")}
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={() => navigate("/admin/admin-management")} className="shrink-0 font-semibold">
              {t("nav.adminManagement")} &rarr;
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="max-w-2xl border-slate-200 dark:border-slate-800">
        <CardHeader className="block space-y-1 pb-4 border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="text-base font-semibold">{t("nav.adminAccount")}</CardTitle>
          <CardDescription className="text-xs">{t("admin.account.formDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form className="grid gap-4" onSubmit={onSubmit}>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.account.currentPwd")}</label>
              <Input
                type="password"
                value={form.currentPassword}
                onChange={event => setForm(state => ({ ...state, currentPassword: event.target.value }))}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.account.newUsername")}</label>
              <Input value={form.newUsername} onChange={event => setForm(state => ({ ...state, newUsername: event.target.value }))} />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.account.newPwd")}</label>
              <Input
                type="password"
                value={form.newPassword}
                onChange={event => setForm(state => ({ ...state, newPassword: event.target.value }))}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.account.confirmPwd")}</label>
              <Input
                type="password"
                value={form.confirmPassword}
                onChange={event => setForm(state => ({ ...state, confirmPassword: event.target.value }))}
              />
            </div>

            {errorKey ? <div className="text-xs font-medium text-rose-600 dark:text-rose-400">{t(errorKey)}</div> : null}

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                disabled={
                  saving ||
                  !form.currentPassword.trim() ||
                  !form.newUsername.trim() ||
                  !form.newPassword ||
                  !form.confirmPassword
                }
              >
                {t("admin.account.save")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
