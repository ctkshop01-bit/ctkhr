import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPoolDiagnosticMetrics } from "../scripts/server/pg-pool-diagnostics.mjs";
import { getPgPool, withPgClient, checkPgHealth, getPgDiagnostics } from "../scripts/server/pg-store.mjs";

interface DiagnosticEvent {
  event: string;
  operationName?: string;
  [key: string]: unknown;
}

describe("PostgreSQL Pool Diagnostics & Event Logging Suite", () => {
  it("attaches pool diagnostics and tracks connect, acquire, release cycles", async () => {
    const health = await checkPgHealth();
    assert.equal(health.ok, true, "checkPgHealth must pass");

    const diagnostics = getPgDiagnostics();
    assert.ok(diagnostics, "Diagnostics must be returned");
    assert.ok(diagnostics.metrics, "Metrics object must exist");
    assert.ok(diagnostics.metrics.totalAcquires > 0, "totalAcquires must increment");
    assert.ok(diagnostics.metrics.totalReleases > 0, "totalReleases must increment");
    assert.ok(Array.isArray(diagnostics.metrics.recentEvents), "recentEvents must be an array");
    assert.ok(diagnostics.metrics.recentEvents.length > 0, "Recent events must contain entries");
  });

  it("traces operation lifecycle with fine-grained stages", async () => {
    const res = await withPgClient("diagnostic_test_op", async (client) => {
      const q = await client.query("SELECT 1 AS test_val;");
      return q.rows[0].test_val;
    });

    assert.equal(res, 1, "Query must return 1");

    const diagnostics = getPgDiagnostics();
    const recent = diagnostics.metrics.recentEvents as DiagnosticEvent[];
    const hasOpBegin = recent.some((e) => e.event === "op_begin" && e.operationName === "diagnostic_test_op");
    const hasOpSuccess = recent.some((e) => e.event === "op_success" && e.operationName === "diagnostic_test_op");

    assert.ok(hasOpBegin, "op_begin event must be logged");
    assert.ok(hasOpSuccess, "op_success event must be logged");
  });

  it("exports pool diagnostics safely for health and monitoring endpoints", async () => {
    const p = getPgPool();
    const snapshot = getPoolDiagnosticMetrics(p);
    assert.ok(snapshot.metrics, "Snapshot metrics exist");
    assert.equal(typeof snapshot.metrics.totalConnects, "number");
    assert.equal(typeof snapshot.metrics.totalAcquires, "number");
    assert.equal(typeof snapshot.metrics.totalReleases, "number");
    assert.equal(typeof snapshot.metrics.totalErrors, "number");
    assert.equal(typeof snapshot.metrics.activeClients, "number");
  });
});
