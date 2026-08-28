import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { formatLocalizedDateTime } from "@/utils/core";
import { useT } from "@/i18n/useT";

function getNotificationTarget(relatedType: string) {
  if (relatedType === "leave" || relatedType === "overtime") return "/app/requests";
  if (relatedType === "attendance") return "/app/attendance";
  if (relatedType === "announcement") return "/app/announcements";
  if (relatedType === "task") return "/app/tasks";
  return "/app";
}

export default function EmployeeNotifications() {
  const navigate = useNavigate();
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const lang = useI18nStore(s => s.lang);

  const items = useMemo(
    () =>
      db.notifications
        .filter(n => n.userId === userId)
        .slice()
        .sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1)),
    [db.notifications, userId],
  );

  const unreadCount = items.filter(item => !item.isRead).length;

  const openNotification = async (id: string, relatedType: string, isRead: boolean) => {
    if (userId && !isRead) {
      await db.markNotificationRead(userId, id);
    }
    navigate(getNotificationTarget(relatedType));
  };

  return (
    <div className="pb-24 lg:pb-0 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t("employee.notifications.title")}</div>
          <div className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("employee.notifications.subtitle")}</div>
        </div>
        <Button variant="secondary" onClick={() => userId && db.markAllNotificationsRead(userId)} disabled={!unreadCount}>
          <CheckCheck className="h-4 w-4" />
          {t("employee.notifications.markAllRead")}
        </Button>
      </div>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Bell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {t("employee.notifications.inbox")}
          </CardTitle>
          <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
            {t("employee.notifications.unreadCount", { count: unreadCount })}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          {items.length ? (
            <div className="grid gap-3">
              {items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    item.isRead
                      ? "bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                      : "bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/50 hover:border-blue-300 dark:hover:border-blue-800"
                  }`}
                  onClick={() => {
                    void openNotification(item.id, item.relatedType, item.isRead);
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</div>
                        <Badge tone={item.isRead ? "neutral" : "good"} className="text-xs shrink-0">
                          {item.isRead ? t("status.read") : t("status.unread")}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.body}</div>
                    </div>
                    <div className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{formatLocalizedDateTime(item.createdAtISO, lang)}</div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t("employee.notifications.empty")}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
