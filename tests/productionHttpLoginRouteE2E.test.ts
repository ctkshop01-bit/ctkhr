import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { resolve } from "node:path";
import { getPgPool } from "../scripts/server/pg-store.mjs";

test("Production HTTP API Login E2E: Admin and ctk01 HTTP login and session restore", async () => {
  const dataFilePath = resolve(process.cwd(), "data", "app-db.json");
  const server = createServer(async (req, res) => {
    try {
      const handled = await handleApiRequest(req, res, { dataFilePath });
      if (!handled && !res.headersSent) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "NOT_FOUND" }));
      }
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "SERVER_ERROR", message: err.message }));
      }
    }
  });

  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 3000;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Test wrong password gives 401
    const invalidRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "BadPassword!" }),
    });
    assert.equal(invalidRes.status, 401);
    const invalidJson = await invalidRes.json();
    assert.equal(invalidJson.ok, false);

    // 2. Test Admin Login (200 OK + session_token cookie + token)
    const adminRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "admin123" }),
    });
    assert.equal(adminRes.status, 200);
    const adminJson = await adminRes.json();
    assert.equal(adminJson.ok, true);
    assert.equal(adminJson.user.username, "admin");
    assert.equal(adminJson.user.role, "admin");
    assert.ok(adminJson.token);

    const setCookie = adminRes.headers.get("set-cookie");
    assert.ok(setCookie);
    assert.match(setCookie, /session_token=/);

    // 3. Test Admin Session validation / snapshot with bearer token
    const snapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
      headers: { Authorization: `Bearer ${adminJson.token}` },
    });
    assert.equal(snapshotRes.status, 200);
    const snapshotJson = await snapshotRes.json();
    assert.equal(snapshotJson.ok, true);
    assert.equal(snapshotJson.db.users.length, 5);

    // 4. Test ctk01 Login (200 OK)
    const ctkRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "ctk01", password: "123456" }),
    });
    assert.equal(ctkRes.status, 200);
    const ctkJson = await ctkRes.json();
    assert.equal(ctkJson.ok, true);
    assert.equal(ctkJson.user.username, "ctk01");
    assert.equal(ctkJson.user.role, "employee");
    assert.ok(ctkJson.token);

    // 5. Test ctk01 Session restore with cookie
    const cookieMatch = ctkRes.headers.get("set-cookie")?.match(/session_token=([^;]+)/);
    const ctkCookieToken = cookieMatch ? cookieMatch[1] : ctkJson.token;

    const ctkSnapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
      headers: { Cookie: `session_token=${ctkCookieToken}` },
    });
    assert.equal(ctkSnapshotRes.status, 200);
    const ctkSnapshotJson = await ctkSnapshotRes.json();
    assert.equal(ctkSnapshotJson.ok, true);
    assert.ok(ctkSnapshotJson.db.users);

    // 6. Test Logout
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ctkJson.token}` },
    });
    assert.equal(logoutRes.status, 200);
  } finally {
    server.close();
    await getPgPool().end();
  }
});
