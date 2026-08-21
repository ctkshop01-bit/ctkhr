import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  MapPin,
  CalendarCheck,
  FileSpreadsheet,
  Calculator,
  Megaphone,
  BookOpen,
  Settings,
  ShieldCheck,
  ScrollText,
  Building2,
  BarChart3,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import Button from "@/components/ui/Button";
import LanguageToggle from "@/components/common/LanguageToggle";
import { useT } from "@/i18n/useT";

const NAV_ITEMS = [
  { to: "/admin", key: "nav.home", icon: LayoutDashboard, end: true },
  { to: "/admin/employees", key: "nav.employees", icon: Users },
  { to: "/admin/locations", key: "nav.locations", icon: MapPin },
  { to: "/admin/approvals", key: "nav.attendance", icon: CalendarCheck },
  { to: "/admin/approval-settings", key: "nav.approvalSettings", icon: Settings },
  { to: "/admin/performance-dashboard", key: "nav.performanceDashboard", icon: BarChart3 },
  { to: "/admin/performance-settings", key: "nav.performanceSettings", icon: SlidersHorizontal },
  { to: "/admin/leave", key: "nav.leave", icon: FileSpreadsheet },
  { to: "/admin/payroll", key: "nav.payroll", icon: Calculator },
  { to: "/admin/settings/company", key: "nav.companyProfile", icon: Building2 },
  { to: "/admin/announcements", key: "nav.announcements", icon: Megaphone },
  { to: "/admin/handbook", key: "nav.handbook", icon: BookOpen },
  { to: "/admin/admin-account", key: "nav.adminAccount", icon: Settings },
  { to: "/admin/admin-management", key: "nav.adminManagement", icon: ShieldCheck, ownerOnly: true },
  { to: "/admin/audit-log", key: "nav.auditLog", icon: ScrollText, ownerOnly: true },
];

export default function AdminLayout() {
  const { name, role, logout } = useAuthStore();
  const t = useT();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter(item => !item.ownerOnly || role === "owner");
  const currentNav = visibleNavItems.find(item =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  ) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Top Header (56-64px) */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="inline-flex lg:hidden h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          
          <div className="flex items-center gap-2">
            <img
              src="/favicon-v2.1.svg"
              alt="CTHR Logo"
              className="h-7 w-7 rounded-lg shadow-xs shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
              <span className="hidden sm:inline text-slate-900 dark:text-slate-100">CTHR</span>
              <span className="text-blue-700 dark:text-blue-400 font-bold">LITE</span>
              <span className="text-slate-300 dark:text-slate-700 mx-1">/</span>
              <span className="text-slate-600 dark:text-slate-300 font-medium">{t(currentNav.key)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageToggle variant="ghost" />
          
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />
          
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className="h-7 w-7 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-semibold text-blue-700 dark:text-blue-400">
              {name ? name.charAt(0).toUpperCase() : "A"}
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-200 max-w-28 truncate">{name ?? "Admin"}</span>
          </div>

          <Button variant="ghost" size="sm" onClick={logout} className="text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 px-2 h-8">
            <LogOut className="h-3.5 w-3.5 sm:mr-1" />
            <span className="hidden sm:inline text-xs">{t("action.logout")}</span>
          </Button>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Desktop Sidebar (220-240px expanded, 64-72px collapsed) */}
        <aside
          className={cn(
            "hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 transition-all duration-200 sticky top-14 h-[calc(100vh-3.5rem)]",
            collapsed ? "w-16" : "w-56"
          )}
        >
          <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
            {visibleNavItems.map(item => {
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
                  title={collapsed ? t(item.key) : undefined}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  {!collapsed ? <span className="truncate">{t(item.key)}</span> : null}
                </NavLink>
              );
            })}
          </nav>

          <div className="p-2 border-t border-slate-100 dark:border-slate-800/60">
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="w-full flex items-center justify-center gap-2 rounded-lg py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition"
              title={collapsed ? t("nav.expandTitle") : t("nav.collapseTitle")}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" />
                  <span className="text-[11px]">{t("nav.collapse")}</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Slide-out Sidebar */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
            <div className="fixed inset-y-0 left-0 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded bg-blue-700 text-white font-bold text-xs">
                    CT
                  </span>
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">CTHR LITE</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="flex-1 py-3 space-y-1 overflow-y-auto">
                {visibleNavItems.map(item => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium leading-5 transition",
                          isActive
                            ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 font-semibold"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        )
                      }
                    >
                      <Icon className="h-4.5 w-4.5 shrink-0" />
                      <span>{t(item.key)}</span>
                    </NavLink>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <Button variant="secondary" size="sm" className="w-full justify-center" onClick={logout}>
                  <LogOut className="h-3.5 w-3.5 mr-1" />
                  {t("action.logout")}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
