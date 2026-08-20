-- ============================================================
-- CTHR V2.1 — COMPLETE PRODUCTION POSTGRESQL RELATIONAL SCHEMA
-- Database: cthr_production | Schema: public
-- Target: Google Cloud SQL PostgreSQL 16 (asia-southeast1)
-- Timezone Standard: Asia/Bangkok
-- Financial Precision: BIGINT *_cents Standard across all monetary fields
-- 36-Collection Comprehensive Coverage & FK Lifecycle Safety
-- ============================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. COMPANY PROFILES (Collection 36: companyProfile)
CREATE TABLE IF NOT EXISTS company_profiles (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'comp_default',
    company_name_th VARCHAR(255) NOT NULL,
    company_name_zh VARCHAR(255),
    company_name_en VARCHAR(255),
    tax_id VARCHAR(32),
    branch_type VARCHAR(32) DEFAULT 'headquarters',
    branch_number VARCHAR(16) DEFAULT '00000',
    branch_name_th VARCHAR(255),
    branch_name_zh VARCHAR(255),
    registered_address_th TEXT,
    registered_address_zh TEXT,
    phone VARCHAR(64),
    email VARCHAR(128),
    website VARCHAR(255),
    company_logo TEXT,
    social_security_employer_number VARCHAR(32),
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by_user_id VARCHAR(64)
);

-- 3. ATTENDANCE LOCATIONS & GEOFENCES (Collection 27: attendanceLocations)
CREATE TABLE IF NOT EXISTS attendance_locations (
    id VARCHAR(64) PRIMARY KEY,
    company_id VARCHAR(64),
    branch_id VARCHAR(64),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(64),
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    radius_meters NUMERIC(8, 2) NOT NULL DEFAULT 100.00,
    max_accuracy_meters NUMERIC(8, 2) NOT NULL DEFAULT 500.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    address TEXT,
    description TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. USERS & EMPLOYEES (Collection 1: users)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(128) NOT NULL,
    name_th VARCHAR(128),
    role VARCHAR(32) NOT NULL DEFAULT 'employee', -- 'admin', 'employee', 'hr', 'manager'
    status VARCHAR(32) NOT NULL DEFAULT 'active', -- 'active', 'suspended', 'resigned'
    employee_no VARCHAR(64),
    gender VARCHAR(16),
    birth_date DATE,
    nationality VARCHAR(64),
    company VARCHAR(128),
    department VARCHAR(128),
    title VARCHAR(128),
    employment_type VARCHAR(64) DEFAULT 'FULL_TIME',
    employment_start_date DATE,
    probation_end_date DATE,
    weekly_off_days INTEGER[] DEFAULT ARRAY[0, 6],
    primary_attendance_location_id VARCHAR(64) REFERENCES attendance_locations(id) ON DELETE SET NULL,
    base_salary_cents BIGINT NOT NULL DEFAULT 0,
    overtime_hourly_rate_cents BIGINT,
    monthly_paid_leave_days NUMERIC(4, 1) DEFAULT 1.0,
    ot_method VARCHAR(32) DEFAULT 'STANDARD',
    payment_method VARCHAR(32) DEFAULT 'BANK_TRANSFER',
    bank_name VARCHAR(128),
    bank_account_name VARCHAR(128),
    social_security_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    social_security_section VARCHAR(32) DEFAULT 'SECTION_33',
    emergency_contact_relation VARCHAR(128),
    must_change_password_on_first_login BOOLEAN NOT NULL DEFAULT FALSE,
    salary_effective_date DATE,
    salary_change_reason TEXT,
    failed_login_count INTEGER NOT NULL DEFAULT 0,
    locked_until_iso TIMESTAMPTZ,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

-- 5. SESSIONS & AUTH TOKENS (Collection 32: sessions)
CREATE TABLE IF NOT EXISTS sessions (
    id VARCHAR(64) PRIMARY KEY,
    token_hash VARCHAR(128) UNIQUE NOT NULL,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL,
    ip VARCHAR(64),
    user_agent TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at_iso TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

-- 6. SHIFT CONFIGURATIONS & SCHEDULES (Collections 28 & 29: companyShiftConfig, shiftSchedules)
CREATE TABLE IF NOT EXISTS company_shift_configs (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'shift_cfg_default',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    default_shift JSONB NOT NULL,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS shift_schedules (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    shift_name VARCHAR(128) NOT NULL,
    start_time_hm VARCHAR(8) NOT NULL, -- '08:00'
    end_time_hm VARCHAR(8) NOT NULL,   -- '17:00'
    break_start_hm VARCHAR(8),
    break_end_hm VARCHAR(8),
    weekly_off_days INTEGER[] DEFAULT ARRAY[0, 6],
    effective_from DATE,
    created_by VARCHAR(64),
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_shift_schedules_user_id ON shift_schedules(user_id);

-- 7. CLOCK EVENTS & DAILY ATTENDANCE (Collections 2, 3, 22: clockEvents, attendanceDaily, attendancePolicySettings)
CREATE TABLE IF NOT EXISTS attendance_policy_settings (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'att_cfg_default',
    face_verification_required BOOLEAN NOT NULL DEFAULT FALSE,
    branch_policies JSONB,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS clock_events (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    type VARCHAR(32) NOT NULL, -- 'in', 'out', 'ot_start', 'ot_end'
    time_iso TIMESTAMPTZ NOT NULL,
    business_date DATE NOT NULL, -- Asia/Bangkok date e.g. '2026-08-17'
    attendance_location_id VARCHAR(64) REFERENCES attendance_locations(id) ON DELETE SET NULL,
    location_name_snapshot VARCHAR(255),
    location_latitude_snapshot NUMERIC(10, 7),
    location_longitude_snapshot NUMERIC(10, 7),
    location_radius_meters_snapshot NUMERIC(8, 2),
    employee_latitude NUMERIC(10, 7),
    employee_longitude NUMERIC(10, 7),
    distance_meters NUMERIC(8, 2),
    gps_accuracy_meters NUMERIC(8, 2),
    location_details JSONB,
    server_timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_clock_events_user_date ON clock_events(user_id, business_date);
CREATE INDEX IF NOT EXISTS idx_clock_events_time ON clock_events(time_iso);

CREATE TABLE IF NOT EXISTS attendance_daily (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    date_iso DATE NOT NULL, -- Asia/Bangkok date
    scheduled_start_hm VARCHAR(8),
    scheduled_end_hm VARCHAR(8),
    status VARCHAR(32) NOT NULL DEFAULT 'normal', -- 'normal', 'late', 'early', 'absent', 'rest', 'leave'
    abnormal_reason VARCHAR(64),
    late_minutes INTEGER NOT NULL DEFAULT 0,
    early_leave_minutes INTEGER NOT NULL DEFAULT 0,
    regular_minutes INTEGER NOT NULL DEFAULT 0,
    ot_minutes INTEGER NOT NULL DEFAULT 0,
    clock_in_iso TIMESTAMPTZ,
    clock_out_iso TIMESTAMPTZ,
    ot_start_iso TIMESTAMPTZ,
    ot_end_iso TIMESTAMPTZ,
    confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    correction_reason TEXT,
    corrected_by_user_id VARCHAR(64),
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, date_iso)
);

CREATE INDEX IF NOT EXISTS idx_attendance_daily_user_date ON attendance_daily(user_id, date_iso);

-- 8. DEDUCTION RULES (Collection 6: deductionRules)
CREATE TABLE IF NOT EXISTS deduction_rules (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    reason VARCHAR(128) NOT NULL,
    type VARCHAR(32) NOT NULL DEFAULT 'fixed',
    amount_cents BIGINT NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 9. LEAVE POLICIES, BALANCES, REQUESTS & TRANSACTIONS (Collections 9, 10, 4, 35: leaveBalances, leavePolicySettings, leaveRequests, leaveTransactions)
CREATE TABLE IF NOT EXISTS leave_policy_settings (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'leave_cfg_default',
    carryover_mode VARCHAR(32) DEFAULT 'none',
    carryover_cap_days NUMERIC(4, 1) DEFAULT 0.0,
    monthly_grant_mode VARCHAR(32) DEFAULT 'employee_field',
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leave_balances (
    id VARCHAR(64) PRIMARY KEY, -- 'bal_${userId}_${month}'
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    month VARCHAR(7) NOT NULL, -- '2026-08'
    granted_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    carried_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    used_paid_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    used_unpaid_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    expired_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    closing_balance_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    UNIQUE(user_id, month)
);

CREATE INDEX IF NOT EXISTS idx_leave_balances_user_month ON leave_balances(user_id, month);

CREATE TABLE IF NOT EXISTS leave_requests (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    leave_type VARCHAR(32) NOT NULL, -- 'paid', 'unpaid', 'sick', 'temporary'
    start_iso TIMESTAMPTZ NOT NULL,
    end_iso TIMESTAMPTZ NOT NULL,
    duration_days NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    duration_minutes INTEGER NOT NULL DEFAULT 0,
    duration_mode VARCHAR(32) DEFAULT 'FULL_DAY',
    reason TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'cancelled'
    reviewer_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at_iso TIMESTAMPTZ,
    review_comment TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_user ON leave_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests(status);

CREATE TABLE IF NOT EXISTS leave_transactions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    month VARCHAR(7) NOT NULL,
    type VARCHAR(32) NOT NULL, -- 'GRANT', 'USE_PAID', 'USE_UNPAID', 'EXPIRE', 'ADJUSTMENT'
    days NUMERIC(5, 2) NOT NULL,
    source_request_id VARCHAR(64) REFERENCES leave_requests(id) ON DELETE SET NULL,
    reason TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_leave_transactions_user ON leave_transactions(user_id, month);

-- 10. OVERTIME REQUESTS (Collection 5: overtimeRequests)
CREATE TABLE IF NOT EXISTS overtime_requests (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    start_iso TIMESTAMPTZ NOT NULL,
    end_iso TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 0,
    rate_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.50,
    reason TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    reviewer_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at_iso TIMESTAMPTZ,
    review_comment TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ot_requests_user ON overtime_requests(user_id);

-- 11. APPROVAL SETTINGS & LOGS (Collections 11 & 12: approvalSettings, approvalLogs)
CREATE TABLE IF NOT EXISTS approval_settings (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'appr_cfg_default',
    leave_reviewer_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    overtime_reviewer_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    attendance_reviewer_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS approval_logs (
    id VARCHAR(64) PRIMARY KEY,
    actor_user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    target_entity_type VARCHAR(64) NOT NULL, -- 'LEAVE', 'OVERTIME', 'ATTENDANCE_CORRECTION'
    target_entity_id VARCHAR(64) NOT NULL,
    action VARCHAR(32) NOT NULL, -- 'APPROVE', 'REJECT', 'CANCEL'
    comment TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 12. SOCIAL SECURITY & TAX POLICIES (Collections 23, 24, 25: socialSecurityPolicies, thailandTaxPolicies, employeeTaxProfiles)
CREATE TABLE IF NOT EXISTS social_security_policies (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    country VARCHAR(8) NOT NULL DEFAULT 'TH',
    scheme VARCHAR(32) NOT NULL DEFAULT 'SSO',
    section VARCHAR(32) NOT NULL DEFAULT 'SECTION_33',
    employee_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.0500,
    employer_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.0500,
    minimum_wage_base_cents BIGINT NOT NULL DEFAULT 165000,
    maximum_wage_base_cents BIGINT NOT NULL DEFAULT 1750000,
    effective_from DATE NOT NULL,
    effective_to DATE,
    is_temporary_reduction BOOLEAN NOT NULL DEFAULT FALSE,
    legal_review_required BOOLEAN NOT NULL DEFAULT FALSE,
    legal_review_note TEXT,
    description TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS thailand_tax_policies (
    id VARCHAR(64) PRIMARY KEY,
    tax_year INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    name VARCHAR(255) NOT NULL,
    effective_from DATE NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    expense_deduction_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.5000,
    expense_deduction_maximum_cents BIGINT NOT NULL DEFAULT 10000000,
    personal_allowance_cents BIGINT NOT NULL DEFAULT 6000000,
    spouse_allowance_cents BIGINT NOT NULL DEFAULT 6000000,
    child_allowance_per_person_cents BIGINT NOT NULL DEFAULT 3000000,
    parent_allowance_per_person_cents BIGINT NOT NULL DEFAULT 3000000,
    tax_brackets JSONB NOT NULL,
    rounding_policy VARCHAR(32) DEFAULT 'ROUND_HALF_UP',
    legal_reference TEXT,
    legal_review_required BOOLEAN DEFAULT FALSE,
    notes TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tax_year, version)
);

CREATE TABLE IF NOT EXISTS employee_tax_profiles (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) UNIQUE NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    tax_id_number VARCHAR(32),
    spouse_status VARCHAR(32) DEFAULT 'SINGLE',
    children_count INTEGER NOT NULL DEFAULT 0,
    parents_count INTEGER NOT NULL DEFAULT 0,
    life_insurance_deduction_cents BIGINT NOT NULL DEFAULT 0,
    health_insurance_deduction_cents BIGINT NOT NULL DEFAULT 0,
    provident_fund_deduction_cents BIGINT NOT NULL DEFAULT 0,
    home_loan_interest_deduction_cents BIGINT NOT NULL DEFAULT 0,
    other_approved_deduction_cents BIGINT NOT NULL DEFAULT 0,
    previous_employer_income_cents BIGINT NOT NULL DEFAULT 0,
    previous_employer_tax_withheld_cents BIGINT NOT NULL DEFAULT 0,
    notes TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 13. PAYROLL RUNS, PAYROLL ITEMS, LINE ITEMS & PAYSLIPS (Collections 33, 7, 34, 30, 26: payrollRuns, payrollItems, payrollLineItems, payslips, payslipItems)
CREATE TABLE IF NOT EXISTS payroll_runs (
    id VARCHAR(64) PRIMARY KEY,
    month_iso VARCHAR(7) NOT NULL, -- '2026-08'
    version INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'CALCULATED', 'LOCKED', 'PAID'
    calculated_at_iso TIMESTAMPTZ,
    calculated_by_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    locked_at_iso TIMESTAMPTZ,
    locked_by_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    lock_reason TEXT,
    total_employees INTEGER NOT NULL DEFAULT 0,
    total_gross_cents BIGINT NOT NULL DEFAULT 0,
    total_deductions_cents BIGINT NOT NULL DEFAULT 0,
    total_net_pay_cents BIGINT NOT NULL DEFAULT 0,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(month_iso, version)
);

CREATE TABLE IF NOT EXISTS payroll_items (
    id VARCHAR(64) PRIMARY KEY,
    payroll_run_id VARCHAR(64) REFERENCES payroll_runs(id) ON DELETE RESTRICT,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    month_iso VARCHAR(7) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'CALCULATED',
    base_salary_cents BIGINT NOT NULL DEFAULT 0,
    base_salary_snapshot BIGINT NOT NULL DEFAULT 0,
    salary_policy_version VARCHAR(64) DEFAULT 'V2-2026',
    overtime_pay_cents BIGINT NOT NULL DEFAULT 0,
    approved_ot_minutes INTEGER NOT NULL DEFAULT 0,
    allowances_cents BIGINT NOT NULL DEFAULT 0,
    gross_earnings_cents BIGINT NOT NULL DEFAULT 0,
    paid_leave_days NUMERIC(4, 1) DEFAULT 0.0,
    unpaid_leave_days NUMERIC(4, 1) DEFAULT 0.0,
    unpaid_leave_deduction_cents BIGINT NOT NULL DEFAULT 0,
    missing_days NUMERIC(4, 1) DEFAULT 0.0,
    missing_deduction_cents BIGINT NOT NULL DEFAULT 0,
    late_minutes INTEGER NOT NULL DEFAULT 0,
    late_deduction_cents BIGINT NOT NULL DEFAULT 0,
    early_leave_minutes INTEGER NOT NULL DEFAULT 0,
    early_leave_deduction_cents BIGINT NOT NULL DEFAULT 0,
    temp_leave_unpaid_minutes INTEGER NOT NULL DEFAULT 0,
    temp_leave_deduction_cents BIGINT NOT NULL DEFAULT 0,
    social_security_employee_cents BIGINT NOT NULL DEFAULT 0,
    social_security_employer_cents BIGINT NOT NULL DEFAULT 0,
    social_security_wage_base_cents BIGINT NOT NULL DEFAULT 0,
    social_security_eligible_wage_cents BIGINT NOT NULL DEFAULT 0,
    social_security_policy_id VARCHAR(64),
    social_security_policy_snapshot JSONB,
    tax_withholding_cents BIGINT NOT NULL DEFAULT 0,
    tax_policy_id VARCHAR(64),
    tax_policy_snapshot JSONB,
    tax_calculation_snapshot JSONB,
    deductions_cents BIGINT NOT NULL DEFAULT 0,
    net_pay_cents BIGINT NOT NULL DEFAULT 0,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    review_required BOOLEAN NOT NULL DEFAULT FALSE,
    generated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(payroll_run_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_items_user_month ON payroll_items(user_id, month_iso);

CREATE TABLE IF NOT EXISTS payroll_line_items (
    id VARCHAR(64) PRIMARY KEY,
    payroll_item_id VARCHAR(64) NOT NULL REFERENCES payroll_items(id) ON DELETE RESTRICT,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    month_iso VARCHAR(7) NOT NULL,
    type VARCHAR(64) NOT NULL, -- 'BASE_SALARY', 'OVERTIME', 'SOCIAL_SECURITY_EMPLOYEE', 'TAX_WITHHOLDING'
    category VARCHAR(32) NOT NULL, -- 'EARNING', 'DEDUCTION'
    title VARCHAR(128) NOT NULL,
    description TEXT,
    amount_cents BIGINT NOT NULL DEFAULT 0,
    quantity NUMERIC(12, 4),
    unit VARCHAR(32),
    rate NUMERIC(16, 4),
    is_automatic BOOLEAN NOT NULL DEFAULT TRUE,
    is_auto_calculated BOOLEAN NOT NULL DEFAULT TRUE,
    is_manual BOOLEAN NOT NULL DEFAULT FALSE,
    policy_version VARCHAR(64),
    source_type VARCHAR(64),
    source_id VARCHAR(64),
    adjustment_reason TEXT,
    adjusted_by_user_id VARCHAR(64),
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_iso TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payroll_line_items_item ON payroll_line_items(payroll_item_id);

CREATE TABLE IF NOT EXISTS payslips (
    id VARCHAR(64) PRIMARY KEY,
    payroll_item_id VARCHAR(64) NOT NULL REFERENCES payroll_items(id) ON DELETE RESTRICT,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    month_iso VARCHAR(7) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ISSUED', -- 'ISSUED', 'VOIDED'
    gross_earnings_cents BIGINT NOT NULL,
    total_deductions_cents BIGINT NOT NULL,
    net_pay_cents BIGINT NOT NULL,
    sso_employee_cents BIGINT NOT NULL DEFAULT 0,
    sso_employer_cents BIGINT NOT NULL DEFAULT 0,
    tax_withheld_cents BIGINT NOT NULL DEFAULT 0,
    snapshot_json JSONB NOT NULL,
    issued_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    issued_by_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    acknowledged_at_iso TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payslips_user_month ON payslips(user_id, month_iso);

CREATE TABLE IF NOT EXISTS payslip_items (
    id VARCHAR(64) PRIMARY KEY,
    payslip_id VARCHAR(64) NOT NULL REFERENCES payslips(id) ON DELETE RESTRICT,
    category VARCHAR(32) NOT NULL,
    title VARCHAR(128) NOT NULL,
    amount_cents BIGINT NOT NULL,
    quantity NUMERIC(12, 4),
    rate NUMERIC(16, 4),
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 14. TASKS, ASSIGNEES & TASK REVIEWS (Collections 20, 21, 13: tasks, taskAssignees, taskReviewLogs)
CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS task_assignees (
    id VARCHAR(64) PRIMARY KEY,
    task_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_task_assignees_task ON task_assignees(task_id);
CREATE INDEX IF NOT EXISTS idx_task_assignees_user ON task_assignees(user_id);

CREATE TABLE IF NOT EXISTS task_review_logs (
    id VARCHAR(64) PRIMARY KEY,
    task_id VARCHAR(64) NOT NULL REFERENCES tasks(id) ON DELETE RESTRICT,
    reviewer_user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action VARCHAR(32) NOT NULL, -- 'APPROVE', 'REJECT'
    comments TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 15. PERFORMANCE MANAGEMENT & WARNINGS (Collections 14, 15, 16, 17: performanceEvents, performanceMonthlySummaries, performanceWarnings, performanceSettings)
CREATE TABLE IF NOT EXISTS performance_settings (
    id VARCHAR(64) PRIMARY KEY DEFAULT 'perf_cfg_default',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    score_base NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    kpi_base_default_cents BIGINT NOT NULL DEFAULT 0,
    full_attendance_bonus NUMERIC(5, 2) DEFAULT 10.00,
    kpi_rate_rules JSONB,
    task_rules JSONB,
    attendance_rules JSONB,
    warning_rules JSONB,
    updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS performance_events (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    event_type VARCHAR(64) NOT NULL,
    score_delta NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    reason TEXT,
    event_time_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS performance_warnings (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    issuer_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    reason TEXT NOT NULL,
    penalty_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    issued_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS performance_monthly_summaries (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    month VARCHAR(7) NOT NULL,
    base_score NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    task_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    attendance_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    reward_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    warning_penalty_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    manual_adjustment_score NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    final_score NUMERIC(5, 2) NOT NULL DEFAULT 100.00,
    warning_count INTEGER NOT NULL DEFAULT 0,
    kpi_base_cents BIGINT NOT NULL DEFAULT 0,
    kpi_rate NUMERIC(5, 4) NOT NULL DEFAULT 1.0000,
    kpi_payout_cents BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'calculated',
    generated_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
);

-- 16. ANNOUNCEMENTS & READS (Collections 18 & 19: announcements, announcementReads)
CREATE TABLE IF NOT EXISTS announcements (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS announcement_reads (
    id VARCHAR(64) PRIMARY KEY,
    announcement_id VARCHAR(64) NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(announcement_id, user_id)
);

-- 17. NOTIFICATIONS (Collection 8: notifications)
CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

-- 18. AUDIT LOGS (Collection 31: auditLogs) — IMMUTABLE ENTERPRISE RECORD
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    actor_user_id VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(128) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64),
    before JSONB,
    after JSONB,
    reason TEXT,
    ip VARCHAR(64),
    user_agent TEXT,
    created_at_iso TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at_iso);
