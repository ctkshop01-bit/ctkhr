import { readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const testsDir = join(root, "tests");
const requested = process.argv.slice(2);
const discoveredTestFiles = requested.length > 0
  ? requested.map((file) => join(root, file))
  : (await readdir(testsDir))
      .filter((file) => file.endsWith(".test.ts"))
      .sort()
      .map((file) => join(testsDir, file));

const postgresIntegrationTests = new Set([
  "auditLogPostgresV1.test.ts",
  "cloudsqlConnectionResilience.test.ts",
  "pgPoolDiagnostics.test.ts",
  "productionHttpLoginRouteE2E.test.ts",
  "productionPostgresLoginE2E.test.ts",
  "postgresIsolationV1.test.ts",
  "authV2Postgres.test.ts",
  "postgresV2Modules.test.ts",
]);
const testFiles = discoveredTestFiles.filter(file => !postgresIntegrationTests.has(file.split(/[\\/]/).at(-1)));

if (requested.length === 0) {
  console.log("PostgreSQL integration is isolated from regression; run npm run test:postgres separately.");
}

const child = spawn(process.execPath, ["--import", "tsx", "--test", "--test-concurrency=1", ...testFiles], {
  cwd: root,
  env: {
    ...process.env,
    DB_PROVIDER: "file",
    NODE_OPTIONS: [
      process.env.NODE_OPTIONS,
      `--require=${join(root, "scripts", "windows-userinfo-shim.cjs")}`,
    ].filter(Boolean).join(" "),
  },
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
