import { useMemo, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";
import { useT } from "@/i18n/useT";
import { ShieldCheck, UserPlus, Shield } from "lucide-react";

const PRIVILEGED_ACTIONS = new Set([
  "OWNER_CREATED_ADMIN",
  "ADMIN_ACCOUNT_UPDATED",
  "PRIVILEGED_ACCOUNT_STATUS_CHANGED",
  "PRIVILEGED_ACCOUNT_ROLE_CHANGED",
  "PRIVILEGED_ACCOUNT_PASSWORD_RESET",
  "AUTHORIZATION_DENIED",
]);

export default function AdminManagement() {
  const t = useT();
  const users = useDbStore(state => state.users);
  const auditLogs = useDbStore(state => state.auditLogs);
  const upsertAdminAccount = useDbStore(state => state.upsertAdminAccount);
  const setPrivilegedAccountStatus = useDbStore(state => state.setPrivilegedAccountStatus);
  const changePrivilegedAccountRole = useDbStore(state => state.changePrivilegedAccountRole);
  const resetPrivilegedAccountPassword = useDbStore(state => state.resetPrivilegedAccountPassword);

  const [newAdmin, setNewAdmin] = useState<{
    username: string;
    name: string;
    password: string;
    confirmPassword: string;
    role: "admin" | "accountant";
  }>({
    username: "",
    name: "",
    password: "",
    confirmPassword: "",
    role: "admin",
  });
  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function displayTime(value?: string) {
    if (!value) return t("adminMgmt.neverLoggedIn");
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  }

  const privilegedAccounts = useMemo(
    () => users.filter(user => user.role === "owner" || user.role === "admin" || user.role === "accountant"),
    [users]
  );

  const lastLoginByUser = useMemo(() => {
    const result = new Map<string, string>();
    [...auditLogs]
      .filter(log => log.action === "login_success" && log.actorUserId)
      .sort((a, b) => b.createdAtISO.localeCompare(a.createdAtISO))
      .forEach(log => {
        if (!result.has(log.actorUserId!)) result.set(log.actorUserId!, log.createdAtISO);
      });
    return result;
  }, [auditLogs]);

  const isFormValid = useMemo(() => {
    return (
      newAdmin.name.trim().length > 0 &&
      newAdmin.username.trim().length > 0 &&
      (newAdmin.role === "admin" || newAdmin.role === "accountant") &&
      newAdmin.password.length >= 12 &&
      newAdmin.password === newAdmin.confirmPassword
    );
  }, [newAdmin]);

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!newAdmin.name.trim() || !newAdmin.username.trim()) {
      setMessage(t("admin.account.err.invalidInput") || "Please complete all required fields");
      return;
    }

    if (newAdmin.password !== newAdmin.confirmPassword) {
      setMessage(t("adminMgmt.pwdMismatch"));
      return;
    }

    if (newAdmin.password.length < 12) {
      setMessage(t("adminMgmt.pwdMinLength"));
      return;
    }

    setBusyId("create");
    try {
      await upsertAdminAccount({
        username: newAdmin.username.trim(),
        name: newAdmin.name.trim(),
        password: newAdmin.password,
        role: newAdmin.role,
      });
      setNewAdmin({ username: "", name: "", password: "", confirmPassword: "", role: "admin" });
      setMessage(t("adminMgmt.createSuccess"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("adminMgmt.createFail"));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(userId: string, status: "active" | "inactive") {
    setBusyId(userId);
    setMessage(null);
    try {
      await setPrivilegedAccountStatus(userId, status);
      setMessage(status === "active" ? t("adminMgmt.enabled") : t("adminMgmt.disabled"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("adminMgmt.updateStatusFail"));
    } finally {
      setBusyId(null);
    }
  }

  async function changeRole(userId: string, newRole: "admin" | "accountant") {
    setBusyId(userId);
    setMessage(null);
    try {
      await changePrivilegedAccountRole(userId, newRole);
      setMessage(t("adminMgmt.roleChanged") || "Role updated");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Role update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(userId: string) {
    setBusyId(userId);
    setMessage(null);
    try {
      await resetPrivilegedAccountPassword(userId, resetPasswords[userId]);
      setResetPasswords(state => ({ ...state, [userId]: "" }));
      setMessage(t("adminMgmt.resetSuccess"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("adminMgmt.resetFail"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-page-title text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-[#4F6EF7]" />
            {t("adminMgmt.title")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("adminMgmt.desc")}</p>
        </div>
      </div>

      {/* Account Creation Card */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
        <CardHeader className="block space-y-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <UserPlus className="h-4.5 w-4.5 text-[#4F6EF7]" />
            {t("adminMgmt.createTitle")}
          </CardTitle>
          <CardDescription className="text-xs">{t("adminMgmt.createDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 items-start" onSubmit={createAdmin}>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                {t("adminMgmt.placeholderName")} *
              </label>
              <Input
                aria-label={t("adminMgmt.placeholderName")}
                placeholder={t("adminMgmt.placeholderName")}
                value={newAdmin.name}
                className="h-11 min-h-[44px]"
                onChange={event => setNewAdmin(state => ({ ...state, name: event.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                {t("adminMgmt.placeholderUsername")} *
              </label>
              <Input
                aria-label={t("adminMgmt.placeholderUsername")}
                placeholder={t("adminMgmt.placeholderUsername")}
                value={newAdmin.username}
                className="h-11 min-h-[44px]"
                onChange={event => setNewAdmin(state => ({ ...state, username: event.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                Role *
              </label>
              <select
                aria-label="Role"
                className="w-full h-11 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#4F6EF7] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                value={newAdmin.role}
                onChange={e => setNewAdmin(state => ({ ...state, role: e.target.value as "admin" | "accountant" }))}
              >
                <option value="admin">{t("role.admin")}</option>
                <option value="accountant">{t("role.accountant")}</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                {t("adminMgmt.placeholderInitPassword")} *
              </label>
              <Input
                aria-label={t("adminMgmt.placeholderInitPassword")}
                type="password"
                placeholder={t("adminMgmt.placeholderInitPassword")}
                value={newAdmin.password}
                className="h-11 min-h-[44px]"
                onChange={event => setNewAdmin(state => ({ ...state, password: event.target.value }))}
              />
              {newAdmin.password.length > 0 && newAdmin.password.length < 12 ? (
                <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-1">
                  ⚠️ {t("adminMgmt.pwdMinLength")}
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                {t("adminMgmt.placeholderConfirmPassword")} *
              </label>
              <Input
                aria-label={t("adminMgmt.placeholderConfirmPassword")}
                type="password"
                placeholder={t("adminMgmt.placeholderConfirmPassword")}
                value={newAdmin.confirmPassword}
                className="h-11 min-h-[44px]"
                onChange={event => setNewAdmin(state => ({ ...state, confirmPassword: event.target.value }))}
              />
              {newAdmin.confirmPassword.length > 0 && newAdmin.password !== newAdmin.confirmPassword ? (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                  ❌ {t("adminMgmt.pwdMismatch")}
                </p>
              ) : null}
            </div>
            <div className="flex items-end pt-1">
              <Button
                type="submit"
                variant="primary"
                className="w-full h-12 min-h-[48px] font-bold justify-center text-sm sm:text-base shadow-xs"
                disabled={!isFormValid || busyId === "create"}
              >
                {busyId === "create" ? t("action.submitting") : t("adminMgmt.addAccount")}
              </Button>
            </div>
          </form>
          {message ? (
            <div
              className={`mt-4 rounded-xl border p-3 text-sm font-medium ${
                message.includes("已创建") || message.includes("สำเร็จ") || message.includes("created") || message.includes("success") || message.includes("ADMIN")
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                  : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
              }`}
              role="status"
            >
              {message}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Privileged Accounts List */}
      <div className="space-y-4">
        {privilegedAccounts.map(account => {
          const isOwner = account.role === "owner";
          const accountLogs = auditLogs
            .filter(log => PRIVILEGED_ACTIONS.has(log.action) && log.entityId === account.id)
            .sort((a, b) => b.createdAtISO.localeCompare(a.createdAtISO))
            .slice(0, 5);

          return (
            <Card key={account.id} className="border-slate-200 dark:border-slate-800 shadow-2xs">
              <CardContent className="space-y-4 pt-5">
                <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-start">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{account.name}</span>
                      {isOwner ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          <Shield className="h-3 w-3" />
                          {t("role.owner")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          {t(`role.${account.role}`)}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-sm text-slate-500">
                      <span className="font-mono">{account.username}</span> ·{" "}
                      <span className={account.status === "active" ? "text-emerald-600 font-semibold" : "text-rose-500 font-semibold"}>
                        {account.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {/* 最近登录 / Last login */}
                      {t("adminMgmt.lastLogin")}: {displayTime(lastLoginByUser.get(account.id))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isOwner ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#7C5CF5] bg-[#F0ECFE] border border-[#7C5CF5]/20 rounded-xl">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {t("adminMgmt.protectedOwner")}
                      </span>
                    ) : (
                      <>
                        <select
                          aria-label={`Change role for ${account.username}`}
                          disabled={busyId === account.id}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#4F6EF7] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          value={account.role}
                          onChange={e => changeRole(account.id, e.target.value as "admin" | "accountant")}
                        >
                          <option value="admin">{t("role.admin")}</option>
                          <option value="accountant">{t("role.accountant")}</option>
                        </select>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={busyId === account.id}
                          onClick={() => toggleStatus(account.id, account.status === "active" ? "inactive" : "active")}
                        >
                          {account.status === "active" ? t("action.disable") : t("action.enable")}
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {!isOwner ? (
                  <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                    <Input
                      aria-label={`Reset ${account.username}`}
                      type="password"
                      placeholder={t("adminMgmt.placeholderNewPassword")}
                      value={resetPasswords[account.id] || ""}
                      onChange={event => setResetPasswords(state => ({ ...state, [account.id]: event.target.value }))}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busyId === account.id || (resetPasswords[account.id] || "").length < 12}
                      onClick={() => resetPassword(account.id)}
                    >
                      {t("action.resetPassword")}
                    </Button>
                  </div>
                ) : null}

                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {/* Recent privileged audit */}
                    {t("adminMgmt.recentAudit")}
                  </div>
                  <div className="mt-2 space-y-1">
                    {accountLogs.length === 0 ? (
                      <div className="text-xs text-slate-400">{t("adminMgmt.noRecords")}</div>
                    ) : (
                      accountLogs.map(log => (
                        <div
                          key={log.id}
                          className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                        >
                          {log.action} · {displayTime(log.createdAtISO)}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

