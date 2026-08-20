import { useEffect, useRef, useState, useCallback } from "react";
import { RefreshCw, CheckCircle2, AlertTriangle } from "lucide-react";
import { BUILD_ID, APP_VERSION } from "@/version";
import { useT } from "@/i18n/useT";
import { triggerServiceWorkerUpdate, clearAppShellCaches } from "@/pwa/registerServiceWorker";

type SyncStatus = "idle" | "updating" | "just_updated" | "update_failed";

const RELOAD_GUARD_PREFIX = "cthr_sync_attempt_";
const RELOAD_COOLDOWN_MS = 60000; // 60s cooldown between auto-reloads

export default function VersionSyncManager() {
  const t = useT();
  const [status, setStatus] = useState<SyncStatus>("idle");
  const lastCheckTimeRef = useRef<number>(0);
  const isUpdatingRef = useRef<boolean>(false);

  const performUpdate = useCallback(async (serverBuildId: string) => {
    if (isUpdatingRef.current) return;

    // RELOAD_GUARD #1: Do not auto-reload in dev mode
    if (import.meta.env.DEV) {
      console.log(`[VersionSync] Dev mode active - skipping auto-reload for server build: ${serverBuildId}`);
      return;
    }

    // RELOAD_GUARD #2: Strict max 1 auto-reload per server build version cycle
    const guardKey = `${RELOAD_GUARD_PREFIX}${serverBuildId}`;
    let previousAttempts = 0;
    try {
      previousAttempts = parseInt(sessionStorage.getItem(guardKey) || "0", 10);
    } catch {
      // ignore storage access errors
    }

    if (previousAttempts >= 1) {
      console.warn(
        `[VersionSync] RELOAD_GUARD: Max auto-reload limit reached (count=${previousAttempts}) for build ${serverBuildId}. Suppressing reload loop.`
      );
      setStatus("idle");
      return;
    }

    // RELOAD_GUARD #3: Minimum cooldown interval (60s)
    try {
      const lastReloadTime = parseInt(sessionStorage.getItem("cthr_last_reload_time") || "0", 10);
      if (Date.now() - lastReloadTime < RELOAD_COOLDOWN_MS) {
        console.warn("[VersionSync] RELOAD_GUARD: Cooldown active (<60s since last reload). Suppressing reload.");
        return;
      }
    } catch {
      // ignore
    }

    isUpdatingRef.current = true;
    setStatus("updating");
    console.log(`[VersionSync] Stale build detected: current=${BUILD_ID}, server=${serverBuildId}. Synchronizing (attempt 1/1)...`);

    try {
      try {
        sessionStorage.setItem(guardKey, "1");
        sessionStorage.setItem("cthr_last_reload_time", Date.now().toString());
        sessionStorage.setItem("cthr_just_updated", "true");
      } catch {
        // ignore sessionStorage errors
      }

      // 1. Tell Service Worker to skipWaiting & claim clients
      await triggerServiceWorkerUpdate();

      // 2. Clear app shell/static caches only (localStorage and DB remain untouched)
      await clearAppShellCaches();

      // 3. Brief visual buffer for smooth user feedback, then reload
      setTimeout(() => {
        window.location.reload();
      }, 700);

      // 4. Set fallback if reload takes longer than 4.5 seconds
      setTimeout(() => {
        if (isUpdatingRef.current) {
          setStatus("update_failed");
        }
      }, 4500);
    } catch (err) {
      console.error("[VersionSync] Update error:", err);
      setStatus("update_failed");
    }
  }, []);

  const checkVersion = useCallback(async () => {
    const now = Date.now();
    // Throttle checks to at most once every 30 seconds
    if (now - lastCheckTimeRef.current < 30000 || isUpdatingRef.current) {
      return;
    }
    lastCheckTimeRef.current = now;

    try {
      const response = await fetch(`/api/health/version?_t=${now}`, {
        method: "GET",
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      });

      if (!response.ok) {
        return;
      }

      const data = await response.json();
      const serverBuildId = data.buildId || data.build;

      if (serverBuildId && serverBuildId === BUILD_ID) {
        // Versions match! Clean up any old reload attempt markers from previous builds
        try {
          Object.keys(sessionStorage).forEach(k => {
            if (k.startsWith(RELOAD_GUARD_PREFIX) && k !== `${RELOAD_GUARD_PREFIX}${serverBuildId}`) {
              sessionStorage.removeItem(k);
            }
          });
        } catch {
          // ignore
        }
        return;
      }

      if (serverBuildId && serverBuildId !== BUILD_ID) {
        console.warn(`[VersionSync] Client build (${BUILD_ID}) != Server build (${serverBuildId})`);
        await performUpdate(serverBuildId);
      }
    } catch (err) {
      // Offline or network error - ignore to prevent disturbing user
      console.debug("[VersionSync] Version check skipped:", err);
    }
  }, [performUpdate]);

  useEffect(() => {
    // 1. Check if we just completed an update
    try {
      if (sessionStorage.getItem("cthr_just_updated") === "true") {
        sessionStorage.removeItem("cthr_just_updated");
        setStatus("just_updated");
        const timer = setTimeout(() => {
          setStatus("idle");
        }, 3500);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore
    }

    // 2. Check version immediately on app startup
    checkVersion();

    // 3. Foreground / Resume / Visibility change listeners
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkVersion();
      }
    };

    const handleFocus = () => {
      checkVersion();
    };

    const handleOnline = () => {
      checkVersion();
    };

    // 4. Periodic background check every 5 minutes
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        checkVersion();
      }
    }, 5 * 60 * 1000);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      clearInterval(interval);
    };
  }, [checkVersion]);

  const handleManualReload = () => {
    try {
      clearAppShellCaches().finally(() => {
        window.location.reload();
      });
    } catch {
      window.location.reload();
    }
  };

  if (status === "idle") {
    return null;
  }

  return (
    <aside
      aria-label="System notification"
      className="fixed inset-x-0 top-0 z-[9999] pointer-events-none flex justify-center p-3 sm:p-4"
    >
      {/* Updating Toast */}
      {status === "updating" && (
        <div
          id="version-updating-banner"
          className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900/95 text-white shadow-xl backdrop-blur-md border border-slate-700/80 animate-in fade-in slide-in-from-top-4 duration-200"
        >
          <RefreshCw className="h-4 w-4 animate-spin text-blue-400 shrink-0" />
          <span className="text-sm font-medium tracking-wide">
            {t("version.newDetected")}
          </span>
        </div>
      )}

      {/* Just Updated Success Toast */}
      {status === "just_updated" && (
        <div
          id="version-updated-banner"
          className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-600/95 text-white shadow-lg backdrop-blur-md border border-emerald-500 animate-in fade-in slide-in-from-top-4 duration-200"
        >
          <CheckCircle2 className="h-4 w-4 text-white shrink-0" />
          <span className="text-xs sm:text-sm font-medium">
            {t("version.updated")} (v{APP_VERSION})
          </span>
        </div>
      )}

      {/* Update Fallback Banner */}
      {status === "update_failed" && (
        <div
          id="version-fallback-banner"
          className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-500 text-slate-950 shadow-xl border border-amber-400 animate-in fade-in slide-in-from-top-4"
        >
          <AlertTriangle className="h-5 w-5 text-slate-950 shrink-0" />
          <span className="text-xs sm:text-sm font-medium">
            {t("version.updateFailed")}
          </span>
          <button
            type="button"
            onClick={handleManualReload}
            className="px-3 py-1 bg-slate-950 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {t("version.refreshToUpdate")}
          </button>
        </div>
      )}
    </aside>
  );
}
