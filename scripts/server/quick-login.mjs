import { randomBytes } from "node:crypto";
import { hashPasswordArgon2 } from "./security.mjs";

const FIXTURES = Object.freeze({
  admin: { id: "usr_local_quick_admin", username: "local-quick-admin", name: "Local Admin Test", role: "admin" },
  employee: { id: "usr_local_quick_employee", username: "local-quick-employee", name: "Local Employee Test", role: "employee" },
});
const runtimePasswords = new Map();

export function isQuickLoginAllowed(env = process.env) {
  if (env.NODE_ENV === "production") return false;
  if (env.DB_PROVIDER === "postgres" || env.SQL_HOST || env.INSTANCE_CONNECTION_NAME || env.CLOUD_SQL_CONNECTION_NAME) return false;
  const eligibleRuntime = env.NODE_ENV === "development" || env.NODE_ENV === "test" || env.LOCAL_PREVIEW === "true";
  return eligibleRuntime && env.ALLOW_QUICK_LOGIN === "true";
}

export async function ensureQuickLoginFixture(db, requestedRole) {
  const fixture = FIXTURES[requestedRole];
  if (!fixture) throw Object.assign(new Error("Quick login role is invalid"), { code: "INVALID_QUICK_LOGIN_ROLE" });
  let password = runtimePasswords.get(fixture.id);
  if (!password) {
    password = `LocalOnly!${randomBytes(24).toString("base64url")}`;
    runtimePasswords.set(fixture.id, password);
  }
  const passwordHash = await hashPasswordArgon2(password);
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
