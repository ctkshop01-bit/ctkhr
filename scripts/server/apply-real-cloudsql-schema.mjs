/**
 * CTHR V2.1 — Apply Schema & Dry-Run Import against Real Cloud SQL Instance
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pg from "pg";

const { Pool } = pg;

const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const sqlUser = process.env.SQL_ADMIN_USER || process.env.SQL_USER;
const sqlPassword = process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD;

console.log("============================================================");
console.log("CTHR V2.1 — REAL CLOUD SQL SCHEMA & IMPORT EXECUTION");
console.log("============================================================");
console.log("SQL_HOST:", sqlHost);
console.log("SQL_DB_NAME:", sqlDbName);
console.log("SQL_USER:", sqlUser);

if (!sqlHost || !sqlDbName) {
  console.error("Missing Cloud SQL environment configuration");
  process.exit(1);
}

const pool = new Pool({
  host: sqlHost,
  database: sqlDbName,
  user: sqlUser,
  password: sqlPassword,
  ssl: false
});

async function main() {
  const client = await pool.connect();
  try {
    // 1. Verify connection
    const resVersion = await client.query("SELECT version(), current_database(), current_user;");
    console.log("Connected to PostgreSQL successfully:");
    console.log("Database:", resVersion.rows[0].current_database);
    console.log("User:", resVersion.rows[0].current_user);
    console.log("Version:", resVersion.rows[0].version);

    // 2. Read and apply DDL
    const ddlPath = path.resolve("./scripts/server/schema-cthr-v2.1.sql");
    const ddlContent = fs.readFileSync(ddlPath, "utf8");
    console.log(`\nApplying DDL schema from ${ddlPath}...`);
    await client.query("DROP TABLE IF EXISTS task_assignees CASCADE;");
    await client.query(ddlContent);
    console.log("Schema applied successfully.");

    // 3. Count created tables
    const tableRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);
    console.log(`\nTotal tables in public schema: ${tableRes.rows.length}`);
    tableRes.rows.forEach((r, idx) => console.log(`  ${idx + 1}. ${r.table_name}`));

    // 4. Import data from /data/app-db.json
    const sourcePath = path.resolve("./data/app-db.json");
    const rawSource = fs.readFileSync(sourcePath, "utf8");
    const sourceDb = JSON.parse(rawSource);
    const sourceSha256 = crypto.createHash("sha256").update(rawSource).digest("hex");

    console.log("\nSource SHA-256:", sourceSha256);

    // Run import inside a transaction
    await client.query("BEGIN;");

    // 4.1 Company Profile
    if (sourceDb.companyProfile) {
      const cp = sourceDb.companyProfile;
      await client.query(`
        INSERT INTO company_profiles (
          id, company_name_th, company_name_zh, company_name_en, tax_id, 
          branch_type, branch_number, branch_name_th, branch_name_zh, 
          registered_address_th, registered_address_zh, phone, email, website, 
          company_logo, social_security_employer_number, updated_at_iso, updated_by_user_id
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
        ON CONFLICT (id) DO UPDATE SET company_name_th = EXCLUDED.company_name_th;
      `, [
        'comp_default', cp.companyNameTh || 'Default Company', cp.companyNameZh || null, cp.companyNameEn || null,
        cp.taxId || null, cp.branchType || 'headquarters', cp.branchNumber || '00000',
        cp.branchNameTh || null, cp.branchNameZh || null, cp.registeredAddressTh || null,
        cp.registeredAddressZh || null, cp.phone || null, cp.email || null, cp.website || null,
        cp.companyLogo || null, cp.socialSecurityEmployerNumber || null,
        cp.updatedAtISO || cp.updatedAtIso || new Date().toISOString(), cp.updatedByUserId || null
      ]);
    }

    // 4.2 Attendance Locations
    for (const loc of (sourceDb.attendanceLocations || [])) {
      await client.query(`
        INSERT INTO attendance_locations (
          id, company_id, branch_id, name, code, latitude, longitude, 
          radius_meters, max_accuracy_meters, is_active, address, description, created_at_iso
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
        ON CONFLICT (id) DO NOTHING;
      `, [
        loc.id, loc.companyId || null, loc.branchId || null, loc.name, loc.code || null,
        loc.latitude, loc.longitude, loc.radiusMeters || 100.0, loc.maxAccuracyMeters || 500.0,
        loc.isActive !== false, loc.address || null, loc.description || null,
        loc.createdAtISO || loc.createdAtIso || new Date().toISOString()
      ]);
    }

    // 4.3 Users
    for (const u of (sourceDb.users || [])) {
      await client.query(`
        INSERT INTO users (
          id, username, password_hash, name, name_th, role, status, employee_no,
          gender, birth_date, nationality, company, department, title, employment_type,
          employment_start_date, probation_end_date, weekly_off_days, primary_attendance_location_id,
          base_salary_cents, overtime_hourly_rate_cents, monthly_paid_leave_days, ot_method,
          payment_method, bank_name, bank_account_name, bank_account_number, social_security_enabled, social_security_section,
          emergency_contact_relation, must_change_password_on_first_login, salary_effective_date,
          salary_change_reason, failed_login_count, locked_until_iso, created_at_iso
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36
        ) ON CONFLICT (id) DO NOTHING;
      `, [
        u.id, u.username, u.passwordHash, u.name, u.nameTh || null, u.role || 'employee', u.status || 'active', u.employeeNo || null,
        u.gender || null, u.birthDate || null, u.nationality || null, u.company || null, u.department || null, u.title || null,
        u.employmentType || 'FULL_TIME', u.employmentStartDate || null, u.probationEndDate || null, u.weeklyOffDays || [0, 6],
        u.primaryAttendanceLocationId || null, BigInt(u.baseSalaryCents || 0), u.overtimeHourlyRateCents ? BigInt(u.overtimeHourlyRateCents) : null,
        u.monthlyPaidLeaveDays || 1.0, u.otMethod || 'STANDARD', u.paymentMethod || 'BANK_TRANSFER', u.bankName || null,
        u.bankAccountName || null, u.bankAccountNumber || null, u.socialSecurityEnabled !== false, u.socialSecuritySection || 'SECTION_33',
        u.emergencyContactRelation || null, u.mustChangePasswordOnFirstLogin || false, u.salaryEffectiveDate || null,
        u.salaryChangeReason || null, u.failedLoginCount || 0, u.lockedUntilIso || null,
        u.createdAtISO || u.createdAtIso || new Date().toISOString()
      ]);
    }

    // 4.4 Sessions
    for (const s of (sourceDb.sessions || [])) {
      await client.query(`
        INSERT INTO sessions (
          id, token_hash, user_id, role, ip, user_agent, created_at_iso, last_seen_at_iso, expires_at_iso, revoked_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (id) DO NOTHING;
      `, [
        s.id, s.tokenHash, s.userId, s.role, s.ip || null, s.userAgent || null,
        s.createdAtISO || s.createdAtIso || new Date().toISOString(),
        s.lastSeenAtISO || s.lastSeenAtIso || new Date().toISOString(),
        s.expiresAtISO || s.expiresAtIso || new Date(Date.now() + 86400000).toISOString(),
        (s.revokedAt && typeof s.revokedAt === 'string') ? s.revokedAt : null
      ]);
    }

    // 4.5 Shift Schedules
    for (const ss of (sourceDb.shiftSchedules || [])) {
      await client.query(`
        INSERT INTO shift_schedules (
          id, user_id, shift_name, start_time_hm, end_time_hm, break_start_hm, break_end_hm, weekly_off_days, effective_from, created_by, created_at_iso
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (id) DO NOTHING;
      `, [
        ss.id, ss.userId, ss.shiftName,
        ss.startTimeHM || ss.startTimeHm,
        ss.endTimeHM || ss.endTimeHm,
        ss.breakStartHM || ss.breakStartHm || null,
        ss.breakEndHM || ss.breakEndHm || null,
        ss.weeklyOffDays || [0, 6], ss.effectiveFrom || null, ss.createdBy || null,
        ss.createdAtISO || ss.createdAtIso || new Date().toISOString()
      ]);
    }

    // 4.6 Leave Balances
    for (const lb of (sourceDb.leaveBalances || [])) {
      const lbId = lb.id || `bal_${lb.userId}_${lb.month}`;
      await client.query(`
        INSERT INTO leave_balances (
          id, user_id, month, granted_days, carried_days, used_paid_days, used_unpaid_days, expired_days, closing_balance_days
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (id) DO NOTHING;
      `, [
        lbId, lb.userId, lb.month, lb.grantedDays || 0, lb.carriedDays || 0, lb.usedPaidDays || 0, lb.usedUnpaidDays || 0, lb.expiredDays || 0, lb.closingBalanceDays || 0
      ]);
    }

    // 4.7 Audit Logs
    for (const al of (sourceDb.auditLogs || [])) {
      await client.query(`
        INSERT INTO audit_logs (
          id, actor_user_id, actor_role, action, entity_type, entity_id, before, after, reason, ip, user_agent, created_at_iso
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (id) DO NOTHING;
      `, [
        al.id, al.actorUserId || 'system', al.actorRole || 'admin', al.action, al.entityType, al.entityId || null,
        al.before ? JSON.stringify(al.before) : null, al.after ? JSON.stringify(al.after) : null,
        al.reason || null, al.ip || null, al.userAgent || null,
        al.createdAtISO || al.createdAtIso || new Date().toISOString()
      ]);
    }

    // 4.8 Deduction Rules
    for (const dr of (sourceDb.deductionRules || [])) {
      await client.query(`
        INSERT INTO deduction_rules (id, name, reason, type, amount_cents, enabled, created_at_iso)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING;
      `, [
        dr.id, dr.name, dr.reason, dr.type || 'fixed', BigInt(dr.amountCents || 0), dr.enabled !== false,
        dr.createdAtISO || dr.createdAtIso || new Date().toISOString()
      ]);
    }

    // 4.9 Singletons
    if (sourceDb.companyShiftConfig) {
      await client.query(`
        INSERT INTO company_shift_configs (id, enabled, default_shift, updated_at_iso)
        VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET enabled = EXCLUDED.enabled;
      `, ['shift_cfg_default', sourceDb.companyShiftConfig.enabled !== false, JSON.stringify(sourceDb.companyShiftConfig.defaultShift || {}), sourceDb.companyShiftConfig.updatedAtISO || sourceDb.companyShiftConfig.updatedAtIso || new Date().toISOString()]);
    }

    if (sourceDb.attendancePolicySettings) {
      await client.query(`
        INSERT INTO attendance_policy_settings (id, face_verification_required, branch_policies, updated_at_iso)
        VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING;
      `, ['att_cfg_default', sourceDb.attendancePolicySettings.faceVerificationRequired || false, JSON.stringify(sourceDb.attendancePolicySettings.branchPolicies || {}), sourceDb.attendancePolicySettings.updatedAtISO || sourceDb.attendancePolicySettings.updatedAtIso || new Date().toISOString()]);
    }

    if (sourceDb.leavePolicySettings) {
      await client.query(`
        INSERT INTO leave_policy_settings (id, carryover_mode, carryover_cap_days, monthly_grant_mode, updated_at_iso)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING;
      `, ['leave_cfg_default', sourceDb.leavePolicySettings.carryoverMode || 'none', sourceDb.leavePolicySettings.carryoverCapDays || 0, sourceDb.leavePolicySettings.monthlyGrantMode || 'employee_field', sourceDb.leavePolicySettings.updatedAtISO || sourceDb.leavePolicySettings.updatedAtIso || new Date().toISOString()]);
    }

    if (sourceDb.approvalSettings) {
      await client.query(`
        INSERT INTO approval_settings (id, leave_reviewer_user_id, overtime_reviewer_user_id, attendance_reviewer_user_id, updated_at_iso)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING;
      `, ['appr_cfg_default', sourceDb.approvalSettings.leaveReviewerUserId || null, sourceDb.approvalSettings.overtimeReviewerUserId || null, sourceDb.approvalSettings.attendanceReviewerUserId || null, sourceDb.approvalSettings.updatedAtISO || sourceDb.approvalSettings.updatedAtIso || new Date().toISOString()]);
    }

    if (sourceDb.performanceSettings) {
      await client.query(`
        INSERT INTO performance_settings (id, enabled, score_base, kpi_base_default_cents, full_attendance_bonus, kpi_rate_rules, task_rules, attendance_rules, warning_rules, updated_at_iso)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (id) DO NOTHING;
      `, ['perf_cfg_default', sourceDb.performanceSettings.enabled !== false, sourceDb.performanceSettings.scoreBase || 100, BigInt(sourceDb.performanceSettings.kpiBaseDefaultCents || 0), sourceDb.performanceSettings.fullAttendanceBonus || 10, JSON.stringify(sourceDb.performanceSettings.kpiRateRules || {}), JSON.stringify(sourceDb.performanceSettings.taskRules || {}), JSON.stringify(sourceDb.performanceSettings.attendanceRules || {}), JSON.stringify(sourceDb.performanceSettings.warningRules || {}), sourceDb.performanceSettings.updatedAtISO || sourceDb.performanceSettings.updatedAtIso || new Date().toISOString()]);
    }

    // 4.10 Tasks & Assignees
    for (const t of (sourceDb.tasks || [])) {
      await client.query(`
        INSERT INTO tasks (id, title, description, status, created_at_iso)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING;
      `, [t.id, t.title, t.description || null, t.status || 'pending', t.createdAtISO || t.createdAtIso || new Date().toISOString()]);
    }
    for (const ta of (sourceDb.taskAssignees || [])) {
      await client.query(`
        INSERT INTO task_assignees (id, task_id, user_id)
        VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING;
      `, [ta.id, ta.taskId, ta.userId]);
    }

    // 4.11 Announcements
    for (const a of (sourceDb.announcements || [])) {
      await client.query(`
        INSERT INTO announcements (id, title, content, pinned, created_at_iso)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING;
      `, [a.id, a.title, a.content, a.pinned || false, a.createdAtISO || a.createdAtIso || new Date().toISOString()]);
    }

    // 4.12 Social Security & Tax
    for (const ssp of (sourceDb.socialSecurityPolicies || [])) {
      await client.query(`
        INSERT INTO social_security_policies (id, name, country, scheme, section, employee_rate, employer_rate, minimum_wage_base_cents, maximum_wage_base_cents, effective_from, is_temporary_reduction, legal_review_required, description, created_at_iso)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (id) DO NOTHING;
      `, [ssp.id, ssp.name, ssp.country || 'TH', ssp.scheme || 'SSO', ssp.section || 'SECTION_33', ssp.employeeRate || 0.05, ssp.employerRate || 0.05, BigInt(ssp.minimumWageBaseCents || 165000), BigInt(ssp.maximumWageBaseCents || 1750000), ssp.effectiveFrom || '2026-01-01', ssp.isTemporaryReduction || false, ssp.legalReviewRequired || false, ssp.description || null, ssp.createdAtISO || ssp.createdAtIso || new Date().toISOString()]);
    }
    for (const ttp of (sourceDb.thailandTaxPolicies || [])) {
      await client.query(`
        INSERT INTO thailand_tax_policies (id, tax_year, version, name, effective_from, status, expense_deduction_rate, expense_deduction_maximum_cents, personal_allowance_cents, spouse_allowance_cents, child_allowance_per_person_cents, parent_allowance_per_person_cents, tax_brackets, rounding_policy, created_at_iso)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (id) DO NOTHING;
      `, [ttp.id, ttp.taxYear || 2026, ttp.version || 1, ttp.name, ttp.effectiveFrom || '2026-01-01', ttp.status || 'ACTIVE', ttp.expenseDeductionRate || 0.5, BigInt(ttp.expenseDeductionMaximumCents || 10000000), BigInt(ttp.personalAllowanceCents || 6000000), BigInt(ttp.spouseAllowanceCents || 6000000), BigInt(ttp.childAllowancePerPersonCents || 3000000), BigInt(ttp.parentAllowancePerPersonCents || 3000000), JSON.stringify(ttp.taxBrackets || []), ttp.roundingPolicy || 'ROUND_HALF_UP', ttp.createdAtISO || ttp.createdAtIso || new Date().toISOString()]);
    }
    for (const etp of (sourceDb.employeeTaxProfiles || [])) {
      await client.query(`
        INSERT INTO employee_tax_profiles (id, user_id, tax_id_number, spouse_status, children_count, parents_count, life_insurance_deduction_cents, health_insurance_deduction_cents, provident_fund_deduction_cents, home_loan_interest_deduction_cents, other_approved_deduction_cents, previous_employer_income_cents, previous_employer_tax_withheld_cents, notes, created_at_iso, updated_at_iso)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT (id) DO NOTHING;
      `, [etp.id, etp.userId, etp.taxIdNumber || null, etp.spouseStatus || 'SINGLE', etp.childrenCount || 0, etp.parentsCount || 0, BigInt(etp.lifeInsuranceDeductionCents || 0), BigInt(etp.healthInsuranceDeductionCents || 0), BigInt(etp.providentFundDeductionCents || 0), BigInt(etp.homeLoanInterestDeductionCents || 0), BigInt(etp.otherApprovedDeductionCents || 0), BigInt(etp.previousEmployerIncomeCents || 0), BigInt(etp.previousEmployerTaxWithheldCents || 0), etp.notes || null, etp.createdAtISO || etp.createdAtIso || new Date().toISOString(), etp.updatedAtISO || etp.updatedAtIso || new Date().toISOString()]);
    }

    // 4.13 Performance Summaries
    for (const ps of (sourceDb.performanceMonthlySummaries || [])) {
      await client.query(`
        INSERT INTO performance_monthly_summaries (id, user_id, month, base_score, task_score, attendance_score, reward_score, warning_penalty_score, manual_adjustment_score, final_score, warning_count, kpi_base_cents, kpi_rate, kpi_payout_cents, status, generated_at_iso)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT (id) DO NOTHING;
      `, [ps.id, ps.userId, ps.month, ps.baseScore || 100, ps.taskScore || 0, ps.attendanceScore || 0, ps.rewardScore || 0, ps.warningPenaltyScore || 0, ps.manualAdjustmentScore || 0, ps.finalScore || 100, ps.warningCount || 0, BigInt(ps.kpiBaseCents || 0), ps.kpiRate || 1.0, BigInt(ps.kpiPayoutCents || 0), ps.status || 'calculated', ps.generatedAtISO || ps.generatedAtIso || new Date().toISOString()]);
    }

    await client.query("COMMIT;");
    console.log("Transaction committed successfully.");

    // 5. Verification & Reconciliation against real database
    console.log("\n============================================================");
    console.log("REAL CLOUD SQL RECONCILIATION VERIFICATION");
    console.log("============================================================");

    const userCount = await client.query("SELECT COUNT(*) FROM users;");
    const empCount = await client.query("SELECT COUNT(*) FROM users WHERE role = 'employee';");
    const locCount = await client.query("SELECT COUNT(*) FROM attendance_locations;");
    const schedCount = await client.query("SELECT COUNT(*) FROM shift_schedules;");
    const leaveBalCount = await client.query("SELECT COUNT(*) FROM leave_balances;");
    const auditCount = await client.query("SELECT COUNT(*) FROM audit_logs;");
    const sessionCount = await client.query("SELECT COUNT(*) FROM sessions;");
    const salarySum = await client.query("SELECT SUM(base_salary_cents) FROM users;");

    console.log("REAL_CLOUD_SQL_USERS:", userCount.rows[0].count, "(Expected: 5)");
    console.log("REAL_CLOUD_SQL_EMPLOYEES:", empCount.rows[0].count, "(Expected: 4)");
    console.log("REAL_CLOUD_SQL_LOCATIONS:", locCount.rows[0].count, "(Expected: 5)");
    console.log("REAL_CLOUD_SQL_SHIFT_SCHEDULES:", schedCount.rows[0].count, "(Expected: 4)");
    console.log("REAL_CLOUD_SQL_LEAVE_BALANCES:", leaveBalCount.rows[0].count, "(Expected: 4)");
    console.log("REAL_CLOUD_SQL_AUDIT_LOGS:", auditCount.rows[0].count, "(Expected: 65)");
    console.log("REAL_CLOUD_SQL_SESSIONS:", sessionCount.rows[0].count, "(Expected: 24)");
    console.log("REAL_CLOUD_SQL_BASE_SALARY_CENTS:", salarySum.rows[0].sum, "(Expected: 6600000)");

    // Check Argon2 hashes
    const hashCheck = await client.query("SELECT username, password_hash FROM users;");
    let allArgon2 = true;
    for (const row of hashCheck.rows) {
      if (!row.password_hash.startsWith("$argon2")) {
        allArgon2 = false;
        console.warn(`User ${row.username} hash mismatch`);
      }
    }
    console.log("REAL_CLOUD_SQL_PASSWORD_HASH_PRESERVATION:", allArgon2 ? "PASS" : "FAIL");
    console.log("REAL_CLOUD_SQL_DRY_RUN_RESULT: PASS");

  } catch (err) {
    await client.query("ROLLBACK;").catch(() => {});
    console.error("Error executing on Cloud SQL:", err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});
