import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeedDb } from "../src/data/seedDb.js";
import { buildPerformanceDashboardRows } from "../src/pages/admin/performanceDashboardUtils.js";

const source = readFileSync(resolve(process.cwd(), "src/pages/admin/PerformanceDashboard.tsx"), "utf8");
const translations = readFileSync(resolve(process.cwd(), "src/i18n/translations.ts"), "utf8");

function dashboardDb() {
  const db = createSeedDb();
  const active = db.users.find(user => user.role === "employee" && user.status === "active")!;
  const inactive = { ...active, id: "inactive-performance", username: "inactive-performance", status: "inactive" as const };
  db.users.push(inactive);
  db.performanceMonthlySummaries = [{ id: "summary-active", userId: active.id, month: "2026-08", baseScore: 100, taskScore: -3, attendanceScore: -2, rewardScore: 2, warningPenaltyScore: -5, manualAdjustmentScore: 1, finalScore: 93, warningCount: 1, kpiBaseCents: 100000, kpiRate: 0.9, kpiPayoutCents: 90000, generatedAtISO: "2026-08-20T00:00:00.000Z", status: "draft" }, { id: "summary-inactive", userId: inactive.id, month: "2026-08", baseScore: 100, taskScore: 0, attendanceScore: 0, rewardScore: 0, warningPenaltyScore: 0, manualAdjustmentScore: 0, finalScore: 100, warningCount: 0, kpiBaseCents: 100000, kpiRate: 1, kpiPayoutCents: 100000, generatedAtISO: "2026-08-20T00:00:00.000Z", status: "draft" }];
  db.performanceEvents = [{ id: "task-bonus", userId: active.id, date: "2026-08-20", month: "2026-08", category: "reward", eventType: "task_all_completed", scoreDelta: 2, warningDelta: 0, sourceType: "task", sourceId: "task-1", title: "done", detail: "done", createdAtISO: "2026-08-20T00:00:00.000Z", createdBy: "system" }, { id: "task-penalty", userId: active.id, date: "2026-08-20", month: "2026-08", category: "task", eventType: "task_unfinished_tier_2", scoreDelta: -3, warningDelta: 0, sourceType: "task", sourceId: "task-2", title: "unfinished", detail: "unfinished", createdAtISO: "2026-08-20T00:00:00.000Z", createdBy: "system" }];
  db.performanceWarnings = [{ id: "warning-1", userId: active.id, month: "2026-08", warningType: "task_unfinished", triggerCount: 3, threshold: 3, sourceEventIds: ["task-penalty"], createdAtISO: "2026-08-20T00:00:00.000Z", resolved: false }];
  return { db, active };
}

test("dashboard only includes active employees with server-generated monthly results", () => {
  const { db, active } = dashboardDb();
  const rows = buildPerformanceDashboardRows(db, "2026-08");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].user.id, active.id);
  assert.equal(rows[0].summary.finalScore, 93);
  assert.equal(rows[0].summary.kpiPayoutCents, 90000);
});

test("employees without summaries do not create fake scores or KPI estimates", () => {
  const db = createSeedDb();
  db.performanceMonthlySummaries = [];
  assert.deepEqual(buildPerformanceDashboardRows(db, "2026-08"), []);
  assert.match(source, /averageScore === null \? "—"/);
  assert.doesNotMatch(source, /: db\.performanceSettings\.scoreBase/);
});

test("attention status uses explicit warnings and the existing low-score threshold", () => {
  const row = buildPerformanceDashboardRows(dashboardDb().db, "2026-08")[0];
  assert.deepEqual(row.attentionReasons, ["task_unfinished"]);
  row.summary.finalScore = 79;
  const lowScoreRows = buildPerformanceDashboardRows(dashboardDb().db, "2026-08");
  lowScoreRows[0].summary.finalScore = 79;
  assert.match(source, /summary\.finalScore < 80/);
});

test("drilldown components reconcile exactly to the server final score", () => {
  const row = buildPerformanceDashboardRows(dashboardDb().db, "2026-08")[0];
  const total = row.summary.baseScore + row.fullAttendanceBonus + row.taskCompletionBonus + row.unfinishedTaskPenalty + row.warningPenalty + row.otherAdjustment;
  assert.equal(total, row.summary.finalScore);
});

test("dashboard is read-only and never writes payroll or trusts browser KPI values", () => {
  assert.doesNotMatch(source, /generatePayroll|updatePayroll|lockPayroll|savePayroll/);
  assert.doesNotMatch(source, /updatePerformanceSettings|generatePerformanceMonthlySummary/);
  assert.match(source, /summary\.kpiRate/);
  assert.match(source, /summary\.kpiPayoutCents/);
});

test("dashboard has engine-off and useful empty states plus responsive white UI", () => {
  assert.match(source, /performanceSettings\.enabled/);
  assert.match(source, /emptyTitle/);
  assert.match(source, /emptyDesc/);
  assert.match(source, /bg-white/);
  assert.match(source, /overflow-x-auto/);
});

test("dashboard additions have Chinese, Thai, and English translations", () => {
  for (const key of ["emptyTitle", "emptyDesc", "engineDisabled", "estimateDisclaimer", "detailTitle", "detail.baseScore", "detail.estimatedKpi", "reason.task_unfinished"]) {
    assert.equal((translations.match(new RegExp(`admin\\.performance\\.${key.replaceAll(".", "\\.")}\"`, "g")) ?? []).length, 3);
  }
});
