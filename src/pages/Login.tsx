import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Moon, Sun } from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Card, CardContent } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useTheme } from "@/hooks/useTheme";
import LanguageToggle from "@/components/common/LanguageToggle";
import { useT } from "@/i18n/useT";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const { token, role } = useAuthStore();
  const t = useT();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize sessionExpired state strictly from URL query parameter
  const [sessionExpired, setSessionExpired] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("reason") === "session_expired";
    }
    return false;
  });

  const from = useMemo(() => {
    const s = (location.state as { from?: string } | null)?.from;
    return typeof s === "string" ? s : null;
  }, [location.state]);

  // Clean URL search param without re-triggering navigation
  const clearSessionExpiredParam = () => {
    if (typeof window !== "undefined" && window.location.search.includes("session_expired")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("reason");
      window.history.replaceState({}, document.title, url.pathname + (url.search || ""));
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("reason") === "session_expired") {
      setSessionExpired(true);
      setError(null);
    }
  }, [location.search]);

  const handleInputChange = (field: "username" | "password", value: string) => {
    if (field === "username") setUsername(value);
    if (field === "password") setPassword(value);

    // Typing resets stale session expired and login error states
    if (sessionExpired) {
      setSessionExpired(false);
      clearSessionExpiredParam();
    }
    if (error) {
      setError(null);
    }
  };

  if (token) return <Navigate to={from ?? (role === "owner" || role === "admin" ? "/admin" : "/app")} replace />;

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div
          className={`absolute -top-40 left-1/2 h-[560px] w-[560px] -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-300 ${
            isDark ? "bg-blue-600/15" : "bg-blue-500/10"
          }`}
        />
        <div
          className={`absolute -bottom-48 right-[-180px] h-[560px] w-[560px] rounded-full blur-3xl transition-opacity duration-300 ${
            isDark ? "bg-emerald-600/15" : "bg-emerald-500/10"
          }`}
        />
      </div>

      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-8 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:gap-12 lg:py-16">
        {/* Left Hero Section */}
        <div className="lg:w-[48%] flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-2">
            <img
              src="/cthr-logo-v2.1.png"
              alt="CTHR Logo"
              className="h-14 w-14 rounded-2xl shadow-md border border-slate-200/80 dark:border-slate-800 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-xs backdrop-blur-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" />
              {t("app.title")}
            </div>
          </div>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl lg:text-4xl leading-tight">
            {t("auth.hero.title")}
            <span className="mt-2 block text-xl sm:text-2xl lg:text-3xl font-semibold text-slate-600 dark:text-slate-400 leading-snug">
              {t("auth.hero.sub")}
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-[24px] text-slate-600 dark:text-slate-400 sm:text-base">
            {t("auth.hero.desc")}
          </p>
        </div>

        {/* Right Login Form Section */}
        <div className="lg:w-[52%] max-w-md w-full mx-auto lg:mx-0">
          <div className="flex items-center justify-between pb-3">
            <div className="text-lg font-bold leading-7 text-slate-900 dark:text-slate-100">
              {t("auth.login")}
            </div>
            <div className="flex items-center gap-2">
              <LanguageToggle variant="secondary" />
              <button
                type="button"
                id="theme-toggle-btn"
                onClick={toggleTheme}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-700/60 transition active:scale-[0.99] select-none"
              >
                {isDark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-amber-500" />}
                <span>{t("auth.theme")}</span>
              </button>
            </div>
          </div>

          <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-md">
            <CardContent className="p-6 sm:p-7">
              {/* Separate State 1: SESSION_EXPIRED (Only shown when session expired AND no active login error) */}
              {sessionExpired && !error ? (
                <div
                  id="session-expired-notice"
                  className="mb-5 rounded-lg border border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200"
                >
                  {t("auth.sessionExpired")}
                </div>
              ) : null}

              {/* Separate State 2: LOGIN_ERROR (Only shown after failed login attempt) */}
              {error ? (
                <div
                  id="login-error-notice"
                  className="mb-5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs sm:text-sm font-medium text-rose-600 dark:text-rose-400"
                >
                  {error}
                </div>
              ) : null}

              <form
                id="login-form"
                className="grid gap-4 sm:gap-5"
                onSubmit={async e => {
                  e.preventDefault();
                  // Reset all previous error and session expired states before new attempt
                  setSessionExpired(false);
                  clearSessionExpiredParam();
                  setError(null);
                  setLoading(true);

                  try {
                    const res = await useAuthStore.getState().login(username.trim(), password);
                    if (res.ok === false) {
                      setError(res.message);
                      return;
                    }
                    const nextRole = useAuthStore.getState().role;
                    navigate(from ?? (nextRole === "admin" ? "/admin" : "/app"), { replace: true });
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                <div className="grid gap-1.5">
                  <label htmlFor="login-username-input" className="text-[13px] font-semibold leading-5 text-slate-700 dark:text-slate-300">
                    {t("auth.username")}
                  </label>
                  <Input
                    id="login-username-input"
                    value={username}
                    onChange={e => handleInputChange("username", e.target.value)}
                    placeholder={t("auth.usernamePH")}
                    autoComplete="username"
                    disabled={loading}
                  />
                </div>

                <div className="grid gap-1.5">
                  <label htmlFor="login-password-input" className="text-[13px] font-semibold leading-5 text-slate-700 dark:text-slate-300">
                    {t("auth.password")}
                  </label>
                  <Input
                    id="login-password-input"
                    value={password}
                    onChange={e => handleInputChange("password", e.target.value)}
                    placeholder={t("auth.passwordPH")}
                    type="password"
                    autoComplete="current-password"
                    disabled={loading}
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    id="login-submit-btn"
                    type="submit"
                    variant="primary"
                    disabled={loading}
                    className="w-full sm:w-auto min-w-32 h-10 font-medium"
                  >
                    <span>{t("auth.enter")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
