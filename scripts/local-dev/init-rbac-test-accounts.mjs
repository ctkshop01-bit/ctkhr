import { readFile, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { hashPasswordArgon2 } from "../server/security.mjs";

const workspaceRoot = resolve(process.cwd());
const localDevRoot = resolve(workspaceRoot, ".local-server-dev");
const dataFilePath = resolve(localDevRoot, "app-db.json");

if (!dataFilePath.startsWith(`${localDevRoot}${sep}`)) {
  throw new Error("Refusing to initialize accounts outside .local-server-dev");
}
if (process.env.DB_PROVIDER === "postgres" || process.env.SQL_HOST || process.env.INSTANCE_CONNECTION_NAME) {
  throw new Error("Refusing to run local JSON initializer while PostgreSQL or Cloud SQL configuration is active");
}

const db = JSON.parse(await readFile(dataFilePath, "utf8"));
const now = new Date().toISOString();

function temporaryPassword(label) {
  return `${label}!${randomBytes(12).toString("base64url")}`;
}

const credentials = [
  { id: "usr_local_dev_owner", username: "localowner", name: "LOCAL_DEV_ONLY OWNER", role: "owner", password: temporaryPassword("Owner") },
  { id: "usr_local_dev_admin", username: "localadmin", name: "LOCAL_DEV_ONLY ADMIN", role: "admin", password: temporaryPassword("Admin") },
  { id: "usr_local_dev_employee", username: "localemployee", name: "LOCAL_DEV_ONLY EMPLOYEE", role: "employee", password: temporaryPassword("Employee") },
];

for (const account of credentials) {
  const existing = (db.users || []).find(user => user.id === account.id || user.username === account.username);
  const next = {
    ...(existing || {}),
    id: account.id,
    username: account.username,
    name: account.name,
    role: account.role,
    status: "active",
    passwordHash: await hashPasswordArgon2(account.password),
    createdAtISO: existing?.createdAtISO || now,
  };
  db.users = existing
    ? db.users.map(user => user.id === existing.id ? next : user)
    : [next, ...(db.users || [])];
}

const localIds = new Set(credentials.map(account => account.id));
db.sessions = (db.sessions || []).filter(session => !localIds.has(session.userId));
await writeFile(dataFilePath, `${JSON.stringify(db, null, 2)}\n`, "utf8");

console.log(JSON.stringify({
  dataFilePath,
  accounts: credentials.map(({ username, role, password }) => ({ username, role, password })),
}));
