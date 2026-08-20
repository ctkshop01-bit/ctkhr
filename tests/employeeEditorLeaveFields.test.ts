import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const EMPLOYEES_PAGE_PATH = resolve(process.cwd(), "src", "pages", "admin", "Employees.tsx");
const EMPLOYEE_FORM_PATH = resolve(process.cwd(), "src", "components", "employee", "EmployeeFormDialog.tsx");
const TRANSLATIONS_PATH = resolve(process.cwd(), "src", "i18n", "translations.ts");

test("employee editor source includes employment type and monthly paid leave fields", () => {
  const source = readFileSync(EMPLOYEE_FORM_PATH, "utf8");

  assert.match(source, /employmentType/);
  assert.match(source, /monthlyPaidLeaveDays/);
  assert.match(source, /employmentType\.regular/);
  assert.match(source, /monthlyPaidLeaveDays/);
  assert.match(source, /employmentType:\s*form\.employmentType/);
  assert.match(source, /monthlyPaidLeaveDays:\s*[^,\n]+/);
});

test("translations define employee type and monthly paid leave labels in both languages", () => {
  const source = readFileSync(TRANSLATIONS_PATH, "utf8");

  assert.match(source, /"admin\.employees\.employmentType":/);
  assert.match(source, /"admin\.employees\.employmentTypeRegular":/);
  assert.match(source, /"admin\.employees\.employmentTypeProbation":/);
  assert.match(source, /"admin\.employees\.monthlyPaidLeaveDays":/);
  assert.match(source, /"admin\.employees\.monthlyPaidLeaveDaysHint":/);
});

test("employee editor refreshes shared snapshot after save and status changes", () => {
  const source = readFileSync(EMPLOYEES_PAGE_PATH, "utf8");
  const formSource = readFileSync(EMPLOYEE_FORM_PATH, "utf8");

  assert.match(source, /const db = useDbStore\(\)/);
  assert.match(source, /await loadSharedSnapshot\(\)/);
  assert.match(formSource, /const \{ users, upsertEmployee, loadSharedSnapshot/);
  assert.match(formSource, /await upsertEmployee\(\{/);
  assert.match(formSource, /status: form\.status/);
  assert.match(formSource, /await loadSharedSnapshot\(\)/);
});
