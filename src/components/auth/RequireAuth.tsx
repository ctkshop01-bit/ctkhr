import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { handleSessionExpired, useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { AlertTriangle, LogOut, RefreshCw } from "lucide-react";
import type { UserRole } from "@/types/domain";
import { useT } from "@/i18n/useT";

interface RequireAuthProps {
  role?: UserRole;
  allowedRoles?: UserRole[];
}

export default function RequireAuth({ role, allowedRoles }: RequireAuthProps) {
  const location = useLocation();
  const t = useT();
  const { token, role: currentRole } = useAuthStore();
  const loadSharedSnapshot = useDbStore(s => s.loadSharedSnapshot);
  const hasExistingData = useDbStore(s => (s.users && s.users.length > 0));
  const [snapshotReady, setSnapshotReady] = useState(() => hasExistingData);
  const [snapshotError, setSnapshotError] = useState<{ message: string; code: string } | null>(null);

  const isRoleAllowed = () => {
    if (!currentRole) return false;
    if (allowedRoles && allowedRoles.length > 0) {
      return allowedRoles.includes(currentRole);
    }
    if (role) {
      if (role === "employee") {
        return currentRole === "employee" || currentRole === "manager";
      }
      return currentRole === role;
    }
    return true;
  };

  const allowed = isRoleAllowed();

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    async function syncSharedSnapshot() {
      if (!token) {
        if (!cancelled) {
          setSnapshotReady(false);
        }
        return;
      }

      if (!allowed) {
        if (!cancelled) {
          setSnapshotReady(false);
        }
        return;
      }

      try {
        setSnapshotError(null);
        await loadSharedSnapshot();
        if (!cancelled) {
          setSnapshotReady(true);
        }
      } catch (err: unknown) {
        const is401 =
          (err as { status?: number })?.status === 401 ||
          (err as { code?: string })?.code === "UNAUTHORIZED_SESSION" ||
          (err instanceof Error && (err.message.includes("Unauthorized") || err.message.includes("session")));

        if (is401) {
          console.warn("[RequireAuth] Session invalid or expired (401). Redirecting to login.");
          handleSessionExpired();
          return;
        }

        const message = err instanceof Error ? err.message : "Failed to load shared data";
        console.error("[RequireAuth_Snapshot_Load_Error]", { timestamp: new Date().toISOString(), error: message });
        if (!cancelled) {
          const storeHasUsers = (useDbStore.getState().users || []).length > 0;
          if (!storeHasUsers) {
            setSnapshotError({ message, code: "SNAPSHOT_LOAD_FAILED" });
            setSnapshotReady(false);
          }
          if (attempts < 4) {
            attempts++;
            const delay = Math.min(10000, Math.pow(2, attempts) * 1000);
            retryTimer = setTimeout(() => {
              void syncSharedSnapshot();
            }, delay);
          }
        }
      }
    }

    if (!hasExistingData) {
      setSnapshotReady(false);
    }
    void syncSharedSnapshot();

    return () => {
      cancelled = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
      }
    };
  }, [allowed, hasExistingData, loadSharedSnapshot, token]);

  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!allowed) return <Navigate to={currentRole === "owner" || currentRole === "admin" ? "/admin" : "/app"} replace />;

  if (snapshotError && !snapshotReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-center text-zinc-100">
        <div className="w-full max-w-md rounded-2xl border border-rose-900/50 bg-rose-950/20 p-6 shadow-xl backdrop-blur-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-900/30 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="mt-4 text-lg font-semibold text-rose-200">{t("common.sharedDataError")}</div>
          <p className="mt-2 text-sm text-zinc-400">{snapshotError.message}</p>
          <div className="mt-2 text-xs font-mono text-zinc-500">Error Code: {snapshotError.code}</div>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSnapshotError(null);
                setSnapshotReady(false);
                void loadSharedSnapshot()
                  .then(() => setSnapshotReady(true))
                  .catch(err => {
                    const is401 =
                      (err as { status?: number })?.status === 401 ||
                      (err as { code?: string })?.code === "UNAUTHORIZED_SESSION" ||
                      (err instanceof Error && (err.message.includes("Unauthorized") || err.message.includes("session")));
                    if (is401) {
                      handleSessionExpired();
                      return;
                    }
                    const message = err instanceof Error ? err.message : t("common.sharedDataRetryError");
                    setSnapshotError({ message, code: "SNAPSHOT_RETRY_FAILED" });
                  });
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-rose-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t("action.retry")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleSessionExpired();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t("action.relogin")}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!snapshotReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-center text-zinc-100">
        <div className="flex items-center gap-3 rounded-full border border-zinc-800 bg-zinc-900/60 px-5 py-3 text-sm text-zinc-300 shadow-lg backdrop-blur-sm">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          <span>{t("action.loading")}</span>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
