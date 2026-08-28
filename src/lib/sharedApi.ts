import type { AppDb, AuditLogItem } from "../types/domain.js";
import { handleSessionExpired } from "../stores/authStore.js";

async function readJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: unknown = null;
  if (text && text.trim()) {
    try {
      parsed = JSON.parse(text);
    } catch {
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}: ${res.statusText || "Server Error"}`);
        (err as unknown as { status?: number }).status = res.status;
        throw err;
      }
      throw new Error(`Invalid JSON response (${res.status}): ${text.slice(0, 100)}`);
    }
  }

  if (!res.ok) {
    let msg = `HTTP ${res.status}: ${res.statusText || "Request failed"}`;
    if (parsed && typeof parsed === "object" && parsed !== null && "message" in parsed && typeof (parsed as { message?: string }).message === "string") {
      msg = (parsed as { message: string }).message;
    }
    const err = new Error(msg);
    (err as unknown as { status?: number; code?: string }).status = res.status;
    if (parsed && typeof parsed === "object" && parsed !== null && "code" in parsed && typeof (parsed as { code?: string }).code === "string") {
      (err as unknown as { status?: number; code?: string }).code = (parsed as { code: string }).code;
    }
    throw err;
  }

  return (parsed ?? {}) as T;
}

let inMemoryToken: string | null = null;

export function setSharedMemoryToken(token: string | null) {
  inMemoryToken = token;
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      if (token) {
        localStorage.setItem("am_auth_token", token);
      } else {
        localStorage.removeItem("am_auth_token");
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  let token = inMemoryToken;

  if (!token && typeof window !== "undefined" && window.localStorage) {
    try {
      token = localStorage.getItem("am_auth_token");
    } catch {
      // Ignore
    }
  }

  if (!token && typeof window !== "undefined" && window.localStorage) {
    try {
      const raw = localStorage.getItem("am_auth_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        token = parsed?.state?.token;
      }
    } catch {
      // Ignore parse errors
    }
  }

  if (token) {
    headers["authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export async function sharedApiMe() {
  const res = await fetch("/api/auth/me", {
    cache: "no-store",
    credentials: "include",
    headers: getAuthHeaders(),
  });
  return readJson<{ ok: boolean; user?: { id: string; role: string; name: string }; code?: string; message?: string }>(res);
}

type SharedCommandResponse<T> =
  | {
      ok: true;
      db?: AppDb;
      result: T;
    }
  | {
      ok: false;
      code?: string;
      message?: string;
    };

export const shared = {
  bootstrap: () =>
    fetch("/api/bootstrap", {
      cache: "no-store",
      credentials: "include",
      headers: {
        ...getAuthHeaders(),
      },
    }).then(readJson<{ initialized: boolean }>),
};

export async function importLocalDbToServer(db: unknown) {
  const res = await fetch("/api/bootstrap/import-local", {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ db }),
  });
  return readJson<{ ok: boolean }>(res);
}

export async function sharedApiLogin(username: string, password: string) {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await readJson<{ ok: boolean; user?: { id: string; role: "owner" | "admin" | "employee"; name: string }; token?: string; message?: string }>(res);
  if (data.ok && data.token) {
    setSharedMemoryToken(data.token);
  }
  return data;
}

export async function getQuickLoginStatus() {
  const res = await fetch("/api/auth/quick-login/status", { cache: "no-store", credentials: "include" });
  return readJson<{ enabled: boolean }>(res);
}

export async function sharedApiQuickLogin(role: "admin" | "employee") {
  const res = await fetch("/api/auth/quick-login", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role }),
  });
  const data = await readJson<{ ok: boolean; user?: { id: string; role: "admin" | "employee"; name: string }; token?: string; message?: string }>(res);
  if (data.ok && data.token) setSharedMemoryToken(data.token);
  return data;
}

let inFlightSnapshotPromise: Promise<{ ok: true; db: AppDb } | { ok: false; message?: string }> | null = null;

export function invalidateSnapshotCache() {
  inFlightSnapshotPromise = null;
}

export async function loadSharedSnapshot(explicitToken?: string, forceRefetch = false) {
  if (forceRefetch) {
    inFlightSnapshotPromise = null;
  }

  if (inFlightSnapshotPromise && !explicitToken) {
    return inFlightSnapshotPromise;
  }

  const fetchPromise = (async () => {
    try {
      const headers: Record<string, string> = {
        ...getAuthHeaders(),
      };
      if (explicitToken) {
        headers["authorization"] = `Bearer ${explicitToken}`;
      }

      let lastError: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch("/api/db/snapshot", {
            cache: "no-store",
            credentials: "include",
            headers,
          });

          // If session expired or unauthorized, do not retry
          if (res.status === 401 || res.status === 403) {
            return await readJson<{ ok: true; db: AppDb } | { ok: false; message?: string }>(res);
          }

          // If server returned 5xx, retry with delay
          if (!res.ok && res.status >= 500 && attempt < 2) {
            await new Promise(r => setTimeout(r, (attempt + 1) * 350));
            continue;
          }

          return await readJson<{ ok: true; db: AppDb } | { ok: false; message?: string }>(res);
        } catch (err) {
          lastError = err;
          // Network errors like "Failed to fetch" - retry if attempts remain
          if (attempt < 2) {
            await new Promise(r => setTimeout(r, (attempt + 1) * 350));
          }
        }
      }
      throw lastError || new Error("Failed to load snapshot after retries");
    } finally {
      if (!explicitToken) {
        inFlightSnapshotPromise = null;
      }
    }
  })();

  if (!explicitToken) {
    inFlightSnapshotPromise = fetchPromise;
  }

  return fetchPromise;
}

export async function loadAuditLogPage(page = 1, pageSize = 50) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  const res = await fetch(`/api/audit-logs?${params}`, {
    cache: "no-store",
    credentials: "include",
    headers: getAuthHeaders(),
  });
  if (res.status === 401) handleSessionExpired();
  return readJson<{ ok: true; items: AuditLogItem[]; page: number; pageSize: number; total: number; hasMore: boolean }>(res);
}

export async function runSharedCommand<T = unknown>(command: unknown) {
  inFlightSnapshotPromise = null;
  const res = await fetch("/api/db/command", {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(command),
  });
  inFlightSnapshotPromise = null;
  if (res.status === 401) {
    handleSessionExpired();
  }
  return readJson<SharedCommandResponse<T>>(res);
}
