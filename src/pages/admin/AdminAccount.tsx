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
  const logout = useAuthStore(state => state.logout);
  const role = useAuthStore(state => state.role);
  const users = useDbStore(state => state.users);
  const auditLogs = useDbStore(state => state.auditLogs);
  const updateAdminCredentials = useDbStore(state => state.updateAdminCredentials);
  const upsertAdminAccount = useDbStore(state => state.upsertAdminAccount);
  const setPrivilegedAccountStatus = useDbStore(state => state.setPrivilegedAccountStatus);
  const resetPrivilegedAccountPassword = useDbStore(state => state.resetPrivilegedAccountPassword);
  const [form, setForm] = useState<FormState>(initialForm);
  const [newAdmin, setNewAdmin] = useState({ username: "", name: "", password: "" });
  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});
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

      {role === "owner" ? (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="block space-y-1 pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold">管理员账号</CardTitle>
            <CardDescription className="text-xs">OWNER 可创建和管理 ADMIN；OWNER 账号不会出现在可编辑列表中。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            <form
              className="grid gap-3 md:grid-cols-4"
              onSubmit={async event => {
                event.preventDefault();
                await upsertAdminAccount(newAdmin);
                setNewAdmin({ username: "", name: "", password: "" });
              }}
            >
              <Input placeholder="用户名" value={newAdmin.username} onChange={event => setNewAdmin(state => ({ ...state, username: event.target.value }))} />
              <Input placeholder="显示名称" value={newAdmin.name} onChange={event => setNewAdmin(state => ({ ...state, name: event.target.value }))} />
              <Input type="password" placeholder="初始密码（至少12位）" value={newAdmin.password} onChange={event => setNewAdmin(state => ({ ...state, password: event.target.value }))} />
              <Button type="submit" variant="primary" disabled={!newAdmin.username.trim() || !newAdmin.name.trim() || newAdmin.password.length < 12}>创建 ADMIN</Button>
            </form>

            <div className="space-y-3">
              {users.filter(user => user.role === "admin").map(admin => (
                <div key={admin.id} className="grid gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-[1fr_auto_1fr_auto] md:items-center dark:border-slate-800">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{admin.name}</div>
                    <div className="text-xs text-slate-500">{admin.username} · {admin.status}</div>
                  </div>
                  <Button type="button" variant="secondary" onClick={() => setPrivilegedAccountStatus(admin.id, admin.status === "active" ? "inactive" : "active")}>
                    {admin.status === "active" ? "停用" : "启用"}
                  </Button>
                  <Input type="password" placeholder="新密码（至少12位）" value={resetPasswords[admin.id] || ""} onChange={event => setResetPasswords(state => ({ ...state, [admin.id]: event.target.value }))} />
                  <Button type="button" variant="secondary" disabled={(resetPasswords[admin.id] || "").length < 12} onClick={async () => {
                    await resetPrivilegedAccountPassword(admin.id, resetPasswords[admin.id]);
                    setResetPasswords(state => ({ ...state, [admin.id]: "" }));
                  }}>重置密码</Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {role === "owner" ? (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="block space-y-1 pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold">系统审计日志</CardTitle>
            <CardDescription className="text-xs">仅 OWNER 可查看服务端返回的完整审计记录。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 pt-5">
            {auditLogs.length === 0 ? <div className="text-sm text-slate-500">暂无审计记录</div> : auditLogs.map(log => (
              <div key={log.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                <div className="font-medium text-slate-900 dark:text-slate-100">{log.action}</div>
                <div className="mt-1 text-xs text-slate-500">{log.actorUserId} · {log.createdAtISO}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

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
