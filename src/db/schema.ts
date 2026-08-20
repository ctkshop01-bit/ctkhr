import { pgTable, text, integer, boolean, jsonb, numeric } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  role: text("role").notNull(),
  department: text("department"),
  title: text("title"),
  baseSalaryCents: integer("base_salary_cents").notNull().default(0),
  overtimeHourlyRateCents: integer("overtime_hourly_rate_cents"),
  weeklyOffDays: jsonb("weekly_off_days"),
  employmentType: text("employment_type"),
  monthlyPaidLeaveDays: integer("monthly_paid_leave_days"),
  status: text("status").notNull().default("active"),
  createdAtIso: text("created_at_iso").notNull(),
  failedLoginCount: integer("failed_login_count").default(0),
  lockedUntilIso: text("locked_until_iso"),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  ip: text("ip"),
  userAgent: text("user_agent"),
  createdAtIso: text("created_at_iso").notNull(),
  expiresAtIso: text("expires_at_iso").notNull(),
});

export const clockEvents = pgTable("clock_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  timeIso: text("time_iso").notNull(),
  photoDataUrl: text("photo_data_url"),
  locationLat: numeric("location_lat"),
  locationLng: numeric("location_lng"),
  locationAddressText: text("location_address_text"),
});

export const attendanceDaily = pgTable("attendance_daily", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dateIso: text("date_iso").notNull(),
  clockInIso: text("clock_in_iso"),
  clockOutIso: text("clock_out_iso"),
  status: text("status").notNull(),
  abnormalReason: text("abnormal_reason"),
  updatedAtIso: text("updated_at_iso"),
});

export const leaveRequests = pgTable("leave_requests", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  startIso: text("start_iso").notNull(),
  endIso: text("end_iso").notNull(),
  hours: numeric("hours").notNull(),
  reason: text("reason"),
  status: text("status").notNull(),
  reviewerId: text("reviewer_id"),
  reviewNote: text("review_note"),
  createdAtIso: text("created_at_iso").notNull(),
});

export const overtimeRequests = pgTable("overtime_requests", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  startIso: text("start_iso").notNull(),
  endIso: text("end_iso").notNull(),
  hours: numeric("hours").notNull(),
  reason: text("reason"),
  status: text("status").notNull(),
  reviewerId: text("reviewer_id"),
  reviewNote: text("review_note"),
  hourlyRateCents: integer("hourly_rate_cents").notNull(),
  overtimePayCents: integer("overtime_pay_cents").notNull(),
  createdAtIso: text("created_at_iso").notNull(),
});

export const deductionRules = pgTable("deduction_rules", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  reason: text("reason"),
  type: text("type").notNull(),
  amountCents: integer("amount_cents").notNull(),
  enabled: boolean("enabled").notNull().default(true),
});

export const payrollItems = pgTable("payroll_items", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  monthIso: text("month_iso").notNull(),
  baseSalaryCents: integer("base_salary_cents").notNull(),
  overtimePayCents: integer("overtime_pay_cents").notNull().default(0),
  paidLeaveDays: numeric("paid_leave_days").default("0"),
  unpaidLeaveDays: numeric("unpaid_leave_days").default("0"),
  unpaidLeaveDeductionCents: integer("unpaid_leave_deduction_cents").default(0),
  missingDays: integer("missing_days").default(0),
  missingDeductionCents: integer("missing_deduction_cents").default(0),
  deductionsCents: integer("deductions_cents").notNull().default(0),
  netPayCents: integer("net_pay_cents").notNull(),
  generatedAtIso: text("generated_at_iso").notNull(),
  isLocked: boolean("is_locked").default(false),
  lockedAtIso: text("locked_at_iso"),
  lockedByUserId: text("locked_by_user_id"),
  lockReason: text("lock_reason"),
});

export const payrollLineItems = pgTable("payroll_line_items", {
  id: text("id").primaryKey(),
  payrollItemId: text("payroll_item_id").notNull().references(() => payrollItems.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  monthIso: text("month_iso").notNull(),
  type: text("type").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  amountCents: integer("amount_cents").notNull(),
  isAutoCalculated: boolean("is_auto_calculated").notNull().default(true),
  adjustmentReason: text("adjustment_reason"),
  adjustedByUserId: text("adjusted_by_user_id"),
  createdAtIso: text("created_at_iso").notNull(),
  updatedAtIso: text("updated_at_iso"),
});

export const announcements = pgTable("announcements", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  pinned: boolean("pinned").notNull().default(false),
  createdAtIso: text("created_at_iso").notNull(),
});

export const announcementReads = pgTable("announcement_reads", {
  id: text("id").primaryKey(),
  announcementId: text("announcement_id").notNull().references(() => announcements.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  readAtIso: text("read_at_iso").notNull(),
});

export const tasks = pgTable("tasks", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  taskType: text("task_type").notNull().default("normal"),
  dueDateIso: text("due_date_iso").notNull(),
  requirePhoto: boolean("require_photo").default(false),
  requireLocation: boolean("require_location").default(false),
  creatorUserId: text("creator_user_id").notNull().references(() => users.id),
  status: text("status").notNull().default("open"),
  createdAtIso: text("created_at_iso").notNull(),
});

export const taskAssignees = pgTable("task_assignees", {
  id: text("id").primaryKey(),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("open"),
  submittedAtIso: text("submitted_at_iso"),
  photoDataUrl: text("photo_data_url"),
  locationLat: numeric("location_lat"),
  locationLng: numeric("location_lng"),
  locationAddressText: text("location_address_text"),
  reviewNote: text("review_note"),
  reviewedAtIso: text("reviewed_at_iso"),
  reviewerUserId: text("reviewer_user_id"),
});

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull(),
  read: boolean("read").notNull().default(false),
  type: text("type"),
  link: text("link"),
  createdAtIso: text("created_at_iso").notNull(),
});

export const leaveBalances = pgTable("leave_balances", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  yearMonthIso: text("year_month_iso").notNull(),
  grantedPaidDays: numeric("granted_paid_days").notNull().default("0"),
  usedPaidDays: numeric("used_paid_days").notNull().default("0"),
  usedUnpaidDays: numeric("used_unpaid_days").notNull().default("0"),
  remainingPaidDays: numeric("remaining_paid_days").notNull().default("0"),
  updatedAtIso: text("updated_at_iso").notNull(),
});

export const leavePolicySettings = pgTable("leave_policy_settings", {
  id: text("id").primaryKey(),
  carryoverMode: text("carryover_mode").notNull(),
  carryoverCapDays: numeric("carryover_cap_days").notNull(),
  monthlyGrantMode: text("monthly_grant_mode").notNull(),
});

export const approvalSettings = pgTable("approval_settings", {
  id: text("id").primaryKey(),
  leaveReviewerUserId: text("leave_reviewer_user_id"),
  overtimeReviewerUserId: text("overtime_reviewer_user_id"),
  attendanceReviewerUserId: text("attendance_reviewer_user_id"),
});

export const approvalLogs = pgTable("approval_logs", {
  id: text("id").primaryKey(),
  requestType: text("request_type").notNull(),
  requestId: text("request_id").notNull(),
  submitterUserId: text("submitter_user_id").notNull(),
  reviewerUserId: text("reviewer_user_id").notNull(),
  status: text("status").notNull(),
  note: text("note"),
  createdAtIso: text("created_at_iso").notNull(),
});

export const taskReviewLogs = pgTable("task_review_logs", {
  id: text("id").primaryKey(),
  taskId: text("task_id").notNull(),
  userId: text("user_id").notNull(),
  operatorUserId: text("operator_user_id").notNull(),
  action: text("action").notNull(),
  note: text("note"),
  createdAtIso: text("created_at_iso").notNull(),
});

export const performanceEvents = pgTable("performance_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dateIso: text("date_iso").notNull(),
  eventType: text("event_type").notNull(),
  scoreImpact: numeric("score_impact").notNull(),
  monetaryImpactCents: integer("monetary_impact_cents").notNull(),
  title: text("title").notNull(),
  detail: text("detail"),
  sourceType: text("source_type"),
  sourceId: text("source_id"),
  createdAtIso: text("created_at_iso").notNull(),
});

export const performanceMonthlySummaries = pgTable("performance_monthly_summaries", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  monthIso: text("month_iso").notNull(),
  baseSalaryCents: integer("base_salary_cents").notNull(),
  netKpiAdjustmentCents: integer("net_kpi_adjustment_cents").notNull(),
  finalPayableCents: integer("final_payable_cents").notNull(),
  rulePenaltyCount: integer("rule_penalty_count").notNull(),
  warningDeductionCents: integer("warning_deduction_cents").notNull(),
  evaluatedAtIso: text("evaluated_at_iso").notNull(),
});

export const performanceWarnings = pgTable("performance_warnings", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  monthIso: text("month_iso").notNull(),
  level: text("level").notNull(),
  reason: text("reason").notNull(),
  penaltyCents: integer("penalty_cents").notNull(),
  createdAtIso: text("created_at_iso").notNull(),
});

export const performanceSettings = pgTable("performance_settings", {
  id: text("id").primaryKey(),
  rules: jsonb("rules"),
  warningRules: jsonb("warning_rules"),
});

export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(),
  actorUserId: text("actor_user_id").notNull(),
  actorRole: text("actor_role"),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  ip: text("ip"),
  userAgent: text("user_agent"),
  before: jsonb("before"),
  after: jsonb("after"),
  reason: text("reason"),
  createdAtIso: text("created_at_iso").notNull(),
});
