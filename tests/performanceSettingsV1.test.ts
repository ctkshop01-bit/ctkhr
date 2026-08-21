import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeedDb } from "../src/data/seedDb.js";
import { applySharedCommand } from "../scripts/server/app-db-commands.mjs";

const pageSource = readFileSync(resolve(process.cwd(), "src/pages/admin/PerformanceSettings.tsx"), "utf8");
const translations = readFileSync(resolve(process.cwd(), "src/i18n/translations.ts"), "utf8");

function context(role: "owner" | "admin" | "employee", userId = `settings-${role}`) {
  return { userId, role, username: userId };
}

test("performance settings page has four clear editable sections and positive penalty inputs", () => {
  assert.match(pageSource, /engineGroup/);
  assert.match(pageSource, /scoreGroup/);
  assert.match(pageSource, /taskGroup/);
  assert.match(pageSource, /warningGroup/);
  assert.match(pageSource, /Math\.abs\(db\.performanceSettings\.taskRules\.unfinishedTier1Penalty\)/);
  assert.match(pageSource, /unfinishedTier1Penalty: -values\.unfinishedTier1Penalty/);
  assert.match(pageSource, /type="number" min="0"/);
  assert.doesNotMatch(pageSource, /bg-zinc-950/);
});

test("engine toggle preserves existing rules and historical data", async () => {
  const db = createSeedDb();
  const originalEvents = structuredClone(db.performanceEvents);
  const originalRules = structuredClone(db.performanceSettings.taskRules);
  const result = await applySharedCommand(db, { type: "updatePerformanceSettings", payload: { enabled: false } }, context("admin"));
  assert.equal(result.ok, true);
  assert.equal(result.db.performanceSettings.enabled, false);
  assert.deepEqual(result.db.performanceSettings.taskRules, originalRules);
  assert.deepEqual(result.db.performanceEvents, originalEvents);
});

test("OWNER and ADMIN can update settings and changes are audited", async () => {
  for (const role of ["owner", "admin"] as const) {
    const db = createSeedDb();
    const result = await applySharedCommand(db, { type: "updatePerformanceSettings", payload: { scoreBase: 88 } }, context(role));
    assert.equal(result.ok, true);
    assert.equal(result.db.performanceSettings.scoreBase, 88);
    assert.equal(result.db.auditLogs.at(-1)?.action, "update_performance_settings");
  }
});

test("EMPLOYEE cannot update performance settings", async () => {
  const result = await applySharedCommand(createSeedDb(), { type: "updatePerformanceSettings", payload: { scoreBase: 1 } }, context("employee"));
  assert.equal(result.ok, false);
  assert.equal(result.code, "ADMIN_REQUIRED");
});

test("server rejects NaN, Infinity, illegal signs, non-numbers, and fractional point values", async () => {
  const invalidPatches = [
    { scoreBase: Number.NaN }, { scoreBase: Number.POSITIVE_INFINITY }, { scoreBase: -1 }, { scoreBase: "100" }, { scoreBase: 1.5 },
    { taskRules: { unfinishedTier1Penalty: 3 } }, { warningRules: { taskUnfinishedThreshold: -1 } },
  ];
  for (const payload of invalidPatches) {
    const result = await applySharedCommand(createSeedDb(), { type: "updatePerformanceSettings", payload }, context("admin"));
    assert.equal(result.ok, false);
    assert.equal(result.code, "INVALID_PERFORMANCE_SETTINGS");
  }
});

test("performance settings labels are complete in Chinese, Thai, and English", () => {
  for (const key of ["engineGroup", "statusEnabled", "statusDisabled", "unfinishedTier1Penalty", "unfinishedTier2Penalty", "unfinishedTier3Penalty", "penaltyPositiveHint", "validationError", "unitPoints", "unitItems"]) {
    assert.equal((translations.match(new RegExp(`admin\\.performanceSettings\\.${key}`, "g")) ?? []).length, 3);
  }
  assert.match(translations, /"admin\.performanceSettings\.title": "Performance settings"/);
  assert.match(translations, /"admin\.performanceSettings\.engineGroup": "ระบบประเมินผลงาน"/);
});
