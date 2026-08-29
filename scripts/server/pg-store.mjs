/**
 * CTHR V2.1 — PostgreSQL Full Bi-directional Hydration Engine
 */

import pg from "pg";
import fs from "node:fs";
import { Connector } from "@google-cloud/cloud-sql-connector";
import { DEFAULT_SSO_POLICIES, DEFAULT_TAX_POLICIES } from "./app-db-file.mjs";
import { hashPasswordArgon2 } from "./security.mjs";
import {
  attachPoolDiagnostics,
  tracePoolOperation,
  getPoolDiagnosticMetrics,
} from "./pg-pool-diagnostics.mjs";

const { Pool } = pg;

// Collections whose current TypeScript model is richer than the legacy relational
// projection. The JSONB document is the lossless source for these values while the
// relational tables remain available for reporting and existing queries.
export const LOSSLESS_APP_STATE_KEYS = Object.freeze([
  "users",
  "clockEvents",
  "attendanceDaily",
  "leaveRequests",
  "overtimeRequests",
  "deductionRules",
  "payrollRuns",
  "payrollItems",
  "payrollLineItems",
  "announcements",
  "announcementReads",
  "notifications",
  "leaveBalances",
  "leaveTransactions",
  "approvalLogs",
  "socialSecurityPolicies",
  "thailandTaxPolicies",
  "employeeTaxProfiles",
  "payslipItems",
  "attendanceLocations",
  "shiftSchedules",
  "companyProfile",
  "companyShiftConfig",
  "attendancePolicySettings",
  "payrollAttendancePolicy",
  "leavePolicySettings",
  "approvalSettings",
  "performanceSettings",
  "shiftChangeRequests",
  "handbookVersions",
  "handbookDraft",
  "handbookAcknowledgements",
  "workLocation",
  "tasks",
  "taskAssignees",
  "taskReviewLogs",
  "performanceEvents",
  "performanceWarnings",
  "performanceMonthlySummaries",
]);

// app_state_documents preserves fields that do not yet have relational columns,
// but the relational users table is authoritative for authentication and account
// state.  A direct, CAS-protected credential update must never be shadowed by an
// older users snapshot document.
export function mergeAuthoritativeUsers(relationalUsers, documentUsers) {
  const documentById = new Map(
    (Array.isArray(documentUsers) ? documentUsers : [])
      .filter(user => user && typeof user.id === "string")
      .map(user => [user.id, user]),
  );
  return (Array.isArray(relationalUsers) ? relationalUsers : []).map(user => ({
    ...(documentById.get(user.id) || {}),
    ...user,
  }));
}

export class PersistenceConflictError extends Error {
  constructor(expectedRevision) {
    super(`Persistence conflict: expected revision ${expectedRevision}; reload and retry.`);
    this.name = "PersistenceConflictError";
    this.code = "PERSISTENCE_CONFLICT";
  }
}

export async function claimPersistenceRevision(client, expectedRevision) {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    throw new PersistenceConflictError("missing");
  }
  const revisionRes = await client.query(`
    UPDATE app_schema_metadata
    SET persistence_revision = persistence_revision + 1,
        updated_at_iso = CURRENT_TIMESTAMP
    WHERE singleton = TRUE AND persistence_revision = $1
    RETURNING persistence_revision;
  `, [expectedRevision]);
  if (revisionRes.rowCount !== 1) throw new PersistenceConflictError(expectedRevision);
  return Number(revisionRes.rows[0].persistence_revision);
}

function toIso(val) {
  if (val == null || val === false || val === "") return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function toDateStr(val) {
  if (val == null) return val;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val);
}

let pool = null;
let poolPromise = null;
let connectorInstance = null;

function getCloudSqlConnector() {
  if (!connectorInstance) {
    connectorInstance = new Connector();
  }
  return connectorInstance;
}

export const POOL_CONFIG = {
  max: 5,
  min: 0,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
};

export const AUTHORIZED_PRODUCTION_INSTANCE = "gen-lang-client-0633734611:asia-southeast1:cthr-production";
export const AUTHORIZED_PRODUCTION_DATABASE = "cloud_sql_production_database";
export const AUTHORIZED_PRODUCTION_USER = "cthr_app";

export const MAX_RETRY = 3;
export const RETRY_BACKOFF_MS = [100, 250, 500];

export function validateProductionCloudSqlLock({ instanceName, database, user, host } = {}) {
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) return;

  if (instanceName) {
    if (instanceName.startsWith("ai-studio-") || instanceName.includes("ai-studio")) {
      throw new Error(`[SECURITY_LOCK] Connection to AI Studio managed instance (${instanceName}) is strictly blocked in production.`);
    }
    if (instanceName !== AUTHORIZED_PRODUCTION_INSTANCE) {
      throw new Error(`[SECURITY_LOCK] Unauthorized Cloud SQL instance: ${instanceName}. Production instance must be ${AUTHORIZED_PRODUCTION_INSTANCE}.`);
    }
  }

  if (host && host.includes("cloudsql/")) {
    if (!host.includes(AUTHORIZED_PRODUCTION_INSTANCE)) {
      throw new Error(`[SECURITY_LOCK] Unauthorized Cloud SQL socket path: ${host}. Production socket must match ${AUTHORIZED_PRODUCTION_INSTANCE}.`);
    }
  }

  if (database) {
    if (database === "cloud_sql_development_database" || database.includes("development") || database.includes("preview") || database.includes("开发")) {
      throw new Error(`[SECURITY_LOCK] Development or preview database (${database}) is strictly blocked in production.`);
    }
    if (database !== AUTHORIZED_PRODUCTION_DATABASE) {
      throw new Error(`[SECURITY_LOCK] Unauthorized production database: ${database}. Must be ${AUTHORIZED_PRODUCTION_DATABASE}.`);
    }
  }

  if (user && user !== AUTHORIZED_PRODUCTION_USER) {
    throw new Error(`[SECURITY_LOCK] Unauthorized production database user: ${user}. Must be ${AUTHORIZED_PRODUCTION_USER}.`);
  }

  // Secret synchronization validation in production
  const sqlPw = process.env.SQL_PASSWORD;
  const dbPw = process.env.DB_PASSWORD;
  if (sqlPw && dbPw && sqlPw !== dbPw) {
    throw new Error(`[SECURITY_LOCK] Secret mismatch detected: SQL_PASSWORD and DB_PASSWORD environment variables are out of sync.`);
  }
}

export function resolvePgHost() {
  const instanceName =
    process.env.INSTANCE_CONNECTION_NAME ||
    process.env.CLOUD_SQL_CONNECTION_NAME;

  if (instanceName) {
    validateProductionCloudSqlLock({ instanceName });
  }

  // 1. If explicit INSTANCE_CONNECTION_NAME or CLOUD_SQL_CONNECTION_NAME is provided AND Unix socket directory exists
  if (instanceName) {
    const standardCloudRun = `/cloudsql/${instanceName}`;
    if (fs.existsSync(standardCloudRun)) {
      return standardCloudRun;
    }

    const appCloudRun = `/app/cloudsql/${instanceName}`;
    if (fs.existsSync(appCloudRun)) {
      return appCloudRun;
    }
  }

  // 2. If SQL_HOST, PGHOST, or DATABASE_HOST environment variable is explicitly provided
  // CRITICAL: NEVER include process.env.HOST! process.env.HOST (0.0.0.0) is for server listen/bind only!
  const tcpHost = process.env.SQL_HOST || process.env.PGHOST || process.env.DATABASE_HOST;
  if (tcpHost && tcpHost !== "0.0.0.0") {
    if (fs.existsSync(tcpHost) || !tcpHost.startsWith("/")) {
      return tcpHost;
    }
  }

  // 3. Fallback for instance connection when unix socket directory does not exist on local/preview filesystem
  if (instanceName) {
    return null;
  }

  // 4. Configuration missing: strictly throw error to prevent connecting to incorrect instance
  throw new Error(
    "Cloud SQL configuration error: INSTANCE_CONNECTION_NAME, CLOUD_SQL_CONNECTION_NAME, or SQL_HOST environment variable must be provided in production."
  );
}

export async function getPgPool() {
  if (pool) return pool;
  if (poolPromise) return await poolPromise;

  poolPromise = (async () => {
    const host = resolvePgHost();
    const instanceName =
      process.env.INSTANCE_CONNECTION_NAME ||
      process.env.CLOUD_SQL_CONNECTION_NAME;

    const database = process.env.SQL_DB_NAME || process.env.DATABASE_NAME || process.env.PGDATABASE || (process.env.NODE_ENV === "production" ? AUTHORIZED_PRODUCTION_DATABASE : undefined);
    const user = process.env.SQL_ADMIN_USER || process.env.SQL_USER || process.env.DATABASE_USER || process.env.PGUSER || (process.env.NODE_ENV === "production" ? AUTHORIZED_PRODUCTION_USER : undefined);
    const password = process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD || process.env.DATABASE_PASSWORD || process.env.PGPASSWORD;

    validateProductionCloudSqlLock({ instanceName, database, user, host });

    const poolConfig = {
      database,
      user,
      password,
      max: POOL_CONFIG.max,
      min: POOL_CONFIG.min,
      idleTimeoutMillis: POOL_CONFIG.idleTimeoutMillis,
      connectionTimeoutMillis: POOL_CONFIG.connectionTimeoutMillis,
      keepAlive: POOL_CONFIG.keepAlive,
      keepAliveInitialDelayMillis: POOL_CONFIG.keepAliveInitialDelayMillis,
    };

    if (host) {
      poolConfig.host = host;
      poolConfig.port = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432;
      poolConfig.ssl = false;
    } else if (instanceName) {
      const connector = getCloudSqlConnector();
      const ipType = process.env.CLOUD_SQL_IP_TYPE || "PUBLIC";
      const clientOpts = await connector.getOptions({
        instanceConnectionName: instanceName,
        ipType,
      });
      Object.assign(poolConfig, clientOpts);
    } else {
      throw new Error("Unable to resolve PostgreSQL host or Cloud SQL instance configuration.");
    }

    const rawPool = new Pool(poolConfig);
    pool = attachPoolDiagnostics(rawPool, { name: "CloudSqlPgPool" });

    pool.on("error", (err, client) => {
      console.error("[PG_POOL_BACKGROUND_ERROR]:", {
        timestamp: new Date().toISOString(),
        errorCode: err?.code || "UNKNOWN",
        errorMessage: err?.message,
      });
      if (client) {
        try {
          client.release(true);
        } catch {
          // ignore release error on severed socket
        }
      }
    });

    return pool;
  })();

  try {
    const res = await poolPromise;
    return res;
  } catch (err) {
    poolPromise = null;
    throw err;
  }
}

export function getPgDiagnostics() {
  return getPoolDiagnosticMetrics(pool);
}

export async function closePgPool() {
  if (pool) {
    try {
      await pool.end();
    } catch {
      // ignore close errors on shutdown
    }
    pool = null;
    poolPromise = null;
  }
}

export function isTransientPgError(err) {
  if (!err) return false;
  const code = String(err.code || "");
  const msg = String(err.message || "");

  if (
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ETIMEDOUT" ||
    code === "ECONNREFUSED" ||
    code === "EHOSTUNREACH" ||
    code === "57P01" || // admin_shutdown
    code === "57P02" || // crash_shutdown
    code === "57P03" || // cannot_connect_now
    code === "08000" || // connection_exception
    code === "08003" || // connection_does_not_exist
    code === "08006" || // connection_failure
    code === "08001" || // sqlclient_unable_to_establish_sqlconnection
    code === "08004"    // sqlserver_rejected_establishment_of_sqlconnection
  ) {
    return true;
  }

  if (
    msg.includes("ECONNRESET") ||
    msg.includes("EPIPE") ||
    msg.includes("Connection terminated unexpectedly") ||
    msg.includes("Connection closed unexpectedly") ||
    msg.includes("server closed the connection unexpectedly") ||
    msg.includes("socket hang up") ||
    msg.includes("timeout expired") ||
    msg.includes("could not connect to server") ||
    msg.includes("terminating connection due to administrator command")
  ) {
    return true;
  }

  return false;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function withPgClient(operationName, fn) {
  const activePool = await getPgPool();
  return await tracePoolOperation(operationName, fn, {
    pool: activePool,
    isTransientErrorFn: isTransientPgError,
    maxRetry: MAX_RETRY,
    backoff: RETRY_BACKOFF_MS,
  });
}

export async function withPgTransaction(operationName, fn) {
  const activePool = await getPgPool();
  return await tracePoolOperation(`tx:${operationName}`, async (client, trace) => {
    try {
      await client.query("BEGIN;");
      const result = await fn(client, trace);
      await client.query("COMMIT;");
      return result;
    } catch (err) {
      try {
        await client.query("ROLLBACK;");
      } catch {
        // ignore rollback errors on broken socket
      }
      throw err;
    }
  }, {
    pool: activePool,
    isTransientErrorFn: isTransientPgError,
    maxRetry: MAX_RETRY,
    backoff: RETRY_BACKOFF_MS,
  });
}

export async function checkPgHealth() {
  try {
    return await withPgClient("checkPgHealth", async (client) => {
      const res = await client.query("SELECT 1 AS ok;");
      return { ok: res.rows[0]?.ok === 1 };
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function testPgConnection() {
  return await withPgClient("testPgConnection", async (client) => {
    const res = await client.query("SELECT current_database(), current_schema(), version();");
    return {
      ok: true,
      database: res.rows[0].current_database,
      schema: res.rows[0].current_schema,
      version: res.rows[0].version,
    };
  });
}

function mapAuditLogRow(r) {
  return {
    id: r.id,
    timestampISO: r.created_at_iso,
    createdAtISO: r.created_at_iso,
    actorUserId: r.actor_user_id,
    actorRole: r.actor_role,
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    details: r.reason ? { reason: r.reason } : undefined,
    reason: r.reason,
    previousState: r.before,
    newState: r.after,
    before: r.before,
    after: r.after,
    ip: r.ip,
    userAgent: r.user_agent,
  };
}

export async function loadPgAuditLogPage({ page = 1, pageSize = 50 } = {}) {
  const safePage = Math.max(1, Number.isInteger(page) ? page : 1);
  const safePageSize = Math.min(100, Math.max(1, Number.isInteger(pageSize) ? pageSize : 50));
  const offset = (safePage - 1) * safePageSize;
  return await withPgClient("loadPgAuditLogPage", async client => {
    const [itemsRes, countRes] = await Promise.all([
      client.query("SELECT * FROM audit_logs ORDER BY created_at_iso DESC, id DESC LIMIT $1 OFFSET $2;", [safePageSize, offset]),
      client.query("SELECT COUNT(*)::int AS count FROM audit_logs;"),
    ]);
    const total = Number(countRes.rows[0]?.count || 0);
    return { items: itemsRes.rows.map(mapAuditLogRow), page: safePage, pageSize: safePageSize, total, hasMore: offset + itemsRes.rows.length < total };
  });
}

export async function ensurePgSchema(client) {
  const check = await client.query("SELECT to_regclass('public.app_schema_metadata') AS meta_table;");
  if (!check.rows[0]?.meta_table) {
    console.log("[PG_STORE] app_schema_metadata table missing. Initializing PostgreSQL schema...");
    const ddlPath = new URL("./schema-cthr-v2.1.sql", import.meta.url);
    const ddlContent = fs.readFileSync(ddlPath, "utf8");
    await client.query(ddlContent);
    console.log("[PG_STORE] Schema initialized successfully.");

    const usersCount = await client.query("SELECT COUNT(*)::int AS count FROM users;");
    if (usersCount.rows[0]?.count === 0) {
      console.log("[PG_STORE] Fresh schema initialized. Seeding default admin users...");
      const defaultHash = await hashPasswordArgon2("ctk123456");
      await client.query(`
        INSERT INTO users (id, username, password_hash, name, role, status, employment_type, created_at_iso)
        VALUES 
          ('usr_ctk01', 'ctk01', $1, 'CTK Owner', 'owner', 'active', 'FULL_TIME', CURRENT_TIMESTAMP),
          ('usr_ctk001', 'ctk001', $1, 'CTK Admin', 'admin', 'active', 'FULL_TIME', CURRENT_TIMESTAMP)
        ON CONFLICT (id) DO NOTHING;
      `, [defaultHash]);
    }
  } else {
    await client.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(128);");
    await client.query("ALTER TABLE payroll_items ADD COLUMN IF NOT EXISTS payment_date DATE;");
    await client.query("ALTER TABLE payslips ADD COLUMN IF NOT EXISTS payment_date DATE;");
  }
}

export async function loadPgDb() {
  return await withPgClient("loadPgDb", async (client) => {
    await ensurePgSchema(client);
    const metadataRes = await client.query("SELECT persistence_revision FROM app_schema_metadata WHERE singleton = TRUE;");
    const postgresV2 = process.env.NODE_ENV === "production" || process.env.POSTGRES_V2 === "true";
    const stateDocumentsRes = postgresV2
      ? { rows: [] }
      : await client.query("SELECT collection_name, document FROM app_state_documents;");
    // 1. Core singletons & collections
    const usersRes = await client.query("SELECT * FROM users ORDER BY created_at_iso ASC;");
    const companyProfileRes = await client.query("SELECT * FROM company_profiles LIMIT 1;");
    const locationsRes = await client.query("SELECT * FROM attendance_locations ORDER BY created_at_iso ASC;");
    const sessionsRes = await client.query("SELECT * FROM sessions ORDER BY created_at_iso ASC;");
    const companyShiftConfigRes = await client.query("SELECT * FROM company_shift_configs LIMIT 1;");
    const shiftSchedulesRes = await client.query("SELECT * FROM shift_schedules ORDER BY created_at_iso ASC;");
    const attendancePolicySettingsRes = await client.query("SELECT * FROM attendance_policy_settings LIMIT 1;");
    const clockEventsRes = await client.query("SELECT * FROM clock_events ORDER BY time_iso ASC;");
    const attendanceDailyRes = await client.query("SELECT * FROM attendance_daily ORDER BY id ASC;");
    const deductionRulesRes = await client.query("SELECT * FROM deduction_rules ORDER BY created_at_iso ASC;");
    const leavePolicySettingsRes = await client.query("SELECT * FROM leave_policy_settings LIMIT 1;");
    const leaveBalancesRes = await client.query("SELECT * FROM leave_balances ORDER BY id ASC;");
    const leaveRequestsRes = await client.query("SELECT * FROM leave_requests ORDER BY created_at_iso ASC;");
    const leaveTransactionsRes = await client.query("SELECT * FROM leave_transactions ORDER BY created_at_iso ASC;");
    const overtimeRequestsRes = await client.query("SELECT * FROM overtime_requests ORDER BY created_at_iso ASC;");
    const approvalSettingsRes = await client.query("SELECT * FROM approval_settings LIMIT 1;");
    const approvalLogsRes = await client.query("SELECT * FROM approval_logs ORDER BY created_at_iso ASC;");
    const ssoPoliciesRes = await client.query("SELECT * FROM social_security_policies ORDER BY created_at_iso ASC;");
    const taxPoliciesRes = await client.query("SELECT * FROM thailand_tax_policies ORDER BY created_at_iso ASC;");
    const taxProfilesRes = await client.query("SELECT * FROM employee_tax_profiles ORDER BY created_at_iso ASC;");
    const payrollRunsRes = await client.query("SELECT * FROM payroll_runs ORDER BY created_at_iso ASC;");
    const payrollItemsRes = await client.query("SELECT * FROM payroll_items ORDER BY id ASC;");
    const payrollLineItemsRes = await client.query("SELECT * FROM payroll_line_items ORDER BY id ASC;");
    const payslipsRes = await client.query("SELECT * FROM payslips ORDER BY id ASC;");
    const payslipItemsRes = await client.query("SELECT * FROM payslip_items ORDER BY id ASC;");
    const tasksRes = await client.query("SELECT * FROM tasks ORDER BY created_at_iso ASC;");
    const taskAssigneesRes = await client.query("SELECT * FROM task_assignees ORDER BY id ASC;");
    const taskReviewLogsRes = await client.query("SELECT * FROM task_review_logs ORDER BY created_at_iso ASC;");
    const perfSettingsRes = await client.query("SELECT * FROM performance_settings LIMIT 1;");
    const perfEventsRes = await client.query("SELECT * FROM performance_events ORDER BY event_time_iso ASC;");
    const perfWarningsRes = await client.query("SELECT * FROM performance_warnings ORDER BY issued_at_iso ASC;");
    const perfMonthlyRes = await client.query("SELECT * FROM performance_monthly_summaries ORDER BY month ASC;");
    const announcementsRes = await client.query("SELECT * FROM announcements ORDER BY created_at_iso DESC;");
    const announcementReadsRes = await client.query("SELECT * FROM announcement_reads ORDER BY id ASC;");
    const notificationsRes = await client.query("SELECT * FROM notifications ORDER BY created_at_iso DESC;");
    // Targeted module documents are read individually; the whole-AppDb snapshot
    // hydration path remains disabled in PostgreSQL V2.
    const moduleDocumentsRes = await client.query("SELECT collection_name,document FROM app_state_documents WHERE collection_name = ANY($1::text[])",[["payrollAttendancePolicy","handbookVersions","handbookDraft","handbookAcknowledgements"]]);
    const moduleDocuments = Object.fromEntries(moduleDocumentsRes.rows.map(row=>[row.collection_name,row.document]));
    // The shared snapshot carries only a bounded recent window. Full immutable
    // history remains in PostgreSQL and is read through the OWNER-only pager.
    const auditLogsRes = await client.query("SELECT * FROM audit_logs ORDER BY created_at_iso DESC, id DESC LIMIT 100;");

    // Map company profile
    const cp = companyProfileRes.rows[0] ? {
      companyNameTh: companyProfileRes.rows[0].company_name_th,
      companyNameZh: companyProfileRes.rows[0].company_name_zh,
      companyNameEn: companyProfileRes.rows[0].company_name_en,
      taxId: companyProfileRes.rows[0].tax_id,
      branchType: companyProfileRes.rows[0].branch_type,
      branchNumber: companyProfileRes.rows[0].branch_number,
      branchNameTh: companyProfileRes.rows[0].branch_name_th,
      branchNameZh: companyProfileRes.rows[0].branch_name_zh,
      registeredAddressTh: companyProfileRes.rows[0].registered_address_th,
      registeredAddressZh: companyProfileRes.rows[0].registered_address_zh,
      phone: companyProfileRes.rows[0].phone,
      email: companyProfileRes.rows[0].email,
      website: companyProfileRes.rows[0].website,
      companyLogo: companyProfileRes.rows[0].company_logo,
      socialSecurityEmployerNumber: companyProfileRes.rows[0].social_security_employer_number,
      updatedAtISO: companyProfileRes.rows[0].updated_at_iso,
      updatedByUserId: companyProfileRes.rows[0].updated_by_user_id,
    } : null;

    // Map users
    const users = usersRes.rows.map(r => ({
      id: r.id,
      username: r.username,
      email: r.email || undefined,
      passwordHash: r.password_hash,
      name: r.name,
      nameTh: r.name_th,
      role: r.role,
      status: r.status,
      employeeNo: r.employee_no,
      gender: r.gender,
      birthDate: toDateStr(r.birth_date),
      nationality: r.nationality,
      company: r.company,
      department: r.department,
      title: r.title,
      employmentType: r.employment_type,
      employmentStartDate: toDateStr(r.employment_start_date),
      probationEndDate: toDateStr(r.probation_end_date),
      weeklyOffDays: r.weekly_off_days || [],
      primaryAttendanceLocationId: r.primary_attendance_location_id,
      baseSalaryCents: r.base_salary_cents != null ? Number(r.base_salary_cents) : 0,
      overtimeHourlyRateCents: r.overtime_hourly_rate_cents != null ? Number(r.overtime_hourly_rate_cents) : 0,
      monthlyPaidLeaveDays: r.monthly_paid_leave_days != null ? Number(r.monthly_paid_leave_days) : 0,
      otMethod: r.ot_method,
      paymentMethod: r.payment_method,
      bankName: r.bank_name,
      bankAccountName: r.bank_account_name,
      bankAccountNumber: r.bank_account_number || undefined,
      socialSecurityEnabled: r.social_security_enabled,
      socialSecuritySection: r.social_security_section,
      emergencyContactRelation: r.emergency_contact_relation,
      mustChangePasswordOnFirstLogin: r.must_change_password_on_first_login,
      salaryEffectiveDate: toDateStr(r.salary_effective_date),
      salaryChangeReason: r.salary_change_reason,
      failedLoginCount: r.failed_login_count || 0,
      lockedUntilISO: toIso(r.locked_until_iso),
      createdAtISO: toIso(r.created_at_iso),
    }));

    // Map locations
    const attendanceLocations = locationsRes.rows.map(r => ({
      id: r.id,
      name: r.name,
      nameTh: r.name,
      nameZh: r.name,
      nameEn: r.name,
      latitude: r.latitude != null ? Number(r.latitude) : 0,
      longitude: r.longitude != null ? Number(r.longitude) : 0,
      radiusMeters: r.radius_meters != null ? Number(r.radius_meters) : 200,
      status: r.is_active ? "active" : "inactive",
      isActive: r.is_active,
      address: r.address,
      description: r.description,
      isDefault: false,
      assignedEmployeeIds: [],
      createdAtISO: r.created_at_iso,
    }));

    // Map shift schedules
    const shiftSchedules = shiftSchedulesRes.rows.map(r => ({
      id: r.id,
      userId: r.user_id,
      shiftName: r.shift_name,
      startTimeHM: r.start_time_hm,
      endTimeHM: r.end_time_hm,
      breakStartHM: r.break_start_hm,
      breakEndHM: r.break_end_hm,
      weeklyOffDays: r.weekly_off_days || [],
      effectiveFrom: toDateStr(r.effective_from),
      createdBy: r.created_by,
      createdAtISO: toIso(r.created_at_iso),
    }));

    // Map leave balances
    const leaveBalances = leaveBalancesRes.rows.map(r => ({
      id: r.id,
      userId: r.user_id,
      month: r.month,
      grantedDays: Number(r.granted_days || 0),
      carriedDays: Number(r.carried_days || 0),
      usedPaidDays: Number(r.used_paid_days || 0),
      usedUnpaidDays: Number(r.used_unpaid_days || 0),
      expiredDays: Number(r.expired_days || 0),
      closingBalanceDays: Number(r.closing_balance_days || 0),
    }));

    // Map sessions
    const sessions = sessionsRes.rows.map(r => ({
      id: r.id,
      tokenHash: r.token_hash,
      userId: r.user_id,
      role: r.role,
      ip: r.ip,
      userAgent: r.user_agent,
      createdAtISO: toIso(r.created_at_iso),
      lastSeenAtISO: toIso(r.last_seen_at_iso),
      expiresAtISO: toIso(r.expires_at_iso),
      revokedAt: r.revoked_at ? toIso(r.revoked_at) : null,
    }));

    // Map audit logs
    const auditLogs = auditLogsRes.rows.map(mapAuditLogRow);

    // Map announcements
    const announcements = announcementsRes.rows.map(r => ({
      id: r.id,
      title: r.title,
      content: r.content,
      pinned: r.pinned,
      createdAtISO: r.created_at_iso,
    }));

    // Map tasks
    const tasks = tasksRes.rows.map(r => ({
      id: r.id,
      title: r.title,
      description: r.description,
      status: r.status,
      created_at_iso: r.created_at_iso,
      createdAtISO: r.created_at_iso,
    }));

    // Map payslips
    const mappedPayslips = payslipsRes.rows.map(r => {
      let parsed = {};
      try {
        parsed = typeof r.snapshot_json === "string" ? JSON.parse(r.snapshot_json) : (r.snapshot_json || {});
      } catch {}
      return {
        id: r.id,
        payrollItemId: r.payroll_item_id,
        userId: r.user_id,
        monthISO: r.month_iso,
        status: r.status,
        grossEarningsCents: Number(r.gross_earnings_cents || 0),
        totalDeductionsCents: Number(r.total_deductions_cents || 0),
        netPayCents: Number(r.net_pay_cents || 0),
        ssoEmployeeCents: Number(r.sso_employee_cents || 0),
        ssoEmployerCents: Number(r.sso_employer_cents || 0),
        taxWithheldCents: Number(r.tax_withheld_cents || 0),
        snapshotJson: r.snapshot_json,
        paymentDate: r.payment_date ? (typeof r.payment_date === "string" ? r.payment_date.slice(0, 10) : new Date(r.payment_date).toISOString().slice(0, 10)) : (parsed.paymentDate || null),
        issuedAtISO: r.issued_at_iso,
        issuedByUserId: r.issued_by_user_id,
        acknowledgedAtISO: r.acknowledged_at_iso,
        ...parsed,
        paymentDate: r.payment_date ? (typeof r.payment_date === "string" ? r.payment_date.slice(0, 10) : new Date(r.payment_date).toISOString().slice(0, 10)) : (parsed.paymentDate || null),
      };
    });

    const payslipItems = payslipItemsRes.rows.length > 0 ? payslipItemsRes.rows.map(r => ({
      id: r.id,
      payslipId: r.payslip_id,
      category: r.category,
      title: r.title,
      amountCents: Number(r.amount_cents || 0),
      quantity: Number(r.quantity || 1),
      rate: r.rate != null ? Number(r.rate) : undefined,
      createdAtISO: r.created_at_iso,
    })) : mappedPayslips;

    const db = {
      users,
      companyProfile: cp,
      attendanceLocations,
      sessions,
      companyShiftConfig: companyShiftConfigRes.rows[0] ? {
        enabled: companyShiftConfigRes.rows[0].enabled,
        defaultShift: companyShiftConfigRes.rows[0].default_shift,
        updatedAtISO: companyShiftConfigRes.rows[0].updated_at_iso,
      } : { enabled: true, defaultShift: { shiftName: "Standard", startTimeHM: "09:00", endTimeHM: "18:00" } },
      shiftSchedules,
      attendancePolicySettings: attendancePolicySettingsRes.rows[0] ? {
        enableStrictLocationCheck: attendancePolicySettingsRes.rows[0].enable_strict_location_check,
        enableFaceRecognition: attendancePolicySettingsRes.rows[0].enable_face_recognition,
        allowMobileClock: attendancePolicySettingsRes.rows[0].allow_mobile_clock,
        enableAutoCheckout: attendancePolicySettingsRes.rows[0].enable_auto_checkout,
        autoCheckoutTime: attendancePolicySettingsRes.rows[0].auto_checkout_time,
        updatedAtISO: attendancePolicySettingsRes.rows[0].updated_at_iso,
      } : {},
      clockEvents: clockEventsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        type: r.type,
        timeISO: toIso(r.time_iso),
        businessDate: toDateStr(r.business_date),
        attendanceLocationId: r.attendance_location_id,
        locationNameSnapshot: r.location_name_snapshot,
        locationLatitudeSnapshot: r.location_latitude_snapshot != null ? Number(r.location_latitude_snapshot) : undefined,
        locationLongitudeSnapshot: r.location_longitude_snapshot != null ? Number(r.location_longitude_snapshot) : undefined,
        locationRadiusMetersSnapshot: r.location_radius_meters_snapshot != null ? Number(r.location_radius_meters_snapshot) : undefined,
        employeeLatitude: r.employee_latitude != null ? Number(r.employee_latitude) : undefined,
        employeeLongitude: r.employee_longitude != null ? Number(r.employee_longitude) : undefined,
        distanceMeters: r.distance_meters != null ? Number(r.distance_meters) : undefined,
        gpsAccuracyMeters: r.gps_accuracy_meters != null ? Number(r.gps_accuracy_meters) : undefined,
        locationDetails: r.location_details,
        serverTimestamp: toIso(r.server_timestamp),
      })),
      attendanceDaily: attendanceDailyRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        dateISO: toDateStr(r.date_iso),
        scheduledStartHM: r.scheduled_start_hm,
        scheduledEndHM: r.scheduled_end_hm,
        status: r.status,
        abnormalReason: r.abnormal_reason,
        lateMinutes: r.late_minutes != null ? Number(r.late_minutes) : 0,
        earlyLeaveMinutes: r.early_leave_minutes != null ? Number(r.early_leave_minutes) : 0,
        regularMinutes: r.regular_minutes != null ? Number(r.regular_minutes) : 0,
        otMinutes: r.ot_minutes != null ? Number(r.ot_minutes) : 0,
        clockInISO: toIso(r.clock_in_iso),
        clockOutISO: toIso(r.clock_out_iso),
        otStartISO: toIso(r.ot_start_iso),
        otEndISO: toIso(r.ot_end_iso),
        confirmed: r.confirmed,
        correctionReason: r.correction_reason,
        correctedByUserId: r.corrected_by_user_id,
        createdAtISO: toIso(r.created_at_iso),
        updatedAtISO: toIso(r.updated_at_iso),
      })),
      deductionRules: deductionRulesRes.rows.map(r => ({
        id: r.id,
        name: r.name,
        reason: r.reason,
        type: r.type,
        amountCents: r.amount_cents != null ? Number(r.amount_cents) : 0,
        enabled: r.enabled,
        createdAtISO: r.created_at_iso,
      })),
      leavePolicySettings: leavePolicySettingsRes.rows[0] ? {
        carryoverMode: leavePolicySettingsRes.rows[0].carryover_mode,
        carryoverCapDays: Number(leavePolicySettingsRes.rows[0].carryover_cap_days || 0),
        monthlyGrantMode: leavePolicySettingsRes.rows[0].monthly_grant_mode,
        updatedAtISO: toIso(leavePolicySettingsRes.rows[0].updated_at_iso),
      } : { carryoverMode: "none", carryoverCapDays: 0, monthlyGrantMode: "employee_field" },
      leaveBalances,
      leaveRequests: leaveRequestsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        leaveType: r.leave_type,
        startISO: toIso(r.start_iso),
        endISO: toIso(r.end_iso),
        durationDays: Number(r.duration_days || 0),
        durationMinutes: Number(r.duration_minutes || 0),
        durationMode: r.duration_mode,
        reason: r.reason,
        status: r.status,
        reviewerUserId: r.reviewer_user_id,
        reviewedAtISO: toIso(r.reviewed_at_iso),
        reviewComment: r.review_comment,
        createdAtISO: toIso(r.created_at_iso),
      })),
      leaveTransactions: leaveTransactionsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        month: r.month,
        type: r.type,
        transactionType: r.type,
        amountDays: Number(r.days || 0),
        days: Number(r.days || 0),
        sourceRequestId: r.source_request_id,
        leaveRequestId: r.source_request_id,
        reason: r.reason,
        note: r.reason,
        createdAtISO: toIso(r.created_at_iso),
      })),
      overtimeRequests: overtimeRequestsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        startISO: toIso(r.start_iso),
        endISO: toIso(r.end_iso),
        durationMinutes: Number(r.duration_minutes || 0),
        rateMultiplier: Number(r.rate_multiplier || 1.5),
        reason: r.reason,
        status: r.status,
        reviewerUserId: r.reviewer_user_id,
        reviewedAtISO: toIso(r.reviewed_at_iso),
        reviewComment: r.review_comment,
        createdAtISO: toIso(r.created_at_iso),
      })),
      approvalSettings: approvalSettingsRes.rows[0] ? {
        leaveReviewerUserId: approvalSettingsRes.rows[0].leave_reviewer_user_id,
        overtimeReviewerUserId: approvalSettingsRes.rows[0].overtime_reviewer_user_id,
        attendanceReviewerUserId: approvalSettingsRes.rows[0].attendance_reviewer_user_id,
        updatedAtISO: toIso(approvalSettingsRes.rows[0].updated_at_iso),
      } : { leaveReviewerUserId: null, overtimeReviewerUserId: null, attendanceReviewerUserId: null },
      approvalLogs: approvalLogsRes.rows.map(r => ({
        id: r.id,
        targetEntityType: r.target_entity_type,
        targetEntityId: r.target_entity_id,
        workflowType: r.target_entity_type,
        referenceId: r.target_entity_id,
        action: r.action,
        actorUserId: r.actor_user_id,
        comment: r.comment,
        createdAtISO: toIso(r.created_at_iso),
      })),
      socialSecurityPolicies: ssoPoliciesRes.rows.length > 0 ? ssoPoliciesRes.rows.map(r => ({
        id: r.id,
        name: r.name,
        country: r.country,
        scheme: r.scheme,
        section: r.section,
        employeeRate: Number(r.employee_rate || 0),
        employerRate: Number(r.employer_rate || 0),
        minimumWageBaseCents: Number(r.minimum_wage_base_cents || 0),
        maximumWageBaseCents: Number(r.maximum_wage_base_cents || 0),
        effectiveFrom: toDateStr(r.effective_from),
        effectiveTo: toDateStr(r.effective_to),
        isTemporaryReduction: r.is_temporary_reduction,
        legalReviewRequired: r.legal_review_required,
        legalReviewNote: r.legal_review_note,
        description: r.description,
        createdAtISO: toIso(r.created_at_iso),
      })) : DEFAULT_SSO_POLICIES,
      thailandTaxPolicies: taxPoliciesRes.rows.length > 0 ? taxPoliciesRes.rows.map(r => ({
        id: r.id,
        taxYear: r.tax_year,
        version: r.version,
        name: r.name,
        effectiveFrom: toDateStr(r.effective_from),
        status: r.status,
        expenseDeductionRate: Number(r.expense_deduction_rate || 0),
        expenseDeductionMaximumCents: Number(r.expense_deduction_maximum_cents || 0),
        personalAllowanceCents: Number(r.personal_allowance_cents || 0),
        spouseAllowanceCents: Number(r.spouse_allowance_cents || 0),
        childAllowancePerPersonCents: Number(r.child_allowance_per_person_cents || 0),
        parentAllowancePerPersonCents: Number(r.parent_allowance_per_person_cents || 0),
        taxBrackets: r.tax_brackets || [],
        roundingPolicy: r.rounding_policy,
        legalReference: r.legal_reference,
        legalReviewRequired: r.legal_review_required,
        notes: r.notes,
        createdAtISO: toIso(r.created_at_iso),
      })) : DEFAULT_TAX_POLICIES,
      employeeTaxProfiles: taxProfilesRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        taxIdNumber: r.tax_id_number,
        spouseStatus: r.spouse_status,
        childrenCount: Number(r.children_count || 0),
        parentsCount: Number(r.parents_count || 0),
        lifeInsuranceDeductionCents: Number(r.life_insurance_deduction_cents || 0),
        healthInsuranceDeductionCents: Number(r.health_insurance_deduction_cents || 0),
        providentFundDeductionCents: Number(r.provident_fund_deduction_cents || 0),
        homeLoanInterestDeductionCents: Number(r.home_loan_interest_deduction_cents || 0),
        otherApprovedDeductionCents: Number(r.other_approved_deduction_cents || 0),
        previousEmployerIncomeCents: Number(r.previous_employer_income_cents || 0),
        previousEmployerTaxWithheldCents: Number(r.previous_employer_tax_withheld_cents || 0),
        notes: r.notes,
        createdAtISO: r.created_at_iso,
        updatedAtISO: r.updated_at_iso,
      })),
      payrollRuns: payrollRunsRes.rows.map(r => ({
        id: r.id,
        monthISO: r.month_iso,
        version: r.version,
        status: r.status,
        calculatedAtISO: toIso(r.calculated_at_iso),
        calculatedByUserId: r.calculated_by_user_id,
        lockedAtISO: toIso(r.locked_at_iso),
        lockedByUserId: r.locked_by_user_id,
        lockReason: r.lock_reason,
        totalEmployees: Number(r.total_employees || 0),
        totalGrossCents: Number(r.total_gross_cents || 0),
        totalDeductionsCents: Number(r.total_deductions_cents || 0),
        totalNetPayCents: Number(r.total_net_pay_cents || 0),
        createdAtISO: toIso(r.created_at_iso),
        updatedAtISO: toIso(r.updated_at_iso),
      })),
      payrollItems: payrollItemsRes.rows.map(r => ({
        id: r.id,
        payrollRunId: r.payroll_run_id,
        userId: r.user_id,
        monthISO: r.month_iso,
        status: r.status,
        baseSalaryCents: Number(r.base_salary_cents || 0),
        baseSalarySnapshot: Number(r.base_salary_snapshot || 0),
        salaryPolicyVersion: r.salary_policy_version,
        overtimePayCents: Number(r.overtime_pay_cents || 0),
        approvedOtMinutes: Number(r.approved_ot_minutes || 0),
        allowancesCents: Number(r.allowances_cents || 0),
        grossEarningsCents: Number(r.gross_earnings_cents || 0),
        paidLeaveDays: Number(r.paid_leave_days || 0),
        unpaidLeaveDays: Number(r.unpaid_leave_days || 0),
        unpaidLeaveDeductionCents: Number(r.unpaid_leave_deduction_cents || 0),
        missingDays: Number(r.missing_days || 0),
        missingDeductionCents: Number(r.missing_deduction_cents || 0),
        lateMinutes: Number(r.late_minutes || 0),
        lateDeductionCents: Number(r.late_deduction_cents || 0),
        earlyLeaveMinutes: Number(r.early_leave_minutes || 0),
        earlyLeaveDeductionCents: Number(r.early_leave_deduction_cents || 0),
        tempLeaveUnpaidMinutes: Number(r.temp_leave_unpaid_minutes || 0),
        tempLeaveDeductionCents: Number(r.temp_leave_deduction_cents || 0),
        socialSecurityEmployeeCents: Number(r.social_security_employee_cents || 0),
        socialSecurityEmployerCents: Number(r.social_security_employer_cents || 0),
        socialSecurityWageBaseCents: Number(r.social_security_wage_base_cents || 0),
        socialSecurityEligibleWageCents: Number(r.social_security_eligible_wage_cents || 0),
        socialSecurityPolicyId: r.social_security_policy_id,
        socialSecurityPolicySnapshot: r.social_security_policy_snapshot,
        taxWithholdingCents: Number(r.tax_withholding_cents || 0),
        taxPolicyId: r.tax_policy_id,
        taxPolicySnapshot: r.tax_policy_snapshot,
        taxCalculationSnapshot: r.tax_calculation_snapshot,
        deductionsCents: Number(r.deductions_cents || 0),
        netPayCents: Number(r.net_pay_cents || 0),
        paymentDate: r.payment_date ? (typeof r.payment_date === "string" ? r.payment_date.slice(0, 10) : new Date(r.payment_date).toISOString().slice(0, 10)) : null,
        isLocked: r.is_locked,
        reviewRequired: r.review_required,
        generatedAtISO: toIso(r.generated_at_iso),
      })),
      payrollLineItems: payrollLineItemsRes.rows.map(r => ({
        id: r.id,
        payrollItemId: r.payroll_item_id,
        userId: r.user_id,
        monthISO: r.month_iso,
        type: r.type,
        category: r.category,
        title: r.title,
        description: r.description,
        amountCents: Number(r.amount_cents || 0),
        quantity: Number(r.quantity || 1),
        unit: r.unit,
        rate: r.rate != null ? Number(r.rate) : undefined,
        isAutomatic: r.is_automatic,
        isAutoCalculated: r.is_auto_calculated,
        isManual: r.is_manual,
        policyVersion: r.policy_version,
        sourceType: r.source_type,
        sourceId: r.source_id,
        adjustmentReason: r.adjustment_reason,
        adjustedByUserId: r.adjusted_by_user_id,
        createdAtISO: toIso(r.created_at_iso),
        updatedAtISO: toIso(r.updated_at_iso),
      })),
      payslips: mappedPayslips,
      payslipItems,
      tasks,
      taskAssignees: taskAssigneesRes.rows.map(r => ({
        id: r.id,
        taskId: r.task_id,
        userId: r.user_id,
      })),
      taskReviewLogs: taskReviewLogsRes.rows.map(r => ({
        id: r.id,
        taskId: r.task_id,
        reviewerUserId: r.reviewer_user_id,
        action: r.action,
        comments: r.comments,
        createdAtISO: toIso(r.created_at_iso),
      })),
      performanceSettings: (() => {
        const row = perfSettingsRes.rows[0];
        const defaultKpiRates = [
          { minScore: 95, rate: 1 },
          { minScore: 90, rate: 0.9 },
          { minScore: 80, rate: 0.8 },
          { minScore: 70, rate: 0.6 },
          { minScore: 0, rate: 0.5 },
        ];
        const defaultTaskRules = {
          allCompletedBonus: 2,
          unfinishedTier1Penalty: -1,
          unfinishedTier2Penalty: -3,
          unfinishedTier3Penalty: -5,
          afterClockOutPenalty: -1,
          returnPenalty: -2,
          multiReturnExtraPenalty: -2,
        };
        const defaultAttendanceRules = {
          latePenalty: -2,
          seriousLatePenalty: -4,
          earlyLeavePenalty: -2,
          seriousEarlyLeavePenalty: -4,
          missingPunchPenalty: -3,
        };
        const defaultWarningRules = {
          lateThreshold: 3,
          earlyLeaveThreshold: 3,
          taskUnfinishedThreshold: 3,
          secondWarningPenalty: -5,
          thirdWarningPenalty: -10,
        };
        if (!row) {
          return {
            enabled: true,
            scoreBase: 100,
            kpiBaseDefaultCents: 100000,
            fullAttendanceBonus: 10,
            kpiRateRules: defaultKpiRates,
            taskRules: defaultTaskRules,
            attendanceRules: defaultAttendanceRules,
            warningRules: defaultWarningRules,
            updatedAtISO: new Date().toISOString(),
          };
        }
        const tr = row.task_rules && typeof row.task_rules === "object" && !Array.isArray(row.task_rules) ? row.task_rules : {};
        const ar = row.attendance_rules && typeof row.attendance_rules === "object" && !Array.isArray(row.attendance_rules) ? row.attendance_rules : {};
        const wr = row.warning_rules && typeof row.warning_rules === "object" && !Array.isArray(row.warning_rules) ? row.warning_rules : {};
        return {
          enabled: row.enabled !== false,
          scoreBase: Number(row.score_base ?? 100),
          kpiBaseDefaultCents: Number(row.kpi_base_default_cents ?? 100000),
          fullAttendanceBonus: Number(row.full_attendance_bonus ?? 10),
          kpiRateRules: Array.isArray(row.kpi_rate_rules) && row.kpi_rate_rules.length ? row.kpi_rate_rules : defaultKpiRates,
          taskRules: { ...defaultTaskRules, ...tr },
          attendanceRules: { ...defaultAttendanceRules, ...ar },
          warningRules: { ...defaultWarningRules, ...wr },
          updatedAtISO: toIso(row.updated_at_iso),
        };
      })(),
      performanceEvents: perfEventsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        eventType: r.event_type,
        scoreDelta: Number(r.score_delta || 0),
        reason: r.reason,
        eventTimeISO: toIso(r.event_time_iso),
      })),
      performanceWarnings: perfWarningsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        issuerUserId: r.issuer_user_id,
        title: r.title,
        reason: r.reason,
        penaltyScore: Number(r.penalty_score || 0),
        status: r.status,
        issuedAtISO: toIso(r.issued_at_iso),
      })),
      performanceMonthlySummaries: perfMonthlyRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        month: r.month,
        baseScore: Number(r.base_score || 0),
        taskScore: Number(r.task_score || 0),
        attendanceScore: Number(r.attendance_score || 0),
        rewardScore: Number(r.reward_score || 0),
        warningPenaltyScore: Number(r.warning_penalty_score || 0),
        manualAdjustmentScore: Number(r.manual_adjustment_score || 0),
        finalScore: Number(r.final_score || 0),
        warningCount: Number(r.warning_count || 0),
        kpiBaseCents: Number(r.kpi_base_cents || 0),
        kpiRate: Number(r.kpi_rate || 0),
        kpiPayoutCents: Number(r.kpi_payout_cents || 0),
        status: r.status,
        generatedAtISO: toIso(r.generated_at_iso),
      })),
      payrollAttendancePolicy: moduleDocuments.payrollAttendancePolicy || {},
      handbookVersions: moduleDocuments.handbookVersions || [],
      handbookDraft: moduleDocuments.handbookDraft || null,
      handbookAcknowledgements: moduleDocuments.handbookAcknowledgements || [],
      announcements,
      announcementReads: announcementReadsRes.rows.map(r => ({
        id: r.id,
        announcementId: r.announcement_id,
        userId: r.user_id,
        readAtISO: toIso(r.read_at_iso),
      })),
      notifications: notificationsRes.rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        type: r.type,
        title: r.title,
        content: r.content,
        body: r.content,
        message: r.content,
        isRead: r.is_read,
        createdAtISO: toIso(r.created_at_iso),
      })),
      auditLogs,
      persistenceRevision: Number(metadataRes.rows[0]?.persistence_revision || 0),
    };

    for (const row of stateDocumentsRes.rows) {
      if (LOSSLESS_APP_STATE_KEYS.includes(row.collection_name)) {
        if (row.collection_name === "users") {
          db.users = mergeAuthoritativeUsers(db.users, row.document);
        } else {
          db[row.collection_name] = row.document;
        }
      }
    }

    return { initialized: true, db };
  });
}

export async function savePgDb(db) {
  return await withPgTransaction("savePgDb", async (client) => {
    const nextRevision = await claimPersistenceRevision(client, Number(db.persistenceRevision));
    // Upsert Users
    for (const u of db.users || []) {
      await client.query(`
        INSERT INTO users (
          id, username, password_hash, name, name_th, role, status, employee_no,
          gender, birth_date, nationality, company, department, title, employment_type,
          employment_start_date, probation_end_date, weekly_off_days,
          primary_attendance_location_id, base_salary_cents, overtime_hourly_rate_cents,
          monthly_paid_leave_days, ot_method, payment_method, bank_name,
          bank_account_name, bank_account_number, social_security_enabled, social_security_section,
          emergency_contact_relation, must_change_password_on_first_login,
          salary_effective_date, salary_change_reason, failed_login_count,
          locked_until_iso, created_at_iso
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
          $29, $30, $31, $32, $33, $34, $35, $36
        )
        ON CONFLICT (id) DO UPDATE SET
          username = EXCLUDED.username,
          password_hash = CASE
            WHEN EXCLUDED.password_hash IS NOT NULL AND EXCLUDED.password_hash <> '' AND (users.password_hash NOT LIKE '$argon2%' OR EXCLUDED.password_hash LIKE '$argon2%')
            THEN EXCLUDED.password_hash
            ELSE users.password_hash
          END,
          name = EXCLUDED.name,
          name_th = EXCLUDED.name_th,
          role = EXCLUDED.role,
          status = EXCLUDED.status,
          employee_no = EXCLUDED.employee_no,
          gender = EXCLUDED.gender,
          birth_date = EXCLUDED.birth_date,
          nationality = EXCLUDED.nationality,
          company = EXCLUDED.company,
          department = EXCLUDED.department,
          title = EXCLUDED.title,
          employment_type = EXCLUDED.employment_type,
          employment_start_date = EXCLUDED.employment_start_date,
          probation_end_date = EXCLUDED.probation_end_date,
          weekly_off_days = EXCLUDED.weekly_off_days,
          primary_attendance_location_id = EXCLUDED.primary_attendance_location_id,
          base_salary_cents = EXCLUDED.base_salary_cents,
          overtime_hourly_rate_cents = EXCLUDED.overtime_hourly_rate_cents,
          monthly_paid_leave_days = EXCLUDED.monthly_paid_leave_days,
          ot_method = EXCLUDED.ot_method,
          payment_method = EXCLUDED.payment_method,
          bank_name = EXCLUDED.bank_name,
          bank_account_name = EXCLUDED.bank_account_name,
          bank_account_number = EXCLUDED.bank_account_number,
          social_security_enabled = EXCLUDED.social_security_enabled,
          social_security_section = EXCLUDED.social_security_section,
          emergency_contact_relation = EXCLUDED.emergency_contact_relation,
          must_change_password_on_first_login = EXCLUDED.must_change_password_on_first_login,
          salary_effective_date = EXCLUDED.salary_effective_date,
          salary_change_reason = EXCLUDED.salary_change_reason,
          failed_login_count = EXCLUDED.failed_login_count,
          locked_until_iso = EXCLUDED.locked_until_iso;
      `, [
        u.id, u.username, u.passwordHash, u.name, u.nameTh, u.role, u.status || "active",
        u.employeeNo || null, u.gender || null, u.birthDate || null, u.nationality || null, u.company || null, u.department || null, u.title || null,
        u.employmentType || null, u.employmentStartDate || null, u.probationEndDate || null, Array.isArray(u.weeklyOffDays) ? u.weeklyOffDays : [],
        u.primaryAttendanceLocationId || null, u.baseSalaryCents != null ? u.baseSalaryCents.toString() : "0",
        u.overtimeHourlyRateCents != null ? u.overtimeHourlyRateCents.toString() : "0",
        u.monthlyPaidLeaveDays != null ? u.monthlyPaidLeaveDays : 0,
        u.otMethod || null, u.paymentMethod || null, u.bankName || null, u.bankAccountName || null, u.bankAccountNumber || null,
        Boolean(u.socialSecurityEnabled), u.socialSecuritySection || null,
        u.emergencyContactRelation || null, Boolean(u.mustChangePasswordOnFirstLogin),
        u.salaryEffectiveDate || null, u.salaryChangeReason || null, u.failedLoginCount || 0,
        u.lockedUntilISO || null, u.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Sessions
    for (const s of db.sessions || []) {
      const revokedAtVal = s.revokedAt
        ? (typeof s.revokedAt === "string" ? toIso(s.revokedAt) : (s.revokedAtISO ? toIso(s.revokedAtISO) : new Date().toISOString()))
        : null;

      await client.query(`
        INSERT INTO sessions (id, token_hash, user_id, role, ip, user_agent, created_at_iso, last_seen_at_iso, expires_at_iso, revoked_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO UPDATE SET
          last_seen_at_iso = EXCLUDED.last_seen_at_iso,
          expires_at_iso = EXCLUDED.expires_at_iso,
          revoked_at = EXCLUDED.revoked_at;
      `, [
        s.id, s.tokenHash, s.userId, s.role, s.ip || null, s.userAgent || null,
        toIso(s.createdAtISO) || new Date().toISOString(),
        toIso(s.lastSeenAtISO) || new Date().toISOString(),
        toIso(s.expiresAtISO) || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        revokedAtVal
      ]);
    }

    // Upsert Audit Logs
    const logsToSync = db.auditLogs || [];
    for (const a of logsToSync) {
      await client.query(`
        INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, before, after, reason, ip, user_agent, created_at_iso)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO NOTHING;
      `, [
        a.id, a.actorUserId, a.actorRole, a.action, a.entityType, a.entityId,
        a.before || a.previousState ? JSON.stringify(a.before || a.previousState) : null,
        a.after || a.newState ? JSON.stringify(a.after || a.newState) : null,
        a.reason || (a.details ? JSON.stringify(a.details) : null),
        a.ip, a.userAgent, a.createdAtISO || a.timestampISO || new Date().toISOString()
      ]);
    }

    // Upsert Attendance Locations
    for (const loc of db.attendanceLocations || []) {
      await client.query(`
        INSERT INTO attendance_locations (
          id, name, latitude, longitude, radius_meters, is_active, address, description, created_at_iso
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          latitude = EXCLUDED.latitude,
          longitude = EXCLUDED.longitude,
          radius_meters = EXCLUDED.radius_meters,
          is_active = EXCLUDED.is_active,
          address = EXCLUDED.address,
          description = EXCLUDED.description;
      `, [
        loc.id, loc.name || loc.nameTh || "Location",
        loc.latitude, loc.longitude, loc.radiusMeters || 200,
        loc.status === "active" || loc.isActive !== false,
        loc.address, loc.description,
        loc.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Leave Balances
    for (const lb of db.leaveBalances || []) {
      const lbId = lb.id || `bal_${lb.userId}_${lb.month}`;
      lb.id = lbId;
      await client.query(`
        INSERT INTO leave_balances (id, user_id, month, granted_days, carried_days, used_paid_days, used_unpaid_days, expired_days, closing_balance_days)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          granted_days = EXCLUDED.granted_days,
          carried_days = EXCLUDED.carried_days,
          used_paid_days = EXCLUDED.used_paid_days,
          used_unpaid_days = EXCLUDED.used_unpaid_days,
          expired_days = EXCLUDED.expired_days,
          closing_balance_days = EXCLUDED.closing_balance_days;
      `, [
        lbId, lb.userId, lb.month, Number(lb.grantedDays || 0), Number(lb.carriedDays || 0), Number(lb.usedPaidDays || 0), Number(lb.usedUnpaidDays || 0), Number(lb.expiredDays || 0), Number(lb.closingBalanceDays || 0)
      ]);
    }

    // Upsert Shift Schedules
    for (const sc of db.shiftSchedules || []) {
      await client.query(`
        INSERT INTO shift_schedules (id, user_id, shift_name, start_time_hm, end_time_hm, break_start_hm, break_end_hm, weekly_off_days, effective_from, created_by, created_at_iso)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          shift_name = EXCLUDED.shift_name,
          start_time_hm = EXCLUDED.start_time_hm,
          end_time_hm = EXCLUDED.end_time_hm,
          break_start_hm = EXCLUDED.break_start_hm,
          break_end_hm = EXCLUDED.break_end_hm,
          weekly_off_days = EXCLUDED.weekly_off_days,
          effective_from = EXCLUDED.effective_from;
      `, [
        sc.id, sc.userId, sc.shiftName, sc.startTimeHM, sc.endTimeHM, sc.breakStartHM, sc.breakEndHM,
        Array.isArray(sc.weeklyOffDays) ? sc.weeklyOffDays : [], sc.effectiveFrom, sc.createdBy, sc.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Clock Events
    for (const clk of db.clockEvents || []) {
      await client.query(`
        INSERT INTO clock_events (
          id, user_id, type, time_iso, business_date, attendance_location_id,
          location_name_snapshot, location_latitude_snapshot, location_longitude_snapshot,
          location_radius_meters_snapshot, employee_latitude, employee_longitude,
          distance_meters, gps_accuracy_meters, location_details, server_timestamp
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
        )
        ON CONFLICT (id) DO UPDATE SET
          type = EXCLUDED.type,
          time_iso = EXCLUDED.time_iso,
          business_date = EXCLUDED.business_date,
          attendance_location_id = EXCLUDED.attendance_location_id,
          location_name_snapshot = EXCLUDED.location_name_snapshot,
          location_latitude_snapshot = EXCLUDED.location_latitude_snapshot,
          location_longitude_snapshot = EXCLUDED.location_longitude_snapshot,
          location_radius_meters_snapshot = EXCLUDED.location_radius_meters_snapshot,
          employee_latitude = EXCLUDED.employee_latitude,
          employee_longitude = EXCLUDED.employee_longitude,
          distance_meters = EXCLUDED.distance_meters,
          gps_accuracy_meters = EXCLUDED.gps_accuracy_meters,
          location_details = EXCLUDED.location_details,
          server_timestamp = EXCLUDED.server_timestamp;
      `, [
        clk.id, clk.userId, clk.type, clk.timeISO || clk.time_iso,
        clk.businessDate || (clk.timeISO ? clk.timeISO.slice(0, 10) : null),
        clk.attendanceLocationId, clk.locationNameSnapshot,
        clk.locationLatitudeSnapshot, clk.locationLongitudeSnapshot,
        clk.locationRadiusMetersSnapshot, clk.employeeLatitude, clk.employeeLongitude,
        clk.distanceMeters, clk.gpsAccuracyMeters,
        clk.locationDetails ? JSON.stringify(clk.locationDetails) : (clk.location ? JSON.stringify(clk.location) : null),
        clk.serverTimestamp || clk.timeISO || new Date().toISOString()
      ]);
    }

    // Upsert Attendance Daily
    for (const att of db.attendanceDaily || []) {
      await client.query(`
        INSERT INTO attendance_daily (
          id, user_id, date_iso, scheduled_start_hm, scheduled_end_hm,
          status, abnormal_reason, late_minutes, early_leave_minutes,
          regular_minutes, ot_minutes, clock_in_iso, clock_out_iso,
          ot_start_iso, ot_end_iso, confirmed, correction_reason,
          corrected_by_user_id, created_at_iso, updated_at_iso
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
        )
        ON CONFLICT (user_id, date_iso) DO UPDATE SET
          scheduled_start_hm = EXCLUDED.scheduled_start_hm,
          scheduled_end_hm = EXCLUDED.scheduled_end_hm,
          status = EXCLUDED.status,
          abnormal_reason = EXCLUDED.abnormal_reason,
          late_minutes = EXCLUDED.late_minutes,
          early_leave_minutes = EXCLUDED.early_leave_minutes,
          regular_minutes = EXCLUDED.regular_minutes,
          ot_minutes = EXCLUDED.ot_minutes,
          clock_in_iso = COALESCE(EXCLUDED.clock_in_iso, attendance_daily.clock_in_iso),
          clock_out_iso = COALESCE(EXCLUDED.clock_out_iso, attendance_daily.clock_out_iso),
          ot_start_iso = COALESCE(EXCLUDED.ot_start_iso, attendance_daily.ot_start_iso),
          ot_end_iso = COALESCE(EXCLUDED.ot_end_iso, attendance_daily.ot_end_iso),
          confirmed = EXCLUDED.confirmed,
          correction_reason = EXCLUDED.correction_reason,
          corrected_by_user_id = EXCLUDED.corrected_by_user_id,
          updated_at_iso = EXCLUDED.updated_at_iso;
      `, [
        att.id, att.userId, att.dateISO || att.date_iso,
        att.scheduledStartHM || att.scheduled_start_hm, att.scheduledEndHM || att.scheduled_end_hm,
        att.status, att.abnormalReason || att.abnormal_reason,
        att.lateMinutes != null ? att.lateMinutes : 0,
        att.earlyLeaveMinutes != null ? att.earlyLeaveMinutes : 0,
        att.regularMinutes != null ? att.regularMinutes : 0,
        att.otMinutes != null ? att.otMinutes : 0,
        att.clockInISO || att.clock_in_iso || null,
        att.clockOutISO || att.clock_out_iso || null,
        att.otStartISO || att.ot_start_iso || null,
        att.otEndISO || att.ot_end_iso || null,
        Boolean(att.confirmed), att.correctionReason || att.correction_reason || null,
        att.correctedByUserId || att.corrected_by_user_id || null,
        att.createdAtISO || att.created_at_iso || new Date().toISOString(),
        att.updatedAtISO || att.updated_at_iso || new Date().toISOString()
      ]);
    }

    // Upsert Leave Requests
    for (const lr of db.leaveRequests || []) {
      await client.query(`
        INSERT INTO leave_requests (
          id, user_id, leave_type, start_iso, end_iso, duration_days, duration_minutes,
          duration_mode, reason, status, reviewer_user_id, reviewed_at_iso, review_comment, created_at_iso
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          reviewer_user_id = EXCLUDED.reviewer_user_id,
          reviewed_at_iso = EXCLUDED.reviewed_at_iso,
          review_comment = EXCLUDED.review_comment;
      `, [
        lr.id, lr.userId, lr.leaveType, lr.startISO, lr.endISO, lr.durationDays || 0,
        lr.durationMinutes || 0, lr.durationMode || "days", lr.reason, lr.status,
        lr.reviewerUserId, lr.reviewedAtISO, lr.reviewComment, lr.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Overtime Requests
    for (const ot of db.overtimeRequests || []) {
      await client.query(`
        INSERT INTO overtime_requests (
          id, user_id, start_iso, end_iso, duration_minutes, rate_multiplier,
          reason, status, reviewer_user_id, reviewed_at_iso, review_comment, created_at_iso
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          reviewer_user_id = EXCLUDED.reviewer_user_id,
          reviewed_at_iso = EXCLUDED.reviewed_at_iso,
          review_comment = EXCLUDED.review_comment;
      `, [
        ot.id, ot.userId, ot.startISO, ot.endISO, ot.durationMinutes || 0, ot.rateMultiplier || 1.5,
        ot.reason, ot.status, ot.reviewerUserId, ot.reviewedAtISO, ot.reviewComment, ot.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Leave Transactions
    for (const ltx of db.leaveTransactions || []) {
      await client.query(`
        INSERT INTO leave_transactions (id, user_id, month, type, days, source_request_id, reason, created_at_iso)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING;
      `, [
        ltx.id, ltx.userId, ltx.month || (ltx.createdAtISO ? ltx.createdAtISO.slice(0, 7) : "2026-08"),
        ltx.transactionType || ltx.type || "USAGE", Number(ltx.amountDays || ltx.days || 0),
        ltx.leaveRequestId || ltx.sourceRequestId || null, ltx.reason || ltx.note || null,
        ltx.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Payroll Runs
    for (const pr of db.payrollRuns || []) {
      const prId = pr.id || `pr_${pr.monthISO || pr.month_iso}`;
      pr.id = prId;
      await client.query(`
        INSERT INTO payroll_runs (
          id, month_iso, version, status, calculated_at_iso, calculated_by_user_id,
          locked_at_iso, locked_by_user_id, lock_reason, total_employees, total_gross_cents,
          total_deductions_cents, total_net_pay_cents, created_at_iso, updated_at_iso
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (id) DO UPDATE SET
          version = EXCLUDED.version,
          status = EXCLUDED.status,
          calculated_at_iso = EXCLUDED.calculated_at_iso,
          calculated_by_user_id = EXCLUDED.calculated_by_user_id,
          locked_at_iso = EXCLUDED.locked_at_iso,
          locked_by_user_id = EXCLUDED.locked_by_user_id,
          lock_reason = EXCLUDED.lock_reason,
          total_employees = EXCLUDED.total_employees,
          total_gross_cents = EXCLUDED.total_gross_cents,
          total_deductions_cents = EXCLUDED.total_deductions_cents,
          total_net_pay_cents = EXCLUDED.total_net_pay_cents,
          updated_at_iso = EXCLUDED.updated_at_iso;
      `, [
        prId, pr.monthISO || pr.month_iso, pr.version || 1, pr.status || "CALCULATED",
        pr.calculatedAtISO || pr.calculated_at_iso || new Date().toISOString(),
        pr.calculatedByUserId || pr.calculated_by_user_id || "admin",
        pr.lockedAtISO || pr.locked_at_iso || null,
        pr.lockedByUserId || pr.locked_by_user_id || null,
        pr.lockReason || pr.lock_reason || null,
        Number(pr.totalEmployees || pr.total_employees || 0),
        Number(pr.totalGrossCents || pr.total_gross_cents || 0),
        Number(pr.totalDeductionsCents || pr.total_deductions_cents || 0),
        Number(pr.totalNetPayCents || pr.total_net_pay_cents || 0),
        pr.createdAtISO || pr.created_at_iso || new Date().toISOString(),
        pr.updatedAtISO || pr.updated_at_iso || new Date().toISOString()
      ]);
    }

    // Upsert Payroll Items
    for (const pi of db.payrollItems || []) {
      const piId = pi.id || `pi_${pi.payrollRunId || pi.payroll_run_id || "run"}_${pi.userId || pi.user_id}`;
      pi.id = piId;
      await client.query(`
        INSERT INTO payroll_items (
          id, payroll_run_id, user_id, month_iso, status, base_salary_cents, base_salary_snapshot,
          salary_policy_version, overtime_pay_cents, approved_ot_minutes, allowances_cents,
          gross_earnings_cents, paid_leave_days, unpaid_leave_days, unpaid_leave_deduction_cents,
          missing_days, missing_deduction_cents, late_minutes, late_deduction_cents,
          early_leave_minutes, early_leave_deduction_cents, temp_leave_unpaid_minutes,
          temp_leave_deduction_cents, social_security_employee_cents, social_security_employer_cents,
          social_security_wage_base_cents, social_security_eligible_wage_cents, social_security_policy_id,
          social_security_policy_snapshot, tax_withholding_cents, tax_policy_id, tax_policy_snapshot,
          tax_calculation_snapshot, deductions_cents, net_pay_cents, payment_date, is_locked, review_required, generated_at_iso
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19,
          $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39
        )
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          base_salary_cents = EXCLUDED.base_salary_cents,
          base_salary_snapshot = EXCLUDED.base_salary_snapshot,
          overtime_pay_cents = EXCLUDED.overtime_pay_cents,
          approved_ot_minutes = EXCLUDED.approved_ot_minutes,
          allowances_cents = EXCLUDED.allowances_cents,
          gross_earnings_cents = EXCLUDED.gross_earnings_cents,
          paid_leave_days = EXCLUDED.paid_leave_days,
          unpaid_leave_days = EXCLUDED.unpaid_leave_days,
          unpaid_leave_deduction_cents = EXCLUDED.unpaid_leave_deduction_cents,
          missing_days = EXCLUDED.missing_days,
          missing_deduction_cents = EXCLUDED.missing_deduction_cents,
          late_minutes = EXCLUDED.late_minutes,
          late_deduction_cents = EXCLUDED.late_deduction_cents,
          early_leave_minutes = EXCLUDED.early_leave_minutes,
          early_leave_deduction_cents = EXCLUDED.early_leave_deduction_cents,
          temp_leave_unpaid_minutes = EXCLUDED.temp_leave_unpaid_minutes,
          temp_leave_deduction_cents = EXCLUDED.temp_leave_deduction_cents,
          social_security_employee_cents = EXCLUDED.social_security_employee_cents,
          social_security_employer_cents = EXCLUDED.social_security_employer_cents,
          social_security_wage_base_cents = EXCLUDED.social_security_wage_base_cents,
          social_security_eligible_wage_cents = EXCLUDED.social_security_eligible_wage_cents,
          tax_withholding_cents = EXCLUDED.tax_withholding_cents,
          deductions_cents = EXCLUDED.deductions_cents,
          net_pay_cents = EXCLUDED.net_pay_cents,
          payment_date = EXCLUDED.payment_date,
          is_locked = EXCLUDED.is_locked,
          review_required = EXCLUDED.review_required,
          generated_at_iso = EXCLUDED.generated_at_iso;
      `, [
        piId, pi.payrollRunId || pi.payroll_run_id || `run_${pi.monthISO}`, pi.userId || pi.user_id,
        pi.monthISO || pi.month_iso, pi.status || "CALCULATED",
        Number(pi.baseSalaryCents || pi.base_salary_cents || 0),
        Number(pi.baseSalarySnapshot || pi.base_salary_snapshot || pi.baseSalaryCents || 0),
        pi.salaryPolicyVersion || "V2-2026",
        Number(pi.overtimePayCents || pi.overtime_pay_cents || 0),
        Number(pi.approvedOtMinutes || pi.approved_ot_minutes || 0),
        Number(pi.allowancesCents || pi.allowances_cents || 0),
        Number(pi.grossEarningsCents || pi.gross_earnings_cents || 0),
        Number(pi.paidLeaveDays || pi.paid_leave_days || 0),
        Number(pi.unpaidLeaveDays || pi.unpaid_leave_days || 0),
        Number(pi.unpaidLeaveDeductionCents || pi.unpaid_leave_deduction_cents || 0),
        Number(pi.missingDays || pi.missing_days || 0),
        Number(pi.missingDeductionCents || pi.missing_deduction_cents || 0),
        Number(pi.lateMinutes || pi.late_minutes || 0),
        Number(pi.lateDedutionCents || pi.late_deduction_cents || 0),
        Number(pi.earlyLeaveMinutes || pi.early_leave_minutes || 0),
        Number(pi.earlyLeaveDeductionCents || pi.early_leave_deduction_cents || 0),
        Number(pi.tempLeaveUnpaidMinutes || pi.temp_leave_unpaid_minutes || 0),
        Number(pi.tempLeaveDeductionCents || pi.temp_leave_deduction_cents || 0),
        Number(pi.socialSecurityEmployeeCents || pi.social_security_employee_cents || 0),
        Number(pi.socialSecurityEmployerCents || pi.social_security_employer_cents || 0),
        Number(pi.socialSecurityWageBaseCents || pi.social_security_wage_base_cents || 0),
        Number(pi.socialSecurityEligibleWageCents || pi.social_security_eligible_wage_cents || 0),
        pi.socialSecurityPolicyId || null,
        pi.socialSecurityPolicySnapshot ? JSON.stringify(pi.socialSecurityPolicySnapshot) : null,
        Number(pi.taxWithholdingCents || pi.tax_withholding_cents || 0),
        pi.taxPolicyId || null,
        pi.taxPolicySnapshot ? JSON.stringify(pi.taxPolicySnapshot) : null,
        pi.taxCalculationSnapshot ? JSON.stringify(pi.taxCalculationSnapshot) : null,
        Number(pi.deductionsCents || pi.deductions_cents || 0),
        Number(pi.netPayCents || pi.net_pay_cents || 0),
        pi.paymentDate || pi.payment_date || null,
        Boolean(pi.isLocked || pi.is_locked),
        Boolean(pi.reviewRequired || pi.review_required),
        pi.generatedAtISO || pi.generated_at_iso || new Date().toISOString()
      ]);
    }

    // Upsert Payroll Line Items
    for (const pli of db.payrollLineItems || []) {
      const pliId = pli.id || `pli_${pli.payrollItemId || pli.payroll_item_id || "item"}_${crypto.randomUUID()}`;
      pli.id = pliId;
      await client.query(`
        INSERT INTO payroll_line_items (
          id, payroll_item_id, user_id, month_iso, type, category, title, description,
          amount_cents, quantity, unit, rate, is_automatic, is_auto_calculated, is_manual,
          policy_version, source_type, source_id, adjustment_reason, adjusted_by_user_id,
          created_at_iso, updated_at_iso
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22
        )
        ON CONFLICT (id) DO UPDATE SET
          amount_cents = EXCLUDED.amount_cents,
          quantity = EXCLUDED.quantity,
          rate = EXCLUDED.rate,
          updated_at_iso = EXCLUDED.updated_at_iso;
      `, [
        pliId, pli.payrollItemId || pli.payroll_item_id, pli.userId || pli.user_id,
        pli.monthISO || pli.month_iso, pli.type, pli.category, pli.title, pli.description || null,
        Number(pli.amountCents || pli.amount_cents || 0), Number(pli.quantity || 1), pli.unit || null,
        pli.rate != null ? Number(pli.rate) : null, Boolean(pli.isAutomatic || pli.is_automatic),
        Boolean(pli.isAutoCalculated != null ? pli.isAutoCalculated : pli.is_auto_calculated),
        Boolean(pli.isManual || pli.is_manual), pli.policyVersion || null,
        pli.sourceType || pli.source_type || null, pli.sourceId || pli.source_id || null,
        pli.adjustmentReason || pli.adjustment_reason || null,
        pli.adjustedByUserId || pli.adjusted_by_user_id || null,
        pli.createdAtISO || pli.created_at_iso || new Date().toISOString(),
        pli.updatedAtISO || pli.updated_at_iso || new Date().toISOString()
      ]);
    }

    // Upsert Payslips
    const allPayslips = [...(db.payslips || []), ...(db.payslipItems || [])];
    const seenPayslipIds = new Set();
    for (const ps of allPayslips) {
      if (!ps || (!ps.id && !ps.userId)) continue;
      const psId = ps.id || `ps_${ps.userId || ps.user_id}_${ps.monthISO || ps.month_iso}`;
      if (seenPayslipIds.has(psId)) continue;
      seenPayslipIds.add(psId);
      ps.id = psId;
      await client.query(`
        INSERT INTO payslips (
          id, payroll_item_id, user_id, month_iso, status, gross_earnings_cents,
          total_deductions_cents, net_pay_cents, sso_employee_cents, sso_employer_cents,
          tax_withheld_cents, snapshot_json, payment_date, issued_at_iso, issued_by_user_id, acknowledged_at_iso
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          gross_earnings_cents = EXCLUDED.gross_earnings_cents,
          total_deductions_cents = EXCLUDED.total_deductions_cents,
          net_pay_cents = EXCLUDED.net_pay_cents,
          snapshot_json = EXCLUDED.snapshot_json,
          payment_date = EXCLUDED.payment_date,
          issued_at_iso = EXCLUDED.issued_at_iso,
          acknowledged_at_iso = EXCLUDED.acknowledged_at_iso;
      `, [
        psId, ps.payrollItemId || ps.payroll_item_id || `pay_${ps.userId}_${ps.monthISO}`,
        ps.userId || ps.user_id, ps.monthISO || ps.month_iso, ps.status || "ISSUED",
        Number(ps.grossEarningsCents || ps.gross_earnings_cents || 0),
        Number(ps.totalDeductionsCents || ps.total_deductions_cents || 0),
        Number(ps.netPayCents || ps.net_pay_cents || 0),
        Number(ps.ssoEmployeeCents || ps.sso_employee_cents || 0),
        Number(ps.ssoEmployerCents || ps.sso_employer_cents || 0),
        Number(ps.taxWithheldCents || ps.tax_withheld_cents || 0),
        ps.snapshotJson || ps.snapshot_json ? (typeof (ps.snapshotJson || ps.snapshot_json) === "string" ? (ps.snapshotJson || ps.snapshot_json) : JSON.stringify(ps.snapshotJson || ps.snapshot_json)) : JSON.stringify(ps),
        ps.paymentDate || ps.payment_date || null,
        toIso(ps.issuedAtISO || ps.issued_at_iso || new Date().toISOString()),
        ps.issuedByUserId || ps.issued_by_user_id || "admin",
        toIso(ps.acknowledgedAtISO || ps.acknowledged_at_iso || null)
      ]);
    }

    // Upsert Announcements
    for (const ann of db.announcements || []) {
      await client.query(`
        INSERT INTO announcements (id, title, content, pinned, created_at_iso)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          content = EXCLUDED.content,
          pinned = EXCLUDED.pinned;
      `, [
        ann.id, ann.title, ann.content, Boolean(ann.pinned),
        ann.createdAtISO || ann.created_at_iso || new Date().toISOString()
      ]);
    }

    // Upsert Announcement Reads
    for (const ar of db.announcementReads || []) {
      await client.query(`
        INSERT INTO announcement_reads (id, announcement_id, user_id, read_at_iso)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO NOTHING;
      `, [
        ar.id, ar.announcementId || ar.announcement_id, ar.userId || ar.user_id,
        ar.readAtISO || ar.read_at_iso || new Date().toISOString()
      ]);
    }

    // Upsert Approval Logs
    for (const al of db.approvalLogs || []) {
      await client.query(`
        INSERT INTO approval_logs (id, actor_user_id, target_entity_type, target_entity_id, action, comment, created_at_iso)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO NOTHING;
      `, [
        al.id, al.actorUserId || al.reviewerUserId || "admin",
        al.targetEntityType || al.workflowType || al.requestType || "leave",
        al.targetEntityId || al.referenceId || al.requestId || "",
        al.action || al.decision || "approved", al.comment || al.note || null,
        al.createdAtISO || new Date().toISOString()
      ]);
    }

    // Upsert Notifications
    for (const notif of db.notifications || []) {
      const contentText = notif.content || notif.body || notif.message || notif.title || "";
      await client.query(`
        INSERT INTO notifications (id, user_id, type, title, content, is_read, created_at_iso)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO UPDATE SET
          is_read = EXCLUDED.is_read;
      `, [
        notif.id, notif.userId || notif.user_id, notif.type || "system",
        notif.title || "", contentText,
        Boolean(notif.isRead || notif.read), notif.createdAtISO || new Date().toISOString()
      ]);
    }

    for (const collectionName of LOSSLESS_APP_STATE_KEYS) {
      if (db[collectionName] === undefined) continue;
      await client.query(`
        INSERT INTO app_state_documents (collection_name, document, updated_at_iso)
        VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
        ON CONFLICT (collection_name) DO UPDATE SET
          document = EXCLUDED.document,
          updated_at_iso = EXCLUDED.updated_at_iso;
      `, [collectionName, JSON.stringify(db[collectionName])]);
    }

    db.persistenceRevision = nextRevision;

    return { ok: true, persistenceRevision: nextRevision };
  });
}
