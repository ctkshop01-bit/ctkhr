import test from "node:test";
import assert from "node:assert/strict";
import { createSeedDb } from "../src/data/seedDb.js";
import { closePgPool, getPgPool, loadPgAuditLogPage, savePgDb } from "../scripts/server/pg-store.mjs";

test("PostgreSQL preserves over 50 audit records across reload and retries idempotently", async () => {
  const prefix = `audit-v1-${Date.now()}-`;
  const db = createSeedDb();
  db.auditLogs = Array.from({ length: 65 }, (_, index) => ({ id: `${prefix}${index}`, actorUserId: "system", actorRole: "system" as const, action: "AUDIT_V1_PERSIST", entityType: "test", entityId: String(index), createdAtISO: new Date(Date.UTC(2099, 0, 1, 0, index)).toISOString() }));
  try {
    await savePgDb(db);
    await savePgDb(db);
    const countBefore = await getPgPool().query("SELECT COUNT(*)::int AS count FROM audit_logs WHERE id LIKE $1", [`${prefix}%`]);
    assert.equal(countBefore.rows[0].count, 65);
    await closePgPool();
    const page = await loadPgAuditLogPage({ page: 1, pageSize: 100 });
    assert.equal(page.items.filter(item => item.id.startsWith(prefix)).length, 65);
  } finally {
    await getPgPool().query("DELETE FROM audit_logs WHERE id LIKE $1", [`${prefix}%`]);
    await closePgPool();
  }
});
