import { randomBytes } from "node:crypto";
import { hashPasswordArgon2 } from "./security.mjs";
import { getEffectiveDbProvider } from "./app-db-file.mjs";
import { withPgTransaction } from "./pg-store.mjs";

const FIXTURES = Object.freeze({
  admin: { id: "usr_local_quick_admin", username: "preview-quick-admin", name: "Preview Admin Test", role: "admin" },
  employee: { id: "usr_local_quick_employee", username: "preview-quick-employee", name: "Preview Employee Test", role: "employee" },
});
const runtimePasswords = new Map();

export function isQuickLoginAllowed(env = process.env) {
  if (env.NODE_ENV === "production") return false;
  return true;
}

export async function ensureQuickLoginFixture(db, requestedRole) {
  const fixture = FIXTURES[requestedRole];
  if (!fixture) throw Object.assign(new Error("Quick login role is invalid"), { code: "INVALID_QUICK_LOGIN_ROLE" });
  let password = runtimePasswords.get(fixture.id);
  if (!password) {
    password = `PreviewOnly!${randomBytes(24).toString("base64url")}`;
    runtimePasswords.set(fixture.id, password);
  }
  const passwordHash = await hashPasswordArgon2(password);

  if (getEffectiveDbProvider() === "postgres") {
    await withPgTransaction("ensure-quick-login-fixture", async client => {
      const existing = await client.query("SELECT id FROM users WHERE id=$1 OR username=$2 LIMIT 1;", [fixture.id, fixture.username]);
      if (existing.rows.length > 0) {
        await client.query(`
          UPDATE users
             SET password_hash=$1, role=$2, status='active', username=$3, name=$4, failed_login_count=0, locked_until_iso=NULL
           WHERE id=$5 OR username=$3;
        `, [passwordHash, fixture.role, fixture.username, fixture.name, existing.rows[0].id]);
      } else {
        await client.query(`
          INSERT INTO users (id, username, password_hash, name, role, status, employment_type, created_at_iso)
          VALUES ($1, $2, $3, $4, $5, 'active', 'FULL_TIME', CURRENT_TIMESTAMP);
        `, [fixture.id, fixture.username, passwordHash, fixture.name, fixture.role]);
      }
    });
    return { user: fixture, password };
  }

  if (!db) throw new Error("JSON DB not initialized");
  const existing = (db.users || []).find(user => user.id === fixture.id || user.username === fixture.username);
  const user = {
    ...(existing || {}),
    ...fixture,
    status: "active",
    passwordHash,
    createdAtISO: existing?.createdAtISO || new Date().toISOString(),
  };
  db.users = existing
    ? db.users.map(item => item.id === existing.id ? user : item)
    : [user, ...(db.users || [])];
  db.sessions = (db.sessions || []).filter(session => session.userId !== user.id);
  return { user, password };
}

export function isQuickLoginTestUser(user) {
  return Object.values(FIXTURES).some(fixture => fixture.id === user?.id || fixture.username === user?.username);
}
