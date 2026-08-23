import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createSeedDb } from "../src/data/seedDb.js";
import { saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { isQuickLoginAllowed, isQuickLoginTestUser } from "../scripts/server/quick-login.mjs";

function responseCapture() {
  let statusCode = 200;
  let headers: Record<string, string> = {};
  let body = "";
  return {
    writeHead(code: number, nextHeaders: Record<string, string>) { statusCode = code; headers = nextHeaders; },
    end(value?: string) { body = value || ""; },
    get statusCode() { return statusCode; },
    get headers() { return headers; },
    get json() { return body ? JSON.parse(body) : {}; },
  };
}

function request(url: string, method = "GET", body?: unknown, token?: string) {
  return {
    url,
    method,
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    socket: { remoteAddress: "127.0.0.1" },
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body));
    },
  } as any;
}

test("admin and employee quick login use real sessions, RBAC, and isolated snapshots", async () => {
  const directory = mkdtempSync(join(tmpdir(), "cthr-quick-login-"));
  const dataFilePath = join(directory, "app-db.json");
  const previous = { NODE_ENV: process.env.NODE_ENV, ALLOW_QUICK_LOGIN: process.env.ALLOW_QUICK_LOGIN, DB_PROVIDER: process.env.DB_PROVIDER };
  try {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_QUICK_LOGIN = "true";
    process.env.DB_PROVIDER = "json";
    await saveSharedDb(dataFilePath, createSeedDb());

    for (const role of ["admin", "employee"] as const) {
      const loginRes = responseCapture();
      await handleApiRequest(request("/api/auth/quick-login", "POST", { role }), loginRes as any, { dataFilePath });
      assert.equal(loginRes.statusCode, 200);
      assert.equal(loginRes.json.user.role, role);
      assert.ok(loginRes.json.token);
      assert.match(String(loginRes.headers["Set-Cookie"]), /HttpOnly/);

      const snapshotRes = responseCapture();
      await handleApiRequest(request("/api/db/snapshot", "GET", undefined, loginRes.json.token), snapshotRes as any, { dataFilePath });
      assert.equal(snapshotRes.statusCode, 200);
      if (role === "employee") {
        const directoryAdmin = snapshotRes.json.db.users.find((user: any) => user.role === "admin");
        assert.ok(directoryAdmin);
        assert.equal(directoryAdmin.username, undefined);
        assert.equal(directoryAdmin.baseSalaryCents, undefined);
        assert.equal(snapshotRes.json.db.auditLogs, undefined);
      } else {
        assert.equal(snapshotRes.json.db.users.some((user: any) => user.role === "employee"), true);
      }
    }
    const persisted = JSON.parse(readFileSync(dataFilePath, "utf8"));
    assert.equal(persisted.users.filter(isQuickLoginTestUser).length, 2);
  } finally {
    for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
    rmSync(directory, { recursive: true, force: true });
  }
});

test("production blocks quick-login status, API, and test-user creation even when enabled", async () => {
  const directory = mkdtempSync(join(tmpdir(), "cthr-quick-login-prod-"));
  const dataFilePath = join(directory, "app-db.json");
  const previous = { NODE_ENV: process.env.NODE_ENV, ALLOW_QUICK_LOGIN: process.env.ALLOW_QUICK_LOGIN, DB_PROVIDER: process.env.DB_PROVIDER };
  try {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_QUICK_LOGIN = "true";
    process.env.DB_PROVIDER = "json";
    const seed = createSeedDb();
    seed.users = [];
    await saveSharedDb(dataFilePath, seed);
    assert.equal(isQuickLoginAllowed(), false);
    const statusRes = responseCapture();
    await handleApiRequest(request("/api/auth/quick-login/status"), statusRes as any, { dataFilePath });
    assert.equal(statusRes.json.enabled, false);
    const loginRes = responseCapture();
    await handleApiRequest(request("/api/auth/quick-login", "POST", { role: "admin" }), loginRes as any, { dataFilePath });
    assert.equal(loginRes.statusCode, 404);
    const persisted = JSON.parse(readFileSync(dataFilePath, "utf8"));
    assert.equal(persisted.users.filter(isQuickLoginTestUser).length, 0);
  } finally {
    for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
    rmSync(directory, { recursive: true, force: true });
  }
});

test("quick-login UI is runtime-gated and theme tokens cover shared surfaces", () => {
  const login = readFileSync(new URL("../src/pages/Login.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  const schema = readFileSync(new URL("../scripts/server/schema-cthr-v2.1.sql", import.meta.url), "utf8");
  const bootstrap = readFileSync(new URL("../scripts/server/bootstrap-production-owner.mjs", import.meta.url), "utf8");
  assert.match(login, /getQuickLoginStatus/);
  assert.match(login, /quickLoginEnabled \?/);
  assert.match(css, /--brand:/);
  assert.match(css, /\.cthr-app-shell/);
  assert.match(css, /\.cthr-control/);
  assert.doesNotMatch(schema, /local-quick-(admin|employee)/);
  assert.doesNotMatch(bootstrap, /local-quick-(admin|employee)/);
});
