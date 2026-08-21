import { useMemo, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";

const PRIVILEGED_ACTIONS = new Set([
  "OWNER_CREATED_ADMIN",
  "ADMIN_ACCOUNT_UPDATED",
  "PRIVILEGED_ACCOUNT_STATUS_CHANGED",
  "PRIVILEGED_ACCOUNT_ROLE_CHANGED",
  "PRIVILEGED_ACCOUNT_PASSWORD_RESET",
  "AUTHORIZATION_DENIED",
]);

function displayTime(value?: string) {
  if (!value) return "从未登录 / Never";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function AdminManagement() {
  const users = useDbStore(state => state.users);
  const auditLogs = useDbStore(state => state.auditLogs);
  const upsertAdminAccount = useDbStore(state => state.upsertAdminAccount);
  const setPrivilegedAccountStatus = useDbStore(state => state.setPrivilegedAccountStatus);
  const resetPrivilegedAccountPassword = useDbStore(state => state.resetPrivilegedAccountPassword);
  const [newAdmin, setNewAdmin] = useState({ username: "", name: "", password: "" });
  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const admins = useMemo(() => users.filter(user => user.role === "admin"), [users]);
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

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyId("create");
    setMessage(null);
    try {
      await upsertAdminAccount(newAdmin);
      setNewAdmin({ username: "", name: "", password: "" });
      setMessage("ADMIN 已创建 / Admin created");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "创建失败 / Creation failed");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(userId: string, status: "active" | "inactive") {
    setBusyId(userId);
    setMessage(null);
    try {
      await setPrivilegedAccountStatus(userId, status);
      setMessage(status === "active" ? "ADMIN 已启用 / Admin enabled" : "ADMIN 已停用 / Admin disabled");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "状态更新失败 / Status update failed");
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
      setMessage("密码已重置，旧 Session 已撤销 / Password reset; old sessions revoked");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "密码重置失败 / Password reset failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-page-title text-slate-900 dark:text-slate-100">管理员管理 / Admin Management</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">仅 OWNER 可创建、启停或重置 ADMIN；OWNER 账号不在此处编辑。</p>
      </div>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="block space-y-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="text-base font-semibold">创建 ADMIN / Create Admin</CardTitle>
          <CardDescription className="text-xs">初始密码至少 12 位，保存为 Argon2id，并要求首次登录后更换。</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form className="grid gap-3 md:grid-cols-4" onSubmit={createAdmin}>
            <Input aria-label="管理员姓名" placeholder="姓名 / Name" value={newAdmin.name} onChange={event => setNewAdmin(state => ({ ...state, name: event.target.value }))} />
            <Input aria-label="管理员账号" placeholder="账号 / Username" value={newAdmin.username} onChange={event => setNewAdmin(state => ({ ...state, username: event.target.value }))} />
            <Input aria-label="管理员初始密码" type="password" placeholder="初始密码 / Initial password" value={newAdmin.password} onChange={event => setNewAdmin(state => ({ ...state, password: event.target.value }))} />
            <Button type="submit" variant="primary" disabled={busyId === "create" || !newAdmin.name.trim() || !newAdmin.username.trim() || newAdmin.password.length < 12}>创建 ADMIN</Button>
          </form>
          {message ? <div className="mt-3 text-sm text-slate-600 dark:text-slate-300" role="status">{message}</div> : null}
        </CardContent>
      </Card>

      <div className="space-y-4">
        {admins.map(admin => {
          const adminLogs = auditLogs
            .filter(log => PRIVILEGED_ACTIONS.has(log.action) && log.entityId === admin.id)
            .sort((a, b) => b.createdAtISO.localeCompare(a.createdAtISO))
            .slice(0, 5);
          return (
            <Card key={admin.id} className="border-slate-200 dark:border-slate-800">
              <CardContent className="space-y-4 pt-5">
                <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-start">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{admin.name}</div>
                    <div className="mt-1 text-sm text-slate-500">{admin.username} · {admin.status}</div>
                    <div className="mt-1 text-xs text-slate-500">最近登录 / Last login: {displayTime(lastLoginByUser.get(admin.id))}</div>
                  </div>
                  <Button type="button" variant="secondary" disabled={busyId === admin.id} onClick={() => toggleStatus(admin.id, admin.status === "active" ? "inactive" : "active")}>
                    {admin.status === "active" ? "停用 / Disable" : "启用 / Enable"}
                  </Button>
                </div>
                <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                  <Input aria-label={`重置 ${admin.username} 密码`} type="password" placeholder="新密码（至少 12 位）/ New password" value={resetPasswords[admin.id] || ""} onChange={event => setResetPasswords(state => ({ ...state, [admin.id]: event.target.value }))} />
                  <Button type="button" variant="secondary" disabled={busyId === admin.id || (resetPasswords[admin.id] || "").length < 12} onClick={() => resetPassword(admin.id)}>重置密码 / Reset</Button>
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">最近高权限记录 / Recent privileged audit</div>
                  <div className="mt-2 space-y-1">
                    {adminLogs.length === 0 ? <div className="text-xs text-slate-500">暂无记录 / No records</div> : adminLogs.map(log => (
                      <div key={log.id} className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                        {log.action} · {displayTime(log.createdAtISO)}
                      </div>
                    ))}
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
