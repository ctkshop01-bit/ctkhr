import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { createLoginTestDb } from "./helpers/testDbFixtures.js";
import { saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("PART E: Login to Dashboard end-to-end integration test (All Roles)", async (t) => {
  const tempDir = mkdtempSync(join(tmpdir(), "cthr-login-dashboard-test-"));
  const dataFilePath = join(tempDir, "app-db.json");

  // Initialize seed database with multiple roles
  const seedDb = createLoginTestDb();
  await saveSharedDb(dataFilePath, seedDb);

  const server = createServer(async (req, res) => {
    await handleApiRequest(req, res, { dataFilePath });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  // Test 1: Admin Role Login & Snapshot
  await t.test("Admin Login -> Session -> Snapshot -> Dashboard Hydration Data", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "admin123" }),
    });

    assert.equal(loginRes.status, 200, "Admin login should return 200 OK");
    const loginJson = await loginRes.json();
    assert.equal(loginJson.ok, true);
    assert.equal(loginJson.user.role, "admin");
    assert.equal(loginJson.user.passwordHash, undefined, "passwordHash must not be returned to browser");
    assert.ok(loginJson.token, "Token must be present in response");

    const setCookie = loginRes.headers.get("set-cookie");
    assert.ok(setCookie && setCookie.includes("session_token="), "Cookie must contain session_token");

    // Fetch snapshot
    const snapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
      headers: {
        authorization: `Bearer ${loginJson.token}`,
        cookie: `session_token=${loginJson.token}`,
      },
    });

    assert.equal(snapshotRes.status, 200, "Snapshot request should return 200 OK");
    const snapshotJson = await snapshotRes.json();
    assert.equal(snapshotJson.ok, true);
    assert.ok(snapshotJson.db, "Snapshot must include db object");

    // Check dashboard essential data arrays
    assert.ok(Array.isArray(snapshotJson.db.users), "users array exists");
    assert.ok(Array.isArray(snapshotJson.db.attendanceDaily), "attendanceDaily array exists");
    assert.ok(Array.isArray(snapshotJson.db.leaveRequests), "leaveRequests array exists");
    assert.ok(Array.isArray(snapshotJson.db.overtimeRequests), "overtimeRequests array exists");
    assert.ok(Array.isArray(snapshotJson.db.payrollItems), "payrollItems array exists");
    assert.ok(Array.isArray(snapshotJson.db.announcements), "announcements array exists");
    assert.ok(Array.isArray(snapshotJson.db.tasks), "tasks array exists");

    // Security check: sessions & passwordHash must be omitted
    assert.equal(snapshotJson.db.sessions, undefined);
    const dbStr = JSON.stringify(snapshotJson.db);
    assert.equal(dbStr.includes("passwordHash"), false);
  });

  // Test 2: Employee Role Login & Snapshot
  await t.test("Employee Login -> Session -> Snapshot -> Dashboard Hydration Data", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "e001", password: "123456" }),
    });

    assert.equal(loginRes.status, 200, "Employee login should return 200 OK");
    const loginJson = await loginRes.json();
    assert.equal(loginJson.ok, true);
    assert.equal(loginJson.user.role, "employee");
    assert.equal(loginJson.user.passwordHash, undefined);

    const empToken = loginJson.token;
    const snapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
      headers: {
        authorization: `Bearer ${empToken}`,
        cookie: `session_token=${empToken}`,
      },
    });

    assert.equal(snapshotRes.status, 200);
    const snapshotJson = await snapshotRes.json();
    assert.equal(snapshotJson.ok, true);
    assert.ok(snapshotJson.db);

    // Employee specific scoping verification
    assert.ok(Array.isArray(snapshotJson.db.users));
    assert.equal(snapshotJson.db.sessions, undefined);
    const dbStr = JSON.stringify(snapshotJson.db);
    assert.equal(dbStr.includes("passwordHash"), false);
  });
});
