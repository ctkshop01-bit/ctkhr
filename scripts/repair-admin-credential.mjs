import argon2 from "argon2";
import { getPgPool } from "./server/pg-store.mjs";

const NEW_ADMIN_PASSWORD = process.env.NEW_ADMIN_PASSWORD;
if (!NEW_ADMIN_PASSWORD) {
  throw new Error("NEW_ADMIN_PASSWORD is required");
}

async function main() {
  console.log("=== Starting usr_admin Authentication Credential Repair ===");

  // 1. Generate Argon2id hash
  const passwordHash = await argon2.hash(NEW_ADMIN_PASSWORD, { type: argon2.argon2id });
  
  if (!passwordHash.startsWith("$argon2id$")) {
    throw new Error("Generated hash is not Argon2id!");
  }
  if (passwordHash.length <= 90) {
    throw new Error(`Generated hash length too short: ${passwordHash.length}`);
  }

  console.log("[ARGON2_GENERATION]: SUCCESS (Length:", passwordHash.length, ", Prefix:", passwordHash.substring(0, 10), ")");

  // 2. Connect to Cloud SQL
  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN;");

    // 3. Update usr_admin in Cloud SQL
    const updateRes = await client.query(
      `UPDATE users 
       SET password_hash = $1, failed_login_count = 0, locked_until_iso = NULL 
       WHERE id = 'usr_admin' AND role = 'admin' 
       RETURNING id, username, role;`,
      [passwordHash]
    );

    if (updateRes.rowCount !== 1) {
      throw new Error(`Expected to update 1 user, updated: ${updateRes.rowCount}`);
    }

    // 4. Revoke existing sessions for usr_admin
    const revokeRes = await client.query(
      `UPDATE sessions 
       SET revoked_at = NOW() 
       WHERE user_id = 'usr_admin' AND revoked_at IS NULL;`
    );

    console.log(`[REVOKE_OLD_SESSIONS]: Revoked ${revokeRes.rowCount} active session(s) for usr_admin`);

    await client.query("COMMIT;");
    console.log("[DB_TRANSACTION]: COMMITTED SUCCESSFULLY");

    // 5. Read back from database to verify
    const verifyRes = await client.query(
      `SELECT id, username, role, failed_login_count, locked_until_iso, 
              length(password_hash) as hash_len, 
              substring(password_hash from 1 for 10) as prefix
       FROM users 
       WHERE id = 'usr_admin';`
    );

    const userRow = verifyRes.rows[0];
    const isArgon2 = userRow.prefix === "$argon2id$";
    const hashLen = parseInt(userRow.hash_len, 10);
    const failedCount = parseInt(userRow.failed_login_count, 10);
    const lockedUntil = userRow.locked_until_iso;

    console.log("=== Cloud SQL Read-Back Verification ===");
    console.log("USER_ID =", userRow.id);
    console.log("USERNAME =", userRow.username);
    console.log("ROLE =", userRow.role);
    console.log("PASSWORD_HASH_TYPE =", isArgon2 ? "ARGON2" : "UNKNOWN");
    console.log("PASSWORD_HASH_LENGTH =", hashLen, "( > 90 :", hashLen > 90 ? "YES" : "NO", ")");
    console.log("PASSWORD_HASH_PREFIX =", userRow.prefix);
    console.log("FAILED_LOGIN_COUNT =", failedCount);
    console.log("LOCKED_UNTIL =", lockedUntil === null ? "NULL" : lockedUntil);

    // 6. Verify non-destructive state: count users and employees
    const statsRes = await client.query(
      `SELECT 
         count(*) as total_users,
         count(*) FILTER (WHERE role = 'employee') as total_employees,
         count(*) FILTER (WHERE role = 'admin') as total_admins
       FROM users;`
    );

    console.log("=== Non-Destructive Integrity Stats ===");
    console.log("TOTAL_USERS =", statsRes.rows[0].total_users);
    console.log("TOTAL_EMPLOYEES =", statsRes.rows[0].total_employees);
    console.log("TOTAL_ADMINS =", statsRes.rows[0].total_admins);

  } catch (err) {
    await client.query("ROLLBACK;");
    console.error("[ERROR]: Transaction rolled back:", err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => {
  console.error("Execution failed:", err);
  process.exit(1);
});
