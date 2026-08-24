import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { executePostgresCommandV2 } from "../scripts/server/postgres-v2-modules.mjs";

test("production PostgreSQL disables whole-AppDb persistence and routes commands through V2", async () => {
  const previous = { NODE_ENV: process.env.NODE_ENV, DB_PROVIDER: process.env.DB_PROVIDER };
  process.env.NODE_ENV = "production";
  process.env.DB_PROVIDER = "postgres";
  try {
    await assert.rejects(
      () => saveSharedDb("unused.json", { persistenceRevision: 0 }),
      (error: any) => error.code === "WHOLE_DATABASE_SAVE_DISABLED",
    );
    await assert.rejects(
      () => executePostgresCommandV2({ type: "legacyWholeSnapshotSave" }, { userId: "owner", role: "owner" }),
      (error: any) => error.code === "POSTGRES_V2_COMMAND_UNSUPPORTED",
    );
  } finally {
    if (previous.NODE_ENV === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous.NODE_ENV;
    if (previous.DB_PROVIDER === undefined) delete process.env.DB_PROVIDER; else process.env.DB_PROVIDER = previous.DB_PROVIDER;
  }
});

test("HTTP production command path does not call saveSharedDb for PostgreSQL V2", async () => {
  const source = await readFile(new URL("../scripts/server/http-api.mjs", import.meta.url), "utf8");
  assert.match(source, /executePostgresCommandV2\(body, sessionContext\)/);
  assert.match(source, /if \(!postgresV2 && result\.db\)/);
});

