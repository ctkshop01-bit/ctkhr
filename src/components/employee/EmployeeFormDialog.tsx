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
    nationality: "Thai / 泰国",
    photoUrl: "",
    phone: "",
    email: "",
    lineId: "",
    address: "",
    emergencyContactName: "",
    emergencyContactRelation: "父母",
    emergencyContactPhone: "",

    company: "CTHR Holding Co., Ltd.",
    department: "生产部",
    title: "普工",
    directReportTo: "",
    employmentType: "regular",
    employmentStartDate: today,
    probationEndDate: "",
    monthlyPaidLeaveDays: "4",
    status: "active",
    primaryAttendanceLocationId: "",
    assignedShiftId: "shift_standard_default",
    shiftName: "标准班 / กะมาตรฐาน",
    shiftStartTime: "08:00",
    shiftEndTime: "17:00",
    breakStartTime: "12:00",
    breakEndTime: "13:00",
    weeklyOffDays: [0], // Sunday

    baseSalary: "15000",
    salaryEffectiveDate: today,
    salaryChangeReason: "初始入职核定薪资",
    otMethod: "default",
    overtimeHourlyRate: "",
    paymentMethod: "bank_transfer",
    bankName: "Kasikorn Bank (开泰银行)",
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
        nationality: editingUser.nationality || "Thai / 泰国",
        photoUrl: editingUser.photoUrl || "",
        phone: editingUser.phone || "",
        email: editingUser.email || "",
        lineId: editingUser.lineId || "",
        address: editingUser.address || "",
        emergencyContactName: editingUser.emergencyContactName || "",
        emergencyContactRelation: editingUser.emergencyContactRelation || "父母",
        emergencyContactPhone: editingUser.emergencyContactPhone || "",

        company: editingUser.company || "CTHR Holding Co., Ltd.",
        department: editingUser.department || "",
        title: editingUser.title || "",
        directReportTo: editingUser.directReportTo || "",
        employmentType: editingUser.employmentType || "regular",
        employmentStartDate: editingUser.employmentStartDate || "",
        probationEndDate: editingUser.probationEndDate || "",
        monthlyPaidLeaveDays: String(editingUser.monthlyPaidLeaveDays ?? defaultLeaveDaysForType(editingUser.employmentType || "regular")),
        status: editingUser.status || "active",
        primaryAttendanceLocationId: editingUser.primaryAttendanceLocationId || "",
        assignedShiftId: shiftSchedule?.id || "shift_standard_default",
        shiftName: shiftSchedule?.shiftName || defaultShift?.shiftName || "标准班 / กะมาตรฐาน",
        shiftStartTime: shiftSchedule?.startTimeHM || defaultShift?.startTimeHM || "08:00",
        shiftEndTime: shiftSchedule?.endTimeHM || defaultShift?.endTimeHM || "17:00",
        breakStartTime: shiftSchedule?.breakStartHM || defaultShift?.breakStartHM || "12:00",
        breakEndTime: shiftSchedule?.breakEndHM || defaultShift?.breakEndHM || "13:00",
        weeklyOffDays: editingUser.weeklyOffDays || [0],

        baseSalary: (editingUser.baseSalaryCents / 100).toFixed(2),
        salaryEffectiveDate: toDateISO(new Date()),
        salaryChangeReason: "档案更新调薪",
        otMethod: editingUser.otMethod || (editingUser.overtimeHourlyRateCents ? "override" : "default"),
        overtimeHourlyRate: editingUser.overtimeHourlyRateCents ? (editingUser.overtimeHourlyRateCents / 100).toFixed(2) : "",
        paymentMethod: editingUser.paymentMethod || "bank_transfer",
        bankName: editingUser.bankName || "Kasikorn Bank (开泰银行)",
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
      errors.basic.push("请至少输入一种语言的姓名 (Thai, Chinese, or English)");
    }
    if (!form.employeeNo.trim()) {
      errors.basic.push("员工编号不能为空");
    } else {
      const dup = users.find(u => u.id !== form.id && u.employeeNo?.toLowerCase() === form.employeeNo.trim().toLowerCase());
      if (dup) errors.basic.push(`员工编号 ${form.employeeNo} 已被占用`);
    }

    // 2. Work
    if (!form.department.trim()) errors.work.push("所属部门不能为空");
    if (!form.title.trim()) errors.work.push("岗位职位不能为空");
    if (!form.employmentStartDate) errors.work.push("请填写入职日期");

    // 3. Payroll
    const salaryNum = Number(form.baseSalary);
    if (!Number.isFinite(salaryNum) || salaryNum < 0) {
      errors.payroll.push("基础工资必须为有效正数");
    }
    if (form.otMethod === "override") {
      const rateNum = Number(form.overtimeHourlyRate);
      if (!Number.isFinite(rateNum) || rateNum <= 0) {
        errors.payroll.push("指定加班时薪必须为有效正数");
      }
    }

    // 4. Statutory / SSO & PIT
    if (form.socialSecurityEnabled && form.taxIdNumber.trim() && form.taxIdNumber.trim().length !== 13) {
      errors.statutory.push("泰国个人税号/身份证号应为 13 位数字代码");
    }

    // 5. Account
    if (!form.username.trim()) {
      errors.account.push("系统登录用户名不能为空");
    } else {
      const dupUser = users.find(u => u.id !== form.id && u.username.toLowerCase() === form.username.trim().toLowerCase());
      if (dupUser) errors.account.push(`用户名 @${form.username} 已存在，请更换`);
    }
    if (!isEditing && (!form.password || form.password.length < 12)) {
      errors.account.push("新员工初始登录密码至少需要 6 位字符");
    }

    return errors;
  }, [form, users, isEditing]);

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
        shiftName: companyShiftConfig?.defaultShift?.shiftName || "标准班 / กะมาตรฐาน",
        shiftStartTime: companyShiftConfig?.defaultShift?.startTimeHM || "08:00",
        shiftEndTime: companyShiftConfig?.defaultShift?.endTimeHM || "17:00",
        breakStartTime: companyShiftConfig?.defaultShift?.breakStartHM || "12:00",
        breakEndTime: companyShiftConfig?.defaultShift?.breakEndHM || "13:00",
      }));
    } else if (shiftId === "shift_early") {
      setForm(prev => ({
        ...prev,
        assignedShiftId: "shift_early",
        shiftName: "早班 / กะเช้า",
        shiftStartTime: "07:00",
        shiftEndTime: "16:00",
        breakStartTime: "11:30",
        breakEndTime: "12:30",
      }));
    } else if (shiftId === "shift_late") {
      setForm(prev => ({
        ...prev,
        assignedShiftId: "shift_late",
        shiftName: "中班 / กะบ่าย",
        shiftStartTime: "13:00",
        shiftEndTime: "22:00",
        breakStartTime: "17:30",
        breakEndTime: "18:30",
      }));
    }
  };

  const handleSubmit = async () => {
    if (hasAnyErrors) {
      // Find first tab with error and jump there
      const tabs: FormTabKey[] = ["basic", "work", "payroll", "statutory", "account"];
      for (const t of tabs) {
        if (validationErrors[t].length > 0) {
          setActiveTab(t);
          setError(validationErrors[t][0]);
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
      setError(e instanceof Error ? e.message : "保存员工档案失败");
    } finally {
      setSaving(false);
    }
  };

  const tabsConfig = [
    { key: "basic" as FormTabKey, label: "1. 基本资料", icon: UserIcon, errorCount: validationErrors.basic.length },
    { key: "work" as FormTabKey, label: "2. 工作与班次", icon: Briefcase, errorCount: validationErrors.work.length },
    { key: "payroll" as FormTabKey, label: "3. 薪资与银行", icon: DollarSign, errorCount: validationErrors.payroll.length },
    { key: "statutory" as FormTabKey, label: "4. SSO / PIT", icon: Shield, errorCount: validationErrors.statutory.length },
    { key: "account" as FormTabKey, label: "5. 登录与确认", icon: CheckCircle2, errorCount: validationErrors.account.length },
  ];

  const currentTabIndex = tabsConfig.findIndex(t => t.key === activeTab);

  return (
    <Dialog
      open={open}
      title={isEditing ? t("admin.employees.viewProfile") : t("admin.employees.onboardingBtn")}
      description={isEditing ? `正在维护员工【${form.name || form.nameTh || form.username}】的主档案与法定配置` : "按照泰中标准建立员工基本信息、工作班次、薪酬银行、法定社保个税与登录账号"}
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
                上一步
              </Button>
            )}
            {currentTabIndex < tabsConfig.length - 1 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab(tabsConfig[currentTabIndex + 1].key)}
                disabled={saving}
              >
                下一步
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              取消
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? "正在保存..." : isEditing ? "保存修改" : "确认入职并创建档案"}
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
          {tabsConfig.map(t => {
            const Icon = t.icon;
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20"
                    : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {t.errorCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500" title={`${t.errorCount} 项需完善`} />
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
                  员工编号 <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.employeeNo}
                  onChange={e => setForm(prev => ({ ...prev, employeeNo: e.target.value }))}
                  placeholder="例如: EMP-001"
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  泰文姓名 <span className="text-rose-500">*</span>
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
                  placeholder="เช่น สมชาย ใจดี"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  中文姓名
                </label>
                <Input
                  value={form.nameZh}
                  onChange={e => {
                    const val = e.target.value;
                    setForm(prev => ({ ...prev, nameZh: val, name: val || prev.nameTh }));
                  }}
                  placeholder="例如: 张伟"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  英文姓名
                </label>
                <Input
                  value={form.nameEn}
                  onChange={e => setForm(prev => ({ ...prev, nameEn: e.target.value }))}
                  placeholder="e.g. Somchai Jaidee"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  昵称 (Nickname / ชื่อเล่น)
                </label>
                <Input
                  value={form.nickname}
                  onChange={e => setForm(prev => ({ ...prev, nickname: e.target.value }))}
                  placeholder="例如: Aom / อ้อม"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  性别
                </label>
                <Select
                  value={form.gender}
                  onChange={e => setForm(prev => ({ ...prev, gender: e.target.value as GenderType }))}
                >
                  <option value="male">男 (Male / ชาย)</option>
                  <option value="female">女 (Female / หญิง)</option>
                  <option value="other">其他 (Other / อื่นๆ)</option>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  出生日期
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
                  国籍
                </label>
                <Input
                  value={form.nationality}
                  onChange={e => setForm(prev => ({ ...prev, nationality: e.target.value }))}
                  placeholder="例如: Thai / 泰国"
                />
              </div>
            </div>

            {/* Contact Details Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                联系方式与紧急联络 (Contact & Emergency Details)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    联系电话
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
                    电子邮箱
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
                    LINE ID
                  </label>
                  <Input
                    value={form.lineId}
                    onChange={e => setForm(prev => ({ ...prev, lineId: e.target.value }))}
                    placeholder="Line 账号"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    紧急联系人姓名
                  </label>
                  <Input
                    value={form.emergencyContactName}
                    onChange={e => setForm(prev => ({ ...prev, emergencyContactName: e.target.value }))}
                    placeholder="紧急联络人"
                    className="text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    与员工关系
                  </label>
                  <Select
                    value={form.emergencyContactRelation}
                    onChange={e => setForm(prev => ({ ...prev, emergencyContactRelation: e.target.value }))}
                  >
                    <option value="父母">父母</option>
                    <option value="配偶">配偶</option>
                    <option value="子女">子女</option>
                    <option value="兄弟姐妹">兄弟姐妹</option>
                    <option value="朋友">朋友 / 同事</option>
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    紧急联系电话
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
                  所属公司法人
                </label>
                <Input
                  value={form.company}
                  onChange={e => setForm(prev => ({ ...prev, company: e.target.value }))}
                  placeholder="CTHR Holding Co., Ltd."
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  所属部门 <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.department}
                  onChange={e => setForm(prev => ({ ...prev, department: e.target.value }))}
                  placeholder="例如: 生产部 / 人事部 / 仓储部"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  岗位职位 <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.title}
                  onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="例如: 质检员 / 组长 / 普工"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  雇佣类型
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
                  入职日期 <span className="text-rose-500">*</span>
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
                    试用期截止日
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setProbationDays(90)}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      +90天
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setProbationDays(119)}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      +119天 (泰法定)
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
                  月度带薪假天数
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
                  主考勤打卡区域
                </label>
                <Select
                  value={form.primaryAttendanceLocationId}
                  onChange={e => setForm(prev => ({ ...prev, primaryAttendanceLocationId: e.target.value }))}
                >
                  <option value="">默认允许所有有效办公区域</option>
                  {(attendanceLocations || []).map(loc => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} {loc.isActive ? "" : "(已停用)"}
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
                  官方排班班次引用
                </span>
                <Badge tone="info" className="text-[10px]">
                  全局单一工时源
                </Badge>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  选择官方班次
                </label>
                <Select
                  value={form.assignedShiftId}
                  onChange={e => handleSelectOfficialShift(e.target.value)}
                >
                  <option value="shift_standard_default">
                    {companyShiftConfig?.defaultShift?.shiftName || "标准班 / กะมาตรฐาน"} (08:00 - 17:00 / 午休 12:00-13:00) [官方标准]
                  </option>
                  <option value="shift_early">早班 / กะเช้า (07:00 - 16:00 / 午休 11:30-12:30)</option>
                  <option value="shift_late">中班 / กะบ่าย (13:00 - 22:00 / 午休 17:30-18:30)</option>
                </Select>
              </div>

              {/* Read-Only Schedule Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">上班时间 (只读引用)</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.shiftStartTime}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">下班时间 (只读引用)</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.shiftEndTime}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">午休开始 (只读引用)</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.breakStartTime}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500 font-medium">午休结束 (只读引用)</div>
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">{form.breakEndTime}</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                💡 班次时间由公司官方班次统一管理，员工档案直接关联官方班次实体，确保考勤打卡、休假折算、加班计费与薪资结算规则全局一致。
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
                  基础月薪 (THB) <span className="text-rose-500">*</span>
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
                  加班费计提标准
                </label>
                <Select
                  value={form.otMethod}
                  onChange={e => setForm(prev => ({ ...prev, otMethod: e.target.value as OtMethodType }))}
                >
                  <option value="default">使用公司默认规则 (50 ฿/小时 统一标准)</option>
                  <option value="override">员工单独设置 (指定独立加班时薪)</option>
                </Select>
              </div>

              {form.otMethod === "override" && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    指定加班时薪 (THB/h) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={form.overtimeHourlyRate}
                    onChange={e => setForm(prev => ({ ...prev, overtimeHourlyRate: e.target.value }))}
                    placeholder="例如: 120"
                    className="font-mono"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  工资发放方式
                </label>
                <Select
                  value={form.paymentMethod}
                  onChange={e => setForm(prev => ({ ...prev, paymentMethod: e.target.value as PaymentMethodType }))}
                >
                  <option value="bank_transfer">{t("payroll.bankTransfer") || "银行转账"}</option>
                  <option value="cash">{t("payroll.cash") || "现金发放"}</option>
                </Select>
              </div>
            </div>

            {/* Bank Account Card */}
            {form.paymentMethod === "bank_transfer" && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 space-y-3">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  银行开户账户信息
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                      开户银行
                    </label>
                    <Select
                      value={form.bankName}
                      onChange={e => setForm(prev => ({ ...prev, bankName: e.target.value }))}
                    >
                      <option value="Kasikorn Bank">Kasikorn Bank (KBANK)</option>
                      <option value="Siam Commercial Bank (汇商银行)">Siam Commercial Bank (SCB)</option>
                      <option value="Bangkok Bank (盘谷银行)">Bangkok Bank (BBL)</option>
                      <option value="Krungthai Bank (泰京银行)">Krungthai Bank (KTB)</option>
                      <option value="TTB (军人泰纳昌银行)">TTB Bank</option>
                      <option value="Bank of Ayudhya (大城银行)">Krungsri (大城银行)</option>
                      <option value="Other">其他银行</option>
                    </Select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                      开户姓名
                    </label>
                    <Input
                      value={form.bankAccountName}
                      onChange={e => setForm(prev => ({ ...prev, bankAccountName: e.target.value }))}
                      placeholder="须与银行户名完全一致"
                      className="text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                      银行账号
                    </label>
                    <Input
                      value={form.bankAccountNumber}
                      onChange={e => setForm(prev => ({ ...prev, bankAccountNumber: e.target.value }))}
                      placeholder="例如: 123-4-56789-0"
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
                薪资生效与事由记录 (Salary Effective & Audit Log)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    生效日期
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
                    核定/调整事由
                  </label>
                  <Input
                    value={form.salaryChangeReason}
                    onChange={e => setForm(prev => ({ ...prev, salaryChangeReason: e.target.value }))}
                    placeholder="例如: 初始入职核定 / 试用期转正"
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
                  泰国社会保障 (SSO)
                </span>
                <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={form.socialSecurityEnabled}
                    onChange={e => setForm(prev => ({ ...prev, socialSecurityEnabled: e.target.checked }))}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-300">参保企业法定社保 (Section 33)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    个人税号 / 身份证号 (13位)
                  </label>
                  <Input
                    value={form.taxIdNumber}
                    onChange={e => setForm(prev => ({ ...prev, taxIdNumber: e.target.value }))}
                    placeholder="13位数字代码"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    社保卡号
                  </label>
                  <Input
                    value={form.socialSecurityNumber}
                    onChange={e => setForm(prev => ({ ...prev, socialSecurityNumber: e.target.value }))}
                    placeholder="社保卡编码"
                    className="font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    社保参保生效日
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
                个人所得税 (PIT) 减免申报配置
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    配偶扣除状态
                  </label>
                  <Select
                    value={form.taxSpouseStatus}
                    onChange={e => setForm(prev => ({ ...prev, taxSpouseStatus: e.target.value as TaxSpouseStatus }))}
                  >
                    <option value="SINGLE">单身 / 未婚 (Single - 60,000฿)</option>
                    <option value="MARRIED_NO_INCOME">已婚配偶无收入 (+60,000฿)</option>
                    <option value="MARRIED_SEPARATE_FILING">已婚配偶有收入分开申报 (60,000฿)</option>
                    <option value="MARRIED_JOINT_FILING">已婚合并申报</option>
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-0.5">
                    抚养子女数 (人 / 30,000฿/人)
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
                    赡养父母数 (人 / 30,000฿/人)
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
                    个人人寿保费扣除 (THB/年, 上限 100,000)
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
                    个人健康保费扣除 (THB/年, 上限 25,000)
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
                    公积金扣除 (THB/年, 上限 500,000)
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
                    房贷利息扣除 (THB/年, 上限 100,000)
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
                    其他法定扣除 (THB/年)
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
                    上家雇主年内应税收入 (THB)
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
                  系统登录用户名 <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={form.username}
                  onChange={e => setForm(prev => ({ ...prev, username: e.target.value }))}
                  placeholder="例如: somchai / emp001"
                  className="font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  账号状态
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
                  {isEditing ? "重置登录密码 (留空保持原密码)" : "初始登录密码"}{" "}
                  {!isEditing && <span className="text-rose-500">*</span>}
                </label>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="inline-flex items-center gap-1 text-[11px] font-normal text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  随机生成
                </button>
              </div>

              <div className="relative flex items-center">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={form.password || ""}
                  onChange={e => setForm(prev => ({ ...prev, password: e.target.value }))}
                  placeholder={isEditing ? "留空不修改，输入新密码则重置..." : "请输入初始密码（至少12位）"}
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
                首次登录强制要求员工修改密码
              </span>
            </label>

            {/* Master Profile Review Confirmation Card */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  入职档案核对与最终确认
                </span>
                <Badge tone="success" className="text-[10px]">
                  准备入库
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500 block">员工工号 / 姓名:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.employeeNo || "-"} / {form.nameTh || form.nameZh || form.nameEn || form.name || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">部门与职位:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.department || "-"} · {form.title || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">入职日期 / 状态:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.employmentStartDate || "-"} ({form.status})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">官方班次引用:</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-300">
                    {form.shiftName} ({form.shiftStartTime}-{form.shiftEndTime})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">基础薪资 / 加班:</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ฿{Number(form.baseSalary || 0).toLocaleString()} ({form.otMethod === "override" ? `独立 ฿${form.overtimeHourlyRate}/h` : "公司默认"})
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">社保 / 登录账号:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {form.socialSecurityEnabled ? "Section 33 参保" : "未参保"} / @{form.username || "-"}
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
