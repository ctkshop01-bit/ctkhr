import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import pg from "pg";
import { closePgPool } from "../scripts/server/pg-store.mjs";
import { getPostgresAuthUserV2, loginPostgresV2, revokePostgresSessionV2, validatePostgresSessionV2 } from "../scripts/server/auth-service-v2.mjs";

if (process.env.RUN_POSTGRES_INTEGRATION_TESTS !== "true" || !String(process.env.SQL_DB_NAME || "").startsWith("cthr_auth_v2_test")) {
  throw new Error("Auth V2 integration requires an isolated cthr_auth_v2_test* database");
}

const connection = { host: process.env.SQL_HOST, port: Number(process.env.SQL_PORT), database: process.env.SQL_DB_NAME, user: process.env.SQL_USER, password: process.env.SQL_PASSWORD, ssl: false };
const schemaSql = await readFile(new URL("../artifacts/cthr-production-schema.sql", import.meta.url), "utf8");

test("OWNER ADMIN EMPLOYEE direct PostgreSQL auth, sessions, RBAC roles and revocation", async () => {
  const client = new pg.Client(connection); await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await client.query(schemaSql);
  const password = `AuthV2-${randomBytes(20).toString("base64url")}!`;
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  for (const role of ["owner", "admin", "employee"]) {
    await client.query(`INSERT INTO users (id,username,password_hash,name,role,status)
      VALUES ($1,$2,$3,$4,$5,'active');`, [`v2_${role}`, `v2_${role}`, hash, `V2 ${role}`, role]);
  }
  await client.end();

  for (const role of ["owner", "admin", "employee"]) {
    const result: any = await loginPostgresV2({ login: ` V2_${role.toUpperCase()} `, password, ip: "127.0.0.1", userAgent: "v2-integration" });
    assert.equal(result.ok, true);
    assert.equal(result.user.role, role);
    assert.equal(result.user.passwordHash, undefined);
    const session: any = await validatePostgresSessionV2(result.token);
    assert.equal(session.userId, `v2_${role}`);
    assert.equal(session.role, role);
    const me: any = await getPostgresAuthUserV2(session.userId);
    assert.equal(me.id, session.userId);
    await revokePostgresSessionV2(result.token);
    assert.equal(await validatePostgresSessionV2(result.token), null);
  }

  const wrong: any = await loginPostgresV2({ login: "v2_owner", password: `${password}x` });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, "INVALID_CREDENTIALS");
});

test.after(async () => closePgPool());
