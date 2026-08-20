import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_VERSION as CLIENT_APP_VERSION, BUILD_ID as CLIENT_BUILD_ID } from "../src/version";
import { APP_VERSION as SERVER_APP_VERSION, BUILD_ID as SERVER_BUILD_ID } from "../scripts/server/version.mjs";
import { zh, th } from "../src/i18n/translations";

test("Client and Server version constants match", () => {
  assert.equal(CLIENT_APP_VERSION, SERVER_APP_VERSION, "App version should match between client and server");
  assert.equal(CLIENT_BUILD_ID, SERVER_BUILD_ID, "Build ID should match between client and server");
});

test("Version sync translations exist in both Chinese and Thai", () => {
  assert.ok(zh["version.newDetected"], "ZH version.newDetected must exist");
  assert.ok(th["version.newDetected"], "TH version.newDetected must exist");
  assert.ok(zh["version.updated"], "ZH version.updated must exist");
  assert.ok(th["version.updated"], "TH version.updated must exist");
  assert.ok(zh["version.refreshToUpdate"], "ZH version.refreshToUpdate must exist");
  assert.ok(th["version.refreshToUpdate"], "TH version.refreshToUpdate must exist");

  assert.equal(zh["version.newDetected"], "检测到系统新版本，正在更新……");
  assert.equal(th["version.newDetected"], "ตรวจพบเวอร์ชันใหม่ กำลังอัปเดตระบบ...");
  assert.equal(zh["version.updated"], "系统已更新至最新版本");
  assert.equal(zh["version.refreshToUpdate"], "刷新以更新系统");
});
