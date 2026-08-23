import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { POSTGRES_V2_COMMANDS, executePostgresCommandV2 } from "../scripts/server/postgres-v2-modules.mjs";

test("every UI store command is explicitly supported by PostgreSQL V2", async () => {
  const source = await readFile(new URL("../src/stores/dbStore.ts", import.meta.url), "utf8");
  const ui = [...new Set([...source.matchAll(/type:\s*"([a-z][A-Za-z0-9_]*)"/g)].map(match => match[1]))].sort();
  const supported = [...new Set(POSTGRES_V2_COMMANDS)].sort();
  const missing = ui.filter(command => !supported.includes(command));
  const obsolete = supported.filter(command => !ui.includes(command));
  assert.equal(ui.length, 71, `UI command inventory changed: ${ui.join(",")}`);
  assert.deepEqual(missing, []);
  assert.deepEqual(obsolete, []);
  assert.equal(supported.length, ui.length);
});

test("unknown PostgreSQL V2 command remains default-deny", async () => {
  await assert.rejects(
    () => executePostgresCommandV2({ type: "unknownFutureCommand" }, { userId: "owner", role: "owner" }),
    (error: any) => error.code === "POSTGRES_V2_COMMAND_UNSUPPORTED",
  );
});

