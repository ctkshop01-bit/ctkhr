import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { loadPgAuditLogPage, loadPgDb, savePgDb } from "./pg-store.mjs";
import { hashPasswordArgon2 } from "./security.mjs";

export const DEFAULT_SSO_POLICIES = [
  {
    id: "sso_th_sec33_2026",
    name: "Thailand Social Security Section 33 (2026 Standard: 17,500 ฿ Ceiling / 5%)",
    country: "TH",
    scheme: "SSO",
    section: "SECTION_33",
    employeeRate: 0.05,
    employerRate: 0.05,
    minimumWageBaseCents: 165000,
    maximumWageBaseCents: 1750000,
    effectiveFrom: "2026-01-01",
    isTemporaryReduction: false,
    legalReviewRequired: true,
    legalReviewNote: "1,650 THB statutory minimum base configured (Subject to official legal review / verification)",
    description: "2026年度泰国企业在职雇员法定社保标准（第33条）：计费基数上限 17,500 THB，员工个人代扣 5%（最高 875 THB），雇主法定统筹缴存 5%（最高 875 THB，不计入员工个人扣款）",
    createdAtISO: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "sso_th_sec33_legacy",
    name: "Thailand Social Security Section 33 (Legacy 15,000 ฿ Ceiling / 5%)",
    country: "TH",
    scheme: "SSO",
    section: "SECTION_33",
    employeeRate: 0.05,
    employerRate: 0.05,
    minimumWageBaseCents: 165000,
    maximumWageBaseCents: 1500000,
    effectiveFrom: "2000-01-01",
    effectiveTo: "2025-12-31",
    isTemporaryReduction: false,
    legalReviewRequired: true,
    legalReviewNote: "历史遗留标准（2026年前）基数上限 15,000 THB",
    description: "2026年以前历史执行标准：基数上限 15,000 THB，员工最高扣除 750 THB，雇主法定统筹 750 THB",
    createdAtISO: "2020-01-01T00:00:00.000Z",
  },
];

export const DEFAULT_TAX_BRACKETS = [
  { minNetIncomeCents: 0, maxNetIncomeCents: 15000000, rate: 0.0, label: "0 – 150,000 THB (免税 / Exempt)" },
  { minNetIncomeCents: 15000000, maxNetIncomeCents: 30000000, rate: 0.05, label: "150,001 – 300,000 THB (5%)" },
  { minNetIncomeCents: 30000000, maxNetIncomeCents: 50000000, rate: 0.10, label: "300,001 – 500,000 THB (10%)" },
  { minNetIncomeCents: 50000000, maxNetIncomeCents: 75000000, rate: 0.15, label: "500,001 – 750,000 THB (15%)" },
  { minNetIncomeCents: 75000000, maxNetIncomeCents: 100000000, rate: 0.20, label: "750,001 – 1,000,000 THB (20%)" },
  { minNetIncomeCents: 100000000, maxNetIncomeCents: 200000000, rate: 0.25, label: "1,000,001 – 2,000,000 THB (25%)" },
  { minNetIncomeCents: 200000000, maxNetIncomeCents: 500000000, rate: 0.30, label: "2,000,001 – 5,000,000 THB (30%)" },
  { minNetIncomeCents: 500000000, maxNetIncomeCents: null, rate: 0.35, label: "> 5,000,000 THB (35%)" },
];

export const DEFAULT_TAX_POLICIES = [
  {
    id: "th_pit_2026_v1",
    taxYear: 2026,
    version: 1,
    name: "Thailand Personal Income Tax Standard Policy (2026)",
    effectiveFrom: "2026-01-01",
    status: "ACTIVE",
    expenseDeductionRate: 0.50,
    expenseDeductionMaximumCents: 10000000,
    personalAllowanceCents: 6000000,
    spouseAllowanceCents: 6000000,
    childAllowancePerPersonCents: 3000000,
    parentAllowancePerPersonCents: 3000000,
    taxBrackets: DEFAULT_TAX_BRACKETS,
    roundingPolicy: "ROUND_HALF_UP",
    legalReference: "Revenue Code Sections 40(1), 40(2), 42 ter, 47 and 48",
    legalReviewRequired: false,
    notes: "2026年度泰国法定个人所得税代扣代缴标准政策：50%费用扣除（最高10万泰铢），个人免税额6万泰铢，累进税率表0%~35%",
    createdAtISO: "2026-01-01T00:00:00.000Z",
  },
];

let runtimeWriteFreeze = false;

export function setWriteFreeze(enabled) {
  runtimeWriteFreeze = Boolean(enabled);
}

export function isWriteFreezeActive() {
  return runtimeWriteFreeze || process.env.WRITE_FREEZE === "true" || process.env.WRITE_FREEZE === "1";
}

export function getEffectiveDbProvider() {
  return process.env.DB_PROVIDER === "postgres" ? "postgres" : "json";
}

export function withSharedDbDefaults(db) {
  if (!db) return db;
  return {
    ...db,
    notifications: db.notifications ?? [],
    leaveBalances: db.leaveBalances ?? [],
    leavePolicySettings: db.leavePolicySettings ?? {
      carryoverMode: "none",
      carryoverCapDays: 0,
      monthlyGrantMode: "employee_field",
    },
    approvalSettings: db.approvalSettings ?? {
      leaveReviewerUserId: null,
      overtimeReviewerUserId: null,
      attendanceReviewerUserId: null,
    },
    approvalLogs: db.approvalLogs ?? [],
    socialSecurityPolicies: db.socialSecurityPolicies ?? DEFAULT_SSO_POLICIES,
    thailandTaxPolicies: db.thailandTaxPolicies ?? DEFAULT_TAX_POLICIES,
    employeeTaxProfiles: db.employeeTaxProfiles ?? [],
    payslips: db.payslips ?? [],
  };
}

async function ensureParentDir(filePath) {
  await mkdir(dirname(filePath), { recursive: true });
}

export async function ensureSharedDbFile(filePath) {
  const provider = getEffectiveDbProvider();
  if (provider === "postgres") {
    try {
      const res = await loadPgDb();
      return { initialized: res.initialized, db: withSharedDbDefaults(res.db) };
    } catch (err) {
      console.error("[PostgreSQL Persistence Error]: Failed to load database from Cloud SQL:", err);
      throw new Error(`Cloud SQL PostgreSQL connection failed: ${err.message}`);
    }
  }

  try {
    return await loadSharedDb(filePath);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      await ensureParentDir(filePath);
      return { initialized: false, db: null };
    }
    throw error;
  }
}

export async function loadSharedDb(filePath) {
  const provider = getEffectiveDbProvider();
  if (provider === "postgres") {
    const res = await loadPgDb();
    return { initialized: res.initialized, db: withSharedDbDefaults(res.db) };
  }

  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw);
  if (parsed === null) {
    return { initialized: false, db: null };
  }
  return { initialized: true, db: withSharedDbDefaults(parsed) };
}

export async function loadAuditLogPage(filePath, { page = 1, pageSize = 50 } = {}) {
  const safePage = Math.max(1, Number.isInteger(page) ? page : 1);
  const safePageSize = Math.min(100, Math.max(1, Number.isInteger(pageSize) ? pageSize : 50));
  if (getEffectiveDbProvider() === "postgres") {
    return await loadPgAuditLogPage({ page: safePage, pageSize: safePageSize });
  }
  const state = await loadSharedDb(filePath);
  const logs = [...(state.db?.auditLogs || [])].sort((a, b) => {
    const byTime = String(b.createdAtISO || b.timestampISO || "").localeCompare(String(a.createdAtISO || a.timestampISO || ""));
    return byTime || String(b.id).localeCompare(String(a.id));
  });
  const offset = (safePage - 1) * safePageSize;
  return { items: logs.slice(offset, offset + safePageSize), page: safePage, pageSize: safePageSize, total: logs.length, hasMore: offset + safePageSize < logs.length };
}

export function isAutoSeedAllowed() {
  const isProduction = process.env.NODE_ENV === "production";
  const isPostgres = getEffectiveDbProvider() === "postgres";
  const allowDevSeed = process.env.ALLOW_DEV_SEED === "true";

  if (isProduction || isPostgres || !allowDevSeed) {
    return false;
  }
  return true;
}

export async function saveSharedDb(filePath, db, options = {}) {
  const provider = getEffectiveDbProvider();

  if (options.isSeed) {
    if (!isAutoSeedAllowed()) {
      console.warn(`[SECURITY_BLOCK] Auto-seed is disabled for provider=${provider}, NODE_ENV=${process.env.NODE_ENV}. Operation rejected.`);
      return { ok: false, blocked: true, reason: "SECURITY_BLOCK" };
    }
  }

  if (provider === "postgres") {
    if (process.env.NODE_ENV === "production" || process.env.POSTGRES_V2 === "true") {
      throw Object.assign(new Error("Whole-database snapshot persistence is disabled for PostgreSQL V2"), {
        code: "WHOLE_DATABASE_SAVE_DISABLED",
      });
    }
    // Legacy non-production compatibility only. Production mutations use
    // repository/service transactions via executePostgresCommandV2.
    return await savePgDb(db);
  }

  // Fallback: file persistence in JSON mode
  await ensureParentDir(filePath);
  await writeFile(filePath, JSON.stringify(db, null, 2), "utf8");
}

export async function resetPasswordSharedDb(db, username, newPassword, actorUser) {
  const normalized = String(username || "").trim().toLowerCase();
  const user = (db.users || []).find(u => u.id === username || (u.username && u.username.toLowerCase() === normalized));
  if (!user) return { ok: false, code: "USER_NOT_FOUND", message: "User not found" };

  const actorRole = actorUser?.role || "system";
  const actorId = actorUser?.id || "system_recovery";
  const isQuickAdmin = actorId === "usr_local_quick_admin" || actorUser?.username === "preview-quick-admin" || actorUser?.username === "local-quick-admin";

  if (user.role === "owner") {
    if (isQuickAdmin) {
      return { ok: false, code: "QUICK_ADMIN_OWNER_RESET_BLOCKED", message: "Quick Admin cannot modify OWNER password" };
    }
    if (actorRole !== "owner" && actorRole !== "system" && actorId !== "system_recovery") {
      return { ok: false, code: "FORBIDDEN", message: "Only OWNER or authorized system recovery can reset OWNER password" };
    }
  }

  const passwordHash = await hashPasswordArgon2(newPassword);
  user.passwordHash = passwordHash;
  user.failedLoginCount = 0;
  user.lockedUntilISO = null;

  if (Array.isArray(db.sessions)) {
    for (const sess of db.sessions) {
      if (sess.userId === user.id && !sess.revokedAt) {
        sess.revokedAt = new Date().toISOString();
      }
    }
  }

  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    actorUserId: actorId,
    actorRole: actorRole,
    action: "password_reset",
    entityId: user.id,
    reason: `Controlled password reset for user ${user.username} (${user.role})`,
    timestampISO: new Date().toISOString(),
  });

  return { ok: true, userId: user.id, username: user.username };
}

