import test from "node:test";
import assert from "node:assert/strict";
import {
  getPgPool,
  withPgClient,
  checkPgHealth,
  testPgConnection,
  isTransientPgError,
  POOL_CONFIG,
  MAX_RETRY,
} from "../scripts/server/pg-store.mjs";
import { loginWithSharedDb } from "../scripts/server/app-db-commands.mjs";
import { validateSession, revokeSession } from "../scripts/server/security.mjs";
import { ensureSharedDbFile, saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { resolve } from "node:path";
import type { User } from "../src/types.ts";

test("Cloud SQL Postgres Connection Pool Resilience & Transient Retry Suite", async () => {
  const dataFilePath = resolve(process.cwd(), "data", "app-db.json");

  // 1. Audit Pool configuration
  assert.equal(POOL_CONFIG.max, 5, "Pool max must be 5 for serverless Cloud Run");
  assert.equal(POOL_CONFIG.min, 0, "Pool min must be 0 for scale-to-zero");
  assert.equal(POOL_CONFIG.idleTimeoutMillis, 10000, "Idle timeout must be 10000ms");
  assert.equal(POOL_CONFIG.connectionTimeoutMillis, 5000, "Connection timeout must be 5000ms");
  assert.equal(POOL_CONFIG.keepAlive, true, "KeepAlive must be enabled");
  assert.equal(MAX_RETRY, 3, "Max retry must match the three configured retry backoff intervals");

  // 2. Transient error predicate verification
  assert.equal(isTransientPgError({ code: "ECONNRESET" }), true);
  assert.equal(isTransientPgError({ code: "EPIPE" }), true);
  assert.equal(isTransientPgError({ message: "read ECONNRESET" }), true);
  assert.equal(isTransientPgError({ message: "write EPIPE" }), true);
  assert.equal(isTransientPgError({ message: "Connection terminated unexpectedly" }), true);
  assert.equal(isTransientPgError({ code: "23505" }), false, "Unique constraint violation is not transient");
  assert.equal(isTransientPgError({ code: "42601" }), false, "Syntax error is not transient");

  // 3. PostgreSQL direct connection & health check
  const conn = await testPgConnection();
  assert.equal(conn.ok, true);
  const health = await checkPgHealth();
  assert.equal(health.ok, true);

  // 4. 20 consecutive health and DB operations (stability test)
  console.log("=== Running 20x Consecutive DB Stability Operations ===");
  for (let i = 0; i < 20; i++) {
    const h = await checkPgHealth();
    assert.equal(h.ok, true, `Health check iteration ${i + 1} failed`);
    const val = await withPgClient(`stability_${i}`, async (client) => {
      const res = await client.query("SELECT $1::int AS val, NOW() AS now;", [i]);
      return res.rows[0].val;
    });
    assert.equal(val, i);
  }
  console.log("20x DB stability test passed!");

  // 5. 10 consecutive login & session validation operations
  console.log("=== Running 10x Consecutive Login / Session Operations ===");
  const createdTokens: string[] = [];
  for (let i = 0; i < 10; i++) {
    const { initialized, db } = await ensureSharedDbFile(dataFilePath);
    assert.equal(initialized, true);
    assert.ok(db);

    const isEven = i % 2 === 0;
    const username = isEven ? "admin" : "ctk01";
    const password = isEven ? "admin123" : "123456";
    const expectedRole = isEven ? "admin" : "employee";

    const loginRes = await loginWithSharedDb(db, username, password, "127.0.0.1", `Agent-${i}`);
    assert.equal(loginRes.ok, true, `Login iteration ${i + 1} failed for ${username}`);
    assert.ok(loginRes.token);
    assert.equal(loginRes.user.role, expectedRole);

    createdTokens.push(loginRes.token);
    await saveSharedDb(dataFilePath, db);

    // Validate session
    const valid = validateSession(db, loginRes.token);
    assert.ok(valid, `Session token validation failed for iteration ${i + 1}`);
    assert.equal(valid.role, expectedRole);
  }
  console.log("10x Login / Session test passed!");

  // Clean up created test sessions
  const { db: cleanDb } = await ensureSharedDbFile(dataFilePath);
  for (const token of createdTokens) {
    revokeSession(cleanDb, token);
  }
  await saveSharedDb(dataFilePath, cleanDb);

  // 6. Verify user & employee integrity
  const { db: finalDb } = await ensureSharedDbFile(dataFilePath);
  assert.equal(finalDb.users.length, 5, "Must maintain exactly 5 users");
  assert.equal(finalDb.users.filter((u: User) => u.role !== "admin").length, 4, "Must maintain 4 employees");

  const pool = getPgPool();
  await pool.end();
});
