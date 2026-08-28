import argon2 from "argon2";
import { createHash, randomUUID, randomBytes } from "node:crypto";

export function sha256Hex(input) {
  return createHash("sha256").update(input).digest("hex");
}

export async function hashPasswordArgon2(password) {
  return await argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPasswordAndMigrate(storedHash, inputPassword) {
  if (!storedHash) return { valid: false };

  // Argon2id hash check
  if (storedHash.startsWith("$argon2")) {
    try {
      const valid = await argon2.verify(storedHash, inputPassword);
      return { valid };
    } catch {
      return { valid: false };
    }
  }

  // Legacy SHA-256 (64 hex characters)
  if (storedHash.length === 64 && /^[a-f0-9]+$/i.test(storedHash)) {
    const valid = sha256Hex(inputPassword) === storedHash.toLowerCase();
    if (valid) {
      const updatedHash = await hashPasswordArgon2(inputPassword);
      return { valid: true, updatedHash };
    }
    return { valid: false };
  }

  // Legacy Plaintext fallback
  const valid = storedHash === inputPassword;
  if (valid) {
    const updatedHash = await hashPasswordArgon2(inputPassword);
    return { valid: true, updatedHash };
  }

  return { valid: false };
}

export function sanitizeUser(user) {
  if (!user) return null;
  const {
    passwordHash,
    password,
    refreshToken,
    sessionSecret,
    privateKey,
    ...safeUser
  } = user;
  return safeUser;
}

function sanitizeDirectoryUser(user) {
  if (!user) return null;
  const {
    id,
    employeeNo,
    name,
    nameTh,
    nameZh,
    nameEn,
    role,
    department,
    title,
    status,
    photoUrl,
  } = user;
  return { id, employeeNo, name, nameTh, nameZh, nameEn, role, department, title, status, photoUrl };
}

export function synthesizeLineItemsForPayrollItem(item, existingLineItems = []) {
  const itemLineItems = (existingLineItems || []).filter(li => li.payrollItemId === item.id);
  if (itemLineItems.length > 0) {
    return itemLineItems;
  }
  if (Array.isArray(item.lineItems) && item.lineItems.length > 0) {
    return item.lineItems;
  }

  const generated = [
    {
      id: `li_${item.id}_base`,
      payrollItemId: item.id,
      userId: item.userId,
      monthISO: item.monthISO,
      type: "BASE_SALARY",
      category: "earnings",
      title: "基本工资",
      amountCents: item.baseSalaryCents || 0,
      isAutoCalculated: true,
      createdAtISO: item.generatedAtISO || new Date().toISOString(),
    },
  ];

  if ((item.overtimePayCents || 0) > 0) {
    generated.push({
      id: `li_${item.id}_ot`,
      payrollItemId: item.id,
      userId: item.userId,
      monthISO: item.monthISO,
      type: "OVERTIME_PAY",
      category: "earnings",
      title: "加班费",
      amountCents: item.overtimePayCents,
      isAutoCalculated: true,
      createdAtISO: item.generatedAtISO || new Date().toISOString(),
    });
  }

  if ((item.unpaidLeaveDeductionCents || 0) > 0) {
    generated.push({
      id: `li_${item.id}_unpaid`,
      payrollItemId: item.id,
      userId: item.userId,
      monthISO: item.monthISO,
      type: "UNPAID_LEAVE_DEDUCTION",
      category: "deductions",
      title: "无薪假扣款",
      amountCents: item.unpaidLeaveDeductionCents,
      isAutoCalculated: true,
      createdAtISO: item.generatedAtISO || new Date().toISOString(),
    });
  }

  if ((item.missingDeductionCents || 0) > 0) {
    generated.push({
      id: `li_${item.id}_missing`,
      payrollItemId: item.id,
      userId: item.userId,
      monthISO: item.monthISO,
      type: "TEMPORARY_LEAVE_DEDUCTION",
      category: "deductions",
      title: "缺勤扣款",
      amountCents: item.missingDeductionCents,
      isAutoCalculated: true,
      createdAtISO: item.generatedAtISO || new Date().toISOString(),
    });
  }

  const accountedDeductions = (item.unpaidLeaveDeductionCents || 0) + (item.missingDeductionCents || 0);
  const otherDeductionCents = Math.max(0, (item.deductionsCents || 0) - accountedDeductions);
  if (otherDeductionCents > 0) {
    generated.push({
      id: `li_${item.id}_other_ded`,
      payrollItemId: item.id,
      userId: item.userId,
      monthISO: item.monthISO,
      type: "LATE_DEDUCTION",
      category: "deductions",
      title: "迟到/规则扣款",
      amountCents: otherDeductionCents,
      isAutoCalculated: true,
      createdAtISO: item.generatedAtISO || new Date().toISOString(),
    });
  }

  return generated;
}

export function sanitizeDb(db, sessionContext = null) {
  if (!db) return db;

  // Never expose raw sessions to client
  const { sessions, ...dbWithoutSessions } = db;
  const sanitizedUsers = (dbWithoutSessions.users || []).map(u => sanitizeUser(u));
  const rawLineItems = dbWithoutSessions.payrollLineItems || [];

  const attachLineItems = items =>
    (items || []).map(item => ({
      ...item,
      lineItems: synthesizeLineItemsForPayrollItem(item, rawLineItems),
    }));

  if (sessionContext?.role === "owner") {
    return {
      ...dbWithoutSessions,
      users: sanitizedUsers,
      payrollItems: attachLineItems(dbWithoutSessions.payrollItems),
      payrollLineItems: rawLineItems,
      handbookVersions: dbWithoutSessions.handbookVersions || [],
      handbookDraft: dbWithoutSessions.handbookDraft || null,
      handbookAcknowledgements: dbWithoutSessions.handbookAcknowledgements || [],
    };
  }

  if (sessionContext?.role === "admin" || sessionContext?.role === "accountant") {
    return {
      ...dbWithoutSessions,
      users: sanitizedUsers,
      auditLogs: [],
      payrollItems: attachLineItems(dbWithoutSessions.payrollItems),
      payrollLineItems: rawLineItems,
      handbookVersions: dbWithoutSessions.handbookVersions || [],
      handbookDraft: dbWithoutSessions.handbookDraft || null,
      handbookAcknowledgements: dbWithoutSessions.handbookAcknowledgements || [],
    };
  }

  if (!sessionContext || !["employee", "manager"].includes(sessionContext.role)) {
    return {};
  }

  // Employee and manager use the same minimum self-service projection until a
  // formal manager permission model is approved.
  const userId = sessionContext.userId;
  const filteredPayrollItems = attachLineItems(
    (dbWithoutSessions.payrollItems || []).filter(p => p.userId === userId),
  );
  const validPayrollIds = new Set(filteredPayrollItems.map(p => p.id));
  const ownTaskAssignees = (dbWithoutSessions.taskAssignees || []).filter(a => a.userId === userId);
  const ownTaskIds = new Set(ownTaskAssignees.map(a => a.taskId));
  return {
    users: (dbWithoutSessions.users || []).map(user =>
      user.id === userId ? sanitizeUser(user) : sanitizeDirectoryUser(user)
    ).filter(Boolean),
    companyProfile: dbWithoutSessions.companyProfile || null,
    attendanceLocations: dbWithoutSessions.attendanceLocations || [],
    companyShiftConfig: dbWithoutSessions.companyShiftConfig || null,
    shiftSchedules: (dbWithoutSessions.shiftSchedules || []).filter(s => s.userId === userId),
    clockEvents: (dbWithoutSessions.clockEvents || []).filter(e => e.userId === userId),
    attendanceDaily: (dbWithoutSessions.attendanceDaily || []).filter(a => a.userId === userId),
    leaveRequests: (dbWithoutSessions.leaveRequests || []).filter(l => l.userId === userId),
    overtimeRequests: (dbWithoutSessions.overtimeRequests || []).filter(o => o.userId === userId),
    payrollItems: filteredPayrollItems,
    payrollLineItems: rawLineItems.filter(li => validPayrollIds.has(li.payrollItemId) || li.userId === userId),
    notifications: (dbWithoutSessions.notifications || []).filter(n => n.userId === userId),
    leaveBalances: (dbWithoutSessions.leaveBalances || []).filter(b => b.userId === userId),
    performanceEvents: (dbWithoutSessions.performanceEvents || []).filter(p => p.userId === userId),
    performanceWarnings: (dbWithoutSessions.performanceWarnings || []).filter(w => w.userId === userId),
    performanceMonthlySummaries: (dbWithoutSessions.performanceMonthlySummaries || []).filter(p => p.userId === userId),
    performanceSettings: dbWithoutSessions.performanceSettings || null,
    announcements: (dbWithoutSessions.announcements || []).filter(a => a.status !== "draft"),
    announcementReads: (dbWithoutSessions.announcementReads || []).filter(a => a.userId === userId),
    tasks: (dbWithoutSessions.tasks || []).filter(t => ownTaskIds.has(t.id)),
    taskAssignees: ownTaskAssignees,
    taskReviewLogs: (dbWithoutSessions.taskReviewLogs || []).filter(r => ownTaskIds.has(r.taskId) && (!r.userId || r.userId === userId)),
    payslips: (dbWithoutSessions.payslips || []).filter(p => p.userId === userId),
    payslipItems: (dbWithoutSessions.payslipItems || []).filter(p => p.userId === userId),
    handbookVersions: dbWithoutSessions.handbookVersions || [],
    handbookDraft: null,
    handbookAcknowledgements: (dbWithoutSessions.handbookAcknowledgements || []).filter(a => a.userId === userId || a.employeeId === userId),
  };
}

const loginAttempts = new Map();

export function checkLoginRateLimit(ip, username) {
  const key = `${ip || "unknown"}:${(username || "").toLowerCase().trim()}`;
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 10;

  const record = loginAttempts.get(key) || { count: 0, resetAt: now + windowMs };

  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + windowMs;
  }

  if (record.count >= maxAttempts) {
    return { allowed: false, retryAfterSeconds: Math.ceil((record.resetAt - now) / 1000) };
  }

  return { allowed: true };
}

export function recordLoginAttempt(ip, username, success) {
  const key = `${ip || "unknown"}:${(username || "").toLowerCase().trim()}`;
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;

  const record = loginAttempts.get(key) || { count: 0, resetAt: now + windowMs };
  if (success) {
    loginAttempts.delete(key);
  } else {
    record.count += 1;
    loginAttempts.set(key, record);
  }
}

export function createSessionToken() {
  return randomBytes(32).toString("hex");
}

export function hashSessionToken(token) {
  return sha256Hex(token);
}

export function createSession(db, user, ip = "", userAgent = "") {
  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const session = {
    id: `sess_${randomUUID()}`,
    tokenHash,
    userId: user.id,
    role: user.role,
    createdAtISO: now.toISOString(),
    lastSeenAtISO: now.toISOString(),
    expiresAtISO: expiresAt.toISOString(),
    revokedAt: null,
    ip,
    userAgent,
  };

  db.sessions = db.sessions || [];
  db.sessions.push(session);

  return { token, session };
}

export function validateSession(db, token) {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const session = (db.sessions || []).find(s => s.tokenHash === tokenHash && !s.revokedAt);
  if (!session) return null;

  const now = new Date();
  if (new Date(session.expiresAtISO) < now) {
    session.revokedAt = true;
    session.revokedAtISO = now.toISOString();
    return null;
  }

  const currentUser = (db.users || []).find(user => user.id === session.userId);
  if (!currentUser || currentUser.status !== "active" || currentUser.role !== session.role) {
    session.revokedAt = true;
    session.revokedAtISO = now.toISOString();
    return null;
  }

  session.lastSeenAtISO = now.toISOString();
  return session;
}

export function revokeUserSessions(db, userId) {
  const nowISO = new Date().toISOString();
  for (const session of db.sessions || []) {
    if (session.userId === userId && !session.revokedAt) {
      session.revokedAt = true;
      session.revokedAtISO = nowISO;
    }
  }
}

export function revokeSession(db, tokenOrHash) {
  if (!tokenOrHash) return;
  const hash = hashSessionToken(tokenOrHash);
  const session = (db.sessions || []).find(s => s.tokenHash === hash || s.tokenHash === tokenOrHash);
  if (session) {
    session.revokedAt = true;
    session.revokedAtISO = new Date().toISOString();
  }
}

const AUDIT_SECRET_KEY = /(password|passphrase|secret|token|credential|authorization|cookie|hash)/i;

export function sanitizeAuditValue(value, seen = new WeakSet()) {
  if (value === null || value === undefined || typeof value !== "object") return value;
  if (seen.has(value)) return "[REDACTED_CIRCULAR]";
  seen.add(value);
  if (Array.isArray(value)) return value.map(item => sanitizeAuditValue(item, seen));
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key,
    AUDIT_SECRET_KEY.test(key) ? "[REDACTED]" : sanitizeAuditValue(item, seen),
  ]));
}

export function sanitizeAuditText(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/\b(password|passphrase|secret|token|credential|authorization|cookie|hash)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]");
}

export function addAuditLog(db, {
  actorUserId = "system",
  actorRole = "system",
  action,
  entityType = "",
  entityId = "",
  before = null,
  after = null,
  reason = "",
  ip = "",
  userAgent = "",
}) {
  db.auditLogs = db.auditLogs || [];
  db.auditLogs.push({
    id: `aud_${randomUUID()}`,
    actorUserId,
    actorRole,
    action,
    entityType,
    entityId,
    before: sanitizeAuditValue(before),
    after: sanitizeAuditValue(after),
    reason: sanitizeAuditText(reason),
    ip,
    userAgent,
    createdAtISO: new Date().toISOString(),
  });
}

export function calculateHaversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function validateGeoLocation(db, locationPayload, userId = null) {
  if (!locationPayload) {
    return { ok: false, reason: "打卡需要提供 GPS 定位信息 / GPS location is required for clock punch" };
  }

  const { lat, lng, accuracy } = locationPayload;

  if (typeof lat !== "number" || typeof lng !== "number" || isNaN(lat) || isNaN(lng)) {
    return { ok: false, reason: "GPS 坐标数据无效 / Invalid GPS coordinates" };
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { ok: false, reason: "GPS 坐标超出地球有效经纬度范围 / GPS coordinates out of valid range" };
  }

  // 1. Resolve candidate locations
  let allLocations = db.attendanceLocations || [];
  if (allLocations.length === 0) {
    const legacy = db.workLocation;
    allLocations = [
      {
        id: "loc_head_office",
        companyId: "cthr_corp",
        branchId: "branch_bkk_hq",
        name: "Head Office (总公司)",
        code: "HQ-01",
        latitude: legacy && typeof legacy.lat === "number" ? legacy.lat : 13.7563,
        longitude: legacy && typeof legacy.lng === "number" ? legacy.lng : 100.5018,
        radiusMeters: legacy?.allowedRadiusMeters || 100,
        maxAccuracyMeters: legacy?.maxAccuracyMeters || 100,
        isActive: true,
        address: "Bangkok, Thailand",
        description: "CTHR Headquarters",
        createdAtISO: "2026-01-01T00:00:00.000Z",
      },
    ];
  }

  // Find user and authorized locations
  const user = userId ? (db.users || []).find(u => u.id === userId) : null;
  let authorizedLocations = allLocations.filter(loc => loc.isActive);

  if (user) {
    if (Array.isArray(user.allowedAttendanceLocationIds) && user.allowedAttendanceLocationIds.length > 0) {
      authorizedLocations = authorizedLocations.filter(loc => user.allowedAttendanceLocationIds.includes(loc.id));
    } else if (user.primaryAttendanceLocationId) {
      authorizedLocations = authorizedLocations.filter(loc => loc.id === user.primaryAttendanceLocationId);
    }
  }

  if (authorizedLocations.length === 0) {
    return {
      ok: false,
      reason: "未分配有效的考勤打卡地点或工作地点已停用 / No active authorized attendance locations assigned",
    };
  }

  // 2. Calculate distance for each authorized location
  const evaluationList = authorizedLocations.map(loc => {
    const distance = calculateHaversineDistanceMeters(lat, lng, loc.latitude, loc.longitude);
    const radius = loc.radiusMeters || 100;
    const maxAcc = loc.maxAccuracyMeters || 100;
    const insideRadius = distance <= radius;
    const accuracyOk = typeof accuracy !== "number" || isNaN(accuracy) || accuracy <= maxAcc;
    return {
      location: loc,
      distance,
      radius,
      maxAcc,
      insideRadius,
      accuracyOk,
    };
  });

  // Check for valid matched locations (inside radius and acceptable accuracy)
  const validMatches = evaluationList.filter(e => e.insideRadius && e.accuracyOk);

  if (validMatches.length > 0) {
    // Sort by nearest distance
    validMatches.sort((a, b) => a.distance - b.distance);
    const best = validMatches[0];
    return {
      ok: true,
      matchedLocation: best.location,
      distanceMeters: Math.round(best.distance),
      gpsAccuracyMeters: typeof accuracy === "number" ? Math.round(accuracy) : undefined,
    };
  }

  // Check if inside radius of some location but accuracy is bad
  const accuracyFailedMatches = evaluationList.filter(e => e.insideRadius && !e.accuracyOk);
  if (accuracyFailedMatches.length > 0) {
    accuracyFailedMatches.sort((a, b) => a.distance - b.distance);
    const target = accuracyFailedMatches[0];
    return {
      ok: false,
      reason: `定位精度不足 (±${Math.round(accuracy)}m)，地点「${target.location.name}」允许的最大定位误差为 ±${target.maxAcc}m / GPS accuracy insufficient`,
      targetLocation: target.location,
    };
  }

  // Outside all locations: find nearest authorized location
  evaluationList.sort((a, b) => a.distance - b.distance);
  const nearest = evaluationList[0];
  return {
    ok: false,
    reason: `当前不在允许的打卡地点范围内。最近打卡点：「${nearest.location.name}」，当前距离 ${Math.round(nearest.distance)}m，允许半径 ${nearest.radius}m / Outside allowed geofence area`,
    nearestLocation: {
      id: nearest.location.id,
      name: nearest.location.name,
      distanceMeters: Math.round(nearest.distance),
      allowedRadiusMeters: nearest.radius,
    },
  };
}
