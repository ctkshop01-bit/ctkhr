import crypto from "crypto";
import fs from "fs";
import path from "path";
import { applySharedCommand } from "./app-db-commands.mjs";
import { withSharedDbDefaults } from "./app-db-file.mjs";
import { getPgPool, loadPgDb, savePgDb } from "./pg-store.mjs";

async function computeSha256(filePath) {
  const content = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(content).digest("hex");
}

async function getPgCounts(pool) {
  const queries = {
    users: "SELECT COUNT(*)::int AS count FROM users",
    leave_requests: "SELECT COUNT(*)::int AS count FROM leave_requests",
    leave_balances: "SELECT COUNT(*)::int AS count FROM leave_balances",
    leave_transactions: "SELECT COUNT(*)::int AS count FROM leave_transactions",
    overtime_requests: "SELECT COUNT(*)::int AS count FROM overtime_requests",
    payroll_runs: "SELECT COUNT(*)::int AS count FROM payroll_runs",
    payroll_items: "SELECT COUNT(*)::int AS count FROM payroll_items",
    payroll_line_items: "SELECT COUNT(*)::int AS count FROM payroll_line_items",
    payslips: "SELECT COUNT(*)::int AS count FROM payslips",
    announcements: "SELECT COUNT(*)::int AS count FROM announcements",
    announcement_reads: "SELECT COUNT(*)::int AS count FROM announcement_reads",
    approval_logs: "SELECT COUNT(*)::int AS count FROM approval_logs",
    audit_logs: "SELECT COUNT(*)::int AS count FROM audit_logs",
    clock_events: "SELECT COUNT(*)::int AS count FROM clock_events",
    attendance_daily: "SELECT COUNT(*)::int AS count FROM attendance_daily",
  };

  const counts = {};
  for (const [key, sql] of Object.entries(queries)) {
    const res = await pool.query(sql);
    counts[key] = res.rows[0].count;
  }
  return counts;
}

async function fetchDb() {
  const res = await loadPgDb();
  return withSharedDbDefaults(res.db);
}

async function main() {
  console.log("=== CTHR V2.1 PHASE 2C STEP 2 ACCEPTANCE TEST ===");
  const pool = getPgPool();
  const jsonPath = path.resolve(process.cwd(), "data", "app-db.json");

  // SECTION A: Verify Step 1 attendance record persistence
  console.log("\n--- SECTION A: Step 1 Persistence Verification ---");
  const pgDbA = await fetchDb();
  const ctkUser = pgDbA.users.find(u => u.username === "ctk01" || u.id === "ctk01");
  const adminUser = pgDbA.users.find(u => u.role === "admin");

  if (!ctkUser || !adminUser) {
    throw new Error("Required test users ctk01 or admin not found in DB");
  }

  const ctk01Attendance = (pgDbA.attendanceDaily || []).find(a => a.userId === ctkUser.id);
  const ctk01ClockEvents = (pgDbA.clockEvents || []).filter(c => c.userId === ctkUser.id);

  const step1Found = Boolean(ctk01Attendance && ctk01ClockEvents.length >= 2);
  console.log("Step 1 ctk01 attendance record found:", step1Found, "Date:", ctk01Attendance?.dateISO);
  console.log("Step 1 ctk01 clock events:", ctk01ClockEvents.map(c => ({ id: c.id, type: c.type, time: c.timeISO })));

  // SECTION B: Pre-write baseline
  console.log("\n--- SECTION B: Pre-Write Baseline ---");
  const sha256Before = await computeSha256(jsonPath);
  const countsBefore = await getPgCounts(pool);
  console.log("JSON_SHA256_STEP2_BEFORE =", sha256Before);
  console.log("PG Baseline Counts:", countsBefore);

  let currentDb = await fetchDb();

  // Configure reviewer if not set
  if (!currentDb.approvalSettings?.leaveReviewerUserId || !currentDb.approvalSettings?.overtimeReviewerUserId) {
    console.log("Configuring admin as reviewer in approval settings...");
    const updAppr = {
      type: "updateApprovalSettings",
      payload: {
        leaveReviewerUserId: adminUser.id,
        overtimeReviewerUserId: adminUser.id,
        attendanceReviewerUserId: adminUser.id,
      }
    };
    const resAppr = await applySharedCommand(currentDb, updAppr, { userId: adminUser.id, role: "admin" });
    if (!resAppr.ok) {
      throw new Error(`updateApprovalSettings failed: ${resAppr.message}`);
    }
    currentDb = resAppr.db;
    await savePgDb(currentDb);
  }

  // SECTION C: Leave Request Flow
  console.log("\n--- SECTION C: Real Leave Request & Approval Flow ---");
  let leaveRequestId = null;
  const existingPendingLeave = (currentDb.leaveRequests || []).find(r => r.userId === ctkUser.id && r.status === "pending");

  if (existingPendingLeave) {
    leaveRequestId = existingPendingLeave.id;
    console.log("Found existing pending leave request ID:", leaveRequestId);
  } else {
    // Pick an unoccupied day in August 2026
    let testDay = 21;
    const existingLeaveStarts = new Set((currentDb.leaveRequests || []).map(r => r.startISO?.slice(0, 10)));
    while (existingLeaveStarts.has(`2026-08-${String(testDay).padStart(2, "0")}`) && testDay < 30) {
      testDay++;
    }
    const dayStr = String(testDay).padStart(2, "0");

    // 1. Submit Leave
    const leaveCmd1 = {
      type: "submitLeave",
      payload: {
        userId: ctkUser.id,
        leaveType: "annual",
        startISO: `2026-08-${dayStr}T09:00:00.000Z`,
        endISO: `2026-08-${dayStr}T18:00:00.000Z`,
        durationDays: 1,
        durationMinutes: 480,
        reason: "Phase 2C Step 2 Leave Acceptance Test",
      }
    };
    const leaveRes1 = await applySharedCommand(currentDb, leaveCmd1, { userId: ctkUser.id, role: "employee" });
    if (!leaveRes1.ok) {
      throw new Error(`submitLeave failed: ${leaveRes1.message}`);
    }
    currentDb = leaveRes1.db;
    await savePgDb(currentDb);
    leaveRequestId = leaveRes1.result.id;
    console.log("Leave Request Created ID:", leaveRequestId, "Status:", leaveRes1.result.status, "Date:", `2026-08-${dayStr}`);
  }

  // Check balance before approval
  const balanceBefore = currentDb.leaveBalances?.find(b => b.userId === ctkUser.id && b.month === "2026-08")?.closingBalanceDays ?? 0;

  // 2. Approve Leave
  const leaveCmd2 = {
    type: "reviewLeave",
    payload: {
      id: leaveRequestId,
      reviewerId: adminUser.id,
      status: "approved",
      note: "Approved for Phase 2C Step 2 acceptance testing",
    }
  };
  const leaveRes2 = await applySharedCommand(currentDb, leaveCmd2, { userId: adminUser.id, role: "admin" });
  if (!leaveRes2.ok) {
    throw new Error(`reviewLeave failed: ${leaveRes2.message}`);
  }
  currentDb = leaveRes2.db;
  await savePgDb(currentDb);

  const approvedLeave = currentDb.leaveRequests.find(r => r.id === leaveRequestId);
  const balanceAfter = currentDb.leaveBalances?.find(b => b.userId === ctkUser.id && b.month === "2026-08")?.closingBalanceDays ?? 0;
  console.log("Leave Request Approved Status:", approvedLeave?.status);
  console.log(`Leave Balance for ctk01: Before=${balanceBefore}, After=${balanceAfter}`);

  // SECTION D: Overtime Request Flow
  console.log("\n--- SECTION D: Real Overtime Request & Approval Flow ---");
  let otDay = 21;
  const existingOtStarts = new Set((currentDb.overtimeRequests || []).map(r => r.startISO?.slice(0, 10)));
  while (existingOtStarts.has(`2026-08-${String(otDay).padStart(2, "0")}`) && otDay < 30) {
    otDay++;
  }
  const otDayStr = String(otDay).padStart(2, "0");

  // 1. Submit OT
  const otCmd1 = {
    type: "submitOvertime",
    payload: {
      userId: ctkUser.id,
      startISO: `2026-08-${otDayStr}T18:00:00.000Z`,
      endISO: `2026-08-${otDayStr}T20:00:00.000Z`,
      reason: "Phase 2C Step 2 OT Acceptance Test",
    }
  };
  const otRes1 = await applySharedCommand(currentDb, otCmd1, { userId: ctkUser.id, role: "employee" });
  if (!otRes1.ok) {
    throw new Error(`submitOvertime failed: ${otRes1.message}`);
  }
  currentDb = otRes1.db;
  await savePgDb(currentDb);

  const otRequestId = otRes1.result.id;
  console.log("OT Request Created ID:", otRequestId, "Status:", otRes1.result.status, "Hours:", otRes1.result.hours, "Date:", `2026-08-${otDayStr}`);

  // 2. Approve OT
  const otCmd2 = {
    type: "reviewOvertime",
    payload: {
      id: otRequestId,
      reviewerId: adminUser.id,
      status: "approved",
      approvedMinutes: 120,
      note: "Approved for Phase 2C Step 2 acceptance testing",
    }
  };
  const otRes2 = await applySharedCommand(currentDb, otCmd2, { userId: adminUser.id, role: "admin" });
  if (!otRes2.ok) {
    throw new Error(`reviewOvertime failed: ${otRes2.message}`);
  }
  currentDb = otRes2.db;
  await savePgDb(currentDb);

  const approvedOt = currentDb.overtimeRequests.find(r => r.id === otRequestId);
  console.log("OT Request Approved Status:", approvedOt?.status, "Approved Minutes:", approvedOt?.approvedMinutes);

  // SECTION E: Payroll Generation
  console.log("\n--- SECTION E: Controlled Real Payroll Generation ---");
  const payrollCmd = {
    type: "generatePayroll",
    payload: {
      monthISO: "2026-08",
    }
  };
  const payrollRes = await applySharedCommand(currentDb, payrollCmd, { userId: adminUser.id, role: "admin" });
  if (!payrollRes.ok) {
    throw new Error(`generatePayroll failed: ${payrollRes.message}`);
  }
  currentDb = payrollRes.db;
  await savePgDb(currentDb);

  const payrollRun = currentDb.payrollRuns?.find(r => r.monthISO === "2026-08");
  const ctk01PayItem = currentDb.payrollItems?.find(p => p.userId === ctkUser.id && p.monthISO === "2026-08");
  const ctk01Lines = currentDb.payrollLineItems?.filter(l => l.payrollItemId === ctk01PayItem?.id);

  console.log("Payroll Run:", {
    id: payrollRun?.id,
    monthISO: payrollRun?.monthISO,
    status: payrollRun?.status,
    totalEmployees: payrollRun?.totalEmployees,
    totalGrossCents: payrollRun?.totalGrossCents,
    totalNetPayCents: payrollRun?.totalNetPayCents,
  });
  console.log("ctk01 Payroll Item:", {
    id: ctk01PayItem?.id,
    baseSalaryCents: ctk01PayItem?.baseSalaryCents,
    overtimePayCents: ctk01PayItem?.overtimePayCents,
    approvedOtMinutes: ctk01PayItem?.approvedOtMinutes,
    paidLeaveDays: ctk01PayItem?.paidLeaveDays,
    netPayCents: ctk01PayItem?.netPayCents,
    lineItemsCount: ctk01Lines?.length,
  });

  // SECTION F: Payslip Issuance
  console.log("\n--- SECTION F: Controlled Real Payslip Issuance ---");
  const payslipPayload = {
    id: `ps_ctk01_2026_08`,
    payrollItemId: ctk01PayItem.id,
    userId: ctkUser.id,
    monthISO: "2026-08",
    payslipNumber: "PS-202608-0001",
    payrollVersion: payrollRun.version,
    grossEarningsCents: ctk01PayItem.grossEarningsCents,
    totalDeductionsCents: ctk01PayItem.deductionsCents,
    netPayCents: ctk01PayItem.netPayCents,
    ssoEmployeeCents: ctk01PayItem.socialSecurityEmployeeCents,
    ssoEmployerCents: ctk01PayItem.socialSecurityEmployerCents,
    taxWithheldCents: ctk01PayItem.taxWithholdingCents,
    issuedAtISO: new Date().toISOString(),
    issuedByUserId: adminUser.id,
  };

  const payslipCmd = {
    type: "issueOfficialPayslip",
    payload: {
      payslip: payslipPayload,
    }
  };
  const payslipRes = await applySharedCommand(currentDb, payslipCmd, { userId: adminUser.id, role: "admin" });
  if (!payslipRes.ok) {
    throw new Error(`issueOfficialPayslip failed: ${payslipRes.message}`);
  }
  currentDb = payslipRes.db;
  await savePgDb(currentDb);

  const ctk01Payslip = [...(currentDb.payslips || []), ...(currentDb.payslipItems || [])].find(p => p.userId === ctkUser.id && p.monthISO === "2026-08");
  console.log("ctk01 Payslip:", {
    id: ctk01Payslip?.id,
    userId: ctk01Payslip?.userId,
    monthISO: ctk01Payslip?.monthISO,
    status: ctk01Payslip?.status,
    netPayCents: ctk01Payslip?.netPayCents,
  });

  // SECTION G: Announcement Write
  console.log("\n--- SECTION G: Controlled Announcement Write ---");
  const annCmd1 = {
    type: "upsertAnnouncement",
    payload: {
      title: "Phase 2C Acceptance Notice",
      content: "PostgreSQL migration Phase 2C authoritative write acceptance testing in progress.",
      pinned: false,
    }
  };
  const annRes1 = await applySharedCommand(currentDb, annCmd1, { userId: adminUser.id, role: "admin" });
  if (!annRes1.ok) {
    throw new Error(`upsertAnnouncement failed: ${annRes1.message}`);
  }
  currentDb = annRes1.db;
  await savePgDb(currentDb);

  const annId = annRes1.result.id;
  console.log("Announcement Created ID:", annId, "Title:", annRes1.result.title);

  // Mark announcement read
  const annCmd2 = {
    type: "markAnnouncementRead",
    payload: {
      announcementId: annId,
      userId: ctkUser.id,
    }
  };
  const annRes2 = await applySharedCommand(currentDb, annCmd2, { userId: ctkUser.id, role: "employee" });
  if (!annRes2.ok) {
    throw new Error(`markAnnouncementRead failed: ${annRes2.message}`);
  }
  currentDb = annRes2.db;
  await savePgDb(currentDb);

  const readRecord = currentDb.announcementReads?.find(r => r.announcementId === annId && r.userId === ctkUser.id);
  console.log("Announcement Read Record ID:", readRecord?.id, "Read At:", readRecord?.readAtISO);

  // SECTION H: Restart & Fresh State Verification
  console.log("\n--- SECTION H: Restart & Fresh Instance Verification ---");
  const freshDb = await fetchDb();

  const freshLeave = freshDb.leaveRequests.find(r => r.id === leaveRequestId);
  const freshOt = freshDb.overtimeRequests.find(r => r.id === otRequestId);
  const freshRun = freshDb.payrollRuns.find(r => r.id === payrollRun.id);
  const freshPayItem = freshDb.payrollItems.find(p => p.id === ctk01PayItem.id);
  const freshPayslip = freshDb.payslips.find(p => p.id === ctk01Payslip.id);
  const freshAnn = freshDb.announcements.find(a => a.id === annId);
  const freshRead = freshDb.announcementReads.find(r => r.announcementId === annId && r.userId === ctkUser.id);

  console.log("Verification from fresh PostgreSQL load:");
  console.log("Leave Request Matches:", freshLeave?.status === "approved");
  console.log("OT Request Matches:", freshOt?.status === "approved");
  console.log("Payroll Run Matches:", freshRun?.status === "CALCULATED");
  console.log("Payroll Item Matches:", freshPayItem?.netPayCents === ctk01PayItem.netPayCents);
  console.log("Payslip Matches:", freshPayslip?.status === "ISSUED");
  console.log("Announcement Matches:", freshAnn?.title === "Phase 2C Acceptance Notice");
  console.log("Announcement Read Matches:", Boolean(freshRead));

  // SECTION I: JSON Zero-Write Assertion
  console.log("\n--- SECTION I: JSON Zero-Write Assertion ---");
  const sha256After = await computeSha256(jsonPath);
  const jsonMatches = sha256Before === sha256After;
  console.log("JSON_SHA256_STEP2_AFTER =", sha256After);
  console.log("JSON SHA256 Identical:", jsonMatches);

  // SECTION J: Test Data Manifest & Final Counts
  console.log("\n--- SECTION J: Test Data Manifest & Counts ---");
  const countsAfter = await getPgCounts(pool);
  console.log("PG Counts After Step 2:", countsAfter);

  const manifest = {
    step1: {
      clockEvents: ctk01ClockEvents.map(c => ({ id: c.id, type: c.type, time: c.timeISO })),
      attendanceDaily: { id: ctk01Attendance?.id, date: ctk01Attendance?.dateISO, in: ctk01Attendance?.clockInISO, out: ctk01Attendance?.clockOutISO },
    },
    step2: {
      leaveRequest: { id: leaveRequestId, user: "ctk01", status: approvedLeave?.status, days: 1 },
      overtimeRequest: { id: otRequestId, user: "ctk01", status: approvedOt?.status, minutes: 120 },
      payrollRun: { id: payrollRun?.id, month: "2026-08", totalEmployees: payrollRun?.totalEmployees, totalNetCents: payrollRun?.totalNetPayCents },
      payrollItem: { id: ctk01PayItem?.id, user: "ctk01", baseSalaryCents: ctk01PayItem?.baseSalaryCents, otPayCents: ctk01PayItem?.overtimePayCents, netPayCents: ctk01PayItem?.netPayCents },
      payslip: { id: ctk01Payslip?.id, user: "ctk01", month: "2026-08", status: ctk01Payslip?.status, netPayCents: ctk01Payslip?.netPayCents },
      announcement: { id: annId, title: freshAnn?.title },
      announcementRead: { id: freshRead?.id, user: "ctk01", announcementId: annId },
    }
  };
  console.log("Phase 2C Manifest:", JSON.stringify(manifest, null, 2));

  await pool.end();
  console.log("\n=== ALL PHASE 2C STEP 2 ACCEPTANCE CHECKS FINISHED ===");
}

main().catch(err => {
  console.error("Fatal error during Phase 2C Step 2 acceptance:", err);
  process.exit(1);
});
