-- CTHR Production Pre-Deploy Gate - Phase 1 read-only audit package.
-- Supply connection details outside this file. Never place credentials here.
-- Run only with a dedicated database principal that has CONNECT and SELECT grants.

\set ON_ERROR_STOP on

BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';
SET LOCAL lock_timeout = '5s';
SET LOCAL idle_in_transaction_session_timeout = '60s';

-- Gate 1: database identity and enforced transaction mode.
SELECT
  current_database() AS database_name,
  current_user AS database_user,
  current_setting('server_version') AS server_version,
  current_setting('TimeZone') AS database_timezone,
  current_setting('transaction_read_only') AS transaction_read_only;

-- Gate 2: schema table compatibility against schema-cthr-v2.1.sql.
WITH expected(table_name) AS (
  VALUES
    ('company_profiles'), ('attendance_locations'), ('users'), ('sessions'),
    ('company_shift_configs'), ('shift_schedules'), ('attendance_policy_settings'),
    ('clock_events'), ('attendance_daily'), ('deduction_rules'),
    ('leave_policy_settings'), ('leave_balances'), ('leave_requests'),
    ('leave_transactions'), ('overtime_requests'), ('approval_settings'),
    ('approval_logs'), ('social_security_policies'), ('thailand_tax_policies'),
    ('employee_tax_profiles'), ('payroll_runs'), ('payroll_items'),
    ('payroll_line_items'), ('payslips'), ('payslip_items'), ('tasks'),
    ('task_assignees'), ('task_review_logs'), ('performance_settings'),
    ('performance_events'), ('performance_warnings'),
    ('performance_monthly_summaries'), ('announcements'),
    ('announcement_reads'), ('notifications'), ('audit_logs')
), actual AS (
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
)
SELECT
  expected.table_name,
  CASE WHEN actual.table_name IS NULL THEN 'MISSING' ELSE 'PRESENT' END AS status
FROM expected
LEFT JOIN actual USING (table_name)
ORDER BY expected.table_name;

-- Critical columns and types needed by authentication, RBAC, sessions, and audit history.
WITH expected(table_name, column_name, data_type) AS (
  VALUES
    ('users', 'id', 'character varying'),
    ('users', 'username', 'character varying'),
    ('users', 'name', 'character varying'),
    ('users', 'role', 'character varying'),
    ('users', 'status', 'character varying'),
    ('users', 'password_hash', 'character varying'),
    ('sessions', 'id', 'character varying'),
    ('sessions', 'user_id', 'character varying'),
    ('sessions', 'token_hash', 'character varying'),
    ('sessions', 'expires_at_iso', 'timestamp with time zone'),
    ('sessions', 'revoked_at', 'timestamp with time zone'),
    ('audit_logs', 'id', 'character varying'),
    ('audit_logs', 'actor_user_id', 'character varying'),
    ('audit_logs', 'action', 'character varying'),
    ('audit_logs', 'entity_type', 'character varying'),
    ('audit_logs', 'entity_id', 'character varying'),
    ('audit_logs', 'created_at_iso', 'timestamp with time zone')
), actual AS (
  SELECT table_name, column_name, data_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
)
SELECT
  expected.table_name,
  expected.column_name,
  expected.data_type AS expected_type,
  actual.data_type AS actual_type,
  CASE
    WHEN actual.column_name IS NULL THEN 'MISSING'
    WHEN actual.data_type <> expected.data_type THEN 'TYPE_MISMATCH'
    ELSE 'PRESENT'
  END AS status
FROM expected
LEFT JOIN actual USING (table_name, column_name)
ORDER BY expected.table_name, expected.column_name;

-- Gate 3: users and supported/legacy/unknown role counts.
SELECT
  COUNT(*) AS total_users,
  COUNT(*) FILTER (WHERE role = 'owner') AS owner_count,
  COUNT(*) FILTER (WHERE role = 'admin') AS admin_count,
  COUNT(*) FILTER (WHERE role = 'employee') AS employee_count,
  COUNT(*) FILTER (WHERE role = 'manager') AS manager_count,
  COUNT(*) FILTER (WHERE role IS NULL OR role NOT IN ('owner', 'admin', 'employee', 'manager')) AS unknown_role_count
FROM users;

SELECT
  COUNT(*) AS total_employee_records
FROM users
WHERE role IN ('employee', 'manager');

SELECT role, status, COUNT(*) AS account_count
FROM users
GROUP BY role, status
ORDER BY role NULLS FIRST, status NULLS FIRST;

-- Gate 4: active sessions. No token or token hash is selected.
SELECT
  u.role,
  COUNT(*) AS active_session_count
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.revoked_at IS NULL
  AND s.expires_at_iso > CURRENT_TIMESTAMP
GROUP BY u.role
ORDER BY u.role;

-- Manager migration dry-run. Job title alone never implies ADMIN access.
SELECT
  u.id,
  u.username,
  u.name AS display_name,
  u.role AS current_role,
  u.title,
  u.department,
  u.status,
  'MANUAL_REVIEW' AS recommended_target
FROM users u
WHERE u.role = 'manager'
ORDER BY u.username;

SELECT COUNT(*) AS active_manager_sessions
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE u.role = 'manager'
  AND s.revoked_at IS NULL
  AND s.expires_at_iso > CURRENT_TIMESTAMP;

-- OWNER migration dry-run. This reports candidates and safety state only.
SELECT
  u.id,
  u.username,
  u.name AS display_name,
  u.role AS current_role,
  u.title,
  u.department,
  u.status,
  'OWNER_APPROVAL_REQUIRED' AS migration_decision
FROM users u
WHERE u.role IN ('owner', 'admin')
ORDER BY u.role, u.username;

SELECT
  COUNT(*) FILTER (WHERE role = 'owner' AND status = 'active') AS active_owner_count,
  CASE
    WHEN COUNT(*) FILTER (WHERE role = 'owner' AND status = 'active') >= 1
      THEN 'OWNER_BASELINE_PRESENT'
    ELSE 'BLOCKED_REQUIRES_APPROVED_OWNER_MIGRATION'
  END AS owner_gate
FROM users;

-- Gate 5: integrity issue counts. All checks return aggregates only.
SELECT 'duplicate_username_case_insensitive' AS check_name, COUNT(*) AS issue_count
FROM (
  SELECT LOWER(username)
  FROM users
  GROUP BY LOWER(username)
  HAVING COUNT(*) > 1
) issues
UNION ALL
SELECT 'unsupported_user_role', COUNT(*)
FROM users
WHERE role IS NULL OR role NOT IN ('owner', 'admin', 'employee', 'manager')
UNION ALL
SELECT 'unsupported_user_status', COUNT(*)
FROM users
WHERE status IS NULL OR status NOT IN ('active', 'suspended', 'resigned')
UNION ALL
SELECT 'orphan_session_user', COUNT(*)
FROM sessions s LEFT JOIN users u ON u.id = s.user_id
WHERE u.id IS NULL
UNION ALL
SELECT 'orphan_clock_event_user', COUNT(*)
FROM clock_events c LEFT JOIN users u ON u.id = c.user_id
WHERE u.id IS NULL
UNION ALL
SELECT 'orphan_leave_request_user', COUNT(*)
FROM leave_requests l LEFT JOIN users u ON u.id = l.user_id
WHERE u.id IS NULL
UNION ALL
SELECT 'orphan_overtime_request_user', COUNT(*)
FROM overtime_requests o LEFT JOIN users u ON u.id = o.user_id
WHERE u.id IS NULL
UNION ALL
SELECT 'orphan_payroll_item_user', COUNT(*)
FROM payroll_items p LEFT JOIN users u ON u.id = p.user_id
WHERE u.id IS NULL
UNION ALL
SELECT 'orphan_task_assignee_user', COUNT(*)
FROM task_assignees a LEFT JOIN users u ON u.id = a.user_id
WHERE u.id IS NULL
UNION ALL
SELECT 'orphan_notification_user', COUNT(*)
FROM notifications n LEFT JOIN users u ON u.id = n.user_id
WHERE u.id IS NULL;

-- Audit history continuity without exposing payload details.
SELECT
  COUNT(*) AS audit_log_count,
  MIN(created_at_iso) AS oldest_audit_timestamp,
  MAX(created_at_iso) AS newest_audit_timestamp,
  COUNT(DISTINCT id) AS distinct_audit_ids
FROM audit_logs;

COMMIT;
