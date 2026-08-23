import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User, UserRole } from "@/types/domain";
import { useDbStore } from "@/stores/dbStore";
import { translate } from "@/i18n/translations";
import { useI18nStore } from "@/stores/i18nStore";
import { isBuiltInDemoUsername } from "@/data/seedUserIds";
import { sharedApiLogin, sharedApiQuickLogin, setSharedMemoryToken } from "@/lib/sharedApi";

type AuthState = {
  token: string | null;
  userId: string | null;
  role: UserRole | null;
  name: string | null;
  login: (username: string, password: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  quickLogin: (role: "admin" | "employee") => Promise<{ ok: true } | { ok: false; message: string }>;
  logout: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    set => ({
      token: null,
      userId: null,
      role: null,
      name: null,

      login: async (username, password) => {
        setSharedMemoryToken(null);
        const lang = useI18nStore.getState().lang;
        try {
          const result = await sharedApiLogin(username, password);
          if (!result.ok || !result.user) {
            return { ok: false, message: result.message || translate(lang, "auth.error") };
          }
          const user = result.user;
          if (isBuiltInDemoUsername(username)) {
            useDbStore.getState().clearBuiltInDemoData();
          }
          const token = result.token || `t_${user.id}_${Date.now()}`;
          setSharedMemoryToken(token);
          set({ token, userId: user.id, role: user.role, name: user.name });
          return { ok: true };
        } catch (err: unknown) {
          const status = (err as { status?: number })?.status;
          const code = (err as { code?: string })?.code;

          let message = "";
          if (status === 401 || code === "INVALID_CREDENTIALS") {
            message = translate(lang, "auth.error");
          } else if (status === 429 || code === "rate_limit" || code === "RATE_LIMIT_EXCEEDED") {
            message = translate(lang, "auth.rateLimited");
          } else if (code === "locked" || code === "ACCOUNT_LOCKED") {
            message = translate(lang, "auth.accountLocked");
          } else if (status === 403 || code === "CSRF_ORIGIN_FORBIDDEN") {
            message = translate(lang, "auth.forbiddenOrigin");
          } else if (status === 400 || code === "INVALID_REQUEST_BODY") {
            message = translate(lang, "auth.invalidRequest");
          } else if (status && status >= 500) {
            message = translate(lang, "auth.serverError");
          } else if (err instanceof TypeError && (err.message.includes("fetch") || err.message.includes("network") || err.message.includes("Failed to fetch"))) {
            message = translate(lang, "auth.networkError");
          } else if (err instanceof Error && err.message && !err.message.startsWith("HTTP ")) {
            message = err.message;
          } else {
            message = translate(lang, "auth.error");
          }
          return { ok: false, message };
        }
      },

      quickLogin: async role => {
        setSharedMemoryToken(null);
        const lang = useI18nStore.getState().lang;
        try {
          const result = await sharedApiQuickLogin(role);
          if (!result.ok || !result.user || !result.token) return { ok: false, message: translate(lang, "auth.quickLogin.error") };
          setSharedMemoryToken(result.token);
          set({ token: result.token, userId: result.user.id, role: result.user.role, name: result.user.name });
          return { ok: true };
        } catch (error) {
          return { ok: false, message: translate(lang, "auth.quickLogin.error") };
        }
      },

      logout: () => {
        setSharedMemoryToken(null);
        set({ token: null, userId: null, role: null, name: null });
      },
    }),
    {
      name: "am_auth_v1",
      partialize: s => ({ token: s.token, userId: s.userId, role: s.role, name: s.name }),
      onRehydrateStorage: () => state => {
        if (state?.token) {
          setSharedMemoryToken(state.token);
        }
      },
    },
  ),
);

let isHandlingSessionExpired = false;

export function handleSessionExpired() {
  if (isHandlingSessionExpired) return;
  isHandlingSessionExpired = true;

  try {
    setSharedMemoryToken(null);
    useAuthStore.getState().logout();
    try {
      localStorage.removeItem("am_auth_v1");
      sessionStorage.removeItem("am_auth_v1");
      sessionStorage.removeItem("am_auth_token");
    } catch {
      // Ignore
    }

    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = "/login?reason=session_expired";
    }
  } finally {
    setTimeout(() => {
      isHandlingSessionExpired = false;
    }, 1000);
  }
}

export function getAuthUser(): User | undefined {
  const { userId } = useAuthStore.getState();
  if (!userId) return undefined;
  return useDbStore.getState().getUserById(userId);
}
