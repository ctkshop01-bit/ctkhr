import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getPgPool, loadPgDb } from "./pg-store.mjs";

async function main() {
  console.log("=== CTHR V2.1 FINAL PRE-ACCEPTANCE POSTGRESQL BACKUP ===");
  const pool = getPgPool();
  const jsonPath = path.resolve(process.cwd(), "data", "app-db.json");

  // 1. Fetch current clean state from PostgreSQL
  const pgData = await loadPgDb();
  const db = pgData.db;

  // 2. Create authoritative post-cleanup export snapshot
  const backupDir = path.resolve(process.cwd(), "backups");
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString();
  const backupFilename = `pg_backup_post_cleanup_final_${Date.now()}.json`;
  const backupPath = path.join(backupDir, backupFilename);
  const backupContent = JSON.stringify(db, null, 2);
  fs.writeFileSync(backupPath, backupContent, "utf-8");

  const backupSha256 = crypto.createHash("sha256").update(backupContent).digest("hex");
  const backupSizeBytes = fs.statSync(backupPath).size;

  // 3. Query PostgreSQL table counts directly via SQL
  const usersCount = (await pool.query("SELECT COUNT(*)::int AS count FROM users")).rows[0].count;
  const employeesCount = (await pool.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'employee'")).rows[0].count;
  const locCount = (await pool.query("SELECT COUNT(*)::int AS count FROM attendance_locations")).rows[0].count;
  const shiftCount = (await pool.query("SELECT COUNT(*)::int AS count FROM shift_schedules")).rows[0].count;
  const leaveBalCount = (await pool.query("SELECT COUNT(*)::int AS count FROM leave_balances")).rows[0].count;
  
  const clockEventsCount = (await pool.query("SELECT COUNT(*)::int AS count FROM clock_events")).rows[0].count;
  const attDailyCount = (await pool.query("SELECT COUNT(*)::int AS count FROM attendance_daily")).rows[0].count;
  const leaveReqCount = (await pool.query("SELECT COUNT(*)::int AS count FROM leave_requests")).rows[0].count;
  const otReqCount = (await pool.query("SELECT COUNT(*)::int AS count FROM overtime_requests")).rows[0].count;
  const prRunCount = (await pool.query("SELECT COUNT(*)::int AS count FROM payroll_runs")).rows[0].count;
  const payslipCount = (await pool.query("SELECT COUNT(*)::int AS count FROM payslips")).rows[0].count;
  
  const annCount = (await pool.query("SELECT COUNT(*)::int AS count FROM announcements")).rows[0].count;
  const auditLogsCount = (await pool.query("SELECT COUNT(*)::int AS count FROM audit_logs")).rows[0].count;

  // 4. Query the single attendance_daily record
  const attDailyRes = await pool.query("SELECT * FROM attendance_daily LIMIT 1");
  const baselineAtt = attDailyRes.rows[0];

  console.log("BACKUP_TIMESTAMP =", timestamp);
  console.log("BACKUP_LOCATION =", backupPath);
  console.log("BACKUP_SHA256 =", backupSha256);
  console.log("BACKUP_SIZE_BYTES =", backupSizeBytes);

  console.log("\nCOUNTS:");
  console.log("USERS =", usersCount);
  console.log("EMPLOYEES =", employeesCount);
  console.log("ATTENDANCE_LOCATIONS =", locCount);
  console.log("SHIFT_SCHEDULES =", shiftCount);
  console.log("LEAVE_BALANCES =", leaveBalCount);
  console.log("CLOCK_EVENTS =", clockEventsCount);
  console.log("ATTENDANCE_DAILY =", attDailyCount);
  console.log("LEAVE_REQUESTS =", leaveReqCount);
  console.log("OVERTIME_REQUESTS =", otReqCount);
  console.log("PAYROLL_RUNS =", prRunCount);
  console.log("PAYSLIPS =", payslipCount);
  console.log("ANNOUNCEMENTS =", annCount);
  console.log("AUDIT_LOGS =", auditLogsCount);

  console.log("\nBASELINE ATTENDANCE RECORD:");
  console.log("ID =", baselineAtt?.id);
  console.log("USER_ID =", baselineAtt?.user_id);
  console.log("DATE =", baselineAtt?.date_iso);
  console.log("STATUS =", baselineAtt?.status);
  console.log("CLASSIFICATION = KEEP_PRODUCTION (Historical baseline production attendance record)");

  // 5. Verify JSON immutability
  const jsonContent = fs.readFileSync(jsonPath);
  const jsonSha256 = crypto.createHash("sha256").update(jsonContent).digest("hex");
  console.log("\nJSON_SHA256 =", jsonSha256);

  await pool.end();
}

main().catch(err => {
  console.error("Backup execution failed:", err);
  process.exit(1);
});
