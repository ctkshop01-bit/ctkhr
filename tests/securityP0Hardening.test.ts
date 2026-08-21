import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPasswordArgon2,
  verifyPasswordAndMigrate,
  sanitizeUser,
  sanitizeDb,
  validateGeoLocation,
} from "../scripts/server/security.mjs";
import { loginWithSharedDb, applySharedCommand as applyAuthorizedCommand } from "../scripts/server/app-db-commands.mjs";

const applySharedCommand = (db: any, command: any, context?: any) => applyAuthorizedCommand(
  db,
  command,
  context || { userId: db.users.find((user: any) => user.role === "admin")?.id, role: "admin" },
);
import { createSeedDb } from "../src/data/seedDb.js";

test("argon2id password hashing and verification works", async () => {
  const password = "mySecurePassword123";
  const hash = await hashPasswordArgon2(password);
  assert.equal(hash.startsWith("$argon2id"), true);

  const res = await verifyPasswordAndMigrate(hash, password);
  assert.equal(res.valid, true);

  const invalidRes = await verifyPasswordAndMigrate(hash, "wrongPassword");
  assert.equal(invalidRes.valid, false);
});

test("legacy password auto-migrates to argon2id on successful login", async () => {
  const db = createSeedDb();
  db.users[1].passwordHash = "123456"; // legacy plain text password for e001

  const loginRes = await loginWithSharedDb(db, "e001", "123456", "127.0.0.1", "test-agent");
  assert.equal(loginRes.ok, true);
  assert.equal(loginRes.user.username, "e001");
  assert.equal(loginRes.user.passwordHash, undefined); // sanitized user object has no passwordHash
  assert.equal(db.users[1].passwordHash.startsWith("$argon2id"), true); // DB hash upgraded!
});

test("sensitive user fields are completely stripped from sanitizeUser and sanitizeDb", () => {
  const db = createSeedDb();
  assert.equal(typeof db.users[0].passwordHash, "string");

  const admin = db.users.find(user => user.role === "admin")!;
  const sanitized = sanitizeDb(db, { userId: admin.id, role: "admin" });
  for (const user of sanitized.users) {
    assert.equal(user.passwordHash, undefined);
    assert.equal(user.password, undefined);
  }

  const singleSanitized = sanitizeUser(db.users[0]);
  assert.equal(singleSanitized.passwordHash, undefined);
});

test("login fails with generic error and locks account after 5 failed attempts", async () => {
  const db = createSeedDb();
  const username = "e002";

  for (let i = 0; i < 4; i++) {
    const res = await loginWithSharedDb(db, username, "wrong_pass", `192.168.1.${i}`, "test-browser");
    assert.equal(res.ok, false);
    assert.equal(res.message, "用户名或密码错误");
  }

  // 5th failed attempt
  const fifthRes = await loginWithSharedDb(db, username, "wrong_pass", "192.168.1.5", "test-browser");
  assert.equal(fifthRes.ok, false);

  // 6th attempt should be blocked due to lock
  const lockedRes = await loginWithSharedDb(db, username, "123456", "192.168.1.6", "test-browser");
  assert.equal(lockedRes.ok, false);
  assert.match(lockedRes.message, /锁定/);
});

test("server enforces clock punch state machine rules", async () => {
  const db = createSeedDb();
  const userId = "usr_e001";
  const location = db.attendanceLocations?.[0];
  assert.ok(location);
  const validLocation = { lat: location.latitude, lng: location.longitude, accuracy: 10 };

  // 1. Clock Out without Clock In -> REJECT
  const clockOutFirst = await applySharedCommand(db, {
    type: "clock",
    payload: { userId, type: "out", payload: { location: validLocation } },
  });
  assert.equal(clockOutFirst.ok, false);
  assert.match(clockOutFirst.message, /尚未进行签到打卡/);

  // 2. First Clock In -> PASS
  const clockInRes = await applySharedCommand(db, {
    type: "clock",
    payload: { userId, type: "in", payload: { location: validLocation } },
  });
  assert.equal(clockInRes.ok, true);

  // 3. Consecutive Clock In -> REJECT
  const clockInAgain = await applySharedCommand(clockInRes.db, {
    type: "clock",
    payload: { userId, type: "in", payload: { location: validLocation } },
  });
  assert.equal(clockInAgain.ok, false);
  assert.match(clockInAgain.message, /已完成签到/);
});

test("geo-location validation calculates distance and checks accuracy", () => {
  const db = createSeedDb();
  db.attendanceLocations = [];
  db.workLocation = {
    enabled: true,
    lat: 31.2304,
    lng: 121.4737,
    allowedRadiusMeters: 500,
    maxAccuracyMeters: 100,
  };

  // Valid location inside 500m radius with good accuracy
  const validLocation = validateGeoLocation(db, { lat: 31.2305, lng: 121.4738, accuracy: 15 });
  assert.equal(validLocation.ok, true);

  // Poor accuracy (> 100m) -> REJECT
  const poorAccuracy = validateGeoLocation(db, { lat: 31.2305, lng: 121.4738, accuracy: 250 });
  assert.equal(poorAccuracy.ok, false);
  assert.match(poorAccuracy.reason, /精度不足|accuracy/i);

  // Far location (> 500m) -> REJECT
  const farLocation = validateGeoLocation(db, { lat: 32.0, lng: 122.0, accuracy: 10 });
  assert.equal(farLocation.ok, false);
  assert.match(farLocation.reason, /当前不在允许的打卡地点范围内|Outside allowed geofence area/i);
});

test("non-admin user is rejected when executing admin-only commands", async () => {
  const db = createSeedDb();
  const employeeSession = { userId: "usr_e001", role: "employee" };

  const res = await applySharedCommand(db, {
    type: "upsertEmployee",
    payload: { id: "usr_new", username: "newemp", name: "New Employee", role: "employee", baseSalaryCents: 100000, status: "active" },
  }, employeeSession);

  assert.equal(res.ok, false);
  assert.match(res.message, /Forbidden/);
});

test("audit logs are created on sensitive operations", async () => {
  const db = createSeedDb();
  assert.equal((db.auditLogs ?? []).length, 0);

  await loginWithSharedDb(db, "e001", "123456", "127.0.0.1", "test-agent");
  assert.equal((db.auditLogs ?? []).length >= 1, true);
  assert.equal(db.auditLogs.some(a => a.action === "login_success"), true);
});
