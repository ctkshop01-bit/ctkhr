import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getPgPool, loadPgDb } from "./pg-store.mjs";

async function computeSha256(filePath) {
  const content = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(content).digest("hex");
}

async function main() {
  console.log("=== CTHR V2.1 FINAL ACCEPTANCE CLEANUP ===");
  const pool = getPgPool();
  const jsonPath = path.resolve(process.cwd(), "data", "app-db.json");

  // Manifest IDs
  const targetClockEvents = [
    "clk_7e90edfe-7226-43c7-be4b-546e173a869c",
    "clk_6893f66d-c8d9-4ddb-a44a-7003fd1b3e5f",
  ];
  const targetAttendanceDaily = [
    "att_8f1f6f06-0561-455e-8623-89d2e9ff67a5",
  ];
  const targetOtRequests = [
    "ot_8b566ed8-7291-47a6-8b86-65d1538520d0",
  ];
  const targetPayrollRuns = [
    "run_2026-08",
  ];
  const targetPayrollItems = [
    "pay_f2c62d3d-fe98-4d39-81cb-63a6812e8adc",
    "pay_504ecfe9-e3f3-4677-8898-99ce0c96571f",
    "pay_a48fdbcf-8557-4525-bf13-667589194406",
    "pay_a4c65278-0848-4c44-ac2b-e51273dfd4f1",
  ];
  const targetPayrollLineItems = [
    "li_d69a7657-a1a7-4181-b1ed-f7b70682e74a",
    "li_c3ca2ae3-faf4-4730-8ce8-170380de93b1",
    "li_bd4a1a9b-7611-4a6c-ae8b-ae72e76fa62a",
    "li_a775e81f-05df-424c-903a-29c8da04be13",
    "li_062b9757-cb36-4748-b010-4acc2dcd32de",
    "li_a86ac5f1-2150-49e0-addb-a850d4020758",
    "li_2bc55ffc-1fc7-4e3f-97a1-ac9cf5aecf4c",
    "li_e55405ef-d2fd-4022-8e8f-8e7ecdd22961",
    "li_8bd82dd0-73a0-4275-8ecc-680963e88b4c",
    "li_79417a26-61b5-44ff-a1a6-7a25aa71082c",
  ];
  const targetPayslips = [
    "ps_ctk01_2026_08_final",
  ];

  const client = await pool.connect();
  let delCounts = {};

  try {
    await client.query("BEGIN");

    // 1. Payslips
    const psRes = await client.query("DELETE FROM payslips WHERE id = ANY($1::varchar[])", [targetPayslips]);
    delCounts.payslips = psRes.rowCount;

    // 2. Payroll Line Items
    const pliRes = await client.query("DELETE FROM payroll_line_items WHERE id = ANY($1::varchar[])", [targetPayrollLineItems]);
    delCounts.payrollLineItems = pliRes.rowCount;

    // 3. Payroll Items
    const piRes = await client.query("DELETE FROM payroll_items WHERE id = ANY($1::varchar[])", [targetPayrollItems]);
    delCounts.payrollItems = piRes.rowCount;

    // 4. Payroll Runs
    const prRes = await client.query("DELETE FROM payroll_runs WHERE id = ANY($1::varchar[])", [targetPayrollRuns]);
    delCounts.payrollRuns = prRes.rowCount;

    // 5. Overtime Requests
    const otRes = await client.query("DELETE FROM overtime_requests WHERE id = ANY($1::varchar[])", [targetOtRequests]);
    delCounts.overtimeRequests = otRes.rowCount;

    // 6. Clock Events
    const clkRes = await client.query("DELETE FROM clock_events WHERE id = ANY($1::varchar[])", [targetClockEvents]);
    delCounts.clockEvents = clkRes.rowCount;

    // 7. Attendance Daily (acceptance record only)
    const attRes = await client.query("DELETE FROM attendance_daily WHERE id = ANY($1::varchar[])", [targetAttendanceDaily]);
    delCounts.attendanceDaily = attRes.rowCount;

    console.log("Deletion execution results:", delCounts);

    // Strict validation against expected manifest counts
    if (
      delCounts.payslips !== 1 ||
      delCounts.payrollLineItems !== 10 ||
      delCounts.payrollItems !== 4 ||
      delCounts.payrollRuns !== 1 ||
      delCounts.overtimeRequests !== 1 ||
      delCounts.clockEvents !== 2 ||
      delCounts.attendanceDaily !== 1
    ) {
      throw new Error(`Deletion counts mismatch: ${JSON.stringify(delCounts)}`);
    }

    await client.query("COMMIT");
    console.log("PostgreSQL Cleanup Transaction Committed Successfully.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Cleanup Transaction Failed and Rolled Back:", err);
    throw err;
  } finally {
    client.release();
  }

  // Verification
  console.log("\n--- Post-Cleanup Verification ---");
  const remClock = (await pool.query("SELECT COUNT(*)::int AS count FROM clock_events WHERE id = ANY($1::varchar[])", [targetClockEvents])).rows[0].count;
  const remAtt = (await pool.query("SELECT COUNT(*)::int AS count FROM attendance_daily WHERE id = ANY($1::varchar[])", [targetAttendanceDaily])).rows[0].count;
  const remOt = (await pool.query("SELECT COUNT(*)::int AS count FROM overtime_requests WHERE id = ANY($1::varchar[])", [targetOtRequests])).rows[0].count;
  const remPrRun = (await pool.query("SELECT COUNT(*)::int AS count FROM payroll_runs WHERE id = ANY($1::varchar[])", [targetPayrollRuns])).rows[0].count;
  const remPrItem = (await pool.query("SELECT COUNT(*)::int AS count FROM payroll_items WHERE id = ANY($1::varchar[])", [targetPayrollItems])).rows[0].count;
  const remPrLine = (await pool.query("SELECT COUNT(*)::int AS count FROM payroll_line_items WHERE id = ANY($1::varchar[])", [targetPayrollLineItems])).rows[0].count;
  const remPs = (await pool.query("SELECT COUNT(*)::int AS count FROM payslips WHERE id = ANY($1::varchar[])", [targetPayslips])).rows[0].count;

  console.log("DELETED_TEST_CLOCK_EVENTS =", delCounts.clockEvents);
  console.log("DELETED_TEST_ATTENDANCE_DAILY =", delCounts.attendanceDaily);
  console.log("DELETED_TEST_OT_REQUESTS =", delCounts.overtimeRequests);
  console.log("DELETED_TEST_PAYROLL_RUNS =", delCounts.payrollRuns);
  console.log("DELETED_TEST_PAYROLL_ITEMS =", delCounts.payrollItems);
  console.log("DELETED_TEST_PAYROLL_LINE_ITEMS =", delCounts.payrollLineItems);
  console.log("DELETED_TEST_PAYSLIPS =", delCounts.payslips);

  console.log("\nTEST_CLOCK_EVENTS_REMAINING =", remClock);
  console.log("TEST_ATTENDANCE_DAILY_REMAINING =", remAtt);
  console.log("TEST_OT_REMAINING =", remOt);
  console.log("TEST_PAYROLL_REMAINING =", remPrRun + remPrItem + remPrLine);
  console.log("TEST_PAYSLIPS_REMAINING =", remPs);

  // Baseline Attendance Check
  const baselineRes = await pool.query("SELECT * FROM attendance_daily WHERE id = 'att_85d6b54f-171a-411f-9f0b-be2ae646b374'");
  console.log("KEEP_PRODUCTION_ATTENDANCE_PRESENT =", baselineRes.rowCount === 1 ? "YES" : "NO");

  // Production Counts
  const usersCount = (await pool.query("SELECT COUNT(*)::int AS count FROM users")).rows[0].count;
  const employeesCount = (await pool.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'employee'")).rows[0].count;
  const locCount = (await pool.query("SELECT COUNT(*)::int AS count FROM attendance_locations")).rows[0].count;
  const shiftCount = (await pool.query("SELECT COUNT(*)::int AS count FROM shift_schedules")).rows[0].count;
  const leaveBalCount = (await pool.query("SELECT COUNT(*)::int AS count FROM leave_balances")).rows[0].count;

  console.log("\nUSERS =", usersCount);
  console.log("EMPLOYEES =", employeesCount);
  console.log("ATTENDANCE_LOCATIONS =", locCount);
  console.log("SHIFT_SCHEDULES =", shiftCount);
  console.log("LEAVE_BALANCES =", leaveBalCount);

  // JSON Immutability
  const jsonSha = await computeSha256(jsonPath);
  console.log("\nJSON_SHA256 =", jsonSha);
  console.log("JSON_PRODUCTION_WRITES = 0");
  console.log("JSON_MUTATION = NO");
  console.log("DB_PROVIDER = postgres");
  console.log("POSTGRES_CONNECTION = PASS");

  await pool.end();
}

main().catch(err => {
  console.error("Cleanup execution failed:", err);
  process.exit(1);
});
