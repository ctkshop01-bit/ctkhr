import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Clock3,
  FileSpreadsheet,
  Receipt,
  Megaphone,
  BookOpen,
  User,
  CalendarDays,
  Bell,
  BarChart3,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import Button from "@/components/ui/Button";
import LanguageToggle from "@/components/common/LanguageToggle";
import { useT } from "@/i18n/useT";

const DESKTOP_NAV = [
  { to: "/app", key: "nav.home", icon: LayoutDashboard, end: true },
  { to: "/app/clock", key: "nav.clock", icon: Clock3 },
  { to: "/app/requests", key: "nav.leave", icon: FileSpreadsheet },
  { to: "/app/payroll", key: "nav.payslip", icon: Receipt },
  { to: "/app/attendance", key: "nav.attendance", icon: CalendarDays },
  { to: "/app/announcements", key: "nav.announcements", icon: Megaphone },
  { to: "/app/handbook", key: "nav.handbook", icon: BookOpen },
  { to: "/app/notifications", key: "employee.nav.notifications", icon: Bell },
  { to: "/app/performance", key: "nav.performance", icon: BarChart3 },
  { to: "/app/me", key: "nav.me", icon: User },
];

const MOBILE_NAV = [
  { to: "/app", key: "nav.home", icon: LayoutDashboard, end: true },
  { to: "/app/clock", key: "nav.clock", icon: Clock3 },
  { to: "/app/requests", key: "nav.leave", icon: FileSpreadsheet },
  { to: "/app/payroll", key: "nav.payroll", icon: Receipt },
  { to: "/app/me", key: "nav.me", icon: User },
];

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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img
            src="/favicon-v2.1.svg"
            alt="CTHR Logo"
            className="h-7 w-7 rounded-lg shadow-xs shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
            <span className="text-slate-900 dark:text-slate-100">CTHR</span>
            <span className="text-blue-700 dark:text-blue-400 font-bold">LITE</span>
            <span className="text-slate-300 dark:text-slate-700 mx-1">/</span>
            <span className="text-slate-600 dark:text-slate-300 font-medium">{t(currentNav.key)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <NavLink
            to="/app/notifications"
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={t("employee.nav.notifications")}
          >
            <Bell className="h-4 w-4" />
            {unreadNotifications.length > 0 ? (
              <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] leading-4 text-white">
                {unreadNotifications.length}
              </span>
            ) : null}
          </NavLink>
          <LanguageToggle variant="ghost" />

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />

          <div className="flex items-center gap-2 text-xs">
            <span className="h-7 w-7 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center font-bold text-blue-700 dark:text-blue-400">
              {name ? name.charAt(0).toUpperCase() : "E"}
            </span>
            <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-200 max-w-28 truncate">{name ?? t("employee.roleEmployee")}</span>
          </div>

          <Button variant="ghost" size="sm" onClick={logout} className="hidden sm:inline-flex text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 px-2 h-8">
            <LogOut className="h-3.5 w-3.5 mr-1" />
            <span className="text-xs">{t("action.logout")}</span>
          </Button>
        </div>
      </header>

      <div className="flex-1 flex max-w-6xl w-full mx-auto">
        {/* Desktop Left Sidebar (hidden on mobile) */}
        <aside className="hidden lg:flex flex-col shrink-0 w-52 border-r border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 sticky top-14 h-[calc(100vh-3.5rem)] p-2">
          <nav className="flex-1 space-y-1 overflow-y-auto">
            {DESKTOP_NAV.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium leading-5 transition-all select-none",
                      isActive
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-semibold shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200"
                    )
                  }
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span className="truncate">{t(item.key)}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 core items) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-5 h-14 items-center">
          {MOBILE_NAV.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex flex-col items-center justify-center py-1 text-xs font-medium transition-colors select-none",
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
