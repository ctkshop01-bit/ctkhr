import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { handleApiRequest } from "../scripts/server/http-api.mjs";
import { ensureSharedDbFile, saveSharedDb } from "../scripts/server/app-db-file.mjs";
import { applySharedCommand as applyAuthorizedCommand } from "../scripts/server/app-db-commands.mjs";

const applySharedCommand = (db: any, command: any, context?: any) => applyAuthorizedCommand(
  db,
  command,
  context || { userId: db.users.find((user: any) => user.role === "admin")?.id, role: "admin" },
);
import { createSeedDb } from "../src/data/seedDb.js";
import type { AppDb, AuditLog } from "../src/types/domain.js";

interface MockRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  socket?: { remoteAddress?: string };
  [Symbol.asyncIterator]?: () => AsyncIterableIterator<Buffer>;
}

function createMockRes() {
  let statusCode = 200;
  let headers: Record<string, string> = {};
  let body = "";

  return {
    writeHead(code: number, hdrs: Record<string, string>) {
      statusCode = code;
      headers = { ...hdrs };
    },
    end(data?: string) {
      if (data) body = data;
    },
    get statusCode() {
      return statusCode;
    },
    get headers() {
      return headers;
    },
    get json(): Record<string, unknown> | null {
      return body ? (JSON.parse(body) as Record<string, unknown>) : null;
    },
  };
}

test("CSP header does not include unsafe-eval in sendJson", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "cthr-p11-test-"));
  const dataFilePath = join(tmpDir, "app-db.json");

  try {
    const mockReq: MockRequest = {
      url: "/api/bootstrap",
      method: "GET",
      headers: {},
    };
    const mockRes = createMockRes();

    await handleApiRequest(mockReq, mockRes, { dataFilePath });

    const csp = mockRes.headers["content-security-policy"] || "";
    assert.ok(csp.includes("script-src 'self' 'unsafe-inline'"), "CSP should include script-src 'self' 'unsafe-inline'");
    assert.ok(!csp.includes("'unsafe-eval'"), "CSP should NOT include 'unsafe-eval'");
    assert.ok(csp.includes("frame-ancestors"), "CSP should include frame-ancestors");
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("HSTS header is set in production environment", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "cthr-p11-test-"));
  const dataFilePath = join(tmpDir, "app-db.json");
  const origEnv = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = "production";

    const mockReq: MockRequest = {
      url: "/api/bootstrap",
      method: "GET",
      headers: {},
    };
    const mockRes = createMockRes();

    await handleApiRequest(mockReq, mockRes, { dataFilePath });

    const hsts = mockRes.headers["strict-transport-security"];
    assert.ok(hsts, "HSTS header should be present in production");
    assert.ok(hsts.includes("max-age=31536000"), "HSTS max-age should be 1 year");
  } finally {
    process.env.NODE_ENV = origEnv;
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("CSRF & Origin validation rejects untrusted cross-origin POST requests", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "cthr-p11-test-"));
  const dataFilePath = join(tmpDir, "app-db.json");
  const origEnv = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = "production";

    const mockReq: MockRequest = {
      url: "/api/auth/login",
      method: "POST",
      headers: {
        host: "app.cthr.com",
        origin: "https://evil-hacker.com",
      },
    };
    const mockRes = createMockRes();

    await handleApiRequest(mockReq, mockRes, { dataFilePath });

    assert.equal(mockRes.statusCode, 403, "Untrusted origin POST should be rejected with 403");
    assert.match(String(mockRes.json?.message || ""), /Untrusted Origin/i);
  } finally {
    process.env.NODE_ENV = origEnv;
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("CSRF & Origin validation allows valid same-origin POST requests", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "cthr-p11-test-"));
  const dataFilePath = join(tmpDir, "app-db.json");

  try {
    await ensureSharedDbFile(dataFilePath);

    const mockReq: MockRequest = {
      url: "/api/bootstrap/import-local",
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(JSON.stringify({ db: createSeedDb() }));
      },
    };
    const mockRes = createMockRes();

    await handleApiRequest(mockReq, mockRes, { dataFilePath });

    assert.notEqual(mockRes.statusCode, 403, "Same origin POST should not be rejected by origin check");
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Import endpoint requires admin session when DB is initialized", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "cthr-p11-test-"));
  const dataFilePath = join(tmpDir, "app-db.json");

  try {
    const seed = createSeedDb();
    await saveSharedDb(dataFilePath, seed);

    // Unauthenticated import request
    const mockReq: MockRequest = {
      url: "/api/bootstrap/import-local",
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(JSON.stringify({ db: createSeedDb() }));
      },
    };
    const mockRes = createMockRes();

    await handleApiRequest(mockReq, mockRes, { dataFilePath });

    assert.equal(mockRes.statusCode, 403, "Unauthenticated import request on initialized DB must be rejected");
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Audit log created for leave, overtime, attendance confirmation, and payroll operations", async () => {
  const db: AppDb = createSeedDb();
  const adminUser = db.users.find(u => u.role === "admin")!;
  const empUser = db.users.find(u => u.role === "employee")!;

  db.approvalSettings = {
    leaveReviewerUserId: adminUser.id,
    overtimeReviewerUserId: adminUser.id,
    attendanceReviewerUserId: adminUser.id,
  };

  // 1. Submit leave
  const leaveRes = await applySharedCommand(db, {
    type: "submitLeave",
    payload: {
      userId: empUser.id,
      type: "sick",
      startISO: "2026-08-15T09:00:00",
      endISO: "2026-08-15T18:00:00",
      hours: 8,
      reason: "Medical checkup",
    },
  });
  assert.ok(leaveRes.ok);
  const leaveAudit = leaveRes.db.auditLogs.find((a: AuditLog) => a.action === "submit_leave");
  assert.ok(leaveAudit, "Audit log for submit_leave should exist");
  assert.equal(leaveAudit.actorUserId, empUser.id);

  // 2. Review leave
  const reviewLeaveRes = await applySharedCommand(leaveRes.db, {
    type: "reviewLeave",
    payload: {
      id: leaveRes.result.id,
      reviewerId: adminUser.id,
      status: "approved",
      note: "Approved by HR",
    },
  }, { userId: adminUser.id, role: "admin" });
  assert.ok(reviewLeaveRes.ok);
  const reviewLeaveAudit = reviewLeaveRes.db.auditLogs.find((a: AuditLog) => a.action === "review_leave_approved");
  assert.ok(reviewLeaveAudit, "Audit log for review_leave_approved should exist");

  // 3. Submit overtime
  const otRes = await applySharedCommand(reviewLeaveRes.db, {
    type: "submitOvertime",
    payload: {
      userId: empUser.id,
      startISO: "2026-08-16T18:00:00",
      endISO: "2026-08-16T21:00:00",
      reason: "Urgent project deployment",
    },
  });
  assert.ok(otRes.ok);
  const otAudit = otRes.db.auditLogs.find((a: AuditLog) => a.action === "submit_overtime");
  assert.ok(otAudit, "Audit log for submit_overtime should exist");

  // 4. Generate payroll
  const payrollRes = await applySharedCommand(otRes.db, {
    type: "generatePayroll",
    payload: { monthISO: "2026-08" },
  }, { userId: adminUser.id, role: "admin" });
  assert.ok(payrollRes.ok);
  const payrollAudit = payrollRes.db.auditLogs.find((a: AuditLog) => a.action === "generate_payroll");
  assert.ok(payrollAudit, "Audit log for generate_payroll should exist");

  // 5. Update settings
  const settingsRes = await applySharedCommand(payrollRes.db, {
    type: "updateApprovalSettings",
    payload: { leaveReviewerUserId: adminUser.id },
  }, { userId: adminUser.id, role: "admin" });
  assert.ok(settingsRes.ok);
  const settingsAudit = settingsRes.db.auditLogs.find((a: AuditLog) => a.action === "update_approval_settings");
  assert.ok(settingsAudit, "Audit log for update_approval_settings should exist");
});
