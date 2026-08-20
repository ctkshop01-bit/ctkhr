import { Calendar, Shield, Globe, LogOut } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import LanguageToggle from "@/components/common/LanguageToggle";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useT } from "@/i18n/useT";

const WEEKDAYS = [
  { key: 0, label: "weekday.sun" },
  { key: 1, label: "weekday.mon" },
  { key: 2, label: "weekday.tue" },
  { key: 3, label: "weekday.wed" },
  { key: 4, label: "weekday.thu" },
  { key: 5, label: "weekday.fri" },
  { key: 6, label: "weekday.sat" },
];

export default function EmployeeMe() {
  const { userId, name, logout } = useAuthStore();
  const db = useDbStore();
  const t = useT();

  const user = db.users.find(u => u.id === userId);
  const employeeOffdays = (user?.weeklyOffDays ?? [0, 6]) as number[];

  return (
    <div className="pb-24 lg:pb-0 space-y-4 max-w-2xl mx-auto">
      {/* Profile Card */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-blue-600 dark:bg-blue-500 text-white flex items-center justify-center text-xl font-bold shadow-xs">
              {name ? name.charAt(0).toUpperCase() : "U"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">{name}</h2>
                <Badge tone="good">{t("employee.status.active")}</Badge>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t("auth.username")}: {user?.username ?? "employee"}
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {t("employee.department")}: {user?.department ?? "-"} · {t("employee.position")}: {user?.title ?? "-"}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Settings List */}
      <Card>
        <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="text-sm">{t("settings.personalPreferences")}</CardTitle>
        </CardHeader>
        <CardContent className="p-2 divide-y divide-slate-100 dark:divide-slate-800/60">
          {/* Company-assigned off-days (Read-only for employees) */}
          <div className="flex items-center justify-between p-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                  {t("employee.offdays.title")}
                </div>
                <div className="text-[11px] text-slate-500">
                  {employeeOffdays.length
                    ? employeeOffdays.map(d => t(WEEKDAYS[d].label)).join(", ")
                    : t("employee.offdays.none")}
                </div>
              </div>
            </div>
            <span className="text-[11px] text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
              {t("employee.offdays.rosterAssigned")}
            </span>
          </div>

          {/* Language toggle */}
          <div className="flex items-center justify-between p-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">{t("common.language")}</div>
                <div className="text-[11px] text-slate-500">中文 / ไทย</div>
              </div>
            </div>
            <LanguageToggle variant="secondary" />
          </div>

          {/* Security / Role Info */}
          <div className="flex items-center justify-between p-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">{t("settings.security")}</div>
                <div className="text-[11px] text-slate-500">{t("settings.securityProtected")}</div>
              </div>
            </div>
            <Badge tone="neutral">{t("settings.normalStatus")}</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Logout Action */}
      <div className="pt-2">
        <Button variant="secondary" className="w-full text-rose-600 dark:text-rose-400 justify-center h-10" onClick={logout}>
          <LogOut className="h-4 w-4 mr-2" />
          {t("action.logout")}
        </Button>
      </div>
    </div>
  );
}
