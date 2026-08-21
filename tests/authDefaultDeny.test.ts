import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHrServer } from "../scripts/serve-dist.mjs";
import { createLoginTestDb } from "./helpers/testDbFixtures.js";
import { createSession, validateSession } from "../scripts/server/security.mjs";

async function startInitializedServer(t: any) {
  const root = await mkdtemp(join(tmpdir(), "hr-authz-"));
  const server = await createHrServer({ distDir: join(process.cwd(), "dist"), dataFilePath: join(root, "app-db.json") });
  await server.listen(0);
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const imported = await fetch(`${baseUrl}/api/bootstrap/import-local`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ db: createLoginTestDb() }),
  });
  assert.equal(imported.status, 200);
  return baseUrl;
}

test("anonymous snapshot is denied by default", async t => {
  const baseUrl = await startInitializedServer(t);
  const response = await fetch(`${baseUrl}/api/db/snapshot`);
  assert.equal(response.status, 401);
});

test("anonymous command is denied by default", async t => {
  const baseUrl = await startInitializedServer(t);
  const response = await fetch(`${baseUrl}/api/db/command`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "markAllNotificationsRead", payload: { userId: "usr_e001" } }),
  });
  assert.equal(response.status, 401);
});

test("invalid bearer token is denied", async t => {
  const baseUrl = await startInitializedServer(t);
  const response = await fetch(`${baseUrl}/api/db/snapshot`, { headers: { authorization: "Bearer invalid-token" } });
  assert.equal(response.status, 401);
});

test("role and status changes invalidate previously issued sessions", () => {
  const db = createLoginTestDb();
  const user = db.users.find(item => item.role === "admin")!;
  const first = createSession(db, user).token;
  user.role = "employee";
  assert.equal(validateSession(db, first), null);

  const second = createSession(db, user).token;
  user.status = "inactive";
  assert.equal(validateSession(db, second), null);
});
