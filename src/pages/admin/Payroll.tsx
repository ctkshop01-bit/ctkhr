import { useMemo, useState } from "react";
import {
  Download,
  Calculator,
  Settings2,
  Trash2,
  Plus,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Coins,
  ShieldCheck,
  Send,
  Edit2,
  Building2,
  Receipt,
  Calendar,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Dialog from "@/components/ui/Dialog";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useDbStore } from "@/stores/dbStore";
import { formatTHBFromCents, formatLocalizedMonth, toMonthISO } from "@/utils/core";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";
import type {
  PayrollLineItemCategory,
  PayrollLineItemType,
  PayrollLineItem,
  PayrollAttendancePolicy,
  SocialSecurityPolicy,
  SocialSecuritySection,
  ThailandTaxPolicy,
} from "@/types/domain";
import { DEFAULT_SSO_POLICIES } from "@/stores/socialSecurityPolicy";
import { DEFAULT_TAX_POLICIES } from "@/stores/thailandTaxPolicy";
import PayslipDocument from "@/components/payroll/PayslipDocument";
import { buildPayslipSnapshot, companyProfileToSnapshot } from "@/stores/payslipModel";
import type { PayslipItem } from "@/types/domain";

const LINE_ITEM_CONFIGS: { type: PayrollLineItemType; key: string; category: PayrollLineItemCategory }[] = [
  { type: "BASE_SALARY", key: "admin.payroll.lineType.BASE_SALARY", category: "EARNING" },
  { type: "OVERTIME_PAY", key: "admin.payroll.lineType.OVERTIME_PAY", category: "EARNING" },
  { type: "UNUSED_LEAVE_ALLOWANCE", key: "admin.payroll.lineType.UNUSED_LEAVE_ALLOWANCE", category: "ALLOWANCE" },
  { type: "ATTENDANCE_ALLOWANCE", key: "admin.payroll.lineType.ATTENDANCE_ALLOWANCE", category: "ALLOWANCE" },
  { type: "OTHER_ALLOWANCE", key: "admin.payroll.lineType.OTHER_ALLOWANCE", category: "ALLOWANCE" },
  { type: "LATE_DEDUCTION", key: "admin.payroll.lineType.LATE_DEDUCTION", category: "DEDUCTION" },
  { type: "EARLY_LEAVE_DEDUCTION", key: "admin.payroll.lineType.EARLY_LEAVE_DEDUCTION", category: "DEDUCTION" },
  { type: "TEMPORARY_LEAVE_DEDUCTION", key: "admin.payroll.lineType.TEMPORARY_LEAVE_DEDUCTION", category: "DEDUCTION" },
  { type: "UNPAID_LEAVE_DEDUCTION", key: "admin.payroll.lineType.UNPAID_LEAVE_DEDUCTION", category: "DEDUCTION" },
  { type: "ABSENCE_DEDUCTION", key: "admin.payroll.lineType.ABSENCE_DEDUCTION", category: "DEDUCTION" },
  { type: "SOCIAL_SECURITY_EMPLOYEE", key: "admin.payroll.lineType.SOCIAL_SECURITY_EMPLOYEE", category: "DEDUCTION" },
  { type: "PERSONAL_INCOME_TAX_WITHHOLDING", key: "admin.payroll.lineType.PERSONAL_INCOME_TAX_WITHHOLDING", category: "DEDUCTION" },
  { type: "TAX_ADJUSTMENT", key: "admin.payroll.lineType.TAX_ADJUSTMENT", category: "DEDUCTION" },
  { type: "OTHER_DEDUCTION", key: "admin.payroll.lineType.OTHER_DEDUCTION", category: "DEDUCTION" },
];

export default function AdminPayroll() {
  const db = useDbStore();
  const t = useT();
  const { lang } = useI18nStore();
  const [monthISO, setMonthISO] = useState(toMonthISO(new Date()));
  const localizedMonth = useMemo(() => formatLocalizedMonth(monthISO, lang), [monthISO, lang]);
  const [openPolicyModal, setOpenPolicyModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  // Line item add state
  const [showAddLineItem, setShowAddLineItem] = useState(false);
  const [lineType, setLineType] = useState<PayrollLineItemType>("OTHER_ALLOWANCE");
  const [lineTitle, setLineTitle] = useState("");
  const [lineAmount, setLineAmount] = useState("0");
  const [lineReason, setLineReason] = useState("");

  // Line item edit state
  const [editingLineItem, setEditingLineItem] = useState<PayrollLineItem | null>(null);
  const [editLineAmount, setEditLineAmount] = useState("0");
  const [editLineReason, setEditLineReason] = useState("");

  // Cash out leave state
  const [showCashOutModal, setShowCashOutModal] = useState(false);
  const [cashOutDays, setCashOutDays] = useState("1");
  const [cashOutReason, setCashOutReason] = useState(t("admin.payroll.cashOutDefaultReason"));

  // Lock dialog state
  const [showLockDialog, setShowLockDialog] = useState(false);
  const [lockReasonInput, setLockReasonInput] = useState(t("admin.payroll.lockReasonDefault"));

  // Unlock dialog state
  const [showUnlockDialog, setShowUnlockDialog] = useState(false);
  const [unlockReasonInput, setUnlockReasonInput] = useState(t("admin.payroll.unlockReasonDefault"));

  // Review & Approve dialogs
  const [showReviewDialog, setShowReviewDialog] = useState(false);
  const [reviewNoteInput, setReviewNoteInput] = useState(t("admin.payroll.reviewNoteDefault"));

  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [approveNoteInput, setApproveNoteInput] = useState(t("admin.payroll.approveNoteDefault"));

  const [showPayDialog, setShowPayDialog] = useState(false);
  const [payNoteInput, setPayNoteInput] = useState(t("admin.payroll.payNoteDefault"));

  // Policy form state
  const [policyLateMode, setPolicyLateMode] = useState<"NO_DEDUCTION" | "PER_MINUTE" | "CUSTOM_RATE" | "FIXED_PER_OCCURRENCE">(
    db.payrollAttendancePolicy?.lateDeductionMode || "PER_MINUTE"
  );
  const [policyLateRate, setPolicyLateRate] = useState<string>(
    String((db.payrollAttendancePolicy?.lateRatePerMinuteCents ?? 50) / 100)
  );
  const [policyEarlyMode, setPolicyEarlyMode] = useState<"NO_DEDUCTION" | "PER_MINUTE" | "CUSTOM_RATE" | "FIXED_PER_OCCURRENCE">(
    db.payrollAttendancePolicy?.earlyLeaveDeductionMode || "PER_MINUTE"
  );
  const [policyEarlyRate, setPolicyEarlyRate] = useState<string>(
    String((db.payrollAttendancePolicy?.earlyLeaveRatePerMinuteCents ?? 50) / 100)
  );

  // Social Security Policy Modal State
  const [openSsoModal, setOpenSsoModal] = useState(false);
  const [showAddSsoVersion, setShowAddSsoVersion] = useState(false);

  // Payslip Preview Modal State
  const [previewPayslipItem, setPreviewPayslipItem] = useState<PayslipItem | null>(null);
  const [openPayslipModal, setOpenPayslipModal] = useState(false);
  const [batchIssuing, setBatchIssuing] = useState(false);
  const [ssoFormId, setSsoFormId] = useState(`sso_th_sec33_${Date.now()}`);
  const [ssoFormName, setSsoFormName] = useState("Thailand Social Security Section 33");
  const [ssoFormSection, setSsoFormSection] = useState<SocialSecuritySection>("SECTION_33");
  const [ssoFormEmployeeRate, setSsoFormEmployeeRate] = useState("5");
  const [ssoFormEmployerRate, setSsoFormEmployerRate] = useState("5");
  const [ssoFormMinBase, setSsoFormMinBase] = useState("1650");
  const [ssoFormMaxBase, setSsoFormMaxBase] = useState("17500");
  const [ssoFormEffectiveFrom, setSsoFormEffectiveFrom] = useState("2026-01-01");
  const [ssoFormEffectiveTo, setSsoFormEffectiveTo] = useState("");
  const [ssoFormIsTemp, setSsoFormIsTemp] = useState(false);
  const [ssoFormDesc, setSsoFormDesc] = useState("");
  const [ssoSaving, setSsoSaving] = useState(false);
  const [ssoError, setSsoError] = useState("");

  const ssoPolicies = db.socialSecurityPolicies && db.socialSecurityPolicies.length > 0 ? db.socialSecurityPolicies : DEFAULT_SSO_POLICIES;

  // Thailand PIT Tax Policy Modal State
  const [openTaxModal, setOpenTaxModal] = useState(false);
  const [showAddTaxVersion, setShowAddTaxVersion] = useState(false);
  const [taxFormId, setTaxFormId] = useState(`th_pit_${Date.now()}`);
  const [taxFormName, setTaxFormName] = useState("Thailand Personal Income Tax 2026");
  const [taxFormYear, setTaxFormYear] = useState("2026");
  const [taxFormExpenseRate, setTaxFormExpenseRate] = useState("50");
  const [taxFormExpenseMax, setTaxFormExpenseMax] = useState("100000");
  const [taxFormPersonalAllowance, setTaxFormPersonalAllowance] = useState("60000");
  const [taxFormSpouseAllowance, setTaxFormSpouseAllowance] = useState("60000");
  const [taxFormChildAllowance, setTaxFormChildAllowance] = useState("30000");
  const [taxFormParentAllowance, setTaxFormParentAllowance] = useState("30000");
  const [taxFormEffectiveFrom, setTaxFormEffectiveFrom] = useState("2026-01-01");
  const [taxFormDesc, setTaxFormDesc] = useState("");
  const [taxSaving, setTaxSaving] = useState(false);
  const [taxError, setTaxError] = useState("");

  const taxPolicies = db.thailandTaxPolicies && db.thailandTaxPolicies.length > 0 ? db.thailandTaxPolicies : DEFAULT_TAX_POLICIES;

  const items = useMemo(() => db.payrollItems.filter(p => p.monthISO === monthISO), [db.payrollItems, monthISO]);
  const employees = useMemo(() => db.users.filter(u => u.role === "employee"), [db.users]);
  const nameOf = (id: string) => employees.find(u => u.id === id)?.name ?? "—";
  const openItem = useMemo(() => (editId ? items.find(p => p.id === editId) : undefined), [editId, items]);

  const currentRun = useMemo(() => db.payrollRuns?.find(r => r.monthISO === monthISO), [db.payrollRuns, monthISO]);
  const runStatus = currentRun?.status || (items.length > 0 ? (items.every(i => i.isLocked) ? "LOCKED" : "CALCULATED") : "DRAFT");

  const negativeNetPayCount = useMemo(() => items.filter(i => i.netPayCents < 0 || i.reviewRequired).length, [items]);

  const totalGross = useMemo(() => items.reduce((s, i) => s + (i.grossEarningsCents || i.baseSalaryCents + i.overtimePayCents + (i.allowancesCents || 0)), 0), [items]);
  const totalDeductions = useMemo(() => items.reduce((s, i) => s + (i.deductionsCents || 0), 0), [items]);
  const totalNet = useMemo(() => items.reduce((s, i) => s + (i.netPayCents || 0), 0), [items]);
  const totalSsoEmployee = useMemo(() => items.reduce((s, i) => s + (i.socialSecurityEmployeeCents || 0), 0), [items]);
  const totalSsoEmployer = useMemo(() => items.reduce((s, i) => s + (i.socialSecurityEmployerCents || 0), 0), [items]);
  const totalTaxWithholding = useMemo(() => items.reduce((s, i) => s + (i.taxWithholdingCents || 0), 0), [items]);

  const isMonthLocked = runStatus === "LOCKED" || runStatus === "PAID" || (items.length > 0 && items.every(i => i.isLocked));

  const handleAddLineItem = async () => {
    if (!openItem) return;
    const itemMeta = LINE_ITEM_CONFIGS.find(cfg => cfg.type === lineType);
    const amountCents = Math.round((Number(lineAmount) || 0) * 100);

    await db.addPayrollLineItem({
      payrollItemId: openItem.id,
      type: lineType,
      title: lineTitle.trim() || (itemMeta ? t(itemMeta.key).split(" ")[0] : t("admin.payroll.lineType.OTHER_ALLOWANCE")),
      amountCents,
      category: itemMeta?.category || "ALLOWANCE",
      adjustmentReason: lineReason.trim() || t("admin.payroll.manualAddReason"),
      manualReason: lineReason.trim() || t("admin.payroll.manualAddReason"),
      sourceType: "MANUAL",
    });

    setShowAddLineItem(false);
    setLineTitle("");
    setLineAmount("0");
    setLineReason("");
  };

  const handleUpdateLineItem = async () => {
    if (!editingLineItem) return;
    const amountCents = Math.round((Number(editLineAmount) || 0) * 100);

    await db.updatePayrollLineItem({
      lineItemId: editingLineItem.id,
      amountCents,
      adjustmentReason: editLineReason.trim() || t("admin.payroll.manualAdjustReason"),
    });

    setEditingLineItem(null);
    setEditLineAmount("0");
    setEditLineReason("");
  };

  const handleCashOutLeave = async () => {
    if (!openItem) return;
    const days = Math.max(0.5, Number(cashOutDays) || 1);
    await db.cashOutUnusedLeave({
      employeeId: openItem.userId,
      monthISO,
      days,
      reason: cashOutReason.trim() || t("admin.payroll.cashOutLeaveReason"),
    });
    setShowCashOutModal(false);
    setCashOutDays("1");
  };

  const handleSavePolicy = async () => {
    const lateRateCents = Math.round((Number(policyLateRate) || 0.5) * 100);
    const earlyRateCents = Math.round((Number(policyEarlyRate) || 0.5) * 100);
    const policy: PayrollAttendancePolicy = {
      lateDeductionMode: policyLateMode,
      lateRatePerMinuteCents: lateRateCents,
      earlyLeaveDeductionMode: policyEarlyMode,
      earlyLeaveRatePerMinuteCents: earlyRateCents,
      absenceDeductionMode: "DAILY_SALARY",
      unpaidLeaveDeductionMode: "DAILY_SALARY",
      absenceDeductionFormula: "BASE_DIV_26",
      otHourlyRateThb: 50,
      otHourlyRateCents: 5000,
    };
    await db.updatePayrollAttendancePolicy(policy);
    setOpenPolicyModal(false);
  };

  const exportCSV = () => {
    const header = [
      `${t("admin.payroll.csvMonth")} (Month)`,
      `${t("admin.payroll.csvUsername")} (Username)`,
      `${t("admin.payroll.csvName")} (Name)`,
      `${t("admin.payroll.csvBaseSalary")} (Base Salary)`,
      `${t("admin.payroll.csvApprovedOt")} (Approved OT Min)`,
      `${t("admin.payroll.col.overtime")} (OT Pay @50฿/h)`,
      `${t("admin.payroll.lineType.OTHER_ALLOWANCE")} (Allowances)`,
      `${t("admin.payroll.modal.ssoWageBase")} (SSO Wage Base)`,
      `${t("admin.payroll.modal.ssoEmployeeDeduct")} (SSO Employee)`,
      `${t("admin.payroll.modal.ssoEmployerContrib")} (SSO Employer)`,
      `${t("admin.payroll.stats.deductions")} (Leave Deduct)`,
      `${t("admin.payroll.lineType.LATE_DEDUCTION")} (Attn Deduct)`,
      `${t("admin.payroll.col.totalDeductions")} (Total Deduct)`,
      `${t("admin.payroll.col.netPay")} (Net Pay)`,
      `${t("admin.payroll.ssoBtn")} (SSO Policy)`,
      `${t("admin.payroll.col.statusReview")} (Review Required)`,
      `${t("approvals.status")} (Status)`,
    ];
    const rows = items.map(p => {
      const user = employees.find(u => u.id === p.userId);
      const leaveDeduct = (p.unpaidLeaveDeductionCents || 0) + (p.missingDeductionCents || 0) + (p.tempLeaveDeductionCents || 0);
      const attnDeduct = (p.lateDeductionCents || 0) + (p.earlyLeaveDeductionCents || 0);
      return [
        p.monthISO,
        user?.username ?? "",
        user?.name ?? "",
        (p.baseSalaryCents / 100).toFixed(2),
        p.approvedOtMinutes || 0,
        (p.overtimePayCents / 100).toFixed(2),
        ((p.allowancesCents || 0) / 100).toFixed(2),
        ((p.socialSecurityWageBaseCents || 0) / 100).toFixed(2),
        ((p.socialSecurityEmployeeCents || 0) / 100).toFixed(2),
        ((p.socialSecurityEmployerCents || 0) / 100).toFixed(2),
        (leaveDeduct / 100).toFixed(2),
        (attnDeduct / 100).toFixed(2),
        (p.deductionsCents / 100).toFixed(2),
        (p.netPayCents / 100).toFixed(2),
        p.socialSecurityPolicySnapshot?.name || p.socialSecurityPolicyId || "—",
        p.reviewRequired ? `${t("admin.payroll.needReviewBadge")} (Review Required)` : "OK",
        p.status || (p.isLocked ? "LOCKED" : "CALCULATED"),
      ];
    });
    const csvBody = [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const csv = `\ufeff${csvBody}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payroll_engine_${monthISO}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "DRAFT":
        return <Badge tone="neutral">{t("admin.payroll.status.DRAFT")}</Badge>;
      case "CALCULATED":
        return <Badge tone="neutral" className="text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800/40 bg-sky-50 dark:bg-sky-950/40">{t("admin.payroll.status.CALCULATED")}</Badge>;
      case "REVIEWED":
        return <Badge tone="neutral" className="text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/40">{t("admin.payroll.status.REVIEWED")}</Badge>;
      case "APPROVED":
        return <Badge tone="good" className="text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/40">{t("admin.payroll.status.APPROVED")}</Badge>;
      case "LOCKED":
        return <Badge tone="good" className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 font-medium"><Lock className="h-3 w-3" />{t("admin.payroll.status.LOCKED")}</Badge>;
      case "PAID":
        return <Badge tone="good" className="flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 font-medium"><CheckCircle2 className="h-3 w-3" />{t("admin.payroll.status.PAID")}</Badge>;
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-page-title text-slate-900 dark:text-slate-100">
              {t("admin.payroll.title")}
            </h1>
            {getStatusBadge(runStatus)}
            {currentRun?.version ? (
              <Badge tone="neutral" className="text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 tabular-nums">
                {t("admin.payroll.versionBadge", { version: currentRun.version })}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("admin.payroll.desc")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            value={monthISO}
            onChange={e => setMonthISO(e.target.value)}
            className="w-44"
          />

          <Button variant="secondary" onClick={() => setOpenSsoModal(true)}>
            <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {t("admin.payroll.ssoBtn")}
          </Button>

          <Button variant="secondary" onClick={() => setOpenTaxModal(true)}>
            <Receipt className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            {t("admin.payroll.pitBtn")}
          </Button>

          <Button variant="secondary" onClick={() => setOpenPolicyModal(true)}>
            <Settings2 className="h-4 w-4" />
            {t("admin.payroll.policyBtn")}
          </Button>

          <Button
            variant="secondary"
            disabled={isMonthLocked}
            onClick={() => db.recalculatePayroll(monthISO)}
          >
            <Calculator className="h-4 w-4" />
            {items.length === 0 ? t("admin.payroll.generate") : t("admin.payroll.recalculate")}
          </Button>

          {runStatus === "CALCULATED" && (
            <Button variant="secondary" onClick={() => setShowReviewDialog(true)}>
              <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              {t("admin.payroll.markReview")}
            </Button>
          )}

          {runStatus === "REVIEWED" && (
            <Button variant="secondary" onClick={() => setShowApproveDialog(true)}>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t("admin.payroll.approve")}
            </Button>
          )}

          {isMonthLocked ? (
            <Button variant="secondary" onClick={() => setShowUnlockDialog(true)}>
              <Unlock className="h-4 w-4" />
              {t("admin.payroll.unlock")}
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={!items.length}
              onClick={() => setShowLockDialog(true)}
            >
              <Lock className="h-4 w-4" />
              {t("admin.payroll.lock")}
            </Button>
          )}

          {runStatus === "LOCKED" && (
            <Button onClick={() => setShowPayDialog(true)}>
              <Send className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
              {t("admin.payroll.markPaid")}
            </Button>
          )}

          <Button
            variant="secondary"
            disabled={!items.length}
            onClick={async () => {
              setBatchIssuing(true);
              try {
                await db.batchIssuePayslips({ monthISO });
              } finally {
                setBatchIssuing(false);
              }
            }}
          >
            <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            {batchIssuing ? t("admin.payroll.issuingPayslips") : t("admin.payroll.issuePayslips")}
          </Button>

          <Button variant="secondary" disabled={!items.length} onClick={exportCSV}>
            <Download className="h-4 w-4" />
            {t("admin.payroll.exportCsv")}
          </Button>
        </div>
      </div>

      {/* Negative Net Pay / Review Required Warning Banner */}
      {negativeNetPayCount > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/20 p-4 text-sm text-rose-900 dark:text-rose-300">
          <AlertCircle className="h-5 w-5 flex-shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="flex-1">
            <div className="font-semibold text-rose-900 dark:text-rose-200">
              {t("admin.payroll.negativeWarning", { count: negativeNetPayCount })}
            </div>
            <div className="mt-0.5 text-xs text-rose-700 dark:text-rose-400/90">
              {t("admin.payroll.negativeWarningDesc")}
            </div>
          </div>
        </div>
      )}

      {/* Run Overview Summary Cards - Unified Baseline & Height System */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 kpi-card-unified shadow-2xs">
          <div className="kpi-label-slot text-slate-600 dark:text-slate-400">
            <span className="line-clamp-2">{t("admin.payroll.stats.headcount")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{items.length}</span>
            <span className="text-xs sm:text-sm font-normal text-slate-500 dark:text-slate-400 ml-1.5">{t("employees.personUnit")}</span>
          </div>
          <div className="kpi-desc-slot text-slate-500 dark:text-slate-400 truncate">
            {t("admin.payroll.stats.headcountNote")}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 kpi-card-unified shadow-2xs">
          <div className="kpi-label-slot text-slate-600 dark:text-slate-400">
            <span className="line-clamp-2">{t("admin.payroll.stats.gross")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{formatTHBFromCents(totalGross)}</span>
          </div>
          <div className="kpi-desc-slot font-medium text-emerald-700 dark:text-emerald-400 truncate">
            {t("admin.payroll.stats.grossNote")}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 kpi-card-unified shadow-2xs">
          <div className="kpi-label-slot text-slate-600 dark:text-slate-400">
            <span className="line-clamp-2">{t("admin.payroll.stats.ssoEmployee")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className={`text-xl sm:text-2xl font-bold tabular-nums ${totalSsoEmployee > 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-900 dark:text-slate-100"}`}>
              {formatTHBFromCents(totalSsoEmployee)}
            </span>
          </div>
          <div className="kpi-desc-slot font-medium text-rose-700 dark:text-rose-400 truncate">
            {t("admin.payroll.stats.ssoRateNote")}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 kpi-card-unified shadow-2xs">
          <div className="kpi-label-slot text-slate-600 dark:text-slate-400">
            <span className="line-clamp-2">{t("admin.payroll.stats.pit")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className={`text-xl sm:text-2xl font-bold tabular-nums ${totalTaxWithholding > 0 ? "text-sky-700 dark:text-sky-400" : "text-slate-900 dark:text-slate-100"}`}>
              {formatTHBFromCents(totalTaxWithholding)}
            </span>
          </div>
          <div className="kpi-desc-slot font-medium text-sky-700 dark:text-sky-400 truncate">
            {t("admin.payroll.stats.pitNote")}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 kpi-card-unified shadow-2xs">
          <div className="kpi-label-slot text-slate-600 dark:text-slate-400">
            <span className="line-clamp-2">{t("admin.payroll.stats.deductions")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className={`text-xl sm:text-2xl font-bold tabular-nums ${totalDeductions > 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-900 dark:text-slate-100"}`}>
              {formatTHBFromCents(totalDeductions)}
            </span>
          </div>
          <div className="kpi-desc-slot font-medium text-rose-700 dark:text-rose-400 truncate">
            {t("admin.payroll.stats.deductionsNote")}
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-850 kpi-card-unified shadow-xs">
          <div className="kpi-label-slot text-slate-800 dark:text-slate-200">
            <span className="line-clamp-2 font-semibold">{t("admin.payroll.stats.net")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">{formatTHBFromCents(totalNet)}</span>
          </div>
          <div className="kpi-desc-slot font-semibold text-blue-700 dark:text-blue-400 truncate">
            {t("admin.payroll.stats.netNote")}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 kpi-card-unified shadow-2xs">
          <div className="kpi-label-slot text-slate-600 dark:text-slate-400">
            <span className="line-clamp-2">{t("admin.payroll.stats.ssoEmployer")}</span>
          </div>
          <div className="kpi-value-slot">
            <span className={`text-xl sm:text-2xl font-bold tabular-nums ${totalSsoEmployer > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-900 dark:text-slate-100"}`}>
              {formatTHBFromCents(totalSsoEmployer)}
            </span>
          </div>
          <div className="kpi-desc-slot font-medium text-emerald-700 dark:text-emerald-400 truncate">
            {t("admin.payroll.stats.ssoEmployerNote")}
          </div>
        </div>
      </div>

      {/* Payroll Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between">
            <span>{t("admin.payroll.table.title", { month: localizedMonth })}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
              {t("admin.payroll.table.rateDesc")}
            </span>
          </CardTitle>
          <CardDescription>
            {t("admin.payroll.table.subdesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {!items.length ? (
            <div className="py-12 px-4 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 mb-3">
                <Calculator className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                {t("admin.payroll.emptyState.title")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-4">
                {t("admin.payroll.emptyState.desc")}
              </p>
              <Button
                onClick={() => db.recalculatePayroll(monthISO)}
                disabled={isMonthLocked}
                className="inline-flex items-center gap-1.5"
              >
                <Calculator className="h-4 w-4" />
                {t("admin.payroll.emptyState.action")}
              </Button>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th className="min-w-[160px]">{t("admin.payroll.col.name")}</Th>
                  <Th className="text-right w-[120px] min-w-[110px] whitespace-nowrap">{t("admin.payroll.col.baseSalary")}</Th>
                  <Th className="text-right w-[100px] min-w-[95px] whitespace-nowrap">{t("admin.payroll.col.overtime")}</Th>
                  <Th className="text-right w-[110px] min-w-[105px] whitespace-nowrap">{t("admin.payroll.col.sso")}</Th>
                  <Th className="text-right w-[100px] min-w-[95px] whitespace-nowrap">{t("admin.payroll.col.pit")}</Th>
                  <Th className="text-right w-[120px] min-w-[110px] whitespace-nowrap">{t("admin.payroll.col.totalDeductions")}</Th>
                  <Th className="text-right w-[130px] min-w-[120px] whitespace-nowrap">{t("admin.payroll.col.netPay")}</Th>
                  <Th className="text-center w-[130px] min-w-[120px] whitespace-nowrap">{t("admin.payroll.col.statusReview")}</Th>
                  <Th className="text-right w-[180px] min-w-[170px] whitespace-nowrap">{t("admin.payroll.col.action")}</Th>
                </tr>
              </thead>
              <tbody>
                {items.map(p => {
                  const lineCount = (p.lineItems || []).length;
                  return (
                    <Tr key={p.id}>
                      <Td className="font-semibold text-slate-900 dark:text-slate-100">
                        <div>{nameOf(p.userId)}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">ID: {p.userId}</div>
                      </Td>
                      <Td className="text-right font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(p.baseSalaryCents)}
                      </Td>
                      <Td className="text-right font-medium text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(p.overtimePayCents || 0)}
                      </Td>
                      <Td className="text-right font-medium text-rose-700 dark:text-rose-400 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(p.socialSecurityEmployeeCents || 0)}
                      </Td>
                      <Td className="text-right font-medium text-sky-700 dark:text-sky-400 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(p.taxWithholdingCents || 0)}
                      </Td>
                      <Td className="text-right font-medium text-rose-700 dark:text-rose-400 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(p.deductionsCents || 0)}
                      </Td>
                      <Td className={`text-right font-bold text-sm tabular-nums whitespace-nowrap ${p.netPayCents < 0 ? "text-rose-700 dark:text-rose-400 font-extrabold" : "text-slate-900 dark:text-slate-100"}`}>
                        {formatTHBFromCents(p.netPayCents)}
                      </Td>
                      <Td className="text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          {getStatusBadge(p.status || (p.isLocked ? "LOCKED" : "CALCULATED"))}
                          {p.reviewRequired && (
                            <Badge tone="warn" className="text-[10px] bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                              {t("admin.payroll.needReviewBadge")}
                            </Badge>
                          )}
                        </div>
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              const emp = db.users.find(u => u.id === p.userId);
                              if (emp) {
                                // Check if official issued payslip already exists to preserve snapshot immutability
                                const issued = (db.payslipItems || []).find(
                                  ps => ps.userId === p.userId && ps.monthISO === p.monthISO && (ps.status === "ISSUED" || ps.isOfficial)
                                );
                                const snapshot = issued || buildPayslipSnapshot({
                                  payrollItem: p,
                                  user: emp,
                                  companySnapshot: companyProfileToSnapshot(db.companyProfile),
                                  overtimeRequests: db.overtimeRequests || [],
                                });
                                setPreviewPayslipItem(snapshot);
                                setOpenPayslipModal(true);
                              }
                            }}
                          >
                            <Receipt className="h-3.5 w-3.5 mr-1 text-emerald-600 dark:text-emerald-400" />
                            {t("admin.payroll.viewPayslip")}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditId(p.id)}
                          >
                            {t("admin.payroll.detailsAndAdjust", { count: lineCount })}
                          </Button>
                        </div>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Drilldown Modal: Detailed Payroll Line Items & Adjustments */}
      <Dialog
        open={Boolean(openItem)}
        containerClassName="max-w-[1100px] w-full"
        title={openItem ? t("admin.payroll.modal.drilldownTitle", { name: nameOf(openItem.userId) }) : ""}
        description={openItem ? `${localizedMonth} · ${t("admin.payroll.col.netPay")} ${formatTHBFromCents(openItem.netPayCents)}` : undefined}
        onClose={() => setEditId(null)}
        footer={
          openItem ? (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {openItem.isLocked ? (
                  <Button
                    variant="secondary"
                    onClick={() => db.unlockPayroll({ payrollItemId: openItem.id, unlockReason: t("admin.payroll.modal.unlockEmployee") })}
                  >
                    <Unlock className="h-4 w-4" />
                    {t("admin.payroll.modal.unlockEmployee")}
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => db.lockPayroll({ payrollItemId: openItem.id, lockReason: t("admin.payroll.modal.lockEmployee") })}
                  >
                    <Lock className="h-4 w-4" />
                    {t("admin.payroll.modal.lockEmployee")}
                  </Button>
                )}

                <Button
                  variant="secondary"
                  disabled={openItem.isLocked}
                  onClick={() => setShowCashOutModal(true)}
                >
                  <Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  {t("admin.payroll.modal.cashOutBtn")}
                </Button>
              </div>

              <Button variant="secondary" onClick={() => setEditId(null)}>
                {t("action.close")}
              </Button>
            </div>
          ) : null
        }
      >
        {openItem ? (
          <div className="space-y-4">
            {openItem.isLocked && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{t("admin.payroll.modal.lockedNotice", { reason: openItem.lockReason || t("admin.payroll.status.LOCKED") })}</span>
              </div>
            )}

            {openItem.reviewRequired && openItem.reviewReason && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{openItem.reviewReason}</span>
              </div>
            )}

            {/* Payment Date Configuration */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    <span>{t("admin.payroll.paymentDateLabel") || "Payment Date (发薪日期 / วันที่จ่ายเงิน)"}</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t("admin.payroll.paymentDateDesc") || "Individual payment date for this employee"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    type="date"
                    disabled={openItem.isLocked}
                    value={openItem.paymentDate || ""}
                    onChange={async (e) => {
                      const newDate = e.target.value;
                      await db.updatePayrollItem(openItem.id, { paymentDate: newDate });
                    }}
                    className="w-44 text-sm font-medium"
                  />
                  {openItem.paymentDate && !openItem.isLocked && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await db.updatePayrollItem(openItem.id, { paymentDate: null });
                      }}
                      className="text-xs text-slate-500 hover:text-rose-600"
                    >
                      {t("action.clear")}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Attendance & Leave Summary (3x2 Responsive Grid) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4">
              <div className="mb-3">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t("admin.payroll.attendanceSummaryTitle")}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t("admin.payroll.attendanceSummaryDesc")}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {/* 1. Approved Overtime */}
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t("admin.payroll.metric.approvedOt")}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {openItem.approvedOtMinutes || 0}
                    </span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {t("admin.payroll.unit.minutes")}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {openItem.overtimePayCents > 0 ? `+${formatTHBFromCents(openItem.overtimePayCents)}` : "฿0.00"}
                  </div>
                </div>

                {/* 2. Late Days */}
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t("admin.payroll.metric.lateDays")}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {(openItem as unknown as { lateDays?: number }).lateDays ??
                        db.attendanceDaily?.filter(
                          (r) =>
                            r.userId === openItem.userId &&
                            r.dateISO?.startsWith(openItem.monthISO) &&
                            (r.status === "late" || (r.lateMinutes && r.lateMinutes > 0))
                        )?.length ??
                        0}
                    </span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {t("admin.payroll.unit.days")}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium tabular-nums text-slate-400 dark:text-slate-500">
                    ฿0.00
                  </div>
                </div>

                {/* 3. Unpaid Leave Days */}
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t("admin.payroll.metric.unpaidLeaveDays")}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {openItem.unpaidLeaveDays ?? 0}
                    </span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {t("admin.payroll.unit.days")}
                    </span>
                  </div>
                  <div className={`mt-1 text-xs font-semibold tabular-nums ${(openItem.unpaidLeaveDeductionCents ?? 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400 dark:text-slate-500"}`}>
                    {(openItem.unpaidLeaveDeductionCents ?? 0) > 0
                      ? `-${formatTHBFromCents(openItem.unpaidLeaveDeductionCents ?? 0)}`
                      : "฿0.00"}
                  </div>
                </div>

                {/* 4. Missing Clock-in Days */}
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t("admin.payroll.metric.missingDays")}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {openItem.missingDays ?? 0}
                    </span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {t("admin.payroll.unit.days")}
                    </span>
                  </div>
                  <div className={`mt-1 text-xs font-semibold tabular-nums ${(openItem.missingDeductionCents ?? 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400 dark:text-slate-500"}`}>
                    {(openItem.missingDeductionCents ?? 0) > 0
                      ? `-${formatTHBFromCents(openItem.missingDeductionCents ?? 0)}`
                      : "฿0.00"}
                  </div>
                </div>

                {/* 5. Late Minutes */}
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t("admin.payroll.metric.lateMinutes")}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {openItem.lateMinutes ?? 0}
                    </span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {t("admin.payroll.unit.minutes")}
                    </span>
                  </div>
                  <div className={`mt-1 text-xs font-semibold tabular-nums ${(openItem.lateDeductionCents ?? 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400 dark:text-slate-500"}`}>
                    {(openItem.lateDeductionCents ?? 0) > 0
                      ? `-${formatTHBFromCents(openItem.lateDeductionCents ?? 0)}`
                      : "฿0.00"}
                  </div>
                </div>

                {/* 6. Early Leave Minutes */}
                <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t("admin.payroll.metric.earlyMinutes")}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {openItem.earlyLeaveMinutes ?? 0}
                    </span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {t("admin.payroll.unit.minutes")}
                    </span>
                  </div>
                  <div className={`mt-1 text-xs font-semibold tabular-nums ${(openItem.earlyLeaveDeductionCents ?? 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400 dark:text-slate-500"}`}>
                    {(openItem.earlyLeaveDeductionCents ?? 0) > 0
                      ? `-${formatTHBFromCents(openItem.earlyLeaveDeductionCents ?? 0)}`
                      : "฿0.00"}
                  </div>
                </div>
              </div>
            </div>

            {/* Thailand Social Security (SSO) Status & Contribution Info */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="text-sm font-semibold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5 min-w-0">
                  <Building2 className="h-4 w-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">{t("admin.payroll.ssoSectionTitle")}</span>
                </div>
                <Badge
                  tone="neutral"
                  className="text-[11px] text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800/40 bg-white dark:bg-emerald-950/60 max-w-[220px] sm:max-w-[320px] truncate flex-shrink-0"
                  title={openItem.socialSecurityPolicySnapshot?.name || openItem.socialSecurityPolicyId || "Section 33 (2026)"}
                >
                  {openItem.socialSecurityPolicySnapshot?.name || openItem.socialSecurityPolicyId || "Section 33 (2026)"}
                </Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/30 p-2.5">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.sso.wageBase")}</span>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                    {formatTHBFromCents(openItem.socialSecurityWageBaseCents || 0)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/30 p-2.5">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.sso.employeeDeduct")}</span>
                  <div className="text-sm font-bold text-rose-700 dark:text-rose-400 tabular-nums whitespace-nowrap">
                    {(openItem.socialSecurityEmployeeCents || 0) > 0 ? `-${formatTHBFromCents(openItem.socialSecurityEmployeeCents || 0)}` : "฿0.00"}
                  </div>
                </div>
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/30 p-2.5">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.sso.employerContrib")}</span>
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {(openItem.socialSecurityEmployerCents || 0) > 0 ? `+${formatTHBFromCents(openItem.socialSecurityEmployerCents || 0)}` : "฿0.00"}
                  </div>
                </div>
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/30 p-2.5">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.sso.liabilityType")}</span>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t("admin.payroll.sso.liabilityValue")}
                  </div>
                </div>
              </div>
            </div>

            {/* Thailand Personal Income Tax (PIT) Snapshot Breakdown */}
            <div className="rounded-xl border border-sky-200 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20 p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="text-sm font-semibold text-sky-900 dark:text-sky-300 flex items-center gap-1.5 min-w-0">
                  <Receipt className="h-4 w-4 flex-shrink-0 text-sky-600 dark:text-sky-400" />
                  <span className="truncate">{t("admin.payroll.pitSectionTitle")}</span>
                </div>
                <Badge
                  tone="neutral"
                  className="text-[11px] text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800/40 bg-white dark:bg-sky-950/60 max-w-[220px] sm:max-w-[320px] truncate flex-shrink-0"
                  title={openItem.taxCalculationSnapshot?.taxPolicySnapshot?.name || openItem.taxPolicyId || "Thailand PIT 2026"}
                >
                  {openItem.taxCalculationSnapshot?.taxPolicySnapshot?.name || openItem.taxPolicyId || "Thailand PIT 2026"}
                </Badge>
              </div>

              {openItem.taxCalculationSnapshot ? (
                <div className="space-y-3">
                  {/* Row 1: Period Income, Annual Gross, Expense Deduction, Allowances */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.periodIncome")}</span>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(openItem.taxCalculationSnapshot.currentPeriodTaxableIncomeCents)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.annualGross")}</span>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(openItem.taxCalculationSnapshot.estimatedAnnualGrossIncomeCents)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.expenseDeduct")}</span>
                      <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {openItem.taxCalculationSnapshot.estimatedAnnualExpenseDeductionCents > 0
                          ? `-${formatTHBFromCents(openItem.taxCalculationSnapshot.estimatedAnnualExpenseDeductionCents)}`
                          : "฿0.00"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.personalAllowance")}</span>
                      <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {(openItem.taxCalculationSnapshot.personalAllowanceCents + openItem.taxCalculationSnapshot.additionalAllowancesCents) > 0
                          ? `-${formatTHBFromCents(openItem.taxCalculationSnapshot.personalAllowanceCents + openItem.taxCalculationSnapshot.additionalAllowancesCents)}`
                          : "฿0.00"}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: SSO Deduct, Net Taxable, Annual Tax, Period Tax */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-3 border-t border-sky-200/60 dark:border-sky-900/30">
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.ssoDeduct")}</span>
                      <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {openItem.taxCalculationSnapshot.estimatedAnnualSsoDeductionCents > 0
                          ? `-${formatTHBFromCents(openItem.taxCalculationSnapshot.estimatedAnnualSsoDeductionCents)}`
                          : "฿0.00"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.netTaxable")}</span>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(openItem.taxCalculationSnapshot.estimatedAnnualNetTaxableIncomeCents)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.annualTax")}</span>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(openItem.taxCalculationSnapshot.estimatedAnnualTaxCents)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-sky-100 dark:border-sky-900/30 p-2.5">
                      <span className="text-slate-500 dark:text-slate-400 block mb-1">{t("admin.payroll.pit.periodTax")}</span>
                      <div className="text-sm font-bold text-sky-700 dark:text-sky-300 tabular-nums whitespace-nowrap">
                        {formatTHBFromCents(openItem.taxCalculationSnapshot.currentPeriodCalculatedTaxCents)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-slate-900/60 rounded-lg p-3 border border-sky-100 dark:border-sky-900/30">
                  {t("admin.payroll.pit.exemptNotice")} <span className="font-bold text-sky-700 dark:text-sky-300 tabular-nums">{formatTHBFromCents(openItem.taxWithholdingCents || 0)}</span>
                </div>
              )}
            </div>

            {/* Line Items Header & Action */}
            <div className="flex items-center justify-between pt-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>{t("admin.payroll.lineItems.header")}</span>
              </div>
              {!openItem.isLocked && (
                <Button size="sm" onClick={() => setShowAddLineItem(true)}>
                  <Plus className="h-4 w-4" />
                  {t("admin.payroll.lineItems.addBtn")}
                </Button>
              )}
            </div>

            {/* Line Items Table */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden shadow-2xs">
              <Table>
                <thead>
                  <tr>
                    <Th>{t("admin.payroll.lineItems.colName")}</Th>
                    <Th>{t("admin.payroll.lineItems.colCategory")}</Th>
                    <Th>{t("admin.payroll.lineItems.colBaseQty")}</Th>
                    <Th className="text-right w-[120px] whitespace-nowrap">{t("admin.payroll.lineItems.colAmount")}</Th>
                    <Th className="text-center w-[90px]">{t("admin.payroll.lineItems.colAttr")}</Th>
                    <Th className="text-right w-[100px]">{t("admin.payroll.lineItems.colActions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {(openItem.lineItems || []).map(li => {
                    const isEarning = li.category === "EARNING" || li.category === "ALLOWANCE" || li.category === "earnings";
                    return (
                      <Tr key={li.id}>
                        <Td>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{li.title}</div>
                          {li.description && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{li.description}</div>
                          )}
                          {li.adjustmentReason && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-400/90 mt-0.5">
                              {t("admin.payroll.lineItems.basis")}{li.adjustmentReason}
                            </div>
                          )}
                        </Td>
                        <Td className="text-xs">
                          <Badge tone={isEarning ? "good" : "warn"}>
                            {li.type}
                          </Badge>
                        </Td>
                        <Td className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {li.quantity ? `${li.quantity} ${li.unit || ""}` : "—"}
                          {li.rate ? ` (@ ฿${(li.rate / 100).toFixed(2)})` : ""}
                        </Td>
                        <Td className={`text-right font-bold tabular-nums whitespace-nowrap ${isEarning ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                          {li.amountCents > 0 ? (isEarning ? `+${formatTHBFromCents(li.amountCents)}` : `-${formatTHBFromCents(li.amountCents)}`) : formatTHBFromCents(0)}
                        </Td>
                        <Td className="text-center">
                          {li.isManual ? (
                            <Badge tone="warn" className="text-[10px]">{t("admin.payroll.lineItems.manualBadge")}</Badge>
                          ) : li.originalAmountCents !== undefined ? (
                            <Badge tone="warn" className="text-[10px]">{t("admin.payroll.lineItems.adjustedBadge")}</Badge>
                          ) : (
                            <Badge tone="neutral" className="text-[10px]">{t("admin.payroll.lineItems.autoBadge")}</Badge>
                          )}
                        </Td>
                        <Td className="text-right">
                          {!openItem.isLocked && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setEditingLineItem(li);
                                  setEditLineAmount((li.amountCents / 100).toFixed(2));
                                  setEditLineReason(li.adjustmentReason || "");
                                }}
                              >
                                <Edit2 className="h-3 w-3" />
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => db.deletePayrollLineItem(li.id, t("common.delete"))}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>

            {/* Add Line Item Sub-Form */}
            {showAddLineItem && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 p-4 space-y-3 shadow-sm">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{t("admin.payroll.addLineItem.title")}</div>

                <div className="grid gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.addLineItem.typeLabel")}</label>
                  <select
                    value={lineType}
                    onChange={e => setLineType(e.target.value as PayrollLineItemType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {LINE_ITEM_CONFIGS.map(cfg => (
                      <option key={cfg.type} value={cfg.type}>
                        {t(cfg.key)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.addLineItem.titleLabel")}</label>
                  <Input
                    value={lineTitle}
                    onChange={e => setLineTitle(e.target.value)}
                    placeholder={t("admin.payroll.addLineItem.titlePlaceholder")}
                  />
                </div>

                <div className="grid gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.addLineItem.amountLabel")}</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={lineAmount}
                    onChange={e => setLineAmount(e.target.value)}
                  />
                </div>

                <div className="grid gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.addLineItem.reasonLabel")}</label>
                  <Input
                    value={lineReason}
                    onChange={e => setLineReason(e.target.value)}
                    placeholder={t("admin.payroll.addLineItem.reasonPlaceholder")}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" onClick={() => setShowAddLineItem(false)}>{t("action.cancel")}</Button>
                  <Button onClick={handleAddLineItem}>
                    {t("admin.payroll.addLineItem.submit")}
                  </Button>
                </div>
              </div>
            )}

            {/* Edit Line Item Sub-Form */}
            {editingLineItem && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 p-4 space-y-3 shadow-sm">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {t("admin.payroll.editLineItem.title", { title: editingLineItem.title })}
                </div>

                <div className="grid gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.editLineItem.newAmount")}</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editLineAmount}
                    onChange={e => setEditLineAmount(e.target.value)}
                  />
                </div>

                <div className="grid gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.editLineItem.reason")}</label>
                  <Input
                    value={editLineReason}
                    onChange={e => setEditLineReason(e.target.value)}
                    placeholder={t("admin.payroll.editLineItem.reasonPlaceholder")}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" onClick={() => setEditingLineItem(null)}>{t("action.cancel")}</Button>
                  <Button onClick={handleUpdateLineItem}>
                    {t("admin.payroll.editLineItem.submit")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Dialog>

      {/* Cash Out Leave Dialog */}
      <Dialog
        open={showCashOutModal}
        title={t("admin.payroll.cashOut.title")}
        description={t("admin.payroll.cashOut.desc")}
        onClose={() => setShowCashOutModal(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowCashOutModal(false)}>{t("action.cancel")}</Button>
            <Button onClick={handleCashOutLeave}>
              {t("admin.payroll.cashOut.submit")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-2">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.cashOut.daysLabel")}</label>
            <Input
              type="number"
              step="0.5"
              min="0.5"
              value={cashOutDays}
              onChange={e => setCashOutDays(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.cashOut.reasonLabel")}</label>
            <Input
              value={cashOutReason}
              onChange={e => setCashOutReason(e.target.value)}
            />
          </div>
        </div>
      </Dialog>

      {/* Policy Settings Modal */}
      <Dialog
        open={openPolicyModal}
        title={t("admin.payroll.policyModal.title")}
        description={t("admin.payroll.policyModal.desc")}
        onClose={() => setOpenPolicyModal(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpenPolicyModal(false)}>{t("action.cancel")}</Button>
            <Button onClick={handleSavePolicy}>
              {t("admin.payroll.policyModal.saveBtn")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">{t("admin.payroll.policyModal.otTitle")}</div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {t("admin.payroll.policyModal.otRate")}
            </div>
            <div className="text-[11px] text-slate-500">
              {t("admin.payroll.policyModal.otFormula")}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">{t("admin.payroll.policyModal.lateTitle")}</div>
            <div className="grid gap-2">
              <select
                value={policyLateMode}
                onChange={e => setPolicyLateMode(e.target.value as "NO_DEDUCTION" | "PER_MINUTE" | "CUSTOM_RATE" | "FIXED_PER_OCCURRENCE")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="PER_MINUTE">{t("admin.payroll.policyModal.latePerMin")}</option>
                <option value="FIXED_PER_OCCURRENCE">{t("admin.payroll.policyModal.lateFixed")}</option>
                <option value="NO_DEDUCTION">{t("admin.payroll.policyModal.lateNone")}</option>
              </select>
            </div>
            {policyLateMode === "PER_MINUTE" && (
              <div className="grid gap-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.policyModal.ratePerMinLabel")}</label>
                <Input
                  type="number"
                  step="0.01"
                  value={policyLateRate}
                  onChange={e => setPolicyLateRate(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">{t("admin.payroll.policyModal.earlyTitle")}</div>
            <div className="grid gap-2">
              <select
                value={policyEarlyMode}
                onChange={e => setPolicyEarlyMode(e.target.value as "NO_DEDUCTION" | "PER_MINUTE" | "CUSTOM_RATE" | "FIXED_PER_OCCURRENCE")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="PER_MINUTE">{t("admin.payroll.policyModal.earlyPerMin")}</option>
                <option value="NO_DEDUCTION">{t("admin.payroll.policyModal.earlyNone")}</option>
              </select>
            </div>
            {policyEarlyMode === "PER_MINUTE" && (
              <div className="grid gap-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.policyModal.ratePerMinLabel")}</label>
                <Input
                  type="number"
                  step="0.01"
                  value={policyEarlyRate}
                  onChange={e => setPolicyEarlyRate(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-200">{t("admin.payroll.policyModal.absenceTitle")}</div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {t("admin.payroll.policyModal.dailySalaryBase")}
            </div>
            <div className="text-[11px] text-slate-500">
              {t("admin.payroll.policyModal.absenceFormula")}
            </div>
          </div>
        </div>
      </Dialog>

      {/* Lock Dialog */}
      <Dialog
        open={showLockDialog}
        title={t("admin.payroll.lockModal.title", { month: localizedMonth })}
        description={t("admin.payroll.lockModal.desc")}
        onClose={() => setShowLockDialog(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowLockDialog(false)}>{t("action.cancel")}</Button>
            <Button
              onClick={async () => {
                await db.lockPayroll({ monthISO, lockReason: lockReasonInput });
                setShowLockDialog(false);
              }}
            >
              {t("admin.payroll.lockModal.submit")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.lockModal.reasonLabel")}</label>
          <Input
            value={lockReasonInput}
            onChange={e => setLockReasonInput(e.target.value)}
            placeholder={t("admin.payroll.lockReasonDefault")}
          />
        </div>
      </Dialog>

      {/* Unlock Dialog */}
      <Dialog
        open={showUnlockDialog}
        title={t("admin.payroll.unlockModal.title", { month: localizedMonth })}
        description={t("admin.payroll.unlockModal.desc")}
        onClose={() => setShowUnlockDialog(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowUnlockDialog(false)}>{t("action.cancel")}</Button>
            <Button
              onClick={async () => {
                await db.unlockPayroll({ monthISO, unlockReason: unlockReasonInput });
                setShowUnlockDialog(false);
              }}
            >
              {t("admin.payroll.unlockModal.submit")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.unlockModal.reasonLabel")}</label>
          <Input
            value={unlockReasonInput}
            onChange={e => setUnlockReasonInput(e.target.value)}
            placeholder={t("admin.payroll.unlockReasonDefault")}
          />
        </div>
      </Dialog>

      {/* Review Dialog */}
      <Dialog
        open={showReviewDialog}
        title={t("admin.payroll.reviewModal.title", { month: localizedMonth })}
        description={t("admin.payroll.reviewModal.desc")}
        onClose={() => setShowReviewDialog(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowReviewDialog(false)}>{t("action.cancel")}</Button>
            <Button
              onClick={async () => {
                await db.reviewPayroll({ monthISO, reviewNote: reviewNoteInput });
                setShowReviewDialog(false);
              }}
            >
              {t("admin.payroll.reviewModal.submit")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.reviewModal.noteLabel")}</label>
          <Input
            value={reviewNoteInput}
            onChange={e => setReviewNoteInput(e.target.value)}
          />
        </div>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog
        open={showApproveDialog}
        title={t("admin.payroll.approveModal.title", { month: localizedMonth })}
        description={t("admin.payroll.approveModal.desc")}
        onClose={() => setShowApproveDialog(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowApproveDialog(false)}>{t("action.cancel")}</Button>
            <Button
              onClick={async () => {
                await db.approvePayroll({ monthISO, approvalNote: approveNoteInput });
                setShowApproveDialog(false);
              }}
            >
              {t("admin.payroll.approveModal.submit")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.approveModal.noteLabel")}</label>
          <Input
            value={approveNoteInput}
            onChange={e => setApproveNoteInput(e.target.value)}
          />
        </div>
      </Dialog>

      {/* Pay Dialog */}
      <Dialog
        open={showPayDialog}
        title={t("admin.payroll.payModal.title", { month: localizedMonth })}
        description={t("admin.payroll.payModal.desc")}
        onClose={() => setShowPayDialog(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowPayDialog(false)}>{t("action.cancel")}</Button>
            <Button
              onClick={async () => {
                await db.payPayroll({ monthISO, paidNote: payNoteInput });
                setShowPayDialog(false);
              }}
            >
              {t("admin.payroll.payModal.submit")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.payModal.noteLabel")}</label>
          <Input
            value={payNoteInput}
            onChange={e => setPayNoteInput(e.target.value)}
          />
        </div>
      </Dialog>

      {/* Social Security (SSO) Policy Engine Dialog */}
      <Dialog
        open={openSsoModal}
        title={t("admin.payroll.ssoModal.title")}
        description={t("admin.payroll.ssoModal.desc")}
        onClose={() => {
          setOpenSsoModal(false);
          setShowAddSsoVersion(false);
          setSsoError("");
        }}
        footer={
          <div className="flex justify-between items-center w-full">
            <div>
              {!showAddSsoVersion && (
                <Button size="sm" onClick={() => {
                  setSsoFormId(`sso_th_sec33_${Date.now()}`);
                  setShowAddSsoVersion(true);
                  setSsoError("");
                }}>
                  <Plus className="h-4 w-4" />
                  {t("admin.payroll.ssoModal.createVersion")}
                </Button>
              )}
            </div>
            <Button variant="secondary" onClick={() => {
              setOpenSsoModal(false);
              setShowAddSsoVersion(false);
            }}>{t("action.close")}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          {ssoError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
              <span>{ssoError}</span>
            </div>
          )}

          {showAddSsoVersion ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-4 shadow-sm">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-200 flex items-center justify-between">
                <span>{t("admin.payroll.ssoModal.addVersionTitle")}</span>
                <Button size="sm" variant="ghost" onClick={() => setShowAddSsoVersion(false)}>{t("action.cancel")}</Button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.policyIdLabel")}</label>
                  <Input value={ssoFormId} onChange={e => setSsoFormId(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.policyNameLabel")}</label>
                  <Input value={ssoFormName} onChange={e => setSsoFormName(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.sectionLabel")}</label>
                  <select
                    value={ssoFormSection}
                    onChange={e => setSsoFormSection(e.target.value as SocialSecuritySection)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="SECTION_33">Section 33</option>
                    <option value="SECTION_39">Section 39</option>
                    <option value="SECTION_40">Section 40</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.employeeRateLabel")}</label>
                  <Input type="number" step="0.1" value={ssoFormEmployeeRate} onChange={e => setSsoFormEmployeeRate(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.employerRateLabel")}</label>
                  <Input type="number" step="0.1" value={ssoFormEmployerRate} onChange={e => setSsoFormEmployerRate(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.minBaseLabel")}</label>
                  <Input type="number" value={ssoFormMinBase} onChange={e => setSsoFormMinBase(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.maxBaseLabel")}</label>
                  <Input type="number" value={ssoFormMaxBase} onChange={e => setSsoFormMaxBase(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.effectiveFromLabel")}</label>
                  <Input type="date" value={ssoFormEffectiveFrom} onChange={e => setSsoFormEffectiveFrom(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.effectiveToLabel")}</label>
                  <Input type="date" value={ssoFormEffectiveTo} onChange={e => setSsoFormEffectiveTo(e.target.value)} />
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  id="ssoIsTemp"
                  checked={ssoFormIsTemp}
                  onChange={e => setSsoFormIsTemp(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-emerald-600"
                />
                <label htmlFor="ssoIsTemp" className="text-slate-700 dark:text-slate-300 font-medium">{t("admin.payroll.ssoModal.isTempReduction")}</label>
              </div>

              <div className="text-xs">
                <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.ssoModal.notesLabel")}</label>
                <Input value={ssoFormDesc} onChange={e => setSsoFormDesc(e.target.value)} placeholder={t("admin.payroll.ssoModal.notesLabel")} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button size="sm" variant="secondary" onClick={() => setShowAddSsoVersion(false)}>{t("action.cancel")}</Button>
                <Button
                  size="sm"
                  disabled={ssoSaving}
                  onClick={async () => {
                    setSsoSaving(true);
                    setSsoError("");
                    try {
                      const empRate = (Number(ssoFormEmployeeRate) || 5) > 1 ? (Number(ssoFormEmployeeRate) || 5) / 100 : (Number(ssoFormEmployeeRate) || 0.05);
                      const emrRate = (Number(ssoFormEmployerRate) || 5) > 1 ? (Number(ssoFormEmployerRate) || 5) / 100 : (Number(ssoFormEmployerRate) || 0.05);
                      const minBaseCents = Math.round((Number(ssoFormMinBase) || 1650) * 100);
                      const maxBaseCents = Math.round((Number(ssoFormMaxBase) || 17500) * 100);

                      const policy: SocialSecurityPolicy = {
                        id: ssoFormId.trim() || `sso_th_${Date.now()}`,
                        name: ssoFormName.trim() || "SSO Policy",
                        country: "TH",
                        scheme: "SSO",
                        section: ssoFormSection,
                        employeeRate: empRate,
                        employerRate: emrRate,
                        minimumWageBaseCents: minBaseCents,
                        maximumWageBaseCents: maxBaseCents,
                        effectiveFrom: ssoFormEffectiveFrom || "2026-01-01",
                        effectiveTo: ssoFormEffectiveTo || undefined,
                        isTemporaryReduction: ssoFormIsTemp,
                        description: ssoFormDesc.trim() || undefined,
                        createdAtISO: new Date().toISOString(),
                      };

                      await db.upsertSocialSecurityPolicy(policy);
                      setShowAddSsoVersion(false);
                    } catch (err: unknown) {
                      setSsoError(err instanceof Error ? err.message : t("errors.GENERIC"));
                    } finally {
                      setSsoSaving(false);
                    }
                  }}
                >
                  {t("admin.payroll.ssoModal.savePolicy")}
                </Button>
              </div>
            </div>
          ) : null}

          {/* Active Policies List */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-200">{t("admin.payroll.ssoModal.versionListTitle")}</div>
            {ssoPolicies.map(pol => (
              <div key={pol.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-3.5 space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{pol.name}</span>
                    <Badge tone="neutral" className="text-[10px] text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/40">
                      {pol.section}
                    </Badge>
                    {pol.isTemporaryReduction && (
                      <Badge tone="neutral" className="text-[10px] text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/40">
                        {t("admin.payroll.ssoModal.tempReductionBadge")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    ID: {pol.id}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <div>
                    <span>{t("admin.payroll.ssoModal.rateEmployee")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{pol.employeeRate < 1 ? Math.round(pol.employeeRate * 100) : pol.employeeRate}%</span>
                  </div>
                  <div>
                    <span>{t("admin.payroll.ssoModal.rateEmployer")}</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">{pol.employerRate < 1 ? Math.round(pol.employerRate * 100) : pol.employerRate}%</span>
                  </div>
                  <div>
                    <span>{t("admin.payroll.ssoModal.baseRange")}</span>
                    <span className="font-medium text-slate-900 dark:text-slate-200 tabular-nums">{(pol.minimumWageBaseCents / 100).toLocaleString()} ~ {(pol.maximumWageBaseCents / 100).toLocaleString()} ฿</span>
                  </div>
                  <div>
                    <span>{t("admin.payroll.ssoModal.effectivePeriod")}</span>
                    <span className="text-slate-700 dark:text-slate-300 tabular-nums">{pol.effectiveFrom} ~ {pol.effectiveTo || t("admin.payroll.ssoModal.permanent")}</span>
                  </div>
                </div>

                {pol.description && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {pol.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </Dialog>

      {/* Thailand Personal Income Tax (PIT) Policy Configuration Dialog */}
      <Dialog
        open={openTaxModal}
        title={t("admin.payroll.pitModal.title")}
        description={t("admin.payroll.pitModal.desc")}
        onClose={() => setOpenTaxModal(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpenTaxModal(false)}>
              {t("action.close")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {t("admin.payroll.pitModal.activePolicyDesc")}
            </div>
            {!showAddTaxVersion ? (
              <Button size="sm" onClick={() => {
                setTaxFormId(`th_pit_${Date.now()}`);
                setShowAddTaxVersion(true);
              }}>
                <Plus className="h-4 w-4" />
                {t("admin.payroll.pitModal.createVersion")}
              </Button>
            ) : null}
          </div>

          {taxError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{taxError}</span>
            </div>
          )}

          {/* Add New Tax Policy Form */}
          {showAddTaxVersion ? (
            <div className="rounded-xl border border-sky-200 dark:border-sky-900/40 bg-sky-50 dark:bg-sky-950/20 p-4 space-y-3 shadow-sm">
              <div className="text-xs font-bold text-sky-900 dark:text-sky-300">{t("admin.payroll.pitModal.formTitle")}</div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.policyName")}</label>
                  <Input value={taxFormName} onChange={e => setTaxFormName(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.taxYear")}</label>
                  <Input type="number" value={taxFormYear} onChange={e => setTaxFormYear(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.effectiveFrom")}</label>
                  <Input type="date" value={taxFormEffectiveFrom} onChange={e => setTaxFormEffectiveFrom(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.expenseRate")}</label>
                  <Input type="number" value={taxFormExpenseRate} onChange={e => setTaxFormExpenseRate(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.expenseMax")}</label>
                  <Input type="number" value={taxFormExpenseMax} onChange={e => setTaxFormExpenseMax(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.personalAllowance")}</label>
                  <Input type="number" value={taxFormPersonalAllowance} onChange={e => setTaxFormPersonalAllowance(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.spouseAllowance")}</label>
                  <Input type="number" value={taxFormSpouseAllowance} onChange={e => setTaxFormSpouseAllowance(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.childAllowance")}</label>
                  <Input type="number" value={taxFormChildAllowance} onChange={e => setTaxFormChildAllowance(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.parentAllowance")}</label>
                  <Input type="number" value={taxFormParentAllowance} onChange={e => setTaxFormParentAllowance(e.target.value)} />
                </div>
              </div>

              <div className="text-xs">
                <label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.notes")}</label>
                <Input value={taxFormDesc} onChange={e => setTaxFormDesc(e.target.value)} placeholder={t("admin.payroll.pitModal.notes")} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button size="sm" variant="secondary" onClick={() => setShowAddTaxVersion(false)}>{t("action.cancel")}</Button>
                <Button
                  size="sm"
                  disabled={taxSaving}
                  onClick={async () => {
                    setTaxSaving(true);
                    setTaxError("");
                    try {
                      const expRate = (Number(taxFormExpenseRate) || 50) > 1 ? (Number(taxFormExpenseRate) || 50) / 100 : (Number(taxFormExpenseRate) || 0.5);
                      const expMaxCents = Math.round((Number(taxFormExpenseMax) || 100000) * 100);
                      const personalCents = Math.round((Number(taxFormPersonalAllowance) || 60000) * 100);
                      const spouseCents = Math.round((Number(taxFormSpouseAllowance) || 60000) * 100);
                      const childCents = Math.round((Number(taxFormChildAllowance) || 30000) * 100);
                      const parentCents = Math.round((Number(taxFormParentAllowance) || 30000) * 100);

                      const brackets = [
                        { minNetIncomeCents: 0, maxNetIncomeCents: 15000000, rate: 0.0, label: "0 – 150,000 THB (Exempt)" },
                        { minNetIncomeCents: 15000000, maxNetIncomeCents: 30000000, rate: 0.05, label: "150,001 – 300,000 THB (5%)" },
                        { minNetIncomeCents: 30000000, maxNetIncomeCents: 50000000, rate: 0.10, label: "300,001 – 500,000 THB (10%)" },
                        { minNetIncomeCents: 50000000, maxNetIncomeCents: 75000000, rate: 0.15, label: "500,001 – 750,000 THB (15%)" },
                        { minNetIncomeCents: 75000001, maxNetIncomeCents: 100000000, rate: 0.20, label: "750,001 – 1,000,000 THB (20%)" },
                        { minNetIncomeCents: 100000001, maxNetIncomeCents: 200000000, rate: 0.25, label: "1,000,001 – 2,000,000 THB (25%)" },
                        { minNetIncomeCents: 200000001, maxNetIncomeCents: 500000000, rate: 0.30, label: "2,000,001 – 5,000,000 THB (30%)" },
                        { minNetIncomeCents: 500000001, maxNetIncomeCents: null, rate: 0.35, label: "> 5,000,000 THB (35%)" },
                      ];

                      const policy: ThailandTaxPolicy = {
                        id: taxFormId.trim() || `th_pit_${Date.now()}`,
                        name: taxFormName.trim() || "Thailand Tax Policy",
                        taxYear: parseInt(taxFormYear, 10) || 2026,
                        version: 1,
                        status: "ACTIVE",
                        effectiveFrom: taxFormEffectiveFrom || "2026-01-01",
                        description: taxFormDesc.trim() || undefined,
                        notes: taxFormDesc.trim() || undefined,
                        expenseDeductionRate: expRate,
                        expenseDeductionMaximumCents: expMaxCents,
                        standardExpenseRate: expRate,
                        standardExpenseMaxCents: expMaxCents,
                        personalAllowanceCents: personalCents,
                        spouseAllowanceCents: spouseCents,
                        childAllowancePerPersonCents: childCents,
                        parentAllowancePerPersonCents: parentCents,
                        maxInsuranceDeductionCents: 10000000,
                        maxHealthInsuranceDeductionCents: 2500000,
                        maxProvidentFundDeductionCents: 50000000,
                        maxHomeLoanInterestDeductionCents: 10000000,
                        taxBrackets: brackets,
                        annualTaxBrackets: brackets,
                        withholdingMethod: "ANNUALIZED_PROJECTION",
                        roundingPolicy: "ROUND_HALF_UP",
                        createdAtISO: new Date().toISOString(),
                      };

                      await db.upsertThailandTaxPolicy(policy);
                      setShowAddTaxVersion(false);
                    } catch (err: unknown) {
                      setTaxError(err instanceof Error ? err.message : t("errors.GENERIC"));
                    } finally {
                      setTaxSaving(false);
                    }
                  }}
                >
                  {t("admin.payroll.pitModal.save")}
                </Button>
              </div>
            </div>
          ) : null}

          {/* Active Tax Policies List */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-200">{t("admin.payroll.pitModal.bracketsListTitle")}</div>
            {taxPolicies.map(pol => (
              <div key={pol.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-3.5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{pol.name}</span>
                    <Badge tone="neutral" className="text-[10px] text-sky-700 dark:text-sky-400 border-sky-300 dark:border-sky-800/40 bg-sky-50 dark:bg-sky-950/40 tabular-nums">
                      {pol.taxYear}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-500">
                    ID: {pol.id}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <div>
                    <span>{t("admin.payroll.pitModal.expenseDeductSummary")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {Math.round((pol.expenseDeductionRate || pol.standardExpenseRate || 0.5) * 100)}% (Max {formatTHBFromCents(pol.expenseDeductionMaximumCents || pol.standardExpenseMaxCents || 10000000)})
                    </span>
                  </div>
                  <div>
                    <span>{t("admin.payroll.pitModal.personalAllowanceSummary")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{formatTHBFromCents(pol.personalAllowanceCents)}</span>
                  </div>
                  <div>
                    <span>{t("admin.payroll.pitModal.spouseChildSummary")}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatTHBFromCents(pol.spouseAllowanceCents || 6000000)} / {formatTHBFromCents(pol.childAllowancePerPersonCents || 3000000)}
                    </span>
                  </div>
                  <div>
                    <span>{t("admin.payroll.pitModal.methodSummary")}</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{pol.withholdingMethod || "ANNUALIZED_PROJECTION"}</span>
                  </div>
                </div>

                {/* Brackets table summary */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden text-[11px]">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-2 font-medium">{t("admin.payroll.pitModal.colBracketLevel")}</th>
                        <th className="p-2 font-medium">{t("admin.payroll.pitModal.colBracketRange")}</th>
                        <th className="p-2 text-right font-medium">{t("admin.payroll.pitModal.colBracketRate")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-800 dark:text-slate-200">
                      {(pol.taxBrackets || pol.annualTaxBrackets || []).map((b, bIdx) => (
                        <tr key={bIdx}>
                          <td className="p-2">{b.label ? b.label.split(" (")[0] : t("admin.payroll.pitModal.levelPrefix", { level: bIdx + 1 })}</td>
                          <td className="p-2 tabular-nums">
                            {formatTHBFromCents(b.minNetIncomeCents)} ~ {b.maxNetIncomeCents ? formatTHBFromCents(b.maxNetIncomeCents) : t("admin.payroll.pitModal.levelAbove")}
                          </td>
                          <td className="p-2 text-right font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                            {Math.round(b.rate * 100)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Dialog>

      {/* Admin Payslip Preview Modal */}
      <Dialog
        open={openPayslipModal}
        title={previewPayslipItem ? t("admin.payroll.payslipPreviewTitle", { name: previewPayslipItem.employeeSnapshot.name, month: formatLocalizedMonth(previewPayslipItem.monthISO, lang) }) : t("admin.payroll.viewPayslip")}
        description={previewPayslipItem?.payslipNumber}
        onClose={() => setOpenPayslipModal(false)}
      >
        <div className="max-h-[80vh] overflow-y-auto pr-1">
          {previewPayslipItem && (
            <PayslipDocument
              payslip={previewPayslipItem}
              showAdminActions={true}
              onIssueOfficial={async () => {
                await db.issueOfficialPayslip({ payslip: previewPayslipItem });
                setOpenPayslipModal(false);
              }}
              onVoid={async () => {
                await db.voidPayslip({ id: previewPayslipItem.id, reason: "Void and reissue" });
                setOpenPayslipModal(false);
              }}
            />
          )}
        </div>
      </Dialog>
    </div>
  );
}
