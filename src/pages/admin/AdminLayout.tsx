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
import CthrLogo from "@/components/common/CthrLogo";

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

  const visibleNavItems = NAV_ITEMS.filter(item => {
    if (!(!item.ownerOnly || role === "owner")) return false;
    if (role === "accountant") {
      return item.to === "/admin" || item.to === "/admin/payroll" || item.to === "/admin/employees";
    }
    return true;
  });
  const currentNav = visibleNavItems.find(item =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  ) ?? NAV_ITEMS[0];

  return (
    <div className="cthr-app-shell flex flex-col min-h-screen bg-[#F7F9FC] font-sans text-[#17213A]">
      {/* Top Header (64px App Bar) */}
      <header className="cthr-topbar sticky top-0 z-30 flex h-16 items-center justify-between px-3 sm:px-6 bg-white border-b border-[#E8EDF7] shadow-2xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-xl text-[#69758C] hover:bg-[#F7F9FC] transition cursor-pointer shrink-0 active:scale-95"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          
          <div className="flex items-center gap-2 min-w-0">
            <CthrLogo size={32} showText={true} showTagline={false} className="shrink-0" />
            <span className="text-[#4F6EF7] font-extrabold text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-[#EEF3FF] border border-[#4F6EF7]/20 shrink-0 hidden lg:inline-flex">
              HAPPY WORK V4
            </span>
            <span className="text-[#CBD5E1] mx-0.5 hidden sm:inline">/</span>
            <span className="text-[#69758C] font-semibold truncate hidden sm:inline">{t(currentNav.key)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <LanguageToggle variant="ghost" />
          
          <div className="h-4 w-px bg-[#E8EDF7] hidden sm:block" />
          
          <div className="hidden sm:flex items-center gap-2.5 text-xs bg-[#F7F9FC] px-2.5 py-1 rounded-full border border-[#E8EDF7]">
            <span className="h-6 w-6 rounded-full bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {name ? name.charAt(0).toUpperCase() : "A"}
            </span>
            <span className="font-bold text-[#17213A] max-w-28 truncate">{name ?? "Admin"}</span>
            <span className="text-[10px] font-extrabold text-[#7C5CF5] uppercase bg-[#F0ECFE] px-1.5 py-0.2 rounded-md">{role}</span>
          </div>

          <Button variant="ghost" size="sm" onClick={logout} className="text-[#69758C] hover:text-[#F2768B] hover:bg-[#FDF2F4] p-2 sm:px-2.5 h-10 rounded-xl transition shrink-0">
            <LogOut className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline text-xs font-semibold">{t("action.logout")}</span>
          </Button>
        </div>
      </header>

      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop Sidebar (White background, soft blue active pill with left indicator line) */}
        <aside
          className={cn(
            "cthr-sidebar hidden lg:flex flex-col shrink-0 bg-white border-r border-[#E7EBF3] transition-[width] duration-200 ease-in-out sticky top-14 h-[calc(100vh-3.5rem)] shadow-2xs",
            collapsed ? "w-16" : "w-60"
          )}
        >
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {visibleNavItems.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold leading-5 transition-all select-none active:scale-[0.98]",
                      isActive
                        ? "bg-[#EEF3FF] text-[#17213A] font-bold shadow-2xs"
                        : "text-[#69758C] hover:bg-[#F7F9FC] hover:text-[#17213A]"
                    )
                  }
                  title={collapsed ? t(item.key) : undefined}
                >
                  {({ isActive }) => (
                    <>
                      {/* Left indicator bar on active */}
                      {isActive && (
                        <div className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#4F6EF7]" />
                      )}
                      <Icon className={cn("h-4.5 w-4.5 shrink-0 transition-colors", isActive ? "text-[#4F6EF7]" : "text-[#69758C]")} />
                      {!collapsed ? <span className="truncate">{t(item.key)}</span> : null}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* User Profile Card & Collapse Toggle at Sidebar Bottom */}
          <div className="p-3 border-t border-[#E7EBF3] space-y-2 bg-white">
            {!collapsed && (
              <div className="p-3 rounded-2xl bg-[#F7F9FC] border border-[#E7EBF3] flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-full bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    {name ? name.charAt(0).toUpperCase() : "A"}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#17213A] truncate">{name ?? "Admin"}</p>
                    <p className="text-[10px] text-[#4F6EF7] font-extrabold uppercase tracking-wider">{role}</p>
                  </div>
                </div>
              </div>
            )}
            
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold text-[#69758C] hover:text-[#17213A] hover:bg-[#F7F9FC] transition cursor-pointer"
              title={collapsed ? t("nav.expandTitle") : t("nav.collapseTitle")}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" />
                  <span className="text-[11px] font-bold">{t("nav.collapse")}</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Slide-out Sidebar */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="fixed inset-0 bg-[#17213A]/25 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
            <div className="fixed inset-y-0 left-0 w-64 bg-white border-r border-[#E7EBF3] p-4 flex flex-col shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-[#E7EBF3]">
                <CthrLogo size="sm" showText={true} showTagline={false} />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="h-8 w-8 rounded-xl flex items-center justify-center text-[#69758C] hover:bg-[#F7F9FC] transition"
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
                          "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold leading-5 transition-all select-none active:scale-[0.98]",
                          isActive
                            ? "bg-[#EEF3FF] text-[#17213A] font-bold"
                            : "text-[#69758C] hover:bg-[#F7F9FC]"
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <div className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#4F6EF7]" />}
                          <Icon className={cn("h-4.5 w-4.5 shrink-0", isActive ? "text-[#4F6EF7]" : "text-[#69758C]")} />
                          <span>{t(item.key)}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-[#E7EBF3]">
                <Button variant="secondary" size="sm" className="w-full justify-center" onClick={logout}>
                  <LogOut className="h-3.5 w-3.5 mr-1" />
                  {t("action.logout")}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Main Content Area */}
        <main className="cthr-content flex-1 p-3 sm:p-5 lg:p-6 bg-[#F7F9FC] pb-20 lg:pb-6">
          <Outlet />
        </main>
      </div>

      {/* Admin Mobile Floating Bottom Navigation */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8EDF7] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(23,33,58,0.08)] lg:hidden rounded-t-[20px]">
        <div className={cn("grid h-16 items-center max-w-md mx-auto px-2", role === "accountant" ? "grid-cols-3" : "grid-cols-4")}>
          <NavLink
            to="/admin"
            end
            className={({ isActive }) =>
              cn(
                "flex min-h-[48px] flex-col items-center justify-center py-1 text-[11px] font-bold transition-all select-none active:scale-95",
                isActive ? "text-[#4F6EF7]" : "text-[#69758C] hover:text-[#17213A]"
              )
            }
          >
            <LayoutDashboard className="h-5 w-5 mb-0.5" />
            <span>Home</span>
          </NavLink>

          {role === "accountant" ? (
            <>
              <NavLink
                to="/admin/payroll"
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[48px] flex-col items-center justify-center py-1 text-[11px] font-bold transition-all select-none active:scale-95",
                    isActive ? "text-[#4F6EF7]" : "text-[#69758C] hover:text-[#17213A]"
                  )
                }
              >
                <Calculator className="h-5 w-5 mb-0.5" />
                <span>Payroll</span>
              </NavLink>

              <NavLink
                to="/admin/employees"
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[48px] flex-col items-center justify-center py-1 text-[11px] font-bold transition-all select-none active:scale-95",
                    isActive ? "text-[#4F6EF7]" : "text-[#69758C] hover:text-[#17213A]"
                  )
                }
              >
                <Users className="h-5 w-5 mb-0.5" />
                <span>Employees</span>
              </NavLink>
            </>
          ) : (
            <>
              <NavLink
                to="/admin/approvals"
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[48px] flex-col items-center justify-center py-1 text-[11px] font-bold transition-all select-none active:scale-95",
                    isActive ? "text-[#4F6EF7]" : "text-[#69758C] hover:text-[#17213A]"
                  )
                }
              >
                <CalendarCheck className="h-5 w-5 mb-0.5" />
                <span>Work</span>
              </NavLink>

              <NavLink
                to="/admin/leave"
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[48px] flex-col items-center justify-center py-1 text-[11px] font-bold transition-all select-none active:scale-95",
                    isActive ? "text-[#4F6EF7]" : "text-[#69758C] hover:text-[#17213A]"
                  )
                }
              >
                <FileSpreadsheet className="h-5 w-5 mb-0.5" />
                <span>Leave & OT</span>
              </NavLink>

              <NavLink
                to="/admin/admin-account"
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[48px] flex-col items-center justify-center py-1 text-[11px] font-bold transition-all select-none active:scale-95",
                    isActive ? "text-[#4F6EF7]" : "text-[#69758C] hover:text-[#17213A]"
                  )
                }
              >
                <Settings className="h-5 w-5 mb-0.5" />
                <span>Profile</span>
              </NavLink>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
