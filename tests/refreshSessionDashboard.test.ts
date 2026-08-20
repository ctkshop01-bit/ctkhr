import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { createLoginTestDb } from "./helpers/testDbFixtures.js";
import { saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("PART E: Page Refresh with Session Cookie loads Dashboard data seamlessly", async (t) => {
  const tempDir = mkdtempSync(join(tmpdir(), "cthr-refresh-dashboard-test-"));
  const dataFilePath = join(tempDir, "app-db.json");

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

  // Step 1: Login to get Session Cookie
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "admin123" }),
  });

  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  assert.equal(loginJson.ok, true);
  const token = loginJson.token;

  // Step 2: Simulate Page Refresh (Sending Session Cookie only, as browsers do on page refresh)
  const refreshSnapshotRes = await fetch(`${baseUrl}/api/db/snapshot`, {
    headers: {
      cookie: `session_token=${token}`,
    },
  });

  assert.equal(refreshSnapshotRes.status, 200, "Page refresh snapshot request must succeed with 200 OK");
  const refreshJson = await refreshSnapshotRes.json();
  assert.equal(refreshJson.ok, true, "Snapshot response ok must be true");
  assert.ok(refreshJson.db, "Snapshot must contain full db payload");

  // Step 3: Verify Data Integrity on Refresh
  assert.ok(refreshJson.db.users.length > 0, "Users list must be populated on refresh");
  assert.ok(Array.isArray(refreshJson.db.attendanceDaily), "Attendance list must be present on refresh");
  assert.equal(refreshJson.db.sessions, undefined, "Sessions must not leak into snapshot");

  // Step 4: Simulate consecutive refresh requests
  for (let i = 0; i < 3; i++) {
    const res = await fetch(`${baseUrl}/api/db/snapshot`, {
      headers: {
        cookie: `session_token=${token}`,
      },
    });
    assert.equal(res.status, 200, `Consecutive refresh #${i + 1} must succeed`);
    const json = await res.json();
    assert.equal(json.ok, true);
  }
});
