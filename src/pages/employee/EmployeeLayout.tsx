import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Clock3,
  FileSpreadsheet,
  Receipt,
  User,
  Bell,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import Button from "@/components/ui/Button";
import LanguageToggle from "@/components/common/LanguageToggle";
import { useT } from "@/i18n/useT";
import CthrLogo from "@/components/common/CthrLogo";

const PRIMARY_NAV = [
  { to: "/app", key: "nav.home", icon: LayoutDashboard, end: true },
  { to: "/app/clock", key: "nav.clock", icon: Clock3 },
  { to: "/app/requests", key: "nav.leave", icon: FileSpreadsheet },
  { to: "/app/payroll", key: "nav.payroll", icon: Receipt },
  { to: "/app/me", key: "nav.me", icon: User },
];

const DESKTOP_NAV = PRIMARY_NAV;
const MOBILE_NAV = PRIMARY_NAV;

export default function EmployeeLayout() {
  const { userId, name, logout } = useAuthStore();
  const { notifications } = useDbStore();
  const t = useT();
  const location = useLocation();
  const unreadNotifications = notifications.filter(n => n.userId === userId && !n.isRead);

  const currentNav = DESKTOP_NAV.find(item =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  ) ?? DESKTOP_NAV[0];

  return (
    <div className="cthr-app-shell flex flex-col">
      {/* Top Header */}
      <header className="cthr-topbar sticky top-0 z-30 flex h-16 items-center justify-between px-3 sm:px-6 bg-white border-b border-[#E8EDF7] shadow-2xs">
        <div className="flex items-center gap-2">
          <CthrLogo size={32} showText={true} showTagline={false} className="shrink-0" />
          <span className="text-[#4F6EF7] font-extrabold text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-[#EEF3FF] border border-[#4F6EF7]/20 shrink-0 hidden lg:inline-flex">
            HAPPY WORK V4
          </span>
          <span className="text-[#CBD5E1] mx-0.5 hidden sm:inline">/</span>
          <span className="text-[#69758C] font-semibold text-xs truncate hidden sm:inline">{t(currentNav.key)}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <NavLink
            to="/app/notifications"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#69758C] hover:bg-[#F7F9FC] transition shrink-0"
            aria-label={t("employee.nav.notifications")}
          >
            <Bell className="h-4.5 w-4.5" />
            {unreadNotifications.length > 0 ? (
              <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[#E05638] px-1 text-center text-[10px] leading-4 text-white font-bold">
                {unreadNotifications.length}
              </span>
            ) : null}
          </NavLink>
          <LanguageToggle variant="ghost" />

          <div className="h-4 w-px bg-[#E8EDF7] hidden sm:block" />

          <div className="hidden sm:flex items-center gap-2 text-xs bg-[#F7F9FC] px-2.5 py-1 rounded-full border border-[#E8EDF7]">
            <span className="h-6 w-6 rounded-full bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {name ? name.charAt(0).toUpperCase() : "E"}
            </span>
            <span className="font-bold text-[#17213A] max-w-28 truncate">{name ?? t("employee.roleEmployee")}</span>
          </div>

          <Button variant="ghost" size="sm" onClick={logout} className="text-[#69758C] hover:text-[#F2768B] hover:bg-[#FDF2F4] p-2 sm:px-2.5 h-10 rounded-xl transition shrink-0">
            <LogOut className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline text-xs font-semibold">{t("action.logout")}</span>
          </Button>
        </div>
      </header>

      <div className="flex-1 flex max-w-6xl w-full mx-auto">
        {/* Desktop Left Sidebar */}
        <aside className="cthr-sidebar hidden lg:flex flex-col shrink-0 w-56 bg-white/90 dark:bg-slate-900/90 border-r border-slate-200/80 dark:border-slate-800 sticky top-14 h-[calc(100vh-3.5rem)] p-3 shadow-2xs backdrop-blur-md justify-between">
          <nav className="flex-1 space-y-1.5 overflow-y-auto">
            {DESKTOP_NAV.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold leading-5 transition-all select-none active:scale-[0.98]",
                      isActive
                        ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white font-bold shadow-md shadow-blue-500/20"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100"
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(item.key)}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* User Profile Card at Sidebar Bottom */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center gap-2">
              <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                {name ? name.charAt(0).toUpperCase() : "E"}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{name ?? t("employee.roleEmployee")}</p>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Employee Account</p>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="cthr-content flex-1 p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 core items) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(15_23_42/0.06)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden">
        <div className="grid h-16 grid-cols-5 items-center">
          {MOBILE_NAV.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-12 flex-col items-center justify-center py-1 text-xs font-medium transition-colors select-none",
                    isActive
                      ? "text-blue-600 dark:text-blue-400 font-semibold"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  )
                }
              >
                <Icon className="h-4.5 w-4.5 mb-1" />
                <span className="truncate leading-none">{t(item.key)}</span>
              </NavLink>
            );
          })}
        </div>
      </div>
    </div>
  );
}
