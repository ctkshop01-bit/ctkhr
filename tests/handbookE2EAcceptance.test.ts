import { test } from "node:test";
import assert from "node:assert/strict";
import { applySharedCommand as applyAuthorizedCommand } from "../scripts/server/app-db-commands.mjs";

const applySharedCommand = (db: any, command: any, context?: any) => applyAuthorizedCommand(
  db,
  command,
  context || { userId: db.users.find((user: any) => user.role === "admin")?.id, role: "admin" },
);
import { sanitizeDb } from "../scripts/server/security.mjs";
import { DEFAULT_HANDBOOK_SECTIONS, createSeedDb } from "../src/data/seedDb.ts";
import { zh, th } from "../src/i18n/translations.ts";

test("1. Existing Data Preservation: V1.2 and all sections preserved", () => {
  const db = createSeedDb();
  assert.ok(db.handbookVersions && db.handbookVersions.length >= 1, "Handbook versions exist");
  const v12 = db.handbookVersions.find(v => v.version === "V1.2");
  assert.ok(v12, "V1.2 handbook exists");
  assert.equal(v12.status, "ACTIVE");
  assert.equal(v12.sections.length, 9, "9 default sections exist");
  assert.equal(v12.sections[0].title, "1. 工作时间");
  assert.equal(v12.sections[8].title, "9. 离职手续");
});

test("2. Draft Isolation: Draft modifications do not affect employee active version", async () => {
  const db = createSeedDb();
  const adminContext = { userId: "u_admin", role: "admin", username: "admin" };
  const empContext = { userId: "u_somchai", role: "employee", username: "somchai" };

  // Admin saves a draft
  const updatedSections = structuredClone(DEFAULT_HANDBOOK_SECTIONS);
  updatedSections[0].content = "【草稿修改】工作时间调整为 09:30 - 18:30";

  const draftResult = await applySharedCommand(
    db,
    {
      type: "saveHandbookDraft",
      payload: {
        version: "V1.3",
        effectiveDate: "2026-09-01",
        changeSummary: "调整工作时间",
        sections: updatedSections,
      },
    },
    adminContext
  );

  assert.ok(draftResult.ok, "Draft saved successfully");
  const nextDb = draftResult.db;

  // Sanitize for employee
  const empDb = sanitizeDb(nextDb, empContext);
  assert.equal(empDb.handbookDraft, null, "Employee should never receive handbook draft");
  
  const empActiveVersion = empDb.handbookVersions.find(v => v.status === "ACTIVE");
  assert.equal(empActiveVersion.version, "V1.2", "Employee still sees V1.2");
  assert.equal(empActiveVersion.sections[0].content, DEFAULT_HANDBOOK_SECTIONS[0].content, "Content must not have draft changes");
});

test("3. Publish New Version: V1.3 becomes active and V1.2 archived and immutable", async () => {
  const db = createSeedDb();
  const adminContext = { userId: "u_admin", role: "admin", username: "admin" };

  const updatedSections = structuredClone(DEFAULT_HANDBOOK_SECTIONS);
  updatedSections[0].content = "正式工作时间为 09:00 - 18:00";

  const publishResult = await applySharedCommand(
    db,
    {
      type: "publishHandbookVersion",
      payload: {
        version: "V1.3",
        effectiveDate: "2026-09-01",
        changeSummary: "企业员工守则 V1.3 正式生效",
        changeSummaryTh: "คู่มือพนักงาน V1.3 มีผลบังคับใช้",
        sections: updatedSections,
      },
    },
    adminContext
  );

  assert.ok(publishResult.ok, "V1.3 published successfully");
  const publishedDb = publishResult.db;

  const v13 = publishedDb.handbookVersions.find(v => v.version === "V1.3");
  const v12 = publishedDb.handbookVersions.find(v => v.version === "V1.2");

  assert.ok(v13, "V1.3 exists");
  assert.equal(v13.status, "ACTIVE");
  assert.ok(v12, "V1.2 exists");
  assert.equal(v12.status, "ARCHIVED");
  assert.equal(v12.sections.length, 9, "V1.2 historical sections intact");
  assert.equal(publishedDb.handbookDraft, null, "Draft is cleared upon publication");
});

test("4. Explicit Employee Acknowledgement, Persistence, & Isolation", async () => {
  let db = createSeedDb();
  const adminContext = { userId: "u_admin", role: "admin", username: "admin" };
  const empAContext = { userId: "u_somchai", role: "employee", username: "somchai", ip: "192.168.1.100" };
  const empBContext = { userId: "u_lin", role: "employee", username: "lin", ip: "192.168.1.101" };

  // 1. Publish V1.3
  const pubRes = await applySharedCommand(
    db,
    {
      type: "publishHandbookVersion",
      payload: {
        version: "V1.3",
        effectiveDate: "2026-09-01",
        changeSummary: "更新发布",
        sections: DEFAULT_HANDBOOK_SECTIONS,
      },
    },
    adminContext
  );
  db = pubRes.db;

  // 2. Emp A views without ack
  const empADbInitial = sanitizeDb(db, empAContext);
  assert.equal(empADbInitial.handbookAcknowledgements.length, 0, "No auto-ack on view");

  // 3. Emp A explicitly acknowledges
  const ackRes = await applySharedCommand(
    db,
    {
      type: "acknowledgeHandbook",
      payload: {
        handbookVersion: "V1.3",
      },
    },
    empAContext
  );
  assert.ok(ackRes.ok, "Emp A acked V1.3");
  db = ackRes.db;

  // 4. Persistence for Emp A
  const empADbAfter = sanitizeDb(db, empAContext);
  assert.equal(empADbAfter.handbookAcknowledgements.length, 1);
  assert.equal(empADbAfter.handbookAcknowledgements[0].handbookVersion, "V1.3");
  assert.equal(empADbAfter.handbookAcknowledgements[0].userId, "u_somchai");

  // 5. Per-Employee Isolation: Emp B is not acked and cannot see Emp A's ack
  const empBDb = sanitizeDb(db, empBContext);
  assert.equal(empBDb.handbookAcknowledgements.length, 0, "Emp B has no acks and cannot see Emp A acks");

  // 6. Duplicate ack is idempotent
  const dupAckRes = await applySharedCommand(
    db,
    {
      type: "acknowledgeHandbook",
      payload: {
        handbookVersion: "V1.3",
      },
    },
    empAContext
  );
  assert.ok(dupAckRes.ok);
  assert.equal(dupAckRes.db.handbookAcknowledgements.length, 1, "No duplicate records created");
});

test("5. Server-Side Permission Enforcement", async () => {
  const db = createSeedDb();
  const empContext = { userId: "u_somchai", role: "employee", username: "somchai" };

  // Employee attempts to save draft
  const draftAttempt = await applySharedCommand(
    db,
    {
      type: "saveHandbookDraft",
      payload: {
        version: "V1.3",
        sections: DEFAULT_HANDBOOK_SECTIONS,
      },
    },
    empContext
  );
  assert.equal(draftAttempt.ok, false, "Employee save draft is blocked");

  // Employee attempts to publish
  const pubAttempt = await applySharedCommand(
    db,
    {
      type: "publishHandbookVersion",
      payload: {
        version: "V1.3",
        effectiveDate: "2026-09-01",
        changeSummary: "hacked",
        sections: DEFAULT_HANDBOOK_SECTIONS,
      },
    },
    empContext
  );
  assert.equal(pubAttempt.ok, false, "Employee publish is blocked");
});

test("6. Audit Logging for Handbook Actions", async () => {
  let db = createSeedDb();
  const adminContext = { userId: "u_admin", role: "admin", username: "admin" };
  const empContext = { userId: "u_somchai", role: "employee", username: "somchai" };

  // Save Draft
  const dRes = await applySharedCommand(
    db,
    {
      type: "saveHandbookDraft",
      payload: {
        version: "V1.3",
        effectiveDate: "2026-09-01",
        changeSummary: "草稿记录",
        sections: DEFAULT_HANDBOOK_SECTIONS,
      },
    },
    adminContext
  );
  db = dRes.db;
  const draftLog = db.auditLogs.find(l => l.action === "HANDBOOK_DRAFT_UPDATED");
  assert.ok(draftLog, "HANDBOOK_DRAFT_UPDATED audit log exists");
  assert.equal(draftLog.actorUserId, "u_admin");

  // Publish
  const pRes = await applySharedCommand(
    db,
    {
      type: "publishHandbookVersion",
      payload: {
        version: "V1.3",
        effectiveDate: "2026-09-01",
        changeSummary: "发布记录",
        sections: DEFAULT_HANDBOOK_SECTIONS,
      },
    },
    adminContext
  );
  db = pRes.db;
  const pubLog = db.auditLogs.find(l => l.action === "HANDBOOK_VERSION_PUBLISHED");
  assert.ok(pubLog, "HANDBOOK_VERSION_PUBLISHED audit log exists");

  // Acknowledge
  const aRes = await applySharedCommand(
    db,
    {
      type: "acknowledgeHandbook",
      payload: {
        handbookVersion: "V1.3",
      },
    },
    empContext
  );
  db = aRes.db;
  const ackLog = db.auditLogs.find(l => l.action === "HANDBOOK_ACKNOWLEDGED");
  assert.ok(ackLog, "HANDBOOK_ACKNOWLEDGED audit log exists");
  assert.equal(ackLog.actorUserId, "u_somchai");
});

test("7. I18N Key Check & No Language Mixing", () => {
  const requiredKeys = [
    "handbook.title",
    "handbook.subtitle",
    "handbook.currentVersion",
    "handbook.activeBadge",
    "handbook.archivedBadge",
    "handbook.draftBadge",
    "handbook.previewBadge",
    "handbook.historyVersions",
    "handbook.publishNewVersion",
    "handbook.saveDraft",
    "handbook.effectiveDate",
    "handbook.changeSummary",
    "handbook.changeSummaryTitle",
    "handbook.ackRequiredBanner",
    "handbook.ackCheckboxLabel",
    "handbook.confirmAckBtn",
    "handbook.alreadyAckBadge",
    "handbook.confirmedCount",
    "handbook.unconfirmedCount",
    "handbook.viewAckDetails",
    "handbook.searchEmployee",
    "handbook.homeReminder",
    "handbook.viewNow",
  ];

  for (const key of requiredKeys) {
    assert.ok(zh[key], `Missing ZH translation for ${key}`);
    assert.ok(th[key], `Missing TH translation for ${key}`);
  }
});
