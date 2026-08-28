import argon2 from "argon2";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPasswordArgon2 } from "./security.mjs";
import {
  findAuthUserByLogin,
  insertAuthAudit,
  mapAuthUserRow,
  runAuthRead,
  runAuthTransaction,
} from "./auth-repository-v2.mjs";

const AUTH_ROLES = new Set(["owner", "admin", "employee"]);
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeAuthLogin(value) {
  return String(value || "").normalize("NFKC").trim().toLowerCase();
}

export function hashAuthSessionToken(token) {
  return createHash("sha256").update(String(token || "")).digest("hex");
}

export function sanitizeAuthUser(user) {
  if (!user) return null;
  const { passwordHash, failedLoginCount, lockedUntilISO, ...safe } = user;
  return safe;
}

export async function loginPostgresV2({ login, password, ip = "", userAgent = "" }) {
  const normalizedLogin = normalizeAuthLogin(login);
  if (!normalizedLogin || typeof password !== "string" || password.length === 0) {
    return { ok: false, code: "INVALID_CREDENTIALS" };
  }

  return runAuthTransaction("login", async client => {
    const user = await findAuthUserByLogin(client, normalizedLogin, { forUpdate: true });
    if (!user || user.status !== "active" || !AUTH_ROLES.has(user.role)) {
      await insertAuthAudit(client, { actorUserId: user?.id || "system", actorRole: user?.role || "system", action: "login_failed", entityId: user?.id, reason: "Invalid credentials or inactive account", ip, userAgent });
      return { ok: false, code: "INVALID_CREDENTIALS" };
    }
    if (user.lockedUntilISO && new Date(user.lockedUntilISO).getTime() > Date.now()) {
      await insertAuthAudit(client, { actorUserId: user.id, actorRole: user.role, action: "login_failed_locked", entityId: user.id, reason: "Account is temporarily locked", ip, userAgent });
      return { ok: false, code: "ACCOUNT_LOCKED" };
    }

    let valid = false;
    if (String(user.passwordHash || "").startsWith("$argon2id$")) {
      try { valid = await argon2.verify(user.passwordHash, password); } catch { valid = false; }
    }
    if (!valid) {
      const failures = user.failedLoginCount + 1;
      const lockedUntil = failures >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await client.query("UPDATE users SET failed_login_count=$1, locked_until_iso=$2 WHERE id=$3;", [failures, lockedUntil, user.id]);
      await insertAuthAudit(client, { actorUserId: user.id, actorRole: user.role, action: "login_failed", entityId: user.id, reason: "Invalid credentials", ip, userAgent });
      return { ok: false, code: lockedUntil ? "ACCOUNT_LOCKED" : "INVALID_CREDENTIALS" };
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashAuthSessionToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await client.query("UPDATE users SET failed_login_count=0, locked_until_iso=NULL WHERE id=$1;", [user.id]);
    await client.query(`
      INSERT INTO sessions (id, token_hash, user_id, role, ip, user_agent, created_at_iso, last_seen_at_iso, expires_at_iso)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8);
    `, [`sess_${randomUUID()}`, tokenHash, user.id, user.role, String(ip || "").slice(0, 64), String(userAgent || ""), now, expiresAt]);
    await insertAuthAudit(client, { actorUserId: user.id, actorRole: user.role, action: "login_success", entityId: user.id, reason: "PostgreSQL Auth V2 login", ip, userAgent });
    return { ok: true, token, user: sanitizeAuthUser({ ...user, failedLoginCount: 0, lockedUntilISO: null }) };
  });
}

export async function validatePostgresSessionV2(token) {
  if (!token) return null;
  const tokenHash = hashAuthSessionToken(token);
  return runAuthTransaction("validate-session", async client => {
    const result = await client.query(`
      SELECT s.id AS session_id, s.token_hash, s.user_id, s.role AS session_role,
             s.created_at_iso, s.last_seen_at_iso, s.expires_at_iso, s.revoked_at,
             u.id, u.username, to_jsonb(u)->>'email' AS email,
             u.password_hash, u.name, u.name_th,
             u.role, u.status, u.employee_no, u.department, u.title,
             u.failed_login_count, u.locked_until_iso, u.must_change_password_on_first_login
        FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=$1
       FOR UPDATE OF s;
    `, [tokenHash]);
    const row = result.rows[0];
    if (!row) return null;
    const valid = !row.revoked_at && new Date(row.expires_at_iso).getTime() > Date.now()
      && row.status === "active" && AUTH_ROLES.has(row.role) && row.session_role === row.role;
    if (!valid) {
      if (!row.revoked_at) await client.query("UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE id=$1;", [row.session_id]);
      return null;
    }
    await client.query("UPDATE sessions SET last_seen_at_iso=CURRENT_TIMESTAMP WHERE id=$1;", [row.session_id]);
    const user = mapAuthUserRow(row);
    return {
      id: row.session_id,
      tokenHash: row.token_hash,
      userId: row.user_id,
      role: row.role,
      createdAtISO: new Date(row.created_at_iso).toISOString(),
      lastSeenAtISO: new Date().toISOString(),
      expiresAtISO: new Date(row.expires_at_iso).toISOString(),
      user: sanitizeAuthUser(user),
    };
  });
}

export async function revokePostgresSessionV2(token) {
  if (!token) return;
  const tokenHash = hashAuthSessionToken(token);
  await runAuthTransaction("logout", client => client.query(
    "UPDATE sessions SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP) WHERE token_hash=$1;",
    [tokenHash],
  ));
}

export async function getPostgresAuthUserV2(userId) {
  return runAuthRead("me", async client => {
    const result = await client.query(`
      SELECT id, username, to_jsonb(users)->>'email' AS email,
             password_hash, name, name_th, role, status,
             employee_no, department, title, failed_login_count, locked_until_iso,
             must_change_password_on_first_login
        FROM users WHERE id=$1 LIMIT 1;
    `, [userId]);
    return sanitizeAuthUser(mapAuthUserRow(result.rows[0]));
  });
}

export async function resetPasswordV2({ username, newPassword, actorUser = null, ip = "", userAgent = "" }) {
  const normalizedTarget = normalizeAuthLogin(username);
  if (!normalizedTarget || typeof newPassword !== "string" || newPassword.length < 6) {
    return { ok: false, code: "INVALID_INPUT", message: "Password must be at least 6 characters" };
  }

  const actorId = actorUser?.id || "system_recovery";
  const actorRole = actorUser?.role || "system";
  const isQuickAdmin = actorId === "usr_local_quick_admin" || actorUser?.username === "preview-quick-admin" || actorUser?.username === "local-quick-admin";

  return runAuthTransaction("reset-password", async client => {
    const user = await findAuthUserByLogin(client, normalizedTarget, { forUpdate: true });
    if (!user) {
      return { ok: false, code: "USER_NOT_FOUND", message: "Target user not found" };
    }

    // Owner Recovery Protection & RBAC
    if (user.role === "owner") {
      if (isQuickAdmin) {
        return { ok: false, code: "QUICK_ADMIN_OWNER_RESET_BLOCKED", message: "Quick Admin cannot modify OWNER password" };
      }
      if (actorRole !== "owner" && actorRole !== "system" && actorId !== "system_recovery") {
        return { ok: false, code: "FORBIDDEN", message: "Only OWNER or authorized system recovery can reset OWNER password" };
      }
    }

    // Hash with Argon2id
    const passwordHash = await hashPasswordArgon2(newPassword);

    // Update password hash, clear failed login & lock status
    await client.query("UPDATE users SET password_hash=$1, failed_login_count=0, locked_until_iso=NULL WHERE id=$2;", [passwordHash, user.id]);

    // Revoke all active sessions for user
    await client.query("UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=$1 AND revoked_at IS NULL;", [user.id]);

    // Audit Log (NO PLAINTEXT PASSWORD OR HASH)
    await insertAuthAudit(client, {
      actorUserId: actorId,
      actorRole: actorRole,
      action: "password_reset",
      entityId: user.id,
      reason: `Controlled password reset for user ${user.username} (${user.role})`,
      ip,
      userAgent,
    });

    return { ok: true, userId: user.id, username: user.username };
  });
}

