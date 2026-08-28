import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Calendar, ChevronDown, Clock, Eye, EyeOff, Lock, Moon, Shield, Sparkles, Sun, User, Zap } from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Dialog from "@/components/ui/Dialog";
import { useAuthStore } from "@/stores/authStore";
import { useTheme } from "@/hooks/useTheme";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";
import { getQuickLoginStatus } from "@/lib/sharedApi";
import CthrLogo from "@/components/common/CthrLogo";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const { token, role } = useAuthStore();
  const { lang, toggleLang } = useI18nStore();
  const t = useT();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quickLoginEnabled, setQuickLoginEnabled] = useState(false);

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotUsername, setForgotUsername] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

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

  useEffect(() => {
    let active = true;
    getQuickLoginStatus()
      .then(result => { if (active) setQuickLoginEnabled(result.enabled === true); })
      .catch(() => { if (active) setQuickLoginEnabled(false); });
    return () => { active = false; };
  }, []);

  const handleQuickLogin = async (quickRole: "admin" | "employee") => {
    setError(null);
    setLoading(true);
    try {
      const result = await useAuthStore.getState().quickLogin(quickRole);
      if (result.ok === false) {
        setError(result.message);
        return;
      }
      navigate(quickRole === "admin" ? "/admin" : "/app", { replace: true });
    } finally {
      setLoading(false);
    }
  };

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

  if (token) return <Navigate to={from ?? (["owner", "admin", "accountant"].includes(role ?? "") ? "/admin" : "/app")} replace />;

  const langLabel = lang === "th" ? "ไทย" : lang === "zh" ? "中文" : "English";
  const langFlag = lang === "th" ? "🇹🇭" : lang === "zh" ? "🇨🇳" : "🇺🇸";

  return (
    <div className="min-h-screen w-full bg-[#F7F9FF] text-[#14213D] relative overflow-hidden flex items-center justify-center p-3 sm:p-6 lg:p-10 font-sans select-none">
      {/* Ambient Gradient Blobs (Strictly pointer-events-none) */}
      <div className="absolute top-[-10%] left-[-5%] w-[550px] h-[550px] rounded-full bg-[#4F6EF7]/10 blur-[120px] pointer-events-none select-none" />
      <div className="absolute bottom-[-10%] right-[-5%] w-[650px] h-[650px] rounded-full bg-[#7C5CF5]/10 blur-[130px] pointer-events-none select-none" />
      <div className="absolute top-[35%] left-[25%] w-[450px] h-[450px] rounded-full bg-[#38CFA6]/8 blur-[110px] pointer-events-none select-none" />

      {/* Main Asymmetric Container (1400px Max Width) */}
      <div className="w-full max-w-[1400px] rounded-[32px] bg-white/75 backdrop-blur-2xl border border-[#E7EBF5] shadow-[0_24px_80px_rgba(20,33,61,0.07)] overflow-hidden flex flex-col lg:flex-row min-h-[720px] lg:min-h-[780px] relative z-10">
        
        {/* Left App Experience Area (Desktop ~60% Width) */}
        <div className="hidden lg:flex lg:w-[60%] bg-gradient-to-br from-[#F4F7FF] via-[#F8FAFF] to-[#F5F2FF] p-8 lg:p-12 flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E7EBF5] relative overflow-hidden">
          
          {/* Top Bar: Brand Logo, Badge & Theme/Language Controls */}
          <div className="flex items-center justify-between z-10">
            <div className="flex items-center gap-3">
              <CthrLogo size="md" showText={true} showTagline={false} />
              <span className="px-3 py-1 rounded-full bg-[#4F6EF7]/10 text-[#4F6EF7] text-[11px] font-extrabold tracking-wider uppercase border border-[#4F6EF7]/20 shadow-2xs">
                CITY WORK V1
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleLang}
                className="h-10 px-4 rounded-2xl border border-[#E7EBF5] bg-white text-xs font-bold text-[#14213D] flex items-center gap-2 hover:bg-[#F4F7FF] transition cursor-pointer shadow-2xs"
              >
                <span>{langFlag}</span>
                <span>{langLabel}</span>
              </button>
              <button
                type="button"
                id="theme-toggle-btn"
                onClick={toggleTheme}
                className="h-10 w-10 rounded-2xl border border-[#E7EBF5] bg-white flex items-center justify-center text-[#6F7C98] hover:bg-[#F4F7FF] transition cursor-pointer shadow-2xs"
                aria-label="Toggle theme"
              >
                {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-500" />}
              </button>
            </div>
          </div>

          {/* Heading & Subtitle */}
          <div className="mt-6 mb-2 z-10">
            <h1 className="text-[38px] lg:text-[44px] font-black tracking-tight text-[#14213D] leading-[1.25]">
              {t("auth.loginHeroTitle")} <span className="inline-block animate-bounce-slow">✨</span>
            </h1>
            <p className="mt-3 text-base lg:text-lg font-semibold text-[#6F7C98]">
              {t("auth.loginHeroSub")}
            </p>
          </div>

          {/* CTHR Daily Work Experience Stage (App UI Cards + Mini Mascot + Lifestyle Badges) */}
          <div className="relative my-4 flex flex-col justify-center items-center w-full max-w-[540px] mx-auto z-10 flex-1">
            
            {/* Background Soft Glow Aura */}
            <div className="absolute w-96 h-96 rounded-full bg-[#4F6EF7]/12 blur-3xl pointer-events-none select-none" />

            {/* App UI Card 1: Check In Widget */}
            <div className="w-full bg-white/95 backdrop-blur-md rounded-[24px] p-4 border border-[#38CFA6]/30 shadow-xl shadow-[#38CFA6]/10 flex items-center justify-between pointer-events-none select-none animate-float-slow transform -rotate-1 relative z-20 mb-3.5">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-[#E6F8F3] text-[#0D9488] flex items-center justify-center font-bold text-xl shadow-2xs">
                  ⏰
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#38CFA6] animate-ping" />
                    <span className="text-xs font-extrabold text-[#0D9488] uppercase tracking-wide">{t("auth.checkInToday")}</span>
                  </div>
                  <div className="text-base font-black text-[#14213D] mt-0.5">
                    08:27 <span className="text-xs font-bold text-[#38CFA6] ml-1">{t("auth.checkedIn")}</span>
                  </div>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#E6F8F3] text-[#0D9488] text-xs font-bold">
                📍 Bangkok HQ
              </span>
            </div>

            {/* App UI Card 2: Leave Approval Widget with MINI MASCOT sitting on it */}
            <div className="w-full bg-white/95 backdrop-blur-md rounded-[24px] p-4 border border-[#7C5CF5]/30 shadow-xl shadow-[#7C5CF5]/10 flex items-center justify-between pointer-events-none select-none animate-bounce-slow transform rotate-1 relative z-30 mb-3.5">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-[#F0ECFE] text-[#7C5CF5] flex items-center justify-center font-bold text-xl shadow-2xs">
                  🏖️
                </div>
                <div>
                  <div className="text-xs font-extrabold text-[#7C5CF5] uppercase tracking-wide">{t("nav.leave")}</div>
                  <div className="text-base font-black text-[#14213D] mt-0.5">
                    Annual Leave <span className="text-xs font-bold text-[#7C5CF5] ml-1">{t("auth.leaveApproved")}</span>
                  </div>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#F0ECFE] text-[#7C5CF5] text-xs font-bold">
                3 Days Full Pay
              </span>

              {/* Mini Mascot Badge (15-20% Scale) Sitting on Card */}
              <div className="absolute -top-6 -right-3 pointer-events-none select-none flex items-center gap-1.5 bg-[#4F6EF7] text-white px-3 py-1.5 rounded-full shadow-lg shadow-[#4F6EF7]/30 border-2 border-white transform rotate-6">
                <div className="h-5 w-5 rounded-full bg-white text-[#4F6EF7] flex items-center justify-center font-black text-xs">C</div>
                <span className="text-[11px] font-extrabold">{t("auth.happyWork")}</span>
              </div>
            </div>

            {/* App UI Dual Grid: Payroll & OT Widgets */}
            <div className="grid grid-cols-2 gap-3.5 w-full relative z-20">
              
              {/* Card 3A: Payroll Ready Widget */}
              <div className="bg-white/95 backdrop-blur-md rounded-[24px] p-4 border border-[#FF9E7A]/30 shadow-xl shadow-[#FF9E7A]/10 flex items-center gap-3 pointer-events-none select-none animate-float-slow">
                <div className="h-10 w-10 rounded-xl bg-[#FFF2ED] text-[#E05638] flex items-center justify-center font-bold text-lg shrink-0">
                  💸
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-[#E05638] uppercase tracking-wide">{t("nav.payroll")}</div>
                  <div className="text-xs font-black text-[#14213D] truncate">{t("auth.payrollReady")}</div>
                </div>
              </div>

              {/* Card 3B: OT Counter Widget */}
              <div className="bg-white/95 backdrop-blur-md rounded-[24px] p-4 border border-[#F8C95C]/40 shadow-xl shadow-[#F8C95C]/10 flex items-center gap-3 pointer-events-none select-none animate-bounce-slow">
                <div className="h-10 w-10 rounded-xl bg-[#FEF8E7] text-[#B45309] flex items-center justify-center font-bold text-lg shrink-0">
                  ⚡
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-[#B45309] uppercase tracking-wide">{t("nav.overtime")}</div>
                  <div className="text-xs font-black text-[#14213D] truncate">OT +1.5 hr</div>
                </div>
              </div>

            </div>

            {/* Soft Lifestyle Floating Elements (pointer-events-none) */}
            <div className="absolute -left-6 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-2xl bg-white/90 backdrop-blur-md border border-[#E7EBF5] text-xs font-bold text-[#14213D] shadow-md flex items-center gap-2 pointer-events-none select-none animate-float-slow">
              <span>☕ Coffee Ready</span>
            </div>
            <div className="absolute -right-4 bottom-2 px-3 py-1.5 rounded-2xl bg-white/90 backdrop-blur-md border border-[#E7EBF5] text-xs font-bold text-[#14213D] shadow-md flex items-center gap-2 pointer-events-none select-none animate-bounce-slow">
              <span>📱 Mobile App</span>
            </div>

          </div>

          {/* Bottom Footer Details */}
          <div className="grid grid-cols-3 gap-3 w-full mt-auto pt-2 z-10">
            <div className="bg-white/80 border border-[#E7EBF5] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
              <span className="text-base">⚡</span>
              <span className="text-xs font-bold text-[#14213D]">{t("auth.fastMobile")}</span>
            </div>
            <div className="bg-white/80 border border-[#E7EBF5] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
              <span className="text-base">🔒</span>
              <span className="text-xs font-bold text-[#14213D]">{t("auth.secureCloud")}</span>
            </div>
            <div className="bg-white/80 border border-[#E7EBF5] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
              <span className="text-base">🇹🇭</span>
              <span className="text-xs font-bold text-[#14213D]">{t("auth.thaiWorkplace")}</span>
            </div>
          </div>

          <div className="mt-4 text-[11px] text-[#6F7C98] z-10 font-semibold">
            © 2026 CTHR CITY WORK V1. All rights reserved.
          </div>
        </div>

        {/* Right Floating Login Card Container (Desktop ~40% Width / Mobile 100% Width) */}
        <div className="w-full lg:w-[40%] bg-[#F7F9FF] lg:bg-transparent px-4 py-6 sm:p-8 lg:p-10 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col justify-center items-center relative z-10 min-h-[100dvh] lg:min-h-0 overflow-y-auto">
          
          {/* Mobile Ambient Glows (Pointer Events None) */}
          <div className="lg:hidden absolute inset-0 pointer-events-none overflow-hidden z-0">
            <div className="absolute top-0 left-0 w-72 h-72 bg-[#4F6EF7]/10 rounded-full blur-3xl" />
            <div className="absolute top-1/4 right-0 w-64 h-64 bg-[#7658F6]/10 rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-[#38CFA6]/10 rounded-full blur-3xl" />
          </div>

          {/* Mobile Only Rebuilt Header (Brand Tag & Language Switcher, No Duplicate Logo) */}
          <div className="lg:hidden w-full max-w-[420px] mb-3 relative z-10">
            <div className="flex items-center justify-between">
              {/* Left Brand Badge */}
              <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#4F6EF7]/15 to-[#7658F6]/15 text-[#4F6EF7] text-[11px] font-extrabold uppercase tracking-wide border border-[#4F6EF7]/20 whitespace-nowrap">
                CITY WORK V1
              </span>

              {/* Right Language Button (min 44px touch target) */}
              <button
                type="button"
                onClick={toggleLang}
                className="h-11 px-3.5 rounded-xl border border-[#E7EBF5] bg-white/90 backdrop-blur-md text-xs font-bold text-[#14213D] flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 active:scale-95 transition min-w-[44px] min-h-[44px]"
              >
                <span className="text-sm">{langFlag}</span>
                <span className="whitespace-nowrap font-bold">{langLabel}</span>
              </button>
            </div>
          </div>

          {/* Floating Glass Login Card (Width 420px max) */}
          <div className="w-full max-w-[420px] bg-white/95 backdrop-blur-[18px] rounded-[28px] border border-white/80 sm:border-[#E7EBF5] p-5 sm:p-8 shadow-xl shadow-[#4F6EF7]/8 relative z-10">
            
            {/* Login Header with Primary Official CTHR Logo */}
            <div className="text-center mb-5 sm:mb-6">
              {/* Centered Large Official CTHR Logo Lockup */}
              <div className="flex items-center justify-center mb-4 overflow-visible">
                <CthrLogo size={40} showText={true} showTagline={false} className="justify-center overflow-visible" />
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-[#14213D] tracking-tight flex items-center justify-center gap-2">
                <span>{t("auth.welcomeBack")}</span>
                <span className="text-lg sm:text-xl">👋</span>
              </h2>
              <p className="text-xs sm:text-sm font-bold text-[#6F7C98] mt-1">
                {t("auth.startWorkDay")}
              </p>

              {/* Work Status Pill */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F8F3] border border-[#38CFA6]/30 text-[#0D9488] text-[11px] font-bold mt-2.5">
                <span className="w-2 h-2 rounded-full bg-[#38CFA6] animate-pulse" />
                <span>{t("auth.readyForWork")}</span>
              </div>
            </div>

            {/* Session Expired Notice */}
            {sessionExpired && !error ? (
              <div
                id="session-expired-notice"
                className="mb-5 rounded-2xl border border-[#F8C95C]/60 bg-[#FEF8E7] p-3.5 text-xs font-bold text-[#B45309] text-center shadow-2xs"
              >
                {t("auth.sessionExpired")}
              </div>
            ) : null}

            {/* Login Error Notice */}
            {error ? (
              <div
                id="login-error-notice"
                className="mb-5 rounded-2xl border border-[#FF9E7A]/60 bg-[#FFF2ED] p-3.5 text-xs font-bold text-[#E05638] text-center shadow-2xs"
              >
                {error}
              </div>
            ) : null}

            <form
              id="login-form"
              className="space-y-4"
              onSubmit={async e => {
                e.preventDefault();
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
                  const curRole = useAuthStore.getState().role;
                  navigate(from ?? (curRole === "owner" || curRole === "admin" ? "/admin" : "/app"), { replace: true });
                } finally {
                  setLoading(false);
                }
              }}
            >
              {/* Account Input */}
              <div>
                <label className="block text-xs font-bold text-[#14213D] mb-1.5">
                  {t("auth.accountLabel")}
                </label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#6F7C98] pointer-events-none" />
                  <input
                    type="text"
                    id="login-username-input"
                    className="w-full h-[54px] sm:h-[58px] rounded-[16px] border border-[#E5EAF4] bg-[#F8FAFF] pl-12 pr-4 text-sm font-semibold text-[#14213D] placeholder:text-[#94A3B8] outline-none transition-all focus:bg-white focus:border-[#4F6EF7] focus:ring-4 focus:ring-[#4F6EF7]/12"
                    placeholder={t("auth.usernamePH")}
                    value={username}
                    onChange={e => handleInputChange("username", e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label className="block text-xs font-bold text-[#14213D] mb-1.5">
                  {t("auth.passwordLabel")}
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#6F7C98] pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    id="login-password-input"
                    className="w-full h-[54px] sm:h-[58px] rounded-[16px] border border-[#E5EAF4] bg-[#F8FAFF] pl-12 pr-12 text-sm font-semibold text-[#14213D] placeholder:text-[#94A3B8] outline-none transition-all focus:bg-white focus:border-[#4F6EF7] focus:ring-4 focus:ring-[#4F6EF7]/12"
                    placeholder={t("auth.passwordPH")}
                    value={password}
                    onChange={e => handleInputChange("password", e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6F7C98] hover:text-[#14213D] p-1.5 transition cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {/* Language Selector Selector */}
              <div>
                <label className="block text-xs font-bold text-[#14213D] mb-1.5">
                  {t("auth.langLabel")}
                </label>
                <button
                  type="button"
                  onClick={toggleLang}
                  className="w-full h-[54px] sm:h-[58px] rounded-[16px] border border-[#E5EAF4] bg-[#F8FAFF] px-4 flex items-center justify-between text-sm font-semibold text-[#14213D] hover:bg-white transition focus:outline-none focus:border-[#4F6EF7] focus:ring-4 focus:ring-[#4F6EF7]/12 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg leading-none">{langFlag}</span>
                    <span className="font-semibold text-[#14213D]">{langLabel}</span>
                  </div>
                  <ChevronDown className="h-5 w-5 text-[#6F7C98]" />
                </button>
              </div>

              {/* Remember Me & Forgot Password (Responsive Breakpoint at 390px) */}
              <div className="flex flex-col min-[390px]:flex-row items-start min-[390px]:items-center justify-between gap-2.5 min-[390px]:gap-0 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded-md border-[#E5EAF4] text-[#4F6EF7] focus:ring-[#4F6EF7]"
                  />
                  <span className="text-xs font-bold text-[#6F7C98] whitespace-nowrap">
                    {t("auth.rememberMe")}
                  </span>
                </label>
                <button
                  type="button"
                  id="forgot-password-link"
                  onClick={() => {
                    setForgotUsername(username || "ctk01");
                    setForgotMessage(null);
                    setShowForgotModal(true);
                  }}
                  className="text-xs font-extrabold text-[#4F6EF7] hover:text-[#7C5CF5] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {t("auth.forgotPasswordLink")}
                </button>
              </div>

              {/* Main Gradient Login CTA Button */}
              <button
                type="submit"
                id="login-submit-btn"
                disabled={loading}
                className="w-full h-[56px] rounded-[16px] bg-gradient-to-r from-[#4F6EF7] to-[#7658F6] hover:brightness-105 active:scale-[0.98] text-white font-extrabold text-base shadow-lg shadow-[#4F6EF7]/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer mt-2"
              >
                {loading ? (
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <>
                    <span className="whitespace-nowrap">{t("auth.loginBtn")}</span>
                    <ArrowRight className="h-5 w-5 shrink-0" />
                  </>
                )}
              </button>
            </form>

            {/* City Work Brand Feature Strip */}
            <div className="mt-5 p-2.5 rounded-2xl bg-[#F8FAFF] border border-[#E7EBF5] flex items-center justify-between text-[11px] font-bold text-[#6F7C98] px-3 select-none">
              <div className="flex items-center gap-1.5 text-[#4F6EF7]">
                <Clock className="h-3.5 w-3.5" />
                <span>Check-in</span>
              </div>
              <div className="h-3 w-[1px] bg-[#E7EBF5]" />
              <div className="flex items-center gap-1.5 text-[#38CFA6]">
                <Calendar className="h-3.5 w-3.5" />
                <span>Leave</span>
              </div>
              <div className="h-3 w-[1px] bg-[#E7EBF5]" />
              <div className="flex items-center gap-1.5 text-[#7C5CF5]">
                <Zap className="h-3.5 w-3.5" />
                <span>OT</span>
              </div>
              <div className="h-3 w-[1px] bg-[#E7EBF5]" />
              <div className="flex items-center gap-1.5 text-[#F59E0B]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Payroll</span>
              </div>
            </div>

            {/* Quick Login Options for Preview */}
            {quickLoginEnabled && (
              <div id="quick-login-panel" className="mt-4 pt-4 border-t border-[#E7EBF5] text-center">
                <div className="relative flex py-1 items-center justify-center mb-3">
                  <div className="grow border-t border-[#E7EBF5]"></div>
                  <span className="shrink mx-3 text-xs font-bold text-[#6F7C98]">Quick Preview Roles</span>
                  <div className="grow border-t border-[#E7EBF5]"></div>
                </div>
                <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => handleQuickLogin("admin")}
                    className="h-11 min-h-[44px] rounded-[14px] border border-[#4F6EF7]/30 bg-[#F4F7FF] px-3 text-xs font-bold text-[#4F6EF7] hover:bg-[#EEF3FF] transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs w-full"
                  >
                    <Shield className="h-4 w-4 text-[#4F6EF7] shrink-0" />
                    <span className="whitespace-nowrap">Admin Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickLogin("employee")}
                    className="h-11 min-h-[44px] rounded-[14px] border border-[#38CFA6]/30 bg-[#E6F8F3] px-3 text-xs font-bold text-[#0D9488] hover:bg-[#D4F4EB] transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs w-full"
                  >
                    <User className="h-4 w-4 text-[#0D9488] shrink-0" />
                    <span className="whitespace-nowrap">Employee Preview</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={showForgotModal}
        title={t("auth.forgotPasswordTitle")}
        description={t("auth.forgotPasswordDesc")}
        onClose={() => setShowForgotModal(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowForgotModal(false)}>
              {t("action.close")}
            </Button>
            <Button
              variant="primary"
              disabled={forgotLoading || !forgotUsername.trim() || !forgotNewPassword || !forgotConfirmPassword}
              onClick={async () => {
                setForgotError(null);
                setForgotMessage(null);

                if (forgotNewPassword.length < 6) {
                  setForgotError(t("auth.passwordMinLength"));
                  return;
                }
                if (forgotNewPassword !== forgotConfirmPassword) {
                  setForgotError(t("auth.passwordMismatch"));
                  return;
                }

                setForgotLoading(true);
                try {
                  const res = await fetch("/api/auth/reset-password", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      username: forgotUsername.trim(),
                      newPassword: forgotNewPassword,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok || !data.ok) {
                    setForgotError(data.message || t("auth.forgotPasswordTip"));
                  } else {
                    setForgotMessage(t("auth.resetSuccess"));
                    setUsername(forgotUsername.trim());
                    setForgotNewPassword("");
                    setForgotConfirmPassword("");
                  }
                } catch {
                  setForgotError(t("auth.forgotPasswordTip"));
                } finally {
                  setForgotLoading(false);
                }
              }}
            >
              {forgotLoading ? t("action.loading") : t("action.confirm")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 p-4 text-sm">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 text-xs leading-relaxed">
            {t("auth.forgotPasswordTip")}
          </div>

          <div>
            <label htmlFor="forgot-username-input" className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              {t("auth.username")}
            </label>
            <Input
              id="forgot-username-input"
              value={forgotUsername}
              onChange={e => setForgotUsername(e.target.value)}
              placeholder={t("auth.usernamePH")}
            />
          </div>

          <div>
            <label htmlFor="forgot-new-password" className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              {t("auth.newPassword")}
            </label>
            <Input
              id="forgot-new-password"
              type="password"
              value={forgotNewPassword}
              onChange={e => setForgotNewPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <div>
            <label htmlFor="forgot-confirm-password" className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              {t("auth.confirmNewPassword")}
            </label>
            <Input
              id="forgot-confirm-password"
              type="password"
              value={forgotConfirmPassword}
              onChange={e => setForgotConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {forgotError && (
            <div className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
              {forgotError}
            </div>
          )}

          {forgotMessage && (
            <div className="rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {forgotMessage}
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}
