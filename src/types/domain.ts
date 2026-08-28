export type SocialSecuritySection = "SECTION_33" | "SECTION_39" | "SECTION_40";

export interface TaxBracket {
  minNetIncomeCents: number;
  maxNetIncomeCents: number | null;
  rate: number;
  label: string;
}

export interface TaxBracketBreakdownItem {
  bracketLabel: string;
  taxableInBracketCents: number;
  rate: number;
  taxCents: number;
}

export interface ThailandTaxPolicy {
  id: string;
  taxYear: number;
  version?: number;
  name: string;
  effectiveFrom: string;
  effectiveTo?: string;
  status?: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  description?: string;
  expenseDeductionRate?: number; // 0.50 (50%)
  expenseDeductionMaximumCents?: number; // 100,000 THB = 10,000,000 satang
  standardExpenseRate?: number; // alias
  standardExpenseMaxCents?: number; // alias
  personalAllowanceCents: number; // 60,000 THB = 6,000,000 satang
  spouseAllowanceCents?: number; // 60,000 THB = 6,000,000 satang
  childAllowancePerPersonCents?: number; // 30,000 THB
  parentAllowancePerPersonCents?: number; // 30,000 THB
  maxInsuranceDeductionCents?: number;
  maxHealthInsuranceDeductionCents?: number;
  maxProvidentFundDeductionCents?: number;
  maxHomeLoanInterestDeductionCents?: number;
  taxBrackets: TaxBracket[];
  annualTaxBrackets?: TaxBracket[];
  roundingPolicy: "ROUND_HALF_UP" | "FLOOR" | "CEIL";
  withholdingMethod?: "ANNUALIZED_PROJECTION" | string;
  legalReference?: string;
  legalReviewRequired?: boolean;
  notes?: string;
  createdAtISO: string;
  updatedAtISO?: string;
}

export type SpouseTaxStatus =
  | "SINGLE"
  | "MARRIED_JOINT"
  | "MARRIED_NO_INCOME"
  | "MARRIED_NO_INCOME_SPOUSE"
  | "MARRIED_HAS_INCOME_SEPARATE"
  | "MARRIED_HAS_INCOME_SPOUSE"
  | "DIVORCED";

export type TaxSpouseStatus = SpouseTaxStatus;

export interface EmployeeTaxProfile {
  id: string;
  userId: string;
  taxId?: string; // 13-digit Thai Tax Identification Number
  taxIdNumber?: string; // alias for taxId
  taxResidentStatus?: "RESIDENT" | "NON_RESIDENT";
  personalAllowanceEligible?: boolean;
  spouseStatus?: SpouseTaxStatus;
  childrenCount?: number;
  parentsCount?: number;
  disabledDependentsCount?: number;
  lifeInsuranceDeductionCents?: number;
  healthInsuranceDeductionCents?: number;
  providentFundDeductionCents?: number;
  homeLoanInterestDeductionCents?: number;
  donationDeductionCents?: number;
  otherApprovedDeductionCents?: number;
  otherApprovedDeductionReason?: string;
  previousEmployerIncomeCents?: number;
  previousEmployerTaxWithheldCents?: number;
  previousEmployerVerifiedBy?: string;
  previousEmployerVerifiedAtISO?: string;
  verificationStatus?: "PENDING" | "VERIFIED" | "REJECTED";
  verifiedByUserId?: string;
  verifiedAtISO?: string;
  notes?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  createdAtISO?: string;
  updatedAtISO?: string;
}

export interface TaxCalculationSnapshot {
  id: string;
  taxYear: number;
  monthISO: string;
  userId: string;
  taxPolicyId: string;
  taxPolicyVersion: number;
  taxPolicySnapshot?: Partial<ThailandTaxPolicy>;
  ytdGrossTaxableIncomePriorCents: number;
  currentPeriodTaxableIncomeCents: number;
  estimatedRemainingIncomeCents: number;
  estimatedAnnualGrossIncomeCents: number;
  estimatedAnnualExpenseDeductionCents: number;
  personalAllowanceCents: number;
  additionalAllowancesCents: number;
  estimatedAnnualSsoDeductionCents: number;
  estimatedAnnualNetTaxableIncomeCents: number;
  taxBracketBreakdown: TaxBracketBreakdownItem[];
  estimatedAnnualTaxCents: number;
  ytdTaxWithheldPriorCents: number;
  currentPeriodCalculatedTaxCents: number;
  taxReviewRequired?: boolean;
  taxReviewReason?: string;
  createdAtISO: string;
}

export interface SocialSecurityPolicy {
  id: string;
  name: string;
  country: "TH";
  scheme: "SSO";
  section: SocialSecuritySection;
  employeeRate: number;
  employerRate: number;
  minimumWageBaseCents: number;
  maximumWageBaseCents: number;
  effectiveFrom: string;
  effectiveTo?: string;
  isTemporaryReduction?: boolean;
  companyId?: string;
  branchId?: string;
  description?: string;
  legalReviewRequired?: boolean;
  legalReviewNote?: string;
  createdAtISO: string;
  updatedAtISO?: string;
}

export type UserRole = "owner" | "admin" | "accountant" | "employee" | "manager";

export type UserStatus = "active" | "inactive" | "probation" | "suspended" | "resigned" | "terminated";

export type EmploymentType = "regular" | "probation" | "temporary" | "part_time";

export type GenderType = "male" | "female" | "other";

export type OtMethodType = "default" | "override";

export type PaymentMethodType = "bank_transfer" | "cash";

export interface SalaryHistoryItem {
  id: string;
  effectiveDate: string; // YYYY-MM-DD
  baseSalaryCents: number;
  overtimeHourlyRateCents?: number;
  otMethod?: OtMethodType;
  changeReason?: string;
  createdAtISO: string;
  createdBy?: string;
}

export interface PublicUser {
  id: string;
  username: string;
  name: string; // Display name / Thai name fallback
  role: UserRole;
  department?: string;
  title?: string;
  baseSalaryCents: number;
  overtimeHourlyRateCents?: number;
  otMethod?: OtMethodType;
  weeklyOffDays?: number[];
  employmentType?: EmploymentType;
  monthlyPaidLeaveDays?: number;
  employmentStartDate?: string;
  status: UserStatus;
  
  // Master Profile - Basic Info
  employeeNo?: string;
  nameTh?: string;
  nameZh?: string;
  nameEn?: string;
  nickname?: string;
  gender?: GenderType;
  birthDate?: string;
  nationality?: string;
  photoUrl?: string;

  // Master Profile - Employment Info
  company?: string;
  workLocation?: string;
  directReportTo?: string;
  probationEndDate?: string;
  lastWorkDate?: string;
  terminationDate?: string;
  terminationReason?: string;
  assignedShiftId?: string;
  assignedShiftName?: string;

  // Master Profile - Payroll & Statutory
  paymentMethod?: PaymentMethodType;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  taxId?: string;
  salaryHistory?: SalaryHistoryItem[];

  // Master Profile - Contact Info
  phone?: string;
  email?: string;
  lineId?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactRelation?: string;
  emergencyContactPhone?: string;

  // SSO Settings
  socialSecurityEnabled?: boolean;
  socialSecuritySection?: SocialSecuritySection;
  socialSecurityNumber?: string;
  socialSecurityEffectiveFrom?: string;
  socialSecurityEffectiveTo?: string;
  primaryAttendanceLocationId?: string;
  allowedAttendanceLocationIds?: string[];
  createdAtISO: string;
  failedLoginCount?: number;
  lockedUntilISO?: string;
  mustChangePasswordOnFirstLogin?: boolean;
}

export interface User extends PublicUser {
  passwordHash?: string;
}

export interface AttendanceLocation {
  id: string;
  companyId?: string;
  branchId?: string;
  name: string;
  code: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  maxAccuracyMeters: number;
  isActive: boolean;
  address?: string;
  description?: string;
  createdAtISO: string;
  updatedAtISO?: string;
}

export interface AuditLogItem {
  id: string;
  actorUserId?: string;
  actorRole?: UserRole | "system";
  action: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  ip?: string;
  userAgent?: string;
  createdAtISO: string;
}

export interface Session {
  id: string;
  tokenHash: string;
  userId: string;
  role: UserRole;
  createdAtISO: string;
  lastSeenAtISO: string;
  expiresAtISO: string;
  revokedAt?: boolean;
  revokedAtISO?: string;
  ip?: string;
  userAgent?: string;
}

export interface WorkLocationSettings {
  enabled: boolean;
  lat: number;
  lng: number;
  allowedRadiusMeters: number;
  maxAccuracyMeters: number;
}

export type ClockType = "in" | "out" | "ot_start" | "ot_end";

export interface GeoLocation {
  lat: number;
  lng: number;
  accuracy?: number;
  addressText?: string;
}

export interface ClockEvent {
  id: string;
  userId: string;
  type: ClockType;
  timeISO: string;
  location?: GeoLocation;
  photoDataUrl?: string;
  attendanceLocationId?: string;
  locationNameSnapshot?: string;
  locationLatitudeSnapshot?: number;
  locationLongitudeSnapshot?: number;
  locationRadiusMetersSnapshot?: number;
  employeeLatitude?: number;
  employeeLongitude?: number;
  distanceMeters?: number;
  gpsAccuracyMeters?: number;
  serverTimestamp?: string;
}

export type AttendanceStatus =
  | "normal"
  | "late"
  | "early_leave"
  | "missing"
  | "leave"
  | "overtime";

export interface DailyAttendance {
  id: string;
  userId: string;
  dateISO: string;
  clockInISO?: string;
  clockOutISO?: string;
  status: AttendanceStatus;
  abnormalReason?: string;
  confirmed?: boolean;
  scheduledStartHM?: string;
  scheduledEndHM?: string;
  lateMinutes?: number;
  earlyLeaveMinutes?: number;
  regularMinutes?: number;
  otMinutes?: number;
}

export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled" | "cancellation_requested";

export type LeaveType =
  | "annual"
  | "sick"
  | "personal"
  | "temporary"
  | "unpaid"
  | "maternity"
  | "paternity"
  | "bereavement"
  | "other";

export type LeavePaidStatus = "paid" | "unpaid";

export type LeaveDurationMode = "DAY" | "HALF_DAY" | "HOURLY";
export type LeaveHalfDayPeriod = "AM" | "PM";

export interface LeaveRequest {
  id: string;
  userId: string;
  employeeId?: string;
  leaveType: LeaveType;
  durationMode?: LeaveDurationMode;
  halfDayPeriod?: LeaveHalfDayPeriod;
  startDate?: string;
  endDate?: string;
  startISO: string;
  endISO: string;
  startTime?: string | null;
  endTime?: string | null;
  durationMinutes: number;
  durationDays: number;
  hours: number;
  paidStatus: LeavePaidStatus;
  paidMinutes?: number;
  unpaidMinutes?: number;
  reason: string;
  attachment?: string | null;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentSize?: number | null;
  status: RequestStatus;
  reviewerId?: string;
  reviewedBy?: string;
  reviewNote?: string;
  submittedAt?: string;
  createdAtISO: string;
  reviewedAtISO?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  cancellationReason?: string;
  cancellationRequestedAt?: string;
  cancellationApprovedBy?: string;
  cancellationApprovedAt?: string;
  cancellationRejectNote?: string;
  cancellationRejectedAt?: string;
  reversalReason?: string;
  ledgerTransactionId?: string;
}

export type LeaveTransactionType =
  | "OPENING"
  | "ACCRUAL"
  | "USAGE"
  | "REVERSAL"
  | "ADJUSTMENT"
  | "CARRY_FORWARD"
  | "EXPIRATION"
  | "CASH_OUT";

export interface LeaveTransactionItem {
  id: string;
  userId: string;
  leaveType: LeaveType;
  transactionType: LeaveTransactionType;
  amountMinutes: number;
  amountDays: number;
  leaveRequestId?: string;
  originalLeaveRequestId?: string;
  reversalReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  note?: string;
  createdAtISO: string;
  createdBy: string;
}

export interface OvertimeRequest {
  id: string;
  userId: string;
  startISO: string;
  endISO: string;
  hours: number;
  actualMinutes?: number;
  originalMinutes?: number;
  approvedMinutes?: number;
  hourlyRateCents: number;
  overtimePayCents: number;
  reason: string;
  status: RequestStatus;
  reviewerId?: string;
  reviewNote?: string;
  adjustedBy?: string;
  adjustedAt?: string;
  adjustmentReason?: string;
  createdAtISO: string;
  reviewedAtISO?: string;
}

export type PayrollRunStatus = "DRAFT" | "CALCULATED" | "REVIEWED" | "APPROVED" | "LOCKED" | "PAID";

export interface PayrollRun {
  id: string;
  monthISO: string;
  version: number;
  status: PayrollRunStatus;
  calculatedAtISO?: string;
  calculatedByUserId?: string;
  reviewedAtISO?: string;
  reviewedByUserId?: string;
  approvedAtISO?: string;
  approvedByUserId?: string;
  lockedAtISO?: string;
  lockedByUserId?: string;
  lockReason?: string;
  paidAtISO?: string;
  paidByUserId?: string;
  totalEmployees?: number;
  totalGrossCents?: number;
  totalDeductionsCents?: number;
  totalNetPayCents?: number;
  createdAtISO: string;
  updatedAtISO?: string;
}

export interface DeductionRule {
  id: string;
  name: string;
  reason?: string;
  type: "late" | "missing" | "custom";
  amountCents: number;
  enabled: boolean;
}

export type PayrollLineItemType =
  | "BASE_SALARY"
  | "OVERTIME_PAY"
  | "UNUSED_LEAVE_ALLOWANCE"
  | "ATTENDANCE_ALLOWANCE"
  | "BONUS"
  | "OTHER_ALLOWANCE"
  | "OTHER_EARNING"
  | "LATE_DEDUCTION"
  | "EARLY_LEAVE_DEDUCTION"
  | "TEMPORARY_LEAVE_DEDUCTION"
  | "UNPAID_LEAVE_DEDUCTION"
  | "ABSENCE_DEDUCTION"
  | "SOCIAL_SECURITY_EMPLOYEE"
  | "PERSONAL_INCOME_TAX_WITHHOLDING"
  | "TAX_ADJUSTMENT"
  | "TAX_ALLOWANCE"
  | "OTHER_DEDUCTION";

export type PayrollLineItemCategory =
  | "EARNING"
  | "ALLOWANCE"
  | "DEDUCTION"
  | "SOCIAL_SECURITY"
  | "TAX"
  | "earnings"
  | "deductions";

export interface PayrollAttendancePolicy {
  lateDeductionMode: "NO_DEDUCTION" | "PER_MINUTE" | "CUSTOM_RATE" | "FIXED_PER_OCCURRENCE";
  lateRatePerMinuteCents?: number;
  earlyLeaveDeductionMode: "NO_DEDUCTION" | "PER_MINUTE" | "CUSTOM_RATE" | "FIXED_PER_OCCURRENCE";
  earlyLeaveRatePerMinuteCents?: number;
  absenceDeductionMode: "DAILY_SALARY" | "CUSTOM_RATE";
  absenceDeductionFormula?: string;
  unpaidLeaveDeductionMode: "DAILY_SALARY" | "CUSTOM_RATE";
  otHourlyRateThb?: number;
  otHourlyRateCents?: number;
}

export interface PayrollLineItem {
  id: string;
  payrollRunId?: string;
  payrollItemId: string;
  userId: string;
  employeeId?: string;
  monthISO: string;
  type: PayrollLineItemType;
  category: PayrollLineItemCategory;
  title: string;
  description?: string;
  quantity?: number;
  unit?: "MINUTE" | "HOUR" | "DAY" | "MONTH" | "FIXED" | string;
  rate?: number;
  multiplier?: number;
  amount?: number;
  amountCents: number;
  sourceType?: "BASE_SALARY" | "OVERTIME" | "ATTENDANCE" | "LEAVE" | "LEAVE_LEDGER" | "MANUAL" | "POLICY";
  sourceId?: string;
  isAutomatic: boolean;
  isAutoCalculated?: boolean;
  isManual: boolean;
  manualReason?: string;
  adjustmentReason?: string;
  policyVersion?: string;
  calculationMetadata?: Record<string, unknown> | string;
  createdBy?: string;
  approvedBy?: string;
  adjustedByUserId?: string;
  originalAmountCents?: number;
  createdAtISO: string;
  updatedAtISO?: string;
}

export interface PayrollItem {
  id: string;
  payrollRunId?: string;
  userId: string;
  monthISO: string;
  status?: PayrollRunStatus;
  baseSalaryCents: number;
  baseSalarySnapshot?: number;
  salaryPolicyVersion?: string;
  effectiveSalaryRecordId?: string;
  overtimePayCents: number;
  approvedOtMinutes?: number;
  allowancesCents?: number;
  grossEarningsCents?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  unpaidLeaveDeductionCents?: number;
  missingDays?: number;
  missingDeductionCents?: number;
  lateMinutes?: number;
  lateDeductionCents?: number;
  earlyLeaveMinutes?: number;
  earlyLeaveDeductionCents?: number;
  tempLeaveUnpaidMinutes?: number;
  tempLeaveDeductionCents?: number;
  socialSecurityEmployeeCents?: number;
  socialSecurityEmployerCents?: number;
  socialSecurityWageBaseCents?: number;
  socialSecurityEligibleWageCents?: number;
  socialSecurityPolicyId?: string;
  socialSecurityPolicySnapshot?: Partial<SocialSecurityPolicy>;
  taxWithholdingCents?: number;
  taxPolicyId?: string;
  taxPolicySnapshot?: Partial<ThailandTaxPolicy>;
  taxCalculationSnapshot?: TaxCalculationSnapshot;
  deductionsCents: number;
  netPayCents: number;
  paymentDate?: string | null;
  reviewRequired?: boolean;
  reviewReason?: string;
  generatedAtISO: string;
  isLocked?: boolean;
  lockedAtISO?: string;
  lockedByUserId?: string;
  lockReason?: string;
  lineItems?: PayrollLineItem[];
}

export type CompanyBranchType = "HEADQUARTERS" | "BRANCH";

export interface CompanyProfile {
  id?: string;
  companyNameTh: string;
  companyNameZh: string;
  companyNameEn: string;
  taxId: string;
  branchType: CompanyBranchType;
  branchNumber?: string;
  branchNameTh?: string;
  branchNameZh?: string;
  registeredAddressTh: string;
  registeredAddressZh: string;
  phone: string;
  email: string;
  website?: string;
  companyLogo?: string;
  logoUrl?: string;
  socialSecurityEmployerNumber?: string;
  updatedAtISO?: string;
  updatedByUserId?: string;
}

export type PayslipStatus = "PREVIEW" | "DRAFT" | "ISSUED" | "VOIDED" | "SUPERSEDED";

export interface PayslipCompanySnapshot {
  name: string;
  nameTh?: string;
  nameEn?: string;
  taxId?: string;
  address?: string;
  addressTh?: string;
  branchName?: string;
  branchNameTh?: string;
  branchNumber?: string;
  branchType?: CompanyBranchType;
  phone?: string;
  email?: string;
  website?: string;
  logoUrl?: string;
  socialSecurityEmployerNumber?: string;
}

export interface PayslipEmployeeSnapshot {
  userId: string;
  employeeCode: string;
  name: string;
  department?: string;
  position?: string;
  branchName?: string;
  socialSecurityNumberMasked?: string;
  taxIdMasked?: string;
  bankAccountMasked?: string;
}

export interface PayslipAttendanceDetailSnapshot {
  totalLateMinutes?: number;
  lateCount?: number;
  lateDeductionCents?: number;
  totalEarlyLeaveMinutes?: number;
  earlyLeaveCount?: number;
  earlyLeaveDeductionCents?: number;
  tempLeaveTotalMinutes?: number;
  tempLeavePaidMinutes?: number;
  tempLeaveUnpaidMinutes?: number;
  tempLeaveDeductionCents?: number;
  unpaidLeaveDays?: number;
  unpaidLeaveDeductionCents?: number;
  missingDays?: number;
  missingDeductionCents?: number;
}

export interface PayslipOvertimeDetailItem {
  id: string;
  dateISO: string;
  startHM: string;
  endHM: string;
  actualMinutes: number;
  approvedMinutes: number;
  rateCentsPerHour: number;
  amountCents: number;
  reason?: string;
}

export interface PayslipItem {
  id: string;
  payslipNumber: string;
  payrollRunId?: string;
  payrollItemId: string;
  payrollVersion: number;
  monthISO: string;
  userId: string;
  status: PayslipStatus;
  companySnapshot: PayslipCompanySnapshot;
  employeeSnapshot: PayslipEmployeeSnapshot;
  
  // Authoritative figures from Payroll
  baseSalaryCents: number;
  overtimePayCents: number;
  allowancesCents: number;
  grossEarningsCents: number;
  deductionsCents: number;
  netPayCents: number;
  
  // Line items
  earnings: PayrollLineItem[];
  deductions: PayrollLineItem[];
  
  // Attendance & Overtime details
  approvedOtMinutes: number;
  overtimeHourlyRateCents: number;
  overtimeDetails?: PayslipOvertimeDetailItem[];
  attendanceDetails?: PayslipAttendanceDetailSnapshot;
  
  // SSO Contribution snapshot
  socialSecurityEmployeeCents: number;
  socialSecurityEmployerCents: number;
  socialSecurityWageBaseCents?: number;
  socialSecurityPolicySnapshot?: Partial<SocialSecurityPolicy>;
  
  // Tax calculation snapshot
  taxWithholdingCents: number;
  taxPolicySnapshot?: Partial<ThailandTaxPolicy>;
  taxCalculationSnapshot?: TaxCalculationSnapshot;
  
  // Issuance & Lifecycle
  isOfficial: boolean;
  paymentDate?: string | null;
  issuedAtISO?: string;
  issuedByUserId?: string;
  voidedAtISO?: string;
  voidedByUserId?: string;
  voidReason?: string;
  supersededAtISO?: string;
  supersededByPayslipId?: string;
  supersededReason?: string;
  
  createdAtISO: string;
  updatedAtISO?: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  createdAtISO: string;
}

export interface AnnouncementRead {
  id: string;
  announcementId: string;
  userId: string;
  readAtISO: string;
}

export type TaskStatus = "open" | "submitted" | "confirmed" | "returned" | "overdue" | "closed";

export type TaskType = "same_day" | "normal";

export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  dueAtISO?: string;
  status: TaskStatus;
  taskType?: TaskType;
  submittedAtISO?: string;
  submittedByUserId?: string;
  confirmedAtISO?: string;
  confirmedByUserId?: string;
  returnCount?: number;
  lastReturnedAtISO?: string;
  lastReturnReason?: string;
  includeInPerformance?: boolean;
  performanceEvaluated?: boolean;
  createdAtISO: string;
}

export interface TaskAssignee {
  id: string;
  taskId: string;
  userId: string;
}

export type NotificationType = "leave_reviewed" | "overtime_reviewed" | "attendance_confirmed" | "announcement_published" | "task_created";

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedType: "leave" | "overtime" | "attendance" | "announcement" | "task";
  relatedId: string;
  isRead: boolean;
  createdAtISO: string;
}

export interface LeaveBalanceItem {
  userId: string;
  month: string;
  grantedDays: number;
  carriedDays: number;
  usedPaidDays: number;
  usedUnpaidDays: number;
  expiredDays: number;
  closingBalanceDays: number;
}

export interface LeavePolicySettings {
  carryoverMode: "none" | "full" | "capped";
  carryoverCapDays: number;
  monthlyGrantMode: "employee_field";
}

export interface ApprovalSettings {
  leaveReviewerUserId: string | null;
  overtimeReviewerUserId: string | null;
  attendanceReviewerUserId: string | null;
}

export interface ApprovalLogItem {
  id: string;
  requestType: "leave" | "overtime" | "attendance";
  requestId: string;
  submitterUserId: string;
  reviewerUserId: string;
  decision: "approved" | "rejected" | "confirmed";
  note: string;
  createdAtISO: string;
}

export interface TaskReviewLogItem {
  id: string;
  taskId: string;
  userId: string;
  action: "submit" | "confirm" | "return";
  fromStatus: TaskStatus;
  toStatus: TaskStatus;
  operatorUserId: string;
  operatorRole: UserRole;
  reason?: string;
  createdAtISO: string;
}

export interface PerformanceEventItem {
  id: string;
  userId: string;
  date: string;
  month: string;
  category: "task" | "attendance" | "reward" | "warning" | "manual_adjustment";
  eventType: string;
  scoreDelta: number;
  warningDelta: number;
  sourceType: "task" | "attendance" | "system" | "manual";
  sourceId: string;
  title: string;
  detail: string;
  createdAtISO: string;
  createdBy: string;
  isReverted?: boolean;
  revertedAtISO?: string;
  revertReason?: string;
}

export interface PerformanceWarningItem {
  id: string;
  userId: string;
  month: string;
  warningType: "late" | "early_leave" | "task_unfinished";
  triggerCount: number;
  threshold: number;
  sourceEventIds: string[];
  createdAtISO: string;
  resolved: boolean;
  resolvedAtISO?: string;
  note?: string;
}

export interface PerformanceMonthlySummaryItem {
  id: string;
  userId: string;
  month: string;
  baseScore: number;
  taskScore: number;
  attendanceScore: number;
  rewardScore: number;
  warningPenaltyScore: number;
  manualAdjustmentScore: number;
  finalScore: number;
  warningCount: number;
  kpiBaseCents: number;
  kpiRate: number;
  kpiPayoutCents: number;
  generatedAtISO: string;
  status: "draft" | "finalized";
}

export interface PerformanceSettings {
  enabled: boolean;
  scoreBase: number;
  kpiBaseDefaultCents: number;
  fullAttendanceBonus: number;
  kpiRateRules: Array<{ minScore: number; rate: number }>;
  taskRules: {
    allCompletedBonus: number;
    unfinishedTier1Penalty: number;
    unfinishedTier2Penalty: number;
    unfinishedTier3Penalty: number;
    afterClockOutPenalty: number;
    returnPenalty: number;
    multiReturnExtraPenalty: number;
  };
  attendanceRules: {
    latePenalty: number;
    seriousLatePenalty: number;
    earlyLeavePenalty: number;
    seriousEarlyLeavePenalty: number;
    missingPunchPenalty: number;
  };
  warningRules: {
    lateThreshold: number;
    earlyLeaveThreshold: number;
    taskUnfinishedThreshold: number;
    secondWarningPenalty: number;
    thirdWarningPenalty: number;
  };
}

export interface BranchAttendancePolicy {
  branchId: string;
  branchName: string;
  faceVerificationRequired: boolean;
}

export interface AttendancePolicySettings {
  faceVerificationRequired: boolean;
  branchPolicies?: BranchAttendancePolicy[];
}

export type ScheduleRequestType = "shift_change" | "rest_day_change";
export type ScheduleRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface ShiftScheduleItem {
  id: string;
  userId: string;
  shiftName: string;
  startTimeHM: string;
  endTimeHM: string;
  breakStartHM?: string;
  breakEndHM?: string;
  weeklyOffDays?: number[];
  effectiveFrom: string;
  effectiveTo?: string;
  createdAtISO: string;
  createdBy: string;
}

export interface CompanyShiftConfig {
  enabled: boolean;
  defaultShift?: {
    id: string;
    shiftName: string;
    startTimeHM: string;
    endTimeHM: string;
    breakStartHM?: string;
    breakEndHM?: string;
    lateGraceMinutes?: number;
    isActive: boolean;
  };
}

export interface ShiftChangeRequest {
  id: string;
  employeeId: string;
  requestType: ScheduleRequestType;
  currentShift?: string;
  requestedShift?: string;
  currentRestDay?: number[];
  requestedRestDay?: number[];
  effectiveDate: string;
  reason: string;
  status: ScheduleRequestStatus;
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface HandbookSection {
  id: string;
  title: string;
  titleTh: string;
  content: string;
  contentTh: string;
}

export type HandbookVersionStatus = "ACTIVE" | "ARCHIVED" | "DRAFT";

export interface HandbookVersion {
  id: string;
  version: string;
  status: "ACTIVE" | "ARCHIVED";
  effectiveDate: string;
  changeSummary: string;
  changeSummaryTh?: string;
  sections: HandbookSection[];
  publishedAtISO: string;
  publishedBy: string;
  publishedByUserId?: string;
  createdAtISO?: string;
}

export interface HandbookDraft {
  version: string;
  effectiveDate: string;
  changeSummary: string;
  changeSummaryTh?: string;
  sections: HandbookSection[];
  updatedAtISO: string;
  updatedByUserId?: string;
}

export interface HandbookAcknowledgement {
  id: string;
  userId: string;
  employeeId?: string;
  handbookVersionId: string;
  handbookVersion: string;
  acknowledgedAtISO: string;
  ip?: string;
  userAgent?: string;
}

export interface AppDb {
  /** PostgreSQL optimistic-lock revision. Required for authoritative PG writes. */
  persistenceRevision?: number;
  users: User[];
  clockEvents: ClockEvent[];
  attendanceDaily: DailyAttendance[];
  leaveRequests: LeaveRequest[];
  overtimeRequests: OvertimeRequest[];
  deductionRules: DeductionRule[];
  payrollRuns?: PayrollRun[];
  payrollAttendancePolicy?: PayrollAttendancePolicy;
  payrollItems: PayrollItem[];
  payrollLineItems?: PayrollLineItem[];
  announcements: Announcement[];
  announcementReads: AnnouncementRead[];
  tasks: TaskItem[];
  taskAssignees: TaskAssignee[];
  notifications: NotificationItem[];
  leaveBalances: LeaveBalanceItem[];
  leaveTransactions?: LeaveTransactionItem[];
  leavePolicySettings: LeavePolicySettings;
  approvalSettings: ApprovalSettings;
  approvalLogs: ApprovalLogItem[];
  taskReviewLogs: TaskReviewLogItem[];
  performanceEvents: PerformanceEventItem[];
  performanceMonthlySummaries: PerformanceMonthlySummaryItem[];
  performanceWarnings: PerformanceWarningItem[];
  performanceSettings: PerformanceSettings;
  socialSecurityPolicies?: SocialSecurityPolicy[];
  thailandTaxPolicies?: ThailandTaxPolicy[];
  employeeTaxProfiles?: EmployeeTaxProfile[];
  payslipItems?: PayslipItem[];
  attendancePolicySettings?: AttendancePolicySettings;
  shiftSchedules?: ShiftScheduleItem[];
  companyShiftConfig?: CompanyShiftConfig;
  shiftChangeRequests?: ShiftChangeRequest[];
  handbookVersions?: HandbookVersion[];
  handbookDraft?: HandbookDraft | null;
  handbookAcknowledgements?: HandbookAcknowledgement[];
  auditLogs?: AuditLogItem[];
  sessions?: Session[];
  workLocation?: WorkLocationSettings;
  attendanceLocations?: AttendanceLocation[];
  companyProfile?: CompanyProfile;
}
