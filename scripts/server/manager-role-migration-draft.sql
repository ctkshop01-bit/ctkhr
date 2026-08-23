-- CTHR Manager Role Finalization — production migration DRAFT ONLY.
-- Safe default: running this file performs read-only inventory and no migration.
-- Never add credentials or connection strings to this file.

BEGIN TRANSACTION READ ONLY;

SELECT role, COUNT(*) AS user_count
FROM users
GROUP BY role
ORDER BY role;

SELECT id, username, name, role, title, department, status
FROM users
WHERE role = 'manager'
ORDER BY id;

SELECT COUNT(*) AS active_manager_sessions
FROM sessions AS session
JOIN users AS app_user ON app_user.id = session.user_id
WHERE app_user.role = 'manager'
  AND session.revoked_at IS NULL
  AND session.expires_at_iso > CURRENT_TIMESTAMP;

COMMIT;

-- OWNER_APPROVAL_REQUIRED
-- The statements below are a per-account template and are intentionally comments.
-- Do not bulk-promote based on title. The safe default recommendation is EMPLOYEE.
-- Replace the placeholders only after an OWNER has reviewed and approved one account.
-- Allowed target roles: 'employee' or 'admin'. Never infer ADMIN from title/department.
--
-- BEGIN;
-- SELECT id, username, name, role, title, department, status
-- FROM users
-- WHERE id = '<APPROVED_USER_ID>' AND role = 'manager'
-- FOR UPDATE;
--
-- UPDATE users
-- SET role = '<OWNER_APPROVED_TARGET_ROLE>'
-- WHERE id = '<APPROVED_USER_ID>' AND role = 'manager';
--
-- UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP
-- WHERE user_id = '<APPROVED_USER_ID>' AND revoked_at IS NULL;
--
-- COMMIT;
