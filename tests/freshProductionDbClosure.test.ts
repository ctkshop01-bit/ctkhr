import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bootstrapProductionOwner } from "../scripts/server/bootstrap-production-owner.mjs";
import { claimPersistenceRevision, PersistenceConflictError } from "../scripts/server/pg-store.mjs";
import { isOriginAllowed } from "../scripts/server/http-api.mjs";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";
import { createSeedDb } from "../src/data/seedDb.js";

test("fresh schema is extension-free, guarded, revisioned, and has lossless state storage", () => {
  const sql = readFileSync(new URL("../scripts/server/schema-cthr-v2.1.sql", import.meta.url), "utf8");
  assert.doesNotMatch(sql, /CREATE EXTENSION/i);
  assert.match(sql, /CTHR_SCHEMA_NOT_EMPTY/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS app_schema_metadata/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS app_state_documents/);
  assert.match(sql, /^BEGIN;/m);
  assert.match(sql, /COMMIT;\s*$/);
  assert.ok(sql.lastIndexOf("INSERT INTO app_schema_metadata") > sql.lastIndexOf("CREATE INDEX"));
  assert.doesNotMatch(sql, /INSERT INTO\s+users/i);
});

test("origin validation uses exact normalized origins and rejects suffix attacks", () => {
  const previous = process.env.ALLOWED_ORIGINS;
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  process.env.ALLOWED_ORIGINS = "https://trusted.example:8443";
  try {
    const req = (origin: string) => ({ headers: { origin, host: "api.example" }, socket: { encrypted: true } }) as any;
    assert.equal(isOriginAllowed(req("https://trusted.example:8443")), true);
    assert.equal(isOriginAllowed(req("https://trusted.example:8443/path")), true);
    assert.equal(isOriginAllowed(req("https://trusted.example.evil.com:8443")), false);
    assert.equal(isOriginAllowed(req("https://api.example")), true);
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_ORIGINS; else process.env.ALLOWED_ORIGINS = previous;
    if (previousEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousEnv;
  }
});

test("new employees require an explicit strong password and receive Argon2id only", async () => {
  const db = createSeedDb();
  const admin = db.users.find(user => user.role === "admin");
  assert.ok(admin);
  const context = { userId: admin.id, role: "admin" };
  const missing = await applySharedCommand(db, {
    type: "upsertEmployee",
    payload: { id: "usr_no_password", username: "no-password", name: "No Password", role: "employee", status: "active" },
  }, context);
  assert.equal(missing.code, "INITIAL_PASSWORD_REQUIRED");
  const weak = await applySharedCommand(db, {
    type: "upsertEmployee",
    payload: { id: "usr_weak", username: "weak-user", name: "Weak", role: "employee", status: "active", password: "123456" },
  }, context);
  assert.equal(weak.code, "INITIAL_PASSWORD_TOO_SHORT");
  const secure = await applySharedCommand(db, {
    type: "upsertEmployee",
    payload: { id: "usr_secure", username: "secure-user", name: "Secure", role: "employee", status: "active", password: "OneTime!Employee2026" },
  }, context);
  assert.equal(secure.ok, true);
  const created = secure.db.users.find(user => user.id === "usr_secure");
  assert.equal(created.passwordHash.startsWith("$argon2id$"), true);
  assert.equal("password" in created, false);
});

test("owner bootstrap accepts only an empty users table and writes no plaintext password", async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (/current_database\(\)/.test(sql)) return { rows: [{ database_name: "cloud_sql_production_database", database_user: "cthr_app", server_version_num: 180004 }] };
      if (/COUNT\(\*\)/.test(sql)) return { rows: [{ user_count: 0, owner_count: 0 }] };
      return { rows: [], rowCount: 1 };
    },
  } as any;
  const plaintext = "NeverLog!Owner2026";
  const result = await bootstrapProductionOwner(client, {
    username: "production-owner", name: "Production Owner", password: plaintext,
  }, { hashPassword: async () => "$argon2id$v=19$fixture" });
  assert.match(result.ownerId, /^usr_owner_/);
  assert.equal(JSON.stringify(calls).includes(plaintext), false);
  assert.equal(calls.some(call => call.sql.includes("PRODUCTION_OWNER_BOOTSTRAPPED")), true);
});

test("owner bootstrap refuses an existing owner", async () => {
  const client = { query: async (sql: string) => /current_database\(\)/.test(sql)
    ? { rows: [{ database_name: "cloud_sql_production_database", database_user: "cthr_app", server_version_num: 180004 }] }
    : /COUNT\(\*\)/.test(sql) ? { rows: [{ user_count: 1, owner_count: 1 }] }
      : { rows: [], rowCount: 1 } } as any;
  await assert.rejects(() => bootstrapProductionOwner(client, {
    username: "production-owner", name: "Production Owner", password: "NeverLog!Owner2026",
  }), /OWNER_ALREADY_EXISTS/);
});

test("persistence revision compare-and-swap explicitly rejects stale writes", async () => {
  const successClient = { query: async () => ({ rowCount: 1, rows: [{ persistence_revision: 8 }] }) } as any;
  assert.equal(await claimPersistenceRevision(successClient, 7), 8);
  const conflictClient = { query: async () => ({ rowCount: 0, rows: [] }) } as any;
  await assert.rejects(() => claimPersistenceRevision(conflictClient, 7), (error: unknown) =>
    error instanceof PersistenceConflictError && error.code === "PERSISTENCE_CONFLICT");
});
