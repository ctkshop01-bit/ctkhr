import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { hashAuthSessionToken, normalizeAuthLogin, sanitizeAuthUser } from "../scripts/server/auth-service-v2.mjs";

test("Auth V2 normalizes username/email and never exposes credential state", () => {
  assert.equal(normalizeAuthLogin("  OWNER@Example.COM  "), "owner@example.com");
  assert.equal(hashAuthSessionToken("token").length, 64);
  const safe: any = sanitizeAuthUser({ id: "u1", username: "owner", role: "owner", passwordHash: "secret", failedLoginCount: 3, lockedUntilISO: "x" });
  assert.equal(safe.passwordHash, undefined);
  assert.equal(safe.failedLoginCount, undefined);
  assert.equal(safe.lockedUntilISO, undefined);
});

test("production login and session validation use PostgreSQL Auth V2, not AppDb snapshot", async () => {
  const http = await readFile(new URL("../scripts/server/http-api.mjs", import.meta.url), "utf8");
  const service = await readFile(new URL("../scripts/server/auth-service-v2.mjs", import.meta.url), "utf8");
  const server = await readFile(new URL("../server.ts", import.meta.url), "utf8");
  assert.match(http, /loginPostgresV2\(\{ login: username, password/);
  assert.match(http, /validatePostgresSessionV2/);
  assert.match(service, /argon2\.verify\(user\.passwordHash, password\)/);
  assert.match(service, /INSERT INTO sessions/);
  assert.match(server, /PRODUCTION_POSTGRES_REQUIRED/);
});

