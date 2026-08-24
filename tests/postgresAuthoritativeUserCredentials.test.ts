import test from "node:test";
import assert from "node:assert/strict";
import { mergeAuthoritativeUsers } from "../scripts/server/pg-store.mjs";

test("relational OWNER credentials override a stale lossless users snapshot", () => {
  const merged = mergeAuthoritativeUsers([
    {
      id: "usr_owner",
      username: "ctk01",
      passwordHash: "$argon2id$CURRENT",
      role: "owner",
      status: "active",
      failedLoginCount: 0,
      lockedUntilISO: null,
    },
  ], [
    {
      id: "usr_owner",
      username: "ctk01",
      passwordHash: "$argon2id$STALE",
      role: "owner",
      status: "locked",
      failedLoginCount: 5,
      lockedUntilISO: "2099-01-01T00:00:00.000Z",
      documentOnlyField: "preserved",
    },
  ]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0].passwordHash, "$argon2id$CURRENT");
  assert.equal(merged[0].status, "active");
  assert.equal(merged[0].failedLoginCount, 0);
  assert.equal(merged[0].lockedUntilISO, null);
  assert.equal(merged[0].documentOnlyField, "preserved");
});

test("users missing from the relational source cannot be resurrected by a stale document", () => {
  const merged = mergeAuthoritativeUsers([], [{
    id: "deleted_user",
    username: "stale",
    passwordHash: "$argon2id$STALE",
  }]);
  assert.deepEqual(merged, []);
});
