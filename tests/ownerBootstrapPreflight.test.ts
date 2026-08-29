import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import {
  assertProductionDatabaseIdentity,
  bootstrapProductionOwner,
  classifyOwnerBootstrapError,
  displayOwnerPasswordPolicy,
  obtainOwnerPassword,
  readHiddenPassword,
  validateOwnerBootstrapInput,
  validateOwnerBootstrapRuntime,
} from "../scripts/server/bootstrap-production-owner.mjs";

const runtime = {
  NODE_ENV: "production",
  DB_PROVIDER: "postgres",
  SQL_DB_NAME: "cloud_sql_production_database",
  CTHR_CONFIRM_EMPTY_DB_BOOTSTRAP: "YES",
};

test("runtime is production/PostgreSQL/target-database only and refuses CLI arguments", () => {
  assert.doesNotThrow(() => validateOwnerBootstrapRuntime({ ...runtime }, []));
  assert.throws(() => validateOwnerBootstrapRuntime({ ...runtime, NODE_ENV: "test" }, []), /PRODUCTION_ONLY/);
  assert.throws(() => validateOwnerBootstrapRuntime({ ...runtime, DB_PROVIDER: "json" }, []), /POSTGRES_ONLY/);
  assert.throws(() => validateOwnerBootstrapRuntime({ ...runtime, SQL_DB_NAME: "other" }, []), /DATABASE_CONFIG_MISMATCH/);
  assert.throws(() => validateOwnerBootstrapRuntime({ ...runtime }, ["--password=unsafe"]), /CLI_ARGUMENTS_BLOCKED/);
});

test("password policy requires 16 characters and four character classes", () => {
  assert.doesNotThrow(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "Unique!Access2026#" }));
  assert.throws(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "TooShort1!" }), /PASSWORD_TOO_SHORT/);
  assert.throws(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "alllowercasepassword" }), /MISSING_UPPERCASE/);
  assert.throws(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "ALLUPPERCASE!2026" }), /MISSING_LOWERCASE/);
  assert.throws(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "NoDigitsHere!Pass" }), /MISSING_DIGIT/);
  assert.throws(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "NoSymbolsHere2026" }), /MISSING_SYMBOL/);
  assert.throws(() => validateOwnerBootstrapInput({ username: "owner.prod", name: "Owner", password: "owner.prod!Access2026" }), /CONTAINS_USERNAME/);
});

test("password validation failures expose only safe category and stage", async () => {
  const client = { query: async () => { throw new Error("database must not be reached"); } } as any;
  await assert.rejects(
    () => bootstrapProductionOwner(client, { username: "ctk01", name: "Owner", password: "TooShort1!" }),
    (error: any) => {
      assert.deepEqual(classifyOwnerBootstrapError(error), {
        stage: "PASSWORD_VALIDATION",
        code: "PASSWORD_TOO_SHORT",
        category: "PASSWORD_POLICY_VIOLATION",
        table: "NONE",
        columnOrConstraint: "NONE",
      });
      return true;
    },
  );
});

test("PostgreSQL failures retain only safe stage, code and schema identifiers", () => {
  const error: any = Object.assign(new Error("sensitive driver detail"), {
    code: "23502",
    bootstrapStage: "OWNER_INSERT",
    table: "users",
    column: "created_at_iso",
    detail: "must never be reported",
  });
  assert.deepEqual(classifyOwnerBootstrapError(error), {
    stage: "OWNER_INSERT",
    code: "23502",
    category: "NOT_NULL_VIOLATION",
    table: "users",
    columnOrConstraint: "created_at_iso",
  });
});

test("hidden terminal input never echoes password", async () => {
  const input = new PassThrough() as PassThrough & { isTTY: boolean; isRaw: boolean; setRawMode(value: boolean): void };
  input.isTTY = true;
  input.isRaw = false;
  input.setRawMode = value => { input.isRaw = value; };
  const output = new PassThrough() as PassThrough & { isTTY: boolean };
  output.isTTY = true;
  let rendered = "";
  output.on("data", chunk => { rendered += String(chunk); });
  const password = "Hidden!Owner2026#";
  const pending = readHiddenPassword({ input, output, prompt: "Secret: " });
  input.write(`${password}\r`);
  assert.equal(await pending, password);
  assert.equal(rendered.includes(password), false);
  assert.equal(input.isRaw, false);
});

test("interactive password is confirmed and environment password is removed immediately", async () => {
  const answers = ["Hidden!Owner2026#", "Hidden!Owner2026#"];
  let policy = "";
  const output = { write: (value: string) => { policy += value; } } as any;
  assert.equal(await obtainOwnerPassword({ env: {}, output, promptHidden: async () => answers.shift() }), "Hidden!Owner2026#");
  assert.match(policy, /16 to 128 characters/);
  assert.match(policy, /uppercase letter/);
  const env = { CTHR_BOOTSTRAP_OWNER_PASSWORD: "EnvOnly!Owner2026#" };
  await assert.rejects(() => obtainOwnerPassword({ env, promptHidden: async () => "unused" }), /OWNER_PASSWORD_ENVIRONMENT_BLOCKED/);
  assert.equal("CTHR_BOOTSTRAP_OWNER_PASSWORD" in env, false);
});

test("database identity guard checks database, user and PostgreSQL major", async () => {
  const matching = { query: async () => ({ rows: [{ database_name: "cloud_sql_production_database", database_user: "cthr_app", server_version_num: 180004 }] }) } as any;
  await assert.doesNotReject(() => assertProductionDatabaseIdentity(matching));
  const wrong = { query: async () => ({ rows: [{ database_name: "legacy", database_user: "cthr_app", server_version_num: 180004 }] }) } as any;
  await assert.rejects(() => assertProductionDatabaseIdentity(wrong), /DATABASE_IDENTITY_MISMATCH/);
});
