let globalUpdateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
let globalRegistration: ServiceWorkerRegistration | null = null;

export async function registerServiceWorker(options?: {
  onNeedRefresh?: () => void;
  onOfflineReady?: () => void;
}) {
  if (import.meta.env.DEV || !("serviceWorker" in navigator)) {
    return;
  }

  try {
    const { registerSW } = await import("virtual:pwa-register");
    globalUpdateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        console.log("[PWA] Service Worker detected updated assets.");
        if (options?.onNeedRefresh) {
          options.onNeedRefresh();
        } else if (globalUpdateSW) {
          globalUpdateSW(true);
        }
      },
      onOfflineReady() {
        console.log("[PWA] App is ready for offline caching.");
        options?.onOfflineReady?.();
      },
      onRegisteredSW(swUrl, r) {
        console.log("[PWA] Service Worker successfully registered:", swUrl);
        if (r) {
          globalRegistration = r;
          // Periodically check for updates every 30 minutes
          setInterval(() => {
            r.update().catch(err => console.warn("[PWA] Periodic SW update check error:", err));
          }, 30 * 60 * 1000);
        }
      },
      onRegisterError(error) {
        console.warn("[PWA] Service Worker registration failed:", error);
      },
    });
  } catch (err) {
    console.warn("[PWA] Failed to load virtual:pwa-register:", err);
  }
}

export async function triggerServiceWorkerUpdate(): Promise<boolean> {
  if (globalRegistration) {
    try {
      await globalRegistration.update();
      if (globalRegistration.waiting) {
        globalRegistration.waiting.postMessage({ type: "SKIP_WAITING" });
      }
    } catch (e) {
      console.warn("[PWA] Registration update failed:", e);
    }
  }
  if (globalUpdateSW) {
    try {
      await globalUpdateSW(false);
      return true;
    } catch (e) {
      console.warn("[PWA] globalUpdateSW failed:", e);
    }
  }
  return false;
}

export async function clearAppShellCaches(): Promise<void> {
  if ("caches" in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map(key => {
          console.log("[PWA] Deleting cache:", key);
          return window.caches.delete(key);
        })
      );
    } catch (e) {
      console.warn("[PWA] Error deleting caches:", e);
    }
  }
}
