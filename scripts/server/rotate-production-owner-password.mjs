import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  assertProductionDatabaseIdentity,
  classifyOwnerBootstrapError,
  displayOwnerPasswordPolicy,
  readHiddenPassword,
  validateOwnerBootstrapInput,
} from "./bootstrap-production-owner.mjs";
import { hashPasswordArgon2 } from "./security.mjs";
import { claimPersistenceRevision } from "./pg-store.mjs";

function rotationError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

export function validateOwnerRotationRuntime(env = process.env, argv = process.argv.slice(2)) {
  if (env.NODE_ENV !== "production") throw rotationError("OWNER_ROTATION_PRODUCTION_ONLY");
  if (env.DB_PROVIDER !== "postgres") throw rotationError("OWNER_ROTATION_POSTGRES_ONLY");
  if (env.SQL_DB_NAME !== "cloud_sql_production_database") throw rotationError("OWNER_ROTATION_DATABASE_CONFIG_MISMATCH");
  if (env.CTHR_CONFIRM_OWNER_PASSWORD_ROTATION !== "YES") throw rotationError("OWNER_ROTATION_CONFIRMATION_REQUIRED");
  if (argv.length > 0) throw rotationError("OWNER_ROTATION_CLI_ARGUMENTS_BLOCKED");
  for (const key of ["OWNER_PASSWORD", "CTHR_OWNER_PASSWORD", "CTHR_BOOTSTRAP_OWNER_PASSWORD"]) {
    if (Object.hasOwn(env, key)) {
      delete env[key];
      throw rotationError("OWNER_PASSWORD_ENVIRONMENT_BLOCKED");
    }
  }
}

export async function obtainRotatedOwnerPassword({ ownerUsername, promptHidden = readHiddenPassword, output = process.stderr } = {}) {
  displayOwnerPasswordPolicy(output);
  const password = await promptHidden({ prompt: "New production OWNER password: " });
  const confirmation = await promptHidden({ prompt: "Confirm new production OWNER password: " });
  if (password !== confirmation) throw rotationError("OWNER_ROTATION_PASSWORD_CONFIRMATION_MISMATCH");
  validateOwnerBootstrapInput({ username: ownerUsername, name: "Existing OWNER", password });
  return password;
}

export async function rotateProductionOwnerPassword(client, password, { hashPassword = hashPasswordArgon2, identityOptions } = {}) {
  await assertProductionDatabaseIdentity(client, identityOptions);
  await client.query("SELECT pg_advisory_xact_lock(hashtext('cthr-owner-password-rotation'));");
  const metadata = await client.query("SELECT persistence_revision FROM app_schema_metadata WHERE singleton = TRUE FOR UPDATE;");
  if (metadata.rowCount !== 1) throw rotationError("PERSISTENCE_METADATA_MISSING");
  const previousRevision = Number(metadata.rows[0].persistence_revision);
  const nextRevision = await claimPersistenceRevision(client, previousRevision);
  const owners = await client.query("SELECT id, username FROM users WHERE role = 'owner' ORDER BY id FOR UPDATE;");
  if (owners.rowCount !== 1) throw rotationError("OWNER_ROTATION_REQUIRES_EXACTLY_ONE_OWNER");
  const owner = owners.rows[0];
  validateOwnerBootstrapInput({ username: owner.username, name: "Existing OWNER", password });
  const passwordHash = await hashPassword(password);
  if (!String(passwordHash).startsWith("$argon2id$")) throw rotationError("PASSWORD_HASH_INVALID");
  const updated = await client.query(`
    UPDATE users
       SET password_hash = $1, failed_login_count = 0, locked_until_iso = NULL,
           must_change_password_on_first_login = FALSE
     WHERE id = $2 AND role = 'owner';
  `, [passwordHash, owner.id]);
  if (updated.rowCount !== 1) throw rotationError("OWNER_ROTATION_UPDATE_FAILED");
  const revoked = await client.query(`
    UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND revoked_at IS NULL;
  `, [owner.id]);
  await client.query(`
    INSERT INTO audit_logs (
      id, actor_user_id, actor_role, action, entity_type, entity_id,
      after, reason, created_at_iso
    ) VALUES ($1, $2, 'owner', 'PRODUCTION_OWNER_PASSWORD_ROTATED', 'user', $2,
      $3::jsonb, 'Security rotation after credential exposure', $4);
  `, [
    `audit_${randomUUID()}`,
    owner.id,
    JSON.stringify({ id: owner.id, role: "owner", passwordRotated: true, sessionsRevoked: revoked.rowCount }),
    new Date().toISOString(),
  ]);
  return { ownerId: owner.id, sessionsRevoked: revoked.rowCount, previousRevision, nextRevision };
}

async function main() {
  validateOwnerRotationRuntime();
  const { withPgTransaction, closePgPool } = await import("./pg-store.mjs");
  let password;
  try {
    const owner = await withPgTransaction("ownerRotationPreflight", async client => {
      await assertProductionDatabaseIdentity(client);
      const result = await client.query("SELECT id, username FROM users WHERE role = 'owner' ORDER BY id FOR UPDATE;");
      if (result.rowCount !== 1) throw rotationError("OWNER_ROTATION_REQUIRES_EXACTLY_ONE_OWNER");
      return result.rows[0];
    });
    password = await obtainRotatedOwnerPassword({ ownerUsername: owner.username });
    const result = await withPgTransaction("rotateProductionOwnerPassword", client => rotateProductionOwnerPassword(client, password));
    console.log(`OWNER_ROTATION_STATUS=PASS OWNER_ID=${result.ownerId} SESSIONS_REVOKED=${result.sessionsRevoked} PERSISTENCE_REVISION=${result.nextRevision}`);
  } finally {
    password = undefined;
    for (const key of ["OWNER_PASSWORD", "CTHR_OWNER_PASSWORD", "CTHR_BOOTSTRAP_OWNER_PASSWORD"]) delete process.env[key];
    await closePgPool();
  }
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("/scripts/server/rotate-production-owner-password.mjs")
  && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const safe = classifyOwnerBootstrapError(error);
    console.error(`OWNER_ROTATION_STATUS=FAIL CODE=${safe.code} CATEGORY=${safe.category}`);
    process.exitCode = 1;
  });
}
