import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zh, th } from "../src/i18n/translations";

const EXPECTED_MOTTO = "ความสำเร็จของบริษัทขึ้นอยู่กับทุกคน";
const EXPECTED_PREFIX = "ความสำเร็จของบริษัทขึ้นอยู่กับ";
const EXPECTED_HIGHLIGHT = "ทุกคน";

test("employee home motto translations contain the exact required Thai text", () => {
  // Thai dictionary exact assertions
  assert.equal(th["employee.home.companyMotto"], EXPECTED_MOTTO);
  assert.equal(th["employee.home.companyMottoPrefix"], EXPECTED_PREFIX);
  assert.equal(th["employee.home.companyMottoHighlight"], EXPECTED_HIGHLIGHT);

  // Motto ends with ทุกคน
  assert.ok(th["employee.home.companyMotto"].endsWith("ทุกคน"));
  assert.equal(th["employee.home.companyMotto"].endsWith("ทุกค"), false);
  assert.equal(th["employee.home.companyMottoPrefix"] + th["employee.home.companyMottoHighlight"], EXPECTED_MOTTO);

  // Chinese dictionary (TH/ZH both preserve full Thai motto as requested)
  assert.equal(zh["employee.home.companyMotto"], EXPECTED_MOTTO);
  assert.equal(zh["employee.home.companyMottoPrefix"], EXPECTED_PREFIX);
  assert.equal(zh["employee.home.companyMottoHighlight"], EXPECTED_HIGHLIGHT);
  assert.ok(zh["employee.home.companyMotto"].endsWith("ทุกคน"));
  assert.equal(zh["employee.home.companyMottoPrefix"] + zh["employee.home.companyMottoHighlight"], EXPECTED_MOTTO);
});

test("Dashboard.tsx renders the company motivation motto with full text and mobile responsive wrap", () => {
  const dashboardCode = readFileSync(
    resolve(process.cwd(), "src/pages/employee/Dashboard.tsx"),
    "utf-8",
  );

  // Checks motto rendering without truncation
  assert.match(dashboardCode, /employee\.home\.companyMottoPrefix/);
  assert.match(dashboardCode, /employee\.home\.companyMottoHighlight/);
  assert.match(dashboardCode, /Sparkles/);
  assert.match(dashboardCode, /text-amber-300/);

  // Ensure break-words allows natural wrapping on mobile (390px) without truncation
  assert.match(dashboardCode, /break-words/);
  assert.doesNotMatch(dashboardCode, /truncate.*companyMotto/);

  // Checks employee info preservation
  assert.match(dashboardCode, /formatLocalizedDate\(now, lang\)/);
  assert.match(dashboardCode, /formatTimeHM\(now\)/);
  assert.match(dashboardCode, /me\?\.department/);
  assert.match(dashboardCode, /me\?\.username/);
});
