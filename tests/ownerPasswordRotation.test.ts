import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough } from "node:stream";
import { readFileSync } from "node:fs";
import {
  obtainRotatedOwnerPassword,
  rotateProductionOwnerPassword,
  validateOwnerRotationRuntime,
} from "../scripts/server/rotate-production-owner-password.mjs";
import { readHiddenPassword } from "../scripts/server/bootstrap-production-owner.mjs";

const strongPassword = "Valid-Rotation-2026!";

test("Cloud Shell rotation runner SQL identifiers align with production schema", () => {
  const schema = readFileSync(new URL("../artifacts/cthr-production-schema.sql", import.meta.url), "utf8");
  const runner = readFileSync(new URL("../artifacts/cloud-shell-owner-rotation-runner.mjs", import.meta.url), "utf8");
  const requiredColumns = {
    app_schema_metadata: ["singleton", "schema_version", "persistence_revision", "initialized_at_iso"],
    users: ["id", "username", "password_hash", "role", "status", "failed_login_count", "locked_until_iso", "must_change_password_on_first_login"],
    sessions: ["user_id", "revoked_at"],
    audit_logs: ["id", "actor_user_id", "actor_role", "action", "entity_type", "entity_id", "after", "reason", "created_at_iso"],
  } as const;

  for (const [table, columns] of Object.entries(requiredColumns)) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(`));
    for (const column of columns) {
      assert.match(schema, new RegExp(`\\b${column}\\b`), `${table}.${column} must exist in production schema`);
      assert.match(runner, new RegExp(`\\b${column}\\b`), `${table}.${column} must be the identifier used by the runner`);
    }
  }
  assert.doesNotMatch(runner, /\binitialized_at\s*=/);
});

test("rotation blocks CLI and password environment inputs", () => {
  const base = { NODE_ENV: "production", DB_PROVIDER: "postgres", SQL_DB_NAME: "cthr_production", CTHR_CONFIRM_OWNER_PASSWORD_ROTATION: "YES" };
  assert.throws(() => validateOwnerRotationRuntime({ ...base }, ["secret"]), /OWNER_ROTATION_CLI_ARGUMENTS_BLOCKED/);
  const env = { ...base, OWNER_PASSWORD: strongPassword };
  assert.throws(() => validateOwnerRotationRuntime(env, []), /OWNER_PASSWORD_ENVIRONMENT_BLOCKED/);
  assert.equal(Object.hasOwn(env, "OWNER_PASSWORD"), false);
});

test("rotation hidden input confirms without logging password", async () => {
  const output: string[] = [];
  const prompts: string[] = [];
  const password = await obtainRotatedOwnerPassword({
    ownerUsername: "ctk01",
    output: { write: (value: string) => { output.push(value); return true; } } as any,
    promptHidden: async ({ prompt }: { prompt: string }) => { prompts.push(prompt); return strongPassword; },
  });
  assert.equal(password, strongPassword);
  assert.equal(prompts.length, 2);
  assert.equal(output.join("").includes(strongPassword), false);
});

test("raw TTY password reader never echoes test input", async () => {
  const input = new PassThrough() as PassThrough & { isTTY: boolean; isRaw: boolean; setRawMode(value: boolean): void };
  input.isTTY = true;
  input.isRaw = false;
  input.setRawMode = value => { input.isRaw = value; };
  const outputText: string[] = [];
  const output = { isTTY: true, write: (value: string) => { outputText.push(value); return true; } };
  const pending = readHiddenPassword({ input: input as any, output: output as any, prompt: "Test: " });
  input.write(`${strongPassword}\r`);
  assert.equal(await pending, strongPassword);
  assert.equal(outputText.join("").includes(strongPassword), false);
});

test("rotation requires exactly one OWNER", async () => {
  const client = { query: async (sql: string) => {
    if (sql.includes("current_database")) return { rows: [{ database_name: "cthr_production", database_user: "cthr_app", server_version_num: 180004 }] };
    if (sql.includes("pg_advisory")) return { rows: [] };
    if (sql.includes("SELECT persistence_revision")) return { rowCount: 1, rows: [{ persistence_revision: 7 }] };
    if (sql.includes("SET persistence_revision")) return { rowCount: 1, rows: [{ persistence_revision: 8 }] };
    return { rowCount: 0, rows: [] };
  } };
  await assert.rejects(() => rotateProductionOwnerPassword(client as any, strongPassword), /OWNER_ROTATION_REQUIRES_EXACTLY_ONE_OWNER/);
});

test("rotation updates only OWNER hash, revokes sessions, and writes safe audit", async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = { query: async (sql: string, values?: unknown[]) => {
    calls.push({ sql, values });
    if (sql.includes("current_database")) return { rows: [{ database_name: "cthr_production", database_user: "cthr_app", server_version_num: 180004 }] };
    if (sql.includes("SELECT persistence_revision")) return { rowCount: 1, rows: [{ persistence_revision: 7 }] };
    if (sql.includes("SET persistence_revision")) return { rowCount: 1, rows: [{ persistence_revision: 8 }] };
    if (sql.includes("FROM users WHERE role")) return { rowCount: 1, rows: [{ id: "usr_owner", username: "ctk01" }] };
    if (sql.includes("UPDATE users")) return { rowCount: 1, rows: [] };
    if (sql.includes("UPDATE sessions")) return { rowCount: 2, rows: [] };
    return { rowCount: 1, rows: [] };
  } };
  const result = await rotateProductionOwnerPassword(client as any, strongPassword, { hashPassword: async () => "$argon2id$test-hash" });
  assert.deepEqual(result, { ownerId: "usr_owner", sessionsRevoked: 2, previousRevision: 7, nextRevision: 8 });
  assert.equal(calls.filter(call => /SET persistence_revision = persistence_revision \+ 1/.test(call.sql)).length, 1);
  assert.equal(calls.filter(call => /UPDATE users/.test(call.sql)).length, 1);
  assert.match(calls.find(call => /INSERT INTO audit_logs/.test(call.sql))!.sql, /PRODUCTION_OWNER_PASSWORD_ROTATED/);
  const auditValues = calls.find(call => /INSERT INTO audit_logs/.test(call.sql))!.values;
  assert.equal(JSON.stringify(auditValues).includes(strongPassword), false);
  assert.equal(JSON.stringify(auditValues).includes("test-hash"), false);
});
