import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { createSeedDb } from "../src/data/seedDb.js";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { hashPasswordArgon2 } from "../scripts/server/security.mjs";

test("Employee HTTP login verifies password, creates session, isolates snapshot, and wires employee portal", async () => {
  const testRoot = await mkdtemp(join(tmpdir(), "cthr-employee-login-"));
  const dataFilePath = join(testRoot, "app-db.json");
  const password = `Employee!${randomBytes(12).toString("base64url")}`;
  const employeeId = "usr_test_ctk01";
  const otherUserId = "usr_test_other";
  const db = createSeedDb();
  db.users = [
    {
      id: employeeId,
      username: "ctk01",
      name: "LOCAL_TEST ctk01",
      role: "employee",
      status: "active",
      passwordHash: await hashPasswordArgon2(password),
      baseSalaryCents: 0,
      bankAccountNumber: "test-secret-bank",
      taxId: "test-secret-tax",
      socialSecurityNumber: "test-secret-sso",
      createdAtISO: new Date().toISOString(),
    },
    {
      id: otherUserId,
      username: "other-local-employee",
      name: "LOCAL_TEST Other",
      role: "employee",
      status: "active",
      passwordHash: await hashPasswordArgon2(`Other!${randomBytes(12).toString("base64url")}`),
      baseSalaryCents: 999999,
      bankAccountNumber: "other-secret-bank",
      taxId: "other-secret-tax",
      socialSecurityNumber: "other-secret-sso",
      createdAtISO: new Date().toISOString(),
    },
  ] as any;
  db.payrollItems = [
    { id: "pay-own", userId: employeeId, monthISO: "2026-08", baseSalaryCents: 1, overtimePayCents: 0, deductionsCents: 0, netPayCents: 1, generatedAtISO: new Date().toISOString() },
    { id: "pay-other", userId: otherUserId, monthISO: "2026-08", baseSalaryCents: 999999, overtimePayCents: 0, deductionsCents: 0, netPayCents: 999999, generatedAtISO: new Date().toISOString() },
  ];
  db.auditLogs = [{ id: "audit-private", action: "OWNER_TEST", actorUserId: "owner", createdAtISO: new Date().toISOString() }];
  await writeFile(dataFilePath, JSON.stringify(db), "utf8");

  const server = createServer(async (req, res) => {
    const handled = await handleApiRequest(req, res, { dataFilePath });
    if (!handled && !res.headersSent) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false }));
    }
  });
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  try {
    const loginResponse = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "  CTK01  ", password }),
    });
    assert.equal(loginResponse.status, 200);
    const login = await loginResponse.json() as any;
    assert.equal(login.user.role, "employee");
    assert.ok(login.token);

    const persisted = JSON.parse(await readFile(dataFilePath, "utf8"));
    assert.equal(persisted.sessions.some((session: any) => session.userId === employeeId && !session.revokedAtISO), true);

    const snapshotResponse = await fetch(`http://127.0.0.1:${port}/api/db/snapshot`, {
      headers: { Authorization: `Bearer ${login.token}` },
    });
    assert.equal(snapshotResponse.status, 200);
    const snapshot = (await snapshotResponse.json() as any).db;
    assert.deepEqual(snapshot.payrollItems.map((item: any) => item.userId), [employeeId]);
    assert.equal(snapshot.auditLogs, undefined);
    assert.equal(snapshot.sessions, undefined);
    const otherPublicUser = snapshot.users.find((user: any) => user.id === otherUserId);
    assert.ok(otherPublicUser);
    assert.equal(otherPublicUser.bankAccountNumber, undefined);
    assert.equal(otherPublicUser.taxId, undefined);
    assert.equal(otherPublicUser.socialSecurityNumber, undefined);
    assert.equal(otherPublicUser.baseSalaryCents, undefined);
    assert.equal(otherPublicUser.passwordHash, undefined);
    assert.equal(JSON.stringify(snapshot).includes("other-secret"), false);

    const appSource = await readFile(resolve(process.cwd(), "src", "App.tsx"), "utf8");
    assert.match(appSource, /<RequireAuth role="employee" \/>[\s\S]*?<Route path="\/app"/);
  } finally {
    await new Promise<void>(done => server.close(() => done()));
    await rm(testRoot, { recursive: true, force: true });
  }
});
