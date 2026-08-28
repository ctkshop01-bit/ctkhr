import { useState, useEffect, useMemo } from "react";
import {
  User as UserIcon,
  Briefcase,
  DollarSign,
  Shield,
  CheckCircle2,
  RefreshCw,
  Eye,
  EyeOff,
  AlertCircle,
  Clock,
  CreditCard,
  Calendar,
} from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Badge from "@/components/ui/Badge";
import type {
  PublicUser,
  EmploymentType,
  UserStatus,
  GenderType,
  OtMethodType,
  PaymentMethodType,
  SocialSecuritySection,
  TaxSpouseStatus,
} from "@/types/domain";
import { useDbStore } from "@/stores/dbStore";
import { createId, toDateISO } from "@/utils/core";
import { useT } from "@/i18n/useT";
import { useI18nStore } from "@/stores/i18nStore";
import {
  localizeDepartment,
  localizePosition,
  localizeShiftName,
  NATIONALITY_OPTIONS,
  DEPARTMENT_OPTIONS,
  POSITION_OPTIONS,
  RELATIONSHIP_OPTIONS,
  BANK_OPTIONS,
} from "@/utils/masterDataLocalization";

export type FormTabKey = "basic" | "work" | "payroll" | "statutory" | "account";

export interface EmployeeFormData {
  id: string;
  // Step 1: 基本资料 (Basic Info + Contact)
  employeeNo: string;
  name: string; // fallback display name
  nameTh: string;
  nameZh: string;
  nameEn: string;
  nickname: string;
  gender: GenderType;
  birthDate: string;
  nationality: string;
  photoUrl: string;
  phone: string;
  email: string;
  lineId: string;
  address: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;

  // Step 2: 工作与班次 (Work & Official Shift)
  company: string;
  department: string;
  title: string;
  directReportTo: string;
  employmentType: EmploymentType;
  employmentStartDate: string;
  probationEndDate: string;
  monthlyPaidLeaveDays: string;
  status: UserStatus;
  primaryAttendanceLocationId: string;
  assignedShiftId: string;
  shiftName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  breakStartTime: string;
  breakEndTime: string;
  weeklyOffDays: number[];

  // Step 3: 薪资与银行 (Salary & Bank)
  baseSalary: string;
  salaryEffectiveDate: string;
  salaryChangeReason: string;
  otMethod: OtMethodType;
  overtimeHourlyRate: string;
  paymentMethod: PaymentMethodType;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;

  // Step 4: SSO / PIT (Social Security & Personal Income Tax)
  taxIdNumber: string;
  socialSecurityEnabled: boolean;
  socialSecuritySection: SocialSecuritySection;
  socialSecurityNumber: string;
  socialSecurityEffectiveFrom: string;
  socialSecurityEffectiveTo: string;

  // Tax Deductions Profile
  taxSpouseStatus: TaxSpouseStatus;
  taxChildrenCount: string;
  taxParentsCount: string;
  taxLifeInsurance: string;
  taxHealthInsurance: string;
  taxProvidentFund: string;
  taxHomeLoanInterest: string;
  taxOtherApproved: string;
  taxPreviousIncome: string;
  taxPreviousTaxWithheld: string;

  // Step 5: 登录与确认
  username: string;
  password?: string;
  mustChangePasswordOnFirstLogin: boolean;
}

interface Props {
  open: boolean;
  editingUser: PublicUser | null;
  onClose: () => void;
  onSuccess?: () => void;
}

function defaultLeaveDaysForType(type: EmploymentType): string {
  if (type === "probation") return "0";
  if (type === "temporary" || type === "part_time") return "0";
  return "4";
}

function buildEmptyFormData(existingUsersCount: number): EmployeeFormData {
  const nextNum = existingUsersCount + 1;
  const autoEmpNo = `EMP-${String(nextNum).padStart(3, "0")}`;
  const today = toDateISO(new Date());

  return {
    id: createId("usr"),
    employeeNo: autoEmpNo,
    name: "",
    nameTh: "",
    nameZh: "",
    nameEn: "",
    nickname: "",
    gender: "male",
    birthDate: "1995-01-01",
    nationality: "TH",
    photoUrl: "",
    phone: "",
    email: "",
    lineId: "",
    address: "",
    emergencyContactName: "",
    emergencyContactRelation: "parents",
    emergencyContactPhone: "",

    company: "CTHR Holding Co., Ltd.",
    department: "production",
    title: "operator",
    directReportTo: "",
    employmentType: "regular",
    employmentStartDate: today,
    probationEndDate: "",
    monthlyPaidLeaveDays: "4",
    status: "active",
    primaryAttendanceLocationId: "",
    assignedShiftId: "shift_standard_default",
    shiftName: "shift_standard_default",
    shiftStartTime: "08:00",
    shiftEndTime: "17:00",
    breakStartTime: "12:00",
    breakEndTime: "13:00",
    weeklyOffDays: [0], // Sunday

    baseSalary: "15000",
    salaryEffectiveDate: today,
    salaryChangeReason: "initial_onboarding",
    otMethod: "default",
    overtimeHourlyRate: "",
    paymentMethod: "bank_transfer",
    bankName: "Kasikorn Bank",
    bankAccountName: "",
    bankAccountNumber: "",

    taxIdNumber: "",
    socialSecurityEnabled: true,
    socialSecuritySection: "SECTION_33",
    socialSecurityNumber: "",
    socialSecurityEffectiveFrom: today,
    socialSecurityEffectiveTo: "",

    taxSpouseStatus: "SINGLE",
    taxChildrenCount: "0",
    taxParentsCount: "0",
    taxLifeInsurance: "0",
    taxHealthInsurance: "0",
    taxProvidentFund: "0",
    taxHomeLoanInterest: "0",
    taxOtherApproved: "0",
    taxPreviousIncome: "0",
    taxPreviousTaxWithheld: "0",

    username: "",
    password: "Password123!",
    mustChangePasswordOnFirstLogin: true,
  };
}

export default function EmployeeFormDialog({
 open, editingUser, onClose, onSuccess }: Props) {
  const db = useDbStore();
  const t = useT();
  const { lang } = useI18nStore();
  const { users, upsertEmployee, loadSharedSnapshot, attendanceLocations, companyShiftConfig } = db;

  const [activeTab, setActiveTab] = useState<FormTabKey>("basic");
  const [form, setForm] = useState<EmployeeFormData>(() => buildEmptyFormData(users.length));
  const [showPassword, setShowPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>("");

  const isEditing = Boolean(editingUser);

  // Sync form when dialog opens or editingUser changes
  useEffect(() => {
    if (!open) return;

    if (editingUser) {
      const taxProfile = (db.employeeTaxProfiles || []).find(p => p.userId === editingUser.id);
      const shiftSchedule = (db.shiftSchedules || []).find(s => s.userId === editingUser.id);
      const defaultShift = companyShiftConfig?.defaultShift;

      setForm({
        id: editingUser.id,
        employeeNo: editingUser.employeeNo || `EMP-${editingUser.id.slice(-4).toUpperCase()}`,
        name: editingUser.name || "",
        nameTh: editingUser.nameTh || editingUser.name || "",
        nameZh: editingUser.nameZh || "",
        nameEn: editingUser.nameEn || "",
        nickname: editingUser.nickname || "",
        gender: editingUser.gender || "male",
        birthDate: editingUser.birthDate || "1995-01-01",
        nationality: editingUser.nationality || "TH",
        photoUrl: editingUser.photoUrl || "",
        phone: editingUser.phone || "",
        email: editingUser.email || "",
        lineId: editingUser.lineId || "",
        address: editingUser.address || "",
        emergencyContactName: editingUser.emergencyContactName || "",
        emergencyContactRelation: editingUser.emergencyContactRelation || "parents",
        emergencyContactPhone: editingUser.emergencyContactPhone || "",

        company: editingUser.company || "CTHR Holding Co., Ltd.",
        department: editingUser.department || "production",
        title: editingUser.title || "operator",
        directReportTo: editingUser.directReportTo || "",
        employmentType: editingUser.employmentType || "regular",
        employmentStartDate: editingUser.employmentStartDate || "",
        probationEndDate: editingUser.probationEndDate || "",
        monthlyPaidLeaveDays: String(editingUser.monthlyPaidLeaveDays ?? defaultLeaveDaysForType(editingUser.employmentType || "regular")),
        status: editingUser.status || "active",
        primaryAttendanceLocationId: editingUser.primaryAttendanceLocationId || "",
        assignedShiftId: shiftSchedule?.id || "shift_standard_default",
        shiftName: shiftSchedule?.shiftName || defaultShift?.shiftName || "shift_standard_default",
        shiftStartTime: shiftSchedule?.startTimeHM || defaultShift?.startTimeHM || "08:00",
        shiftEndTime: shiftSchedule?.endTimeHM || defaultShift?.endTimeHM || "17:00",
        breakStartTime: shiftSchedule?.breakStartHM || defaultShift?.breakStartHM || "12:00",
        breakEndTime: shiftSchedule?.breakEndHM || defaultShift?.breakEndHM || "13:00",
        weeklyOffDays: editingUser.weeklyOffDays || [0],

        baseSalary: (editingUser.baseSalaryCents / 100).toFixed(2),
        salaryEffectiveDate: toDateISO(new Date()),
        salaryChangeReason: "profile_update",
        otMethod: editingUser.otMethod || (editingUser.overtimeHourlyRateCents ? "override" : "default"),
        overtimeHourlyRate: editingUser.overtimeHourlyRateCents ? (editingUser.overtimeHourlyRateCents / 100).toFixed(2) : "",
        paymentMethod: editingUser.paymentMethod || "bank_transfer",
        bankName: editingUser.bankName || "Kasikorn Bank",
        bankAccountName: editingUser.bankAccountName || editingUser.name || "",
        bankAccountNumber: editingUser.bankAccountNumber || "",

        taxIdNumber: editingUser.taxId || taxProfile?.taxIdNumber || "",
        socialSecurityEnabled: editingUser.socialSecurityEnabled !== false,
        socialSecuritySection: editingUser.socialSecuritySection || "SECTION_33",
        socialSecurityNumber: editingUser.socialSecurityNumber || "",
        socialSecurityEffectiveFrom: editingUser.socialSecurityEffectiveFrom || "",
        socialSecurityEffectiveTo: editingUser.socialSecurityEffectiveTo || "",

        taxSpouseStatus: taxProfile?.spouseStatus || "SINGLE",
        taxChildrenCount: String(taxProfile?.childrenCount || 0),
        taxParentsCount: String(taxProfile?.parentsCount || 0),
        taxLifeInsurance: String((taxProfile?.lifeInsuranceDeductionCents || 0) / 100),
        taxHealthInsurance: String((taxProfile?.healthInsuranceDeductionCents || 0) / 100),
        taxProvidentFund: String((taxProfile?.providentFundDeductionCents || 0) / 100),
        taxHomeLoanInterest: String((taxProfile?.homeLoanInterestDeductionCents || 0) / 100),
        taxOtherApproved: String((taxProfile?.otherApprovedDeductionCents || 0) / 100),
        taxPreviousIncome: String((taxProfile?.previousEmployerIncomeCents || 0) / 100),
        taxPreviousTaxWithheld: String((taxProfile?.previousEmployerTaxWithheldCents || 0) / 100),

        username: editingUser.username || "",
        password: "",
        mustChangePasswordOnFirstLogin: Boolean(editingUser.mustChangePasswordOnFirstLogin),
      });
    } else {
      setForm(buildEmptyFormData(users.length));
    }
    setActiveTab("basic");
    setError("");
  }, [open, editingUser, users.length, companyShiftConfig?.defaultShift, db.employeeTaxProfiles, db.shiftSchedules]);

  // Real-time validations
  const validationErrors = useMemo(() => {
    const errors: Record<FormTabKey, string[]> = {
      basic: [],
      work: [],
      payroll: [],
      statutory: [],
      account: [],
    };

    // 1. Basic
    if (!form.name.trim() && !form.nameTh.trim() && !form.nameZh.trim() && !form.nameEn.trim()) {
      errors.basic.push(t("employeeForm.valNameRequired"));
    }
    if (!form.employeeNo.trim()) {
      errors.basic.push(t("employeeForm.valEmpNoRequired"));
    } else {
      const dup = users.find(u => u.id !== form.id && u.employeeNo?.toLowerCase() === form.employeeNo.trim().toLowerCase());
      if (dup) errors.basic.push(t("employeeForm.valEmpNoDuplicate", { empNo: form.employeeNo }));
    }

    // 2. Work
    if (!form.department.trim()) errors.work.push(t("employeeForm.valDeptRequired"));
    if (!form.title.trim()) errors.work.push(t("employeeForm.valTitleRequired"));
    if (!form.employmentStartDate) errors.work.push(t("employeeForm.valStartDateRequired"));

    // 3. Payroll
    const salaryNum = Number(form.baseSalary);
    if (!Number.isFinite(salaryNum) || salaryNum < 0) {
      errors.payroll.push(t("employeeForm.valSalaryInvalid"));
    }
    if (form.otMethod === "override") {
      const rateNum = Number(form.overtimeHourlyRate);
      if (!Number.isFinite(rateNum) || rateNum <= 0) {
        errors.payroll.push(t("employeeForm.valOtRateInvalid"));
      }
    }

    // 4. Statutory / SSO & PIT
    if (form.socialSecurityEnabled && form.taxIdNumber.trim() && form.taxIdNumber.trim().length !== 13) {
      errors.statutory.push(t("employeeForm.valTaxIdInvalid"));
    }

    // 5. Account
    if (!form.username.trim()) {
      errors.account.push(t("employeeForm.valUsernameRequired"));
    } else {
      const dupUser = users.find(u => u.id !== form.id && u.username.toLowerCase() === form.username.trim().toLowerCase());
      if (dupUser) errors.account.push(t("employeeForm.valUsernameDuplicate", { username: form.username }));
    }
    if (!isEditing && (!form.password || form.password.length < 12)) {
      errors.account.push(t("employeeForm.valPasswordMinLength"));
    }

    return errors;
  }, [form, users, isEditing, t]);

  const hasAnyErrors = Object.values(validationErrors).some(arr => arr.length > 0);

  // Helper to calculate +90 and +119 days probation
  const setProbationDays = (days: number) => {
    if (!form.employmentStartDate) return;
    const start = new Date(form.employmentStartDate);
    start.setDate(start.getDate() + days);
    setForm(prev => ({ ...prev, probationEndDate: toDateISO(start) }));
  };

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let res = "";
    for (let i = 0; i < 8; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setForm(prev => ({ ...prev, password: res + "!9" }));
  };

  const handleSelectOfficialShift = (shiftId: string) => {
    if (shiftId === "shift_standard_default" || shiftId === "standard") {
      setForm(prev => ({
        ...prev,
        assignedShiftId: "shift_standard_default",
        shiftName: "shift_standard_default",
        shiftStartTime: companyShiftConfig?.defaultShift?.startTimeHM || "08:00",
        shiftEndTime: companyShiftConfig?.defaultShift?.endTimeHM || "17:00",
        breakStartTime: companyShiftConfig?.defaultShift?.breakStartHM || "12:00",
        breakEndTime: companyShiftConfig?.defaultShift?.breakEndHM || "13:00",
      }));
    } else if (shiftId === "shift_early") {
      setForm(prev => ({
        ...prev,
        assignedShiftId: "shift_early",
        shiftName: "shift_early",
        shiftStartTime: "07:00",
        shiftEndTime: "16:00",
        breakStartTime: "11:30",
        breakEndTime: "12:30",
      }));
    } else if (shiftId === "shift_late") {
      setForm(prev => ({
        ...prev,
        assignedShiftId: "shift_late",
        shiftName: "shift_late",
        shiftStartTime: "13:00",
        shiftEndTime: "22:00",
        breakStartTime: "17:30",
        breakEndTime: "18:30",
      }));
    }
  };

  const handleSubmit = async () => {
    if (saving) return;

    if (hasAnyErrors) {
      // Find first tab with error and jump there
      const tabs: FormTabKey[] = ["basic", "work", "payroll", "statutory", "account"];
      for (const tabItem of tabs) {
        if (validationErrors[tabItem].length > 0) {
          setActiveTab(tabItem);
          setError(validationErrors[tabItem][0]);
          return;
        }
      }
    }

    setError("");
    setSaving(true);

    try {
      const baseSalary = Number(form.baseSalary) || 0;
      const baseSalaryCents = Math.round(baseSalary * 100);

      const rate = Number(form.overtimeHourlyRate);
      const overtimeHourlyRateCents = form.otMethod === "override" && Number.isFinite(rate) && rate > 0
        ? Math.round(rate * 100)
        : undefined;

      const leaveDays = Number(form.monthlyPaidLeaveDays);
      const monthlyPaidLeaveDays = Number.isFinite(leaveDays) ? Math.max(0, Math.round(leaveDays)) : 0;

      const resolvedDisplayName = form.name.trim() || form.nameTh.trim() || form.nameZh.trim() || form.nameEn.trim() || form.username.trim();

      // 1. Upsert Employee Record
      await upsertEmployee({
        id: form.id,
        employeeNo: form.employeeNo.trim(),
        username: form.username.trim(),
        name: resolvedDisplayName,
        nameTh: form.nameTh.trim() || undefined,
        nameZh: form.nameZh.trim() || undefined,
        nameEn: form.nameEn.trim() || undefined,
        nickname: form.nickname.trim() || undefined,
        gender: form.gender,
        birthDate: form.birthDate || undefined,
        nationality: form.nationality.trim() || undefined,
        photoUrl: form.photoUrl.trim() || undefined,

        company: form.company.trim() || undefined,
        department: form.department.trim() || undefined,
        title: form.title.trim() || undefined,
        directReportTo: form.directReportTo.trim() || undefined,
        employmentType: form.employmentType,
        employmentStartDate: form.employmentStartDate.trim() || undefined,
        probationEndDate: form.probationEndDate.trim() || undefined,
        monthlyPaidLeaveDays,
        status: form.status,
        weeklyOffDays: form.weeklyOffDays,
        primaryAttendanceLocationId: form.primaryAttendanceLocationId || undefined,

        baseSalaryCents,
        overtimeHourlyRateCents,
        otMethod: form.otMethod,
        paymentMethod: form.paymentMethod,
        bankName: form.bankName.trim() || undefined,
        bankAccountName: form.bankAccountName.trim() || undefined,
        bankAccountNumber: form.bankAccountNumber.trim() || undefined,
        taxId: form.taxIdNumber.trim() || undefined,

        socialSecurityEnabled: form.socialSecurityEnabled,
        socialSecuritySection: form.socialSecuritySection,
        socialSecurityNumber: form.socialSecurityNumber.trim() || undefined,
        socialSecurityEffectiveFrom: form.socialSecurityEffectiveFrom.trim() || undefined,
        socialSecurityEffectiveTo: form.socialSecurityEffectiveTo.trim() || undefined,

        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        lineId: form.lineId.trim() || undefined,
        address: form.address.trim() || undefined,
        emergencyContactName: form.emergencyContactName.trim() || undefined,
        emergencyContactRelation: form.emergencyContactRelation.trim() || undefined,
        emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,

        password: form.password?.trim() || undefined,
        mustChangePasswordOnFirstLogin: form.mustChangePasswordOnFirstLogin,
        salaryEffectiveDate: form.salaryEffectiveDate,
        salaryChangeReason: form.salaryChangeReason,
      });

      // 2. Upsert Tax Profile (SSO & PIT)
      await db.upsertEmployeeTaxProfile({
        userId: form.id,
        taxIdNumber: form.taxIdNumber.trim() || undefined,
        spouseStatus: form.taxSpouseStatus,
        childrenCount: Math.max(0, parseInt(form.taxChildrenCount || "0", 10)),
        parentsCount: Math.max(0, parseInt(form.taxParentsCount || "0", 10)),
        lifeInsuranceDeductionCents: Math.round((Number(form.taxLifeInsurance) || 0) * 100),
        healthInsuranceDeductionCents: Math.round((Number(form.taxHealthInsurance) || 0) * 100),
        providentFundDeductionCents: Math.round((Number(form.taxProvidentFund) || 0) * 100),
        homeLoanInterestDeductionCents: Math.round((Number(form.taxHomeLoanInterest) || 0) * 100),
        otherApprovedDeductionCents: Math.round((Number(form.taxOtherApproved) || 0) * 100),
        previousEmployerIncomeCents: Math.round((Number(form.taxPreviousIncome) || 0) * 100),
        previousEmployerTaxWithheldCents: Math.round((Number(form.taxPreviousTaxWithheld) || 0) * 100),
      });

      // 3. Upsert Shift Schedule (Reference Official Shift)
      if (form.shiftStartTime && form.shiftEndTime) {
        await db.upsertShiftSchedule({
          id: `shift_${form.id}`,
          userId: form.id,
          shiftName: form.shiftName || "标准班 / กะมาตรฐาน",
          startTimeHM: form.shiftStartTime,
          endTimeHM: form.shiftEndTime,
          breakStartHM: form.breakStartTime || "12:00",
          breakEndHM: form.breakEndTime || "13:00",
          weeklyOffDays: form.weeklyOffDays,
          effectiveFrom: form.employmentStartDate || "2026-01-01",
        });
      }

      await loadSharedSnapshot();
      onSuccess?.();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("employeeForm.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const tabsConfig = [
    { key: "basic" as FormTabKey, label: t("employeeForm.tabBasic"), icon: UserIcon, errorCount: validationErrors.basic.length },
    { key: "work" as FormTabKey, label: t("employeeForm.tabWork"), icon: Briefcase, errorCount: validationErrors.work.length },
    { key: "payroll" as FormTabKey, label: t("employeeForm.tabPayroll"), icon: DollarSign, errorCount: validationErrors.payroll.length },
    { key: "statutory" as FormTabKey, label: t("employeeForm.tabStatutory"), icon: Shield, errorCount: validationErrors.statutory.length },
    { key: "account" as FormTabKey, label: t("employeeForm.tabAccount"), icon: CheckCircle2, errorCount: validationErrors.account.length },
  ];

  const currentTabIndex = tabsConfig.findIndex(tabItem => tabItem.key === activeTab);

  return (
    <Dialog
      open={open}
      title={isEditing ? t("employeeForm.titleEdit") : t("employeeForm.titleAdd")}
      description={
        isEditing
          ? t("employeeForm.descEdit", { name: form.name || form.nameTh || form.nameZh || form.nameEn || form.username })
          : t("employeeForm.descAdd")
      }
      onClose={onClose}
      containerClassName="max-w-[780px]"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            {currentTabIndex > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab(tabsConfig[currentTabIndex - 1].key)}
                disabled={saving}
              >
                {t("employeeForm.prevStep")}
              </Button>
            )}
            {currentTabIndex < tabsConfig.length - 1 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab(tabsConfig[currentTabIndex + 1].key)}
                disabled={saving}
              >
                {t("employeeForm.nextStep")}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {t("employeeForm.cancel")}
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? t("employeeForm.saving") : isEditing ? t("employeeForm.saveEdit") : t("employeeForm.confirmCreate")}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col space-y-4">
        {error && (
          <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 5-Step Tab Navigation Bar */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 -mx-5 px-5 gap-1 overflow-x-auto">
          {tabsConfig.map(tabItem => {
            const Icon = tabItem.icon;
            const isActive = activeTab === tabItem.key;
            return (
              <button
                key={tabItem.key}
                type="button"
                onClick={() => setActiveTab(tabItem.key)}
                className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
                    : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tabItem.label}</span>
                {tabItem.errorCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>
            );
          })}
        </div>

        {/* STEP 1: 基本资料 (Basic Info & Contact) */}
        {activeTab === "basic" && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.empNo")} <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.employeeNo}
                  onChange={e => setForm(prev => ({ ...prev, employeeNo: e.target.value }))}
                  placeholder={t("employeeForm.empNoPlaceholder")}
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.nameTh")} <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.nameTh}
                  onChange={e => {
                    const val = e.target.value;
                    setForm(prev => ({
                      ...prev,
                      nameTh: val,
                      name: prev.nameZh || val,
                      bankAccountName: prev.bankAccountName || val,
                    }));
                  }}
                  placeholder={t("employeeForm.nameThPlaceholder")}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.nameZh")}
                </label>
                <Input
                  value={form.nameZh}
                  onChange={e => {
                    const val = e.target.value;
                    setForm(prev => ({ ...prev, nameZh: val, name: val || prev.nameTh }));
                  }}
                  placeholder={t("employeeForm.nameZhPlaceholder")}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.nameEn")}
                </label>
                <Input
                  value={form.nameEn}
                  onChange={e => setForm(prev => ({ ...prev, nameEn: e.target.value }))}
                  placeholder={t("employeeForm.nameEnPlaceholder")}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.nickname")}
                </label>
                <Input
                  value={form.nickname}
                  onChange={e => setForm(prev => ({ ...prev, nickname: e.target.value }))}
                  placeholder={t("employeeForm.nicknamePlaceholder")}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.gender")}
                </label>
                <Select
                  value={form.gender}
                  onChange={e => setForm(prev => ({ ...prev, gender: e.target.value as GenderType }))}
                >
                  <option value="male">{t("employeeForm.genderMale")}</option>
                  <option value="female">{t("employeeForm.genderFemale")}</option>
                  <option value="other">{t("employeeForm.genderOther")}</option>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.birthDate")}
                </label>
                <Input
                  type="date"
                  value={form.birthDate}
                  onChange={e => setForm(prev => ({ ...prev, birthDate: e.target.value }))}
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.nationality")}
                </label>
                <Select
                  value={
                    NATIONALITY_OPTIONS.some(
                      o =>
                        o.value === form.nationality ||
                        form.nationality.toLowerCase().includes(o.labelEn.toLowerCase()) ||
                        form.nationality.includes(o.labelZh) ||
                        form.nationality.includes(o.labelTh)
                    )
                      ? NATIONALITY_OPTIONS.find(
                          o =>
                            o.value === form.nationality ||
                            form.nationality.toLowerCase().includes(o.labelEn.toLowerCase()) ||
                            form.nationality.includes(o.labelZh) ||
                            form.nationality.includes(o.labelTh)
                        )?.value || "TH"
                      : form.nationality
                  }
                  onChange={e => setForm(prev => ({ ...prev, nationality: e.target.value }))}
                >
                  {NATIONALITY_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {lang === "th" ? opt.labelTh : lang === "zh" ? opt.labelZh : opt.labelEn}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Contact Details Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t("employeeForm.contactSection")}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.phone")}
                  </label>
                  <Input
                    value={form.phone}
                    onChange={e => setForm(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="081-234-5678"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.email")}
                  </label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={e => setForm(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="emp@cthr.com"
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.lineId")}
                  </label>
                  <Input
                    value={form.lineId}
                    onChange={e => setForm(prev => ({ ...prev, lineId: e.target.value }))}
                    placeholder="LINE ID"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.emergencyContactName")}
                  </label>
                  <Input
                    value={form.emergencyContactName}
                    onChange={e => setForm(prev => ({ ...prev, emergencyContactName: e.target.value }))}
                    placeholder=""
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.emergencyContactRelation")}
                  </label>
                  <Select
                    value={
                      RELATIONSHIP_OPTIONS.some(
                        r =>
                          r.value === form.emergencyContactRelation ||
                          r.labelZh === form.emergencyContactRelation ||
                          r.labelTh === form.emergencyContactRelation ||
                          r.labelEn.toLowerCase() === form.emergencyContactRelation.toLowerCase()
                      )
                        ? RELATIONSHIP_OPTIONS.find(
                            r =>
                              r.value === form.emergencyContactRelation ||
                              r.labelZh === form.emergencyContactRelation ||
                              r.labelTh === form.emergencyContactRelation ||
                              r.labelEn.toLowerCase() === form.emergencyContactRelation.toLowerCase()
                          )?.value || "parents"
                        : form.emergencyContactRelation
                    }
                    onChange={e => setForm(prev => ({ ...prev, emergencyContactRelation: e.target.value }))}
                  >
                    {RELATIONSHIP_OPTIONS.map(rel => (
                      <option key={rel.value} value={rel.value}>
                        {lang === "th" ? rel.labelTh : lang === "zh" ? rel.labelZh : rel.labelEn}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.emergencyContactPhone")}
                  </label>
                  <Input
                    value={form.emergencyContactPhone}
                    onChange={e => setForm(prev => ({ ...prev, emergencyContactPhone: e.target.value }))}
                    placeholder="08x-xxx-xxxx"
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: 工作与班次 (Work & Shift Source of Truth) */}
        {activeTab === "work" && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.company")}
                </label>
                <Input
                  value={form.company}
                  onChange={e => setForm(prev => ({ ...prev, company: e.target.value }))}
                  placeholder="CTHR Holding Co., Ltd."
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.department")} <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={
                    DEPARTMENT_OPTIONS.some(
                      d =>
                        d.value === form.department ||
                        d.labelZh === form.department ||
                        d.labelTh === form.department ||
                        d.labelEn.toLowerCase() === form.department.toLowerCase()
                    )
                      ? DEPARTMENT_OPTIONS.find(
                          d =>
                            d.value === form.department ||
                            d.labelZh === form.department ||
                            d.labelTh === form.department ||
                            d.labelEn.toLowerCase() === form.department.toLowerCase()
                        )?.value || "production"
                      : form.department
                  }
                  onChange={e => setForm(prev => ({ ...prev, department: e.target.value }))}
                >
                  {DEPARTMENT_OPTIONS.map(dept => (
                    <option key={dept.value} value={dept.value}>
                      {lang === "th" ? dept.labelTh : lang === "zh" ? dept.labelZh : dept.labelEn}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.title")} <span className="text-rose-500">*</span>
                </label>
                <Select
                  value={
                    POSITION_OPTIONS.some(
                      p =>
                        p.value === form.title ||
                        p.labelZh === form.title ||
                        p.labelTh === form.title ||
                        p.labelEn.toLowerCase() === form.title.toLowerCase()
                    )
                      ? POSITION_OPTIONS.find(
                          p =>
                            p.value === form.title ||
                            p.labelZh === form.title ||
                            p.labelTh === form.title ||
                            p.labelEn.toLowerCase() === form.title.toLowerCase()
                        )?.value || "operator"
                      : form.title
                  }
                  onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                >
                  {POSITION_OPTIONS.map(pos => (
                    <option key={pos.value} value={pos.value}>
                      {lang === "th" ? pos.labelTh : lang === "zh" ? pos.labelZh : pos.labelEn}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.employmentType")}
                </label>
                <Select
                  value={form.employmentType}
                  onChange={e => {
                    const newType = e.target.value as EmploymentType;
                    setForm(prev => ({
                      ...prev,
                      employmentType: newType,
                      monthlyPaidLeaveDays: defaultLeaveDaysForType(newType),
                    }));
                  }}
                >
                  <option value="regular">{t("employmentType.regular")}</option>
                  <option value="probation">{t("employmentType.probation")}</option>
                  <option value="temporary">{t("employmentType.temporary")}</option>
                  <option value="part_time">{t("employmentType.part_time")}</option>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.employmentStartDate")} <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  value={form.employmentStartDate}
                  onChange={e => setForm(prev => ({ ...prev, employmentStartDate: e.target.value }))}
                  className="font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t("employeeForm.probationEndDate")}
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setProbationDays(90)}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {t("employeeForm.add90Days")}
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setProbationDays(119)}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {t("employeeForm.add119Days")}
                    </button>
                  </div>
                </div>
                <Input
                  type="date"
                  value={form.probationEndDate}
                  onChange={e => setForm(prev => ({ ...prev, probationEndDate: e.target.value }))}
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.monthlyPaidLeaveDays")}
                </label>
                <Input
                  type="number"
                  min="0"
                  max="31"
                  value={form.monthlyPaidLeaveDays}
                  onChange={e => setForm(prev => ({ ...prev, monthlyPaidLeaveDays: e.target.value }))}
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.primaryLocation")}
                </label>
                <Select
                  value={form.primaryAttendanceLocationId}
                  onChange={e => setForm(prev => ({ ...prev, primaryAttendanceLocationId: e.target.value }))}
                >
                  <option value="">{t("employeeForm.allLocationsAllowed")}</option>
                  {(attendanceLocations || []).map(loc => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} {loc.isActive ? "" : "(Disabled)"}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Official Shift Source of Truth Card */}
            <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/30 dark:bg-blue-950/20 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-blue-600" />
                  {t("employeeForm.shiftCardTitle")}
                </span>
                <Badge tone="info" className="text-[10px]">
                  {t("employeeForm.shiftCardBadge")}
                </Badge>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.selectOfficialShift")}
                </label>
                <Select
                  value={form.assignedShiftId}
                  onChange={e => handleSelectOfficialShift(e.target.value)}
                >
                  <option value="shift_standard_default">
                    {t("employeeForm.shiftStandardOption")}
                  </option>
                  <option value="shift_early">{t("employeeForm.shiftEarlyOption")}</option>
                  <option value="shift_late">{t("employeeForm.shiftLateOption")}</option>
                </Select>
              </div>

              {/* Read-Only Schedule Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">{t("employeeForm.shiftStartTimeLabel")}</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.shiftStartTime}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">{t("employeeForm.shiftEndTimeLabel")}</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.shiftEndTime}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">{t("employeeForm.breakStartTimeLabel")}</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.breakStartTime}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">{t("employeeForm.breakEndTimeLabel")}</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.breakEndTime}</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t("employeeForm.shiftTip")}
              </p>
            </div>
          </div>
        )}

        {/* STEP 3: 薪资与银行 (Salary & Bank) */}
        {activeTab === "payroll" && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.baseSalary")} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-semibold">฿</span>
                  <Input
                    type="number"
                    min="0"
                    step="100"
                    value={form.baseSalary}
                    onChange={e => setForm(prev => ({ ...prev, baseSalary: e.target.value }))}
                    placeholder="15000"
                    className="pl-7 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.otMethod")}
                </label>
                <Select
                  value={form.otMethod}
                  onChange={e => setForm(prev => ({ ...prev, otMethod: e.target.value as OtMethodType }))}
                >
                  <option value="default">{t("employeeForm.otMethodDefault")}</option>
                  <option value="override">{t("employeeForm.otMethodOverride")}</option>
                </Select>
              </div>

              {form.otMethod === "override" && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {t("employeeForm.overtimeRate")} <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.overtimeHourlyRate}
                    onChange={e => setForm(prev => ({ ...prev, overtimeHourlyRate: e.target.value }))}
                    placeholder="120"
                    className="font-mono"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.paymentMethod")}
                </label>
                <Select
                  value={form.paymentMethod}
                  onChange={e => setForm(prev => ({ ...prev, paymentMethod: e.target.value as PaymentMethodType }))}
                >
                  <option value="bank_transfer">{t("payroll.bankTransfer") || "Bank Transfer"}</option>
                  <option value="cash">{t("payroll.cash") || "Cash"}</option>
                </Select>
              </div>
            </div>

            {/* Bank Account Card */}
            {form.paymentMethod === "bank_transfer" && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-3">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  {t("employeeForm.bankCardTitle")}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                      {t("employeeForm.bankName")}
                    </label>
                    <Select
                      value={
                        BANK_OPTIONS.some(b => b.value === form.bankName || form.bankName.includes(b.value))
                          ? BANK_OPTIONS.find(b => b.value === form.bankName || form.bankName.includes(b.value))?.value || "Kasikorn Bank"
                          : form.bankName
                      }
                      onChange={e => setForm(prev => ({ ...prev, bankName: e.target.value }))}
                    >
                      {BANK_OPTIONS.map(bank => (
                        <option key={bank.value} value={bank.value}>
                          {lang === "th" ? bank.labelTh : lang === "zh" ? bank.labelZh : bank.labelEn}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                      {t("employeeForm.bankAccountName")}
                    </label>
                    <Input
                      value={form.bankAccountName}
                      onChange={e => setForm(prev => ({ ...prev, bankAccountName: e.target.value }))}
                      placeholder={t("employeeForm.bankAccountNamePlaceholder")}
                      className="text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                      {t("employeeForm.bankAccountNumber")}
                    </label>
                    <Input
                      value={form.bankAccountNumber}
                      onChange={e => setForm(prev => ({ ...prev, bankAccountNumber: e.target.value }))}
                      placeholder="123-4-56789-0"
                      className="font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Salary Adjustment Effective Date (For Edit / Audit) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-2.5">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-blue-600" />
                {t("employeeForm.salaryEffectiveCardTitle")}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.effectiveDate")}
                  </label>
                  <Input
                    type="date"
                    value={form.salaryEffectiveDate}
                    onChange={e => setForm(prev => ({ ...prev, salaryEffectiveDate: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.changeReason")}
                  </label>
                  <Input
                    value={form.salaryChangeReason}
                    onChange={e => setForm(prev => ({ ...prev, salaryChangeReason: e.target.value }))}
                    placeholder={t("employeeForm.changeReasonPlaceholder")}
                    className="text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: SSO / PIT (Social Security & Personal Income Tax) */}
        {activeTab === "statutory" && (
          <div className="space-y-4 pt-1">
            {/* Social Security Section */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-blue-600" />
                  {t("employeeForm.ssoSectionTitle")}
                </span>
                <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={form.socialSecurityEnabled}
                    onChange={e => setForm(prev => ({ ...prev, socialSecurityEnabled: e.target.checked }))}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-300">{t("employeeForm.ssoEnableSec33")}</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.taxIdNumber")}
                  </label>
                  <Input
                    value={form.taxIdNumber}
                    onChange={e => setForm(prev => ({ ...prev, taxIdNumber: e.target.value }))}
                    placeholder={t("employeeForm.taxIdPlaceholder")}
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.socialSecurityNumber")}
                  </label>
                  <Input
                    value={form.socialSecurityNumber}
                    onChange={e => setForm(prev => ({ ...prev, socialSecurityNumber: e.target.value }))}
                    placeholder={t("employeeForm.socialSecurityNumberPlaceholder")}
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.ssoEffectiveFrom")}
                  </label>
                  <Input
                    type="date"
                    value={form.socialSecurityEffectiveFrom}
                    onChange={e => setForm(prev => ({ ...prev, socialSecurityEffectiveFrom: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* PIT Deductions Profile */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t("employeeForm.pitSectionTitle")}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.spouseStatus")}
                  </label>
                  <Select
                    value={form.taxSpouseStatus}
                    onChange={e => setForm(prev => ({ ...prev, taxSpouseStatus: e.target.value as TaxSpouseStatus }))}
                  >
                    <option value="SINGLE">{t("employeeForm.spouseSingle")}</option>
                    <option value="MARRIED_NO_INCOME">{t("employeeForm.spouseMarriedNoIncome")}</option>
                    <option value="MARRIED_SEPARATE_FILING">{t("employeeForm.spouseMarriedSeparate")}</option>
                    <option value="MARRIED_JOINT_FILING">{t("employeeForm.spouseMarriedJoint")}</option>
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.childrenCount")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxChildrenCount}
                    onChange={e => setForm(prev => ({ ...prev, taxChildrenCount: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.parentsCount")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxParentsCount}
                    onChange={e => setForm(prev => ({ ...prev, taxParentsCount: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.lifeInsurance")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxLifeInsurance}
                    onChange={e => setForm(prev => ({ ...prev, taxLifeInsurance: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.healthInsurance")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxHealthInsurance}
                    onChange={e => setForm(prev => ({ ...prev, taxHealthInsurance: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.providentFund")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxProvidentFund}
                    onChange={e => setForm(prev => ({ ...prev, taxProvidentFund: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.homeLoanInterest")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxHomeLoanInterest}
                    onChange={e => setForm(prev => ({ ...prev, taxHomeLoanInterest: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.otherApproved")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxOtherApproved}
                    onChange={e => setForm(prev => ({ ...prev, taxOtherApproved: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    {t("employeeForm.previousIncome")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.taxPreviousIncome}
                    onChange={e => setForm(prev => ({ ...prev, taxPreviousIncome: e.target.value }))}
                    placeholder="0"
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: 登录与确认 (Account Credentials & Master Profile Review) */}
        {activeTab === "account" && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.username")} <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.username}
                  onChange={e => setForm(prev => ({ ...prev, username: e.target.value }))}
                  placeholder={t("employeeForm.usernamePlaceholder")}
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {t("employeeForm.accountStatus")}
                </label>
                <Select
                  value={form.status}
                  onChange={e => setForm(prev => ({ ...prev, status: e.target.value as UserStatus }))}
                >
                  <option value="active">{t("status.active")}</option>
                  <option value="probation">{t("status.probation")}</option>
                  <option value="suspended">{t("status.suspended")}</option>
                  <option value="inactive">{t("status.inactive")}</option>
                  <option value="resigned">{t("status.resigned")}</option>
                  <option value="terminated">{t("status.terminated")}</option>
                </Select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isEditing ? t("employeeForm.resetPassword") : t("employeeForm.initPassword")}{" "}
                  {!isEditing && <span className="text-rose-500">*</span>}
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="inline-flex items-center gap-1 text-[11px] font-normal text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  {t("employeeForm.randomGenerate")}
                </button>
              </div>

              <div className="relative flex items-center">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={form.password || ""}
                  onChange={e => setForm(prev => ({ ...prev, password: e.target.value }))}
                  placeholder={isEditing ? t("employeeForm.passwordPlaceholderEdit") : t("employeeForm.passwordPlaceholderAdd")}
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.mustChangePasswordOnFirstLogin}
                onChange={e => setForm(prev => ({ ...prev, mustChangePasswordOnFirstLogin: e.target.checked }))}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                {t("employeeForm.mustChangePassword")}
              </span>
            </label>

            {/* Master Profile Review Confirmation Card */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {t("employeeForm.reviewTitle")}
                </span>
                <Badge tone="success" className="text-[10px]">
                  {t("employeeForm.reviewReadyBadge")}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500 block">{t("employeeForm.reviewEmpNoName")}:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.employeeNo || "-"} / {form.nameTh || form.nameZh || form.nameEn || form.name || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">{t("employeeForm.reviewDeptTitle")}:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {localizeDepartment(form.department, lang)} · {localizePosition(form.title, lang)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">{t("employeeForm.reviewStartDateStatus")}:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.employmentStartDate || "-"} ({t(`status.${form.status}`) || form.status})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">{t("employeeForm.reviewShift")}:</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300">
                    {localizeShiftName(form.shiftName, lang)} ({form.shiftStartTime}-{form.shiftEndTime})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">{t("employeeForm.reviewSalaryOt")}:</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ฿{Number(form.baseSalary || 0).toLocaleString()} ({form.otMethod === "override" ? `฿${form.overtimeHourlyRate}/h` : t("employeeForm.reviewOtDefault")})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">{t("employeeForm.reviewSsoAccount")}:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.socialSecurityEnabled ? t("employeeForm.reviewSsoEnrolled") : t("employeeForm.reviewSsoNotEnrolled")} / @{form.username || "-"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
