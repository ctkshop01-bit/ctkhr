import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const APP_PATH = resolve(process.cwd(), "src", "App.tsx");
const ADMIN_LAYOUT_PATH = resolve(process.cwd(), "src", "pages", "admin", "AdminLayout.tsx");
const ADMIN_ACCOUNT_PAGE_PATH = resolve(process.cwd(), "src", "pages", "admin", "AdminAccount.tsx");

test("App wires /admin/admin-account route", () => {
  const source = readFileSync(APP_PATH, "utf8");

  assert.match(source, /path="admin-account"/);
  assert.match(source, /AdminAccount/);
});

test("AdminLayout nav includes /admin/admin-account entry", () => {
  const source = readFileSync(ADMIN_LAYOUT_PATH, "utf8");

  assert.match(source, /to:\s*"\/admin\/admin-account"/);
  assert.match(source, /key:\s*"nav\.adminAccount"/);
});

test("admin account entry exists without depending on a fixed menu position and remains admin-protected", () => {
  const layoutSource = readFileSync(ADMIN_LAYOUT_PATH, "utf8");
  const appSource = readFileSync(APP_PATH, "utf8");

  assert.equal((layoutSource.match(/to:\s*"\/admin\/admin-account"/g) || []).length, 1);
  assert.match(layoutSource, /key:\s*"nav\.adminAccount"/);
  assert.match(
    appSource,
    /<Route element=\{<RequireAuth allowedRoles=\{\["owner", "admin"\]\} \/>\}>[\s\S]*?<Route path="admin-account" element=\{<AdminAccount \/>\}/,
  );
});

test("AdminAccount saves via store then logs out and redirects to /login", () => {
  assert.equal(existsSync(ADMIN_ACCOUNT_PAGE_PATH), true);

  const source = readFileSync(ADMIN_ACCOUNT_PAGE_PATH, "utf8");

  assert.match(source, /updateAdminCredentials/);
  assert.match(source, /logout\(\)/);
  assert.match(source, /navigate\("\/login",\s*\{\s*replace:\s*true\s*\}\)/);
});
