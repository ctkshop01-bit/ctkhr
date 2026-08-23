import { randomBytes, randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";

if (process.env.RUN_POSTGRES_INTEGRATION_TESTS !== "true") {
  throw new Error("RUN_POSTGRES_INTEGRATION_TESTS=true is required");
}
const runtimeRoot = process.env.EMBEDDED_POSTGRES_ROOT;
if (!runtimeRoot || !existsSync(runtimeRoot)) throw new Error("A local EMBEDDED_POSTGRES_ROOT is required");
const { default: EmbeddedPostgres } = await import(pathToFileURL(resolve(runtimeRoot, "node_modules/embedded-postgres/dist/index.js")).href);
const database = `cthr_test_${Date.now()}_${randomBytes(4).toString("hex")}`;
if (/production/i.test(database)) throw new Error("Unsafe database name refused");
const port = randomInt(20000, 45000);
const user = "cthr_gate";
const password = randomBytes(32).toString("base64url");
const databaseDir = resolve(process.env.TEMP || process.cwd(), database);
const server = new EmbeddedPostgres({ databaseDir, port, user, password, persistent: true, initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog() {}, onError: console.error });
const env = { ...process.env, NODE_ENV: "test", DB_PROVIDER: "postgres", SQL_HOST: "127.0.0.1", SQL_PORT: String(port), SQL_DB_NAME: database, SQL_USER: user, SQL_PASSWORD: password, SQL_ADMIN_USER: user, SQL_ADMIN_PASSWORD: password, ALLOW_DEV_SEED: "false", ALLOW_QUICK_LOGIN: "false" };

function runPhase(phase) {
  return new Promise((resolveExit, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "--test", "--test-concurrency=1", "tests/postgresIsolationV1.test.ts"], {
      cwd: process.cwd(), env: { ...env, PG_GATE_PHASE: phase, NODE_OPTIONS: [env.NODE_OPTIONS, `--require=${resolve("scripts/windows-userinfo-shim.cjs")}`].filter(Boolean).join(" ") }, stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", code => resolveExit(code ?? 1));
  });
}

let code = 1;
try {
  await server.initialise();
  await server.start();
  await server.createDatabase(database);
  code = await runPhase("write");
  if (code === 0) {
    await server.stop();
    await server.start();
    code = await runPhase("restart");
  }
} finally {
  await server.stop().catch(() => {});
  const expectedPrefix = resolve(process.env.TEMP || process.cwd(), "cthr_test_");
  if (!databaseDir.startsWith(expectedPrefix)) throw new Error("Unsafe temporary database cleanup path refused");
  await rm(databaseDir, { recursive: true, force: true });
}
process.exit(code);
