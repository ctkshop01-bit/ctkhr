import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const APP_PATH = resolve(process.cwd(), "src", "App.tsx");
const LOGIN_PATH = resolve(process.cwd(), "src", "pages", "Login.tsx");
const EMP_DASHBOARD_PATH = resolve(process.cwd(), "src", "pages", "employee", "Dashboard.tsx");
const EMP_CLOCK_PATH = resolve(process.cwd(), "src", "pages", "employee", "Clock.tsx");
const PHOTO_PUNCH_DIALOG_PATH = resolve(process.cwd(), "src", "components", "common", "PhotoPunchDialog.tsx");
const DOMAIN_TYPES_PATH = resolve(process.cwd(), "src", "types", "domain.ts");
const SEED_DB_PATH = resolve(process.cwd(), "src", "data", "seedDb.ts");

test("App startup does not contain camera getUserMedia calls", () => {
  const appCode = readFileSync(APP_PATH, "utf8");
  assert.equal(appCode.includes("getUserMedia"), false, "App.tsx must NOT call getUserMedia");
});

test("Login page does not contain camera getUserMedia calls", () => {
  const loginCode = readFileSync(LOGIN_PATH, "utf8");
  assert.equal(loginCode.includes("getUserMedia"), false, "Login.tsx must NOT call getUserMedia");
});

test("Employee Dashboard does not contain camera getUserMedia calls", () => {
  const dashboardCode = readFileSync(EMP_DASHBOARD_PATH, "utf8");
  assert.equal(dashboardCode.includes("getUserMedia"), false, "Dashboard.tsx must NOT call getUserMedia");
});

test("Clock page initialization does not automatically call getUserMedia", () => {
  const clockCode = readFileSync(EMP_CLOCK_PATH, "utf8");
  const dialogCode = readFileSync(PHOTO_PUNCH_DIALOG_PATH, "utf8");

  assert.equal(clockCode.includes("getUserMedia"), false);
  assert.match(dialogCode, /const \[cameraState, setCameraState\] = useState<CameraPermissionState>\("NOT_REQUESTED"\)/);
  assert.match(dialogCode, /const requestCameraPermission = useCallback/);
  assert.match(dialogCode, /<Button onClick=\{requestCameraPermission\}>/);
  assert.match(dialogCode, /navigator\.mediaDevices\.getUserMedia/);
});

test("PhotoPunchDialog enforces permission state machine and explicit user action trigger", () => {
  const dialogCode = readFileSync(PHOTO_PUNCH_DIALOG_PATH, "utf8");

  // Permission states defined
  assert.match(dialogCode, /"NOT_REQUESTED"/);
  assert.match(dialogCode, /"REQUESTING"/);
  assert.match(dialogCode, /"GRANTED"/);
  assert.match(dialogCode, /"DENIED"/);
  assert.match(dialogCode, /"UNAVAILABLE"/);

  // Initial state on mount/open is NOT_REQUESTED (no auto-call in mount useEffect)
  assert.match(dialogCode, /setCameraState\("NOT_REQUESTED"\)/);

  // User action explicit trigger function
  assert.match(dialogCode, /requestCameraPermission/);

  // Camera track stop cleanup on close/unmount
  assert.match(dialogCode, /tr\.stop\(\)|track\.stop\(\)/);

  // Graceful handling for denied and unavailable states
  assert.match(dialogCode, /NotAllowedError|PermissionDeniedError/);

  // Does not logout user on camera denial (no logout / clearSession calls)
  assert.equal(dialogCode.includes("logout"), false);
  assert.equal(dialogCode.includes("clearSession"), false);
});

test("Attendance policy supports face_verification_required and defaults to false", () => {
  const domainTypes = readFileSync(DOMAIN_TYPES_PATH, "utf8");
  const seedDb = readFileSync(SEED_DB_PATH, "utf8");

  assert.match(domainTypes, /AttendancePolicySettings/);
  assert.match(domainTypes, /faceVerificationRequired: boolean/);
  assert.match(domainTypes, /BranchAttendancePolicy/);

  assert.match(seedDb, /attendancePolicySettings/);
  assert.match(seedDb, /faceVerificationRequired:\s*false/);
});
