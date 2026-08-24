import { randomUUID } from "node:crypto";
import { withPgClient, withPgTransaction } from "./pg-store.mjs";

const AUTH_ROLES = new Set(["owner", "admin", "employee"]);

export function mapAuthUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email || null,
    passwordHash: row.password_hash,
    name: row.name,
    nameTh: row.name_th,
    role: AUTH_ROLES.has(row.role) ? row.role : "employee",
    status: row.status,
    employeeNo: row.employee_no,
    department: row.department,
    title: row.title,
    failedLoginCount: Number(row.failed_login_count || 0),
    lockedUntilISO: row.locked_until_iso ? new Date(row.locked_until_iso).toISOString() : null,
    mustChangePasswordOnFirstLogin: Boolean(row.must_change_password_on_first_login),
  };
}

export async function findAuthUserByLogin(client, normalizedLogin, { forUpdate = false } = {}) {
  const result = await client.query(`
    SELECT id, username, to_jsonb(users)->>'email' AS email,
           password_hash, name, name_th, role, status,
           employee_no, department, title, failed_login_count, locked_until_iso,
           must_change_password_on_first_login
      FROM users
     WHERE lower(username) = $1
        OR lower(COALESCE(to_jsonb(users)->>'email', '')) = $1
     ORDER BY CASE WHEN lower(username) = $1 THEN 0 ELSE 1 END
     LIMIT 1
     ${forUpdate ? "FOR UPDATE" : ""};
  `, [normalizedLogin]);
  return mapAuthUserRow(result.rows[0]);
}

export async function insertAuthAudit(client, { actorUserId, actorRole, action, entityId, reason, ip, userAgent }) {
  await client.query(`
    INSERT INTO audit_logs
      (id, actor_user_id, actor_role, action, entity_type, entity_id, reason, ip, user_agent, created_at_iso)
    VALUES ($1,$2,$3,$4,'auth',$5,$6,$7,$8,CURRENT_TIMESTAMP);
  `, [`aud_${randomUUID()}`, actorUserId || "system", actorRole || "system", action, entityId || null, reason || "", String(ip || "").slice(0, 64), String(userAgent || "")]);
}

export async function runAuthTransaction(operation, callback) {
  return withPgTransaction(`auth-v2:${operation}`, callback);
}

export async function runAuthRead(operation, callback) {
  return withPgClient(`auth-v2:${operation}`, callback);
}
