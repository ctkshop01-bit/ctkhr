import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { createLoginTestDb } from "./helpers/testDbFixtures.js";
import { saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("P0 HOTFIX: Login Success and Shared Snapshot Retrieval Flow", async (t) => {
  const tempDir = mkdtempSync(join(tmpdir(), "cthr-hotfix-test-"));
  const dataFilePath = join(tempDir, "app-db.json");

  // Initialize seed database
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

  // Step 1: Login as admin
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "admin123" }),
  });

  assert.equal(loginRes.status, 200, "Login should return 200 OK");
  const loginJson = await loginRes.json();
  assert.equal(loginJson.ok, true);
  assert.ok(loginJson.token, "Login response must contain a session token");
  assert.equal(loginJson.user.passwordHash, undefined, "Login response user object must NOT contain passwordHash");

  const setCookie = loginRes.headers.get("set-cookie");
  assert.ok(setCookie, "Login response must include Set-Cookie header");
  assert.match(setCookie, /session_token=/);

  const adminToken = loginJson.token;

  // Step 2: Fetch shared snapshot using Session Cookie / Bearer Token
  const snapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
    headers: {
      authorization: `Bearer ${adminToken}`,
      cookie: `session_token=${adminToken}`,
    },
  });

  assert.equal(snapshotRes.status, 200, "Snapshot request should return 200 OK");
  const snapshotJson = await snapshotRes.json();
  assert.equal(snapshotJson.ok, true, "Snapshot JSON must have ok: true");
  assert.ok(snapshotJson.db, "Snapshot response must contain db object");

  // Step 3: Validate JSON serializability and security rules
  const dbString = JSON.stringify(snapshotJson.db);
  assert.doesNotThrow(() => JSON.parse(dbString), "Snapshot DB must be valid serializable JSON");

  // Check 1: passwordHash exposure
  assert.equal(/passwordHash/.test(dbString), false, "passwordHash MUST NOT exist anywhere in the snapshot payload");

  // Check 2: sessions exposure
  assert.equal(snapshotJson.db.sessions, undefined, "db.sessions MUST NOT be sent to client (CLIENT_SNAPSHOT_SESSIONS = 0)");

  // Check 3: Users in snapshot are sanitized
  for (const u of snapshotJson.db.users) {
    assert.equal(u.passwordHash, undefined, "User passwordHash must be undefined");
    assert.equal(u.password, undefined, "User password must be undefined");
    assert.equal(u.sessionSecret, undefined, "User sessionSecret must be undefined");
  }

  // Step 4: Login as employee and verify employee-scoped snapshot
  const empLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "e001", password: "123456" }),
  });
  assert.equal(empLoginRes.status, 200);
  const empLoginJson = await empLoginRes.json();
  const empToken = empLoginJson.token;

  const empSnapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
    headers: {
      authorization: `Bearer ${empToken}`,
      cookie: `session_token=${empToken}`,
    },
  });

  assert.equal(empSnapshotRes.status, 200);
  const empSnapshotJson = await empSnapshotRes.json();
  assert.equal(empSnapshotJson.ok, true);
  assert.equal(empSnapshotJson.db.sessions, undefined);

  // Step 5: Verify invalid session token returns 401
  const invalidSnapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
    headers: {
      authorization: "Bearer invalid_token_12345",
    },
  });
  assert.equal(invalidSnapshotRes.status, 401, "Invalid session token must return 401");
});
