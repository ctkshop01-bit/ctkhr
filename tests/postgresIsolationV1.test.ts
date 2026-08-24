import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { createSeedDb } from "../src/data/seedDb.js";
import { bootstrapProductionOwner } from "../scripts/server/bootstrap-production-owner.mjs";
import { rotateProductionOwnerPassword } from "../scripts/server/rotate-production-owner-password.mjs";
import { applySharedCommand, loginWithSharedDb } from "../scripts/server/app-db-commands.mjs";
import { closePgPool, loadPgAuditLogPage, loadPgDb, savePgDb, withPgTransaction } from "../scripts/server/pg-store.mjs";
import { getEffectiveDbProvider, isAutoSeedAllowed, saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { isQuickLoginAllowed } from "../scripts/server/quick-login.mjs";
import argon2 from "argon2";
import { getPostgresAuthUserV2, loginPostgresV2, revokePostgresSessionV2, validatePostgresSessionV2 } from "../scripts/server/auth-service-v2.mjs";

const phase = process.env.PG_GATE_PHASE;
const connection = { host: process.env.SQL_HOST, port: Number(process.env.SQL_PORT), database: process.env.SQL_DB_NAME, user: process.env.SQL_USER, password: process.env.SQL_PASSWORD, ssl: false };
const schemaSql = await readFile(new URL("../scripts/server/schema-cthr-v2.1.sql", import.meta.url), "utf8");
const marker = "pg-restart-persistence-v1";

async function resetSchema() {
  await closePgPool();
  const client = new pg.Client(connection);
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await client.query(schemaSql);
  await client.end();
}

function fixture() {
  const db: any = createSeedDb();
  const suffix = randomBytes(6).toString("hex");
  db.persistenceRevision = 0;
  db.users = db.users.map((user: any, index: number) => ({ ...user, username: `pg_${index}_${suffix}`, passwordHash: `$argon2id$v=19$m=65536,t=3,p=4$fixture$fixture`, role: index ? "employee" : "owner" }));
  const owner = db.users[0], employee = db.users[1], now = new Date().toISOString();
  db.sessions = [];
  db.clockEvents = [{ id: `clk_${suffix}`, userId: employee.id, type: "clock_in", timeISO: now, businessDate: now.slice(0, 10) }];
  db.attendanceDaily = [{ id: `att_${suffix}`, userId: employee.id, dateISO: now.slice(0, 10), status: "present", regularMinutes: 480 }];
  db.leaveRequests = [{ id: `leave_${suffix}`, userId: employee.id, leaveType: "annual", startISO: now, endISO: now, durationDays: 1, reason: "integration", status: "pending", createdAtISO: now }];
  db.overtimeRequests = [{ id: `ot_${suffix}`, userId: employee.id, startISO: now, endISO: now, durationMinutes: 60, reason: "integration", status: "pending", createdAtISO: now }];
  db.payrollRuns = [{ id: `run_${suffix}`, monthISO: now.slice(0, 7), version: 1, status: "CALCULATED", calculatedByUserId: owner.id, totalEmployees: 1, totalGrossCents: 100000, totalDeductionsCents: 1000, totalNetPayCents: 99000 }];
  db.payrollItems = [{ id: `pay_${suffix}`, payrollRunId: `run_${suffix}`, userId: employee.id, monthISO: now.slice(0, 7), baseSalaryCents: 100000, grossEarningsCents: 100000, deductionsCents: 1000, netPayCents: 99000 }];
  db.payslipItems = [{ id: `slip_${suffix}`, payrollItemId: `pay_${suffix}`, userId: employee.id, monthISO: now.slice(0, 7), itemType: "earning", label: "salary", amountCents: 100000, issuedByUserId: owner.id }];
  db.notifications = [{ id: `note_${suffix}`, userId: employee.id, type: "system", title: "integration", message: "persist", read: false, createdAtISO: now }];
  db.performanceEvents = [{ id: `perf_${suffix}`, userId: employee.id, monthISO: now.slice(0, 7), type: "task", points: 1, createdAtISO: now }];
  db.auditLogs = [{ id: `audit_${suffix}`, actorUserId: owner.id, actorRole: "owner", action: "ROUNDTRIP", entityType: "test", entityId: suffix, createdAtISO: now }];
  return { db, suffix, owner, employee };
}

if (phase === "write") {
  test("schema initialization is atomic when a middle statement fails", async () => {
    const client = new pg.Client(connection); await client.connect();
    try {
      await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      const injectionPoint = "-- 10. OVERTIME REQUESTS";
      assert.ok(schemaSql.includes(injectionPoint), "atomicity injection point missing");
      const failingSql = schemaSql.replace(
        injectionPoint,
        "CREATE TABLE cthr_atomicity_probe (id INTEGER PRIMARY KEY);\nSELECT cthr_deliberate_schema_failure();\n" + injectionPoint,
      );
      await assert.rejects(() => client.query(failingSql), /cthr_deliberate_schema_failure/);
      await client.query("ROLLBACK");
      const tables = await client.query("SELECT count(*)::int count FROM pg_tables WHERE schemaname='public'");
      const metadata = await client.query("SELECT to_regclass('public.app_schema_metadata') AS relation");
      assert.equal(tables.rows[0].count, 0);
      assert.equal(metadata.rows[0].relation, null);
    } finally {
      await client.end();
    }
  });

  test("fresh database schema initializes from zero tables", async () => {
    const client = new pg.Client(connection); await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    const before = await client.query("SELECT count(*)::int count FROM pg_tables WHERE schemaname='public'");
    assert.equal(before.rows[0].count, 0);
    await client.query(schemaSql);
    const after = await client.query("SELECT count(*)::int count FROM pg_tables WHERE schemaname='public'");
    assert.ok(after.rows[0].count > 20);
    await client.query(schemaSql);
    const repeated = await client.query("SELECT count(*)::int count FROM pg_tables WHERE schemaname='public'");
    const metadata = await client.query("SELECT count(*)::int count, min(schema_version) schema_version, min(persistence_revision)::int persistence_revision FROM app_schema_metadata");
    assert.equal(repeated.rows[0].count, after.rows[0].count);
    assert.deepEqual(metadata.rows[0], { count: 1, schema_version: "2.1-phase2b", persistence_revision: 0 });
    await client.end();
  });

  test("OWNER bootstrap is transactional, Argon2id, login-capable, and rejects duplicate", async () => {
    await resetSchema();
    const password = `Gate-${randomBytes(18).toString("base64url")}!`;
    const username = `owner_${randomBytes(5).toString("hex")}`;
    const bootstrapOptions = {
      expectedDatabase: String(process.env.SQL_DB_NAME),
      expectedUser: String(process.env.SQL_USER),
      expectedPostgresMajor: 18,
    };
    await withPgTransaction("testOwnerBootstrap", client => bootstrapProductionOwner(client, { username, name: "Gate Owner", password }, bootstrapOptions));
    const loaded: any = (await loadPgDb()).db;
    assert.match(loaded.users[0].passwordHash, /^\$argon2id\$/);
    const login = await loginWithSharedDb(loaded, username, password, "127.0.0.1", "pg-gate");
    assert.equal(login.ok, true); await savePgDb(loaded);
    await assert.rejects(() => withPgTransaction("duplicateOwner", client => bootstrapProductionOwner(client, { username: `${username}_2`, name: "Second", password }, bootstrapOptions)) , /OWNER_ALREADY_EXISTS/);
  });

  test("Auth V2 logs OWNER ADMIN and EMPLOYEE in directly from PostgreSQL sessions", async () => {
    await resetSchema();
    const password = `AuthV2-${randomBytes(18).toString("base64url")}!`;
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const client = new pg.Client(connection); await client.connect();
    for (const [index, role] of ["owner", "admin", "employee"].entries()) {
      await client.query(`INSERT INTO users (id,username,email,password_hash,name,role,status)
        VALUES ($1,$2,$3,$4,$5,$6,'active');`, [`auth_v2_${role}`, `auth_v2_${role}`, `${role}@example.test`, passwordHash, `Auth V2 ${role}`, role]);
    }
    await client.end();

    for (const role of ["owner", "admin", "employee"]) {
      const login: any = await loginPostgresV2({ login: `${role}@EXAMPLE.TEST`, password, ip: "127.0.0.1", userAgent: "auth-v2-gate" });
      assert.equal(login.ok, true);
      assert.equal(login.user.role, role);
      assert.equal(login.user.passwordHash, undefined);
      const session: any = await validatePostgresSessionV2(login.token);
      assert.equal(session.userId, `auth_v2_${role}`);
      assert.equal(session.role, role);
      const me: any = await getPostgresAuthUserV2(session.userId);
      assert.equal(me.role, role);
      await revokePostgresSessionV2(login.token);
      assert.equal(await validatePostgresSessionV2(login.token), null);
    }
  });

  test("all long-lived AppDb collections roundtrip through PostgreSQL", async () => {
    await resetSchema(); const { db, suffix } = fixture(); await savePgDb(db); await closePgPool();
    const loaded: any = (await loadPgDb()).db;
    for (const key of ["users","clockEvents","attendanceDaily","leaveRequests","overtimeRequests","payrollRuns","payrollItems","payslipItems","handbookVersions","tasks","performanceEvents","notifications","auditLogs"]) assert.ok(loaded[key]?.length, `${key} missing`);
    assert.ok(loaded.auditLogs.some((x: any) => x.entityId === suffix));
    assert.ok(loaded.leavePolicySettings && loaded.performanceSettings && loaded.approvalSettings);
  });

  test("revision CAS and payroll concurrency reject stale real PostgreSQL writes", async () => {
    await resetSchema(); const { db } = fixture(); await savePgDb(db);
    const a: any = (await loadPgDb()).db; const b: any = (await loadPgDb()).db;
    a.payrollItems[0].netPayCents = 88000; await savePgDb(a);
    b.payrollItems[0].netPayCents = 77000;
    await assert.rejects(() => savePgDb(b), (error: any) => error.code === "PERSISTENCE_CONFLICT");
    const finalDb: any = (await loadPgDb()).db; assert.equal(finalDb.payrollItems[0].netPayCents, 88000);
  });

  test("OWNER rotation advances revision and blocks stale snapshot hash overwrite", async () => {
    await resetSchema();
    const password = `Rotate-${randomBytes(18).toString("base64url")}!`;
    const username = `owner_${randomBytes(5).toString("hex")}`;
    const identityOptions = {
      expectedDatabase: String(process.env.SQL_DB_NAME),
      expectedUser: String(process.env.SQL_USER),
      expectedPostgresMajor: 18,
    };
    await withPgTransaction("rotationOwnerBootstrap", client => bootstrapProductionOwner(client, { username, name: "Rotation Owner", password: `Initial-${randomBytes(18).toString("base64url")}!` }, identityOptions));
    const stale: any = (await loadPgDb()).db;
    const oldRevision = stale.persistenceRevision;
    const result = await withPgTransaction("rotationRevisionCas", client => rotateProductionOwnerPassword(client, password, { identityOptions }));
    assert.equal(result.previousRevision, oldRevision);
    assert.equal(result.nextRevision, oldRevision + 1);
    stale.users[0].passwordHash = "$argon2id$stale-overwrite";
    await assert.rejects(() => savePgDb(stale), (error: any) => error.code === "PERSISTENCE_CONFLICT");
    const current: any = (await loadPgDb()).db;
    const login = await loginWithSharedDb(current, username, password, "127.0.0.1", "rotation-cas-gate");
    assert.equal(login.ok, true);
    assert.notEqual(current.users[0].passwordHash, "$argon2id$stale-overwrite");
  });

  test("production smoke payroll fixture generates and persists in isolated PostgreSQL", async () => {
    await resetSchema();
    const db: any = createSeedDb();
    const now = new Date().toISOString();
    const monthISO = now.slice(0, 7);
    const owner = { ...db.users[0], id: "usr_owner_smoke", username: "owner_smoke", role: "owner", status: "active", passwordHash: "$argon2id$test" };
    const employee = {
      ...db.users.find((user: any) => user.role === "employee"),
      id: "usr_production_smoke_local",
      username: "production_smoke_local",
      name: "PRODUCTION_SMOKE_TEST",
      role: "employee",
      status: "active",
      employmentType: "regular",
      employmentStartDate: now.slice(0, 10),
      baseSalaryCents: 100000,
      overtimeHourlyRateCents: 5000,
      monthlyPaidLeaveDays: 0,
      socialSecurityEnabled: false,
      createdAtISO: now,
      passwordHash: "$argon2id$test",
    };
    db.persistenceRevision = 0;
    db.users = [owner, employee];
    db.sessions = [];
    db.clockEvents = [];
    db.attendanceDaily = [{ id: "att_smoke_local", userId: employee.id, dateISO: now.slice(0, 10), status: "present", regularMinutes: 1 }];
    db.leaveRequests = [{ id: "leave_smoke_local", userId: employee.id, leaveType: "temporary", isTemporaryLeave: true, startISO: now, endISO: now, unpaidMinutes: 0, status: "approved", reason: "PRODUCTION_SMOKE_TEST", createdAtISO: now }];
    db.overtimeRequests = [{ id: "ot_smoke_local", userId: employee.id, startISO: now, endISO: now, approvedMinutes: 60, status: "approved", reason: "PRODUCTION_SMOKE_TEST", createdAtISO: now }];
    db.payrollRuns = [];
    db.payrollItems = [];
    db.payrollLineItems = [];
    db.payslips = [];
    db.payslipItems = [];
    db.auditLogs = [];
    db.deductionRules = [{ id: "fractional_smoke", name: "fractional smoke", type: "custom", amountCents: 13057.5, enabled: true }];
    db.shiftSchedules = [];
    db.notifications = [];
    db.tasks = [];
    db.taskAssignees = [];
    db.taskReviewLogs = [];
    db.performanceEvents = [];
    db.performanceWarnings = [];
    db.performanceMonthlySummaries = [];
    db.employeeTaxProfiles = [];
    const generated: any = await applySharedCommand(db, { type: "generatePayroll", payload: { monthISO } }, { userId: owner.id, role: "owner" });
    assert.equal(generated.ok, true);
    assert.equal(generated.result.filter((item: any) => item.userId === employee.id).length, 1);
    await savePgDb(generated.db);
    const loaded: any = (await loadPgDb()).db;
    assert.equal(loaded.payrollItems.filter((item: any) => item.userId === employee.id && item.monthISO === monthISO).length, 1);
    assert.ok(loaded.payrollLineItems.every((item: any) => Number.isInteger(item.amountCents)));
    assert.ok(loaded.auditLogs.some((entry: any) => entry.action === "generate_payroll"));
  });

  test("over 50 audit rows persist idempotently and prepare restart marker", async () => {
    await resetSchema(); const { db } = fixture();
    db.auditLogs = Array.from({ length: 65 }, (_, i) => ({ id: `audit_restart_${i}`, actorUserId: db.users[0].id, actorRole: "owner", action: "RESTART_AUDIT", entityType: "test", entityId: String(i), createdAtISO: new Date(Date.UTC(2099,0,1,0,i)).toISOString() }));
    db.announcements.push({ id: marker, title: marker, content: marker, pinned: false, createdAtISO: new Date().toISOString() });
    await savePgDb(db); await savePgDb(db); await closePgPool();
    const page = await loadPgAuditLogPage({ page: 1, pageSize: 100 }); assert.equal(page.items.filter((x: any) => x.action === "RESTART_AUDIT").length, 65);
  });

  test("production PostgreSQL guards block seed, quick login, and JSON fallback", async () => {
    const previous = process.env.NODE_ENV; process.env.NODE_ENV = "production";
    try {
      assert.equal(getEffectiveDbProvider(), "postgres"); assert.equal(isAutoSeedAllowed(), false);
      assert.equal(isQuickLoginAllowed({ ...process.env, ALLOW_QUICK_LOGIN: "true" }), false);
      const blocked: any = await saveSharedDb("ignored.json", { persistenceRevision: 0 }, { isSeed: true }); assert.equal(blocked.blocked, true);
    } finally { process.env.NODE_ENV = previous; }
  });
} else if (phase === "restart") {
  test("a new process after PostgreSQL stop/start sees all persisted data", async () => {
    const loaded: any = (await loadPgDb()).db;
    assert.ok(loaded.announcements.some((x: any) => x.id === marker));
    assert.equal(loaded.auditLogs.filter((x: any) => x.action === "RESTART_AUDIT").length, 65);
    assert.ok(loaded.users.length && loaded.payrollItems.length && loaded.tasks.length && loaded.handbookVersions.length);
  });
}

test.after(async () => { await closePgPool(); });
