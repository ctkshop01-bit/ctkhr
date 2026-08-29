import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { hashPasswordArgon2 } from "./security.mjs";

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,64}$/;
const TARGET_DATABASE = "cloud_sql_production_database";
const TARGET_DATABASE_USER = "cthr_app";
const TARGET_POSTGRES_MAJOR = 18;

export const OWNER_PASSWORD_POLICY = Object.freeze({
  minimumLength: 16,
  maximumLength: 128,
  requiresUppercase: true,
  requiresLowercase: true,
  requiresDigit: true,
  requiresSymbol: true,
  forbidsUsername: true,
  forbidsEmailOrDisplayName: false,
  forbidsCommonPasswords: false,
  forbidsAsciiControlCharacters: true,
});

export function displayOwnerPasswordPolicy(output = process.stderr) {
  output.write([
    "Production OWNER password policy:",
    "- 16 to 128 characters.",
    "- Include at least one uppercase letter, one lowercase letter, one digit, and one symbol.",
    "- Must not contain the OWNER username (case-insensitive).",
    "- ASCII control characters are not allowed.",
    "- Enter the same password twice for confirmation.",
    "",
  ].join("\n"));
}

function bootstrapError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function stageError(error, stage) {
  if (error && typeof error === "object" && !error.bootstrapStage) error.bootstrapStage = stage;
  throw error;
}

export function classifyOwnerBootstrapError(error) {
  const pgCategories = {
    "23502": "NOT_NULL_VIOLATION",
    "23503": "FOREIGN_KEY_VIOLATION",
    "23505": "UNIQUE_VIOLATION",
    "23514": "CHECK_VIOLATION",
    "42703": "UNDEFINED_COLUMN",
  };
  const code = typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
    ? error.code
    : "OWNER_BOOTSTRAP_FAILED";
  return {
    stage: typeof error?.bootstrapStage === "string" ? error.bootstrapStage : "OTHER",
    code,
    category: pgCategories[code]
      || (["PASSWORD_TOO_SHORT", "PASSWORD_TOO_LONG", "MISSING_UPPERCASE", "MISSING_LOWERCASE",
        "MISSING_DIGIT", "MISSING_SYMBOL", "CONTAINS_USERNAME", "DISALLOWED_CONTROL_CHARACTER"]
        .includes(code) ? "PASSWORD_POLICY_VIOLATION" : code),
    table: typeof error?.table === "string" && /^[a-z_][a-z0-9_]*$/.test(error.table) ? error.table : "NONE",
    columnOrConstraint: [error?.column, error?.constraint]
      .find(value => typeof value === "string" && /^[a-z_][a-z0-9_]*$/.test(value)) || "NONE",
  };
}

export function validateOwnerBootstrapRuntime(env = process.env, argv = process.argv.slice(2)) {
  if (env.NODE_ENV !== "production") throw bootstrapError("OWNER_BOOTSTRAP_PRODUCTION_ONLY");
  if (env.DB_PROVIDER !== "postgres") throw bootstrapError("OWNER_BOOTSTRAP_POSTGRES_ONLY");
  if (env.SQL_DB_NAME !== TARGET_DATABASE) {
    throw bootstrapError("OWNER_BOOTSTRAP_DATABASE_CONFIG_MISMATCH");
  }
  if (env.CTHR_CONFIRM_EMPTY_DB_BOOTSTRAP !== "YES") {
    throw bootstrapError("OWNER_BOOTSTRAP_CONFIRMATION_REQUIRED");
  }
  if (argv.length > 0) throw bootstrapError("OWNER_BOOTSTRAP_CLI_ARGUMENTS_BLOCKED");
}

export function readHiddenPassword({
  input = process.stdin,
  output = process.stderr,
  prompt = "Production OWNER password: ",
} = {}) {
  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== "function") {
    return Promise.reject(bootstrapError("OWNER_BOOTSTRAP_HIDDEN_TTY_REQUIRED"));
  }

  return new Promise((resolve, reject) => {
    let password = "";
    const wasRaw = Boolean(input.isRaw);
    const cleanup = () => {
      input.off("data", onData);
      input.setRawMode(wasRaw);
      input.pause();
    };
    const finish = (result, error) => {
      cleanup();
      output.write("\n");
      if (error) reject(error);
      else resolve(result);
    };
    const onData = (chunk) => {
      for (const character of String(chunk)) {
        if (character === "\r" || character === "\n") {
          finish(password);
          return;
        }
        if (character === "\u0003") {
          finish(undefined, bootstrapError("OWNER_BOOTSTRAP_INPUT_CANCELLED"));
          return;
        }
        if (character === "\b" || character === "\u007f") {
          password = password.slice(0, -1);
        } else if (character >= " " && character !== "\u007f") {
          password += character;
        }
      }
    };

    output.write(prompt);
    input.setEncoding("utf8");
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

export async function obtainOwnerPassword({
  env = process.env,
  output = process.stderr,
  promptHidden = readHiddenPassword,
} = {}) {
  const environmentPassword = env.CTHR_BOOTSTRAP_OWNER_PASSWORD;
  delete env.CTHR_BOOTSTRAP_OWNER_PASSWORD;
  if (typeof environmentPassword === "string" && environmentPassword.length > 0) {
    throw bootstrapError("OWNER_PASSWORD_ENVIRONMENT_BLOCKED");
  }
  displayOwnerPasswordPolicy(output);
  const password = await promptHidden({ prompt: "Production OWNER password: " });
  const confirmation = await promptHidden({ prompt: "Confirm production OWNER password: " });
  if (password !== confirmation) {
    throw bootstrapError("OWNER_BOOTSTRAP_PASSWORD_CONFIRMATION_MISMATCH");
  }
  return password;
}

export function validateOwnerBootstrapInput({ username, name, password }) {
  if (!USERNAME_PATTERN.test(String(username || ""))) {
    throw bootstrapError("OWNER_USERNAME_INVALID");
  }
  if (!String(name || "").trim()) throw bootstrapError("OWNER_DISPLAY_NAME_REQUIRED");
  if (typeof password !== "string" || password.length < OWNER_PASSWORD_POLICY.minimumLength) {
    throw bootstrapError("PASSWORD_TOO_SHORT");
  }
  if (password.length > OWNER_PASSWORD_POLICY.maximumLength) throw bootstrapError("PASSWORD_TOO_LONG");
  if (!/[A-Z]/.test(password)) throw bootstrapError("MISSING_UPPERCASE");
  if (!/[a-z]/.test(password)) throw bootstrapError("MISSING_LOWERCASE");
  if (!/[0-9]/.test(password)) throw bootstrapError("MISSING_DIGIT");
  if (!/[^A-Za-z0-9]/.test(password)) throw bootstrapError("MISSING_SYMBOL");
  if (/[\u0000-\u001f\u007f]/.test(password)) throw bootstrapError("DISALLOWED_CONTROL_CHARACTER");
  if (password.toLowerCase().includes(String(username).toLowerCase())) {
    throw bootstrapError("CONTAINS_USERNAME");
  }
}

export async function assertProductionDatabaseIdentity(client, {
  expectedDatabase = TARGET_DATABASE,
  expectedUser = TARGET_DATABASE_USER,
  expectedPostgresMajor = TARGET_POSTGRES_MAJOR,
} = {}) {
  const result = await client.query(`
    SELECT current_database() AS database_name,
      current_user AS database_user,
      current_setting('server_version_num')::int AS server_version_num;
  `);
  const identity = result.rows[0];
  const postgresMajor = Math.floor(Number(identity?.server_version_num) / 10000);
  if (identity?.database_name !== expectedDatabase || identity?.database_user !== expectedUser
    || postgresMajor !== expectedPostgresMajor) {
    throw bootstrapError("OWNER_BOOTSTRAP_DATABASE_IDENTITY_MISMATCH");
  }
  return identity;
}

export async function bootstrapProductionOwner(client, input, {
  hashPassword = hashPasswordArgon2,
  expectedDatabase = TARGET_DATABASE,
  expectedUser = TARGET_DATABASE_USER,
  expectedPostgresMajor = TARGET_POSTGRES_MAJOR,
} = {}) {
  try {
    validateOwnerBootstrapInput(input);
  } catch (error) {
    stageError(error, "PASSWORD_VALIDATION");
  }
  await assertProductionDatabaseIdentity(client, { expectedDatabase, expectedUser, expectedPostgresMajor })
    .catch(error => stageError(error, "PREFLIGHT_IDENTITY"));
  await client.query("SELECT pg_advisory_xact_lock(hashtext('cthr-owner-bootstrap'));")
    .catch(error => stageError(error, "ADVISORY_LOCK"));
  const counts = await client.query(`
    SELECT
      COUNT(*)::int AS user_count,
      COUNT(*) FILTER (WHERE role = 'owner')::int AS owner_count
    FROM users;
  `).catch(error => stageError(error, "EMPTY_DATABASE_GUARD"));
  const userCount = Number(counts.rows[0]?.user_count || 0);
  const ownerCount = Number(counts.rows[0]?.owner_count || 0);
  if (ownerCount > 0) stageError(bootstrapError("OWNER_ALREADY_EXISTS"), "EMPTY_DATABASE_GUARD");
  if (userCount > 0) stageError(bootstrapError("DATABASE_NOT_EMPTY"), "EMPTY_DATABASE_GUARD");

  const ownerId = `usr_owner_${randomUUID()}`;
  const createdAtISO = new Date().toISOString();
  const passwordHash = await hashPassword(input.password)
    .catch(error => stageError(error, "ARGON2ID_HASHING"));
  if (!String(passwordHash).startsWith("$argon2id$")) {
    stageError(bootstrapError("PASSWORD_HASH_INVALID"), "ARGON2ID_HASHING");
  }

  await client.query(`
    INSERT INTO users (
      id, username, password_hash, name, role, status,
      must_change_password_on_first_login, created_at_iso
    ) VALUES ($1, $2, $3, $4, 'owner', 'active', FALSE, $5);
  `, [ownerId, input.username, passwordHash, input.name.trim(), createdAtISO])
    .catch(error => stageError(error, "OWNER_INSERT"));
  await client.query(`
    INSERT INTO audit_logs (
      id, actor_user_id, actor_role, action, entity_type, entity_id,
      after, reason, created_at_iso
    ) VALUES ($1, $2, 'owner', 'PRODUCTION_OWNER_BOOTSTRAPPED', 'user', $2,
      $3::jsonb, 'One-time production owner bootstrap', $4);
  `, [
    `audit_${randomUUID()}`,
    ownerId,
    JSON.stringify({ id: ownerId, username: input.username, role: "owner", status: "active" }),
    createdAtISO,
  ]).catch(error => stageError(error, "AUDIT_LOG_INSERT"));
  return { ownerId, username: input.username };
}

async function main() {
  validateOwnerBootstrapRuntime();
  const input = {
    username: process.env.CTHR_BOOTSTRAP_OWNER_USERNAME,
    name: process.env.CTHR_BOOTSTRAP_OWNER_NAME,
    password: await obtainOwnerPassword(),
  };
  const { withPgTransaction, closePgPool } = await import("./pg-store.mjs");
  try {
    const result = await withPgTransaction("bootstrapProductionOwner", client => bootstrapProductionOwner(client, input));
    console.log(`OWNER_BOOTSTRAP_STATUS=PASS OWNER_ID=${result.ownerId} USERNAME=${result.username}`);
  } finally {
    input.password = undefined;
    delete process.env.CTHR_BOOTSTRAP_OWNER_PASSWORD;
    await closePgPool();
  }
}

if (
  process.argv[1]?.replaceAll("\\", "/").endsWith("/scripts/server/bootstrap-production-owner.mjs") &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(error => {
    const safe = classifyOwnerBootstrapError(error);
    console.error(`OWNER_BOOTSTRAP_STATUS=FAIL STAGE=${safe.stage} CODE=${safe.code} CATEGORY=${safe.category} TABLE=${safe.table} COLUMN_OR_CONSTRAINT=${safe.columnOrConstraint}`);
    process.exitCode = 1;
  });
}
