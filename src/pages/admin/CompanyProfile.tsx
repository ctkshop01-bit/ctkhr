import { useState, useMemo, type FormEvent, type ChangeEvent } from "react";
import {
  Building2,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Upload,
  Image as ImageIcon,
  Trash2,
  Eye,
  FileText,
  MapPin,
  Phone,
  Mail,
  Globe,
  Hash,
  ShieldCheck,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";
import { DEFAULT_COMPANY_PROFILE, companyProfileToSnapshot } from "@/stores/payslipModel";
import type { CompanyProfile } from "@/types/domain";

export default function AdminCompanyProfile() {
  const t = useT();
  const globalLang = useI18nStore(s => s.lang);
  const isZh = globalLang === "zh";

  const db = useDbStore();
  const currentProfile = useMemo(() => {
    return db.companyProfile || DEFAULT_COMPANY_PROFILE;
  }, [db.companyProfile]);

  const [form, setForm] = useState<CompanyProfile>(() => structuredClone(currentProfile));
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");

  // Keep form in sync if external db profile updates
  const isDirty = useMemo(() => {
    return JSON.stringify(form) !== JSON.stringify(currentProfile);
  }, [form, currentProfile]);

  // Handle Logo Upload
  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file type
    if (!file.type.startsWith("image/")) {
      setErrorMessage(isZh ? "请上传有效的图片文件 (PNG, JPG, SVG, WebP)" : "กรุณาเลือกไฟล์ภาพที่ถูกต้อง");
      return;
    }

    // Limit size to 1.5MB for local storage efficiency
    if (file.size > 1.5 * 1024 * 1024) {
      setErrorMessage(isZh ? "图片大小不能超过 1.5MB" : "ขนาดภาพต้องไม่เกิน 1.5MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm(prev => ({
          ...prev,
          logoUrl: reader.result as string,
        }));
        setErrorMessage(null);
      }
    };
    reader.onerror = () => {
      setErrorMessage(isZh ? "读取图片失败，请重试" : "เกิดข้อผิดพลาดในการอ่านไฟล์");
    };
    reader.readAsDataURL(file);
  };

  const handleReset = () => {
    setForm(structuredClone(currentProfile));
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // Validation
    if (!form.companyNameTh?.trim() || !form.companyNameZh?.trim() || !form.taxId?.trim()) {
      setErrorMessage(t("admin.company.errRequired"));
      return;
    }

    setSaving(true);
    try {
      await db.updateCompanyProfile({
        ...form,
        companyNameTh: form.companyNameTh.trim(),
        companyNameZh: form.companyNameZh.trim(),
        companyNameEn: form.companyNameEn?.trim() || "",
        taxId: form.taxId.trim(),
        socialSecurityEmployerNumber: form.socialSecurityEmployerNumber?.trim() || undefined,
        branchType: form.branchType || "HEADQUARTERS",
        branchNumber: form.branchNumber?.trim() || "00000",
        branchNameTh: form.branchNameTh?.trim() || "",
        branchNameZh: form.branchNameZh?.trim() || "",
        registeredAddressTh: form.registeredAddressTh?.trim() || "",
        registeredAddressZh: form.registeredAddressZh?.trim() || "",
        phone: form.phone?.trim() || "",
        email: form.email?.trim() || "",
        website: form.website?.trim() || "",
        logoUrl: form.logoUrl?.trim() || undefined,
        companyLogo: form.logoUrl?.trim() || undefined,
      });

      setSuccessMessage(t("admin.company.savedSuccess"));
      setTimeout(() => {
        setSuccessMessage(null);
      }, 4000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t("errors.GENERIC"));
    } finally {
      setSaving(false);
    }
  };

  // Construct Mock Payslip Header for Live Visual Feedback
  const previewSnapshot = useMemo(() => {
    return companyProfileToSnapshot(form);
  }, [form]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-page-title text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <Building2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            <span>{t("admin.company.title")}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            {t("admin.company.subtitle")}
          </p>
        </div>

        {/* View mode switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700/60 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("edit")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              activeTab === "edit"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{t("admin.company.tabProfile")}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              activeTab === "preview"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{t("admin.company.tabPreview")}</span>
          </button>
        </div>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}

      {/* Error Notification */}
      {errorMessage && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-900 dark:text-rose-200 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 flex-shrink-0" />
          <span className="font-medium">{errorMessage}</span>
        </div>
      )}

      {/* Live Payslip Header Preview Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Eye className="h-4 w-4 text-emerald-600" />
            <span>{t("admin.company.tabPreview")}</span>
          </div>
          <Badge tone="neutral" className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
            {form.branchType === "HEADQUARTERS" ? "HQ · สำนักงานใหญ่" : `Branch · ${form.branchNumber}`}
          </Badge>
        </div>

        {/* Header Document Render Preview */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              {previewSnapshot.logoUrl ? (
                <img
                  src={previewSnapshot.logoUrl}
                  alt="Company Logo"
                  className="h-10 max-w-[120px] object-contain rounded shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/40 p-2 text-emerald-700 dark:text-emerald-400 shrink-0">
                  <Building2 className="h-6 w-6" />
                </div>
              )}
              <div className="space-y-0.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {globalLang === "zh"
                    ? (previewSnapshot.name || "CTHR 科技（泰国）有限公司")
                    : globalLang === "en"
                    ? (previewSnapshot.nameEn || previewSnapshot.name || "CTHR Technology (Thailand) Co., Ltd.")
                    : (previewSnapshot.nameTh || "บริษัท ซีทีเอชอาร์ เทคโนโลยี (ประเทศไทย) จำกัด")}
                </h2>
                {globalLang === "zh" && previewSnapshot.nameTh && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                    {previewSnapshot.nameTh}
                  </p>
                )}
                {globalLang !== "zh" && previewSnapshot.nameEn && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                    {previewSnapshot.nameEn}
                  </p>
                )}
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  <span>{globalLang === "zh" ? "分支/网点: " : globalLang === "en" ? "Branch: " : "สาขา: "}</span>
                  <span className="font-medium">
                    {globalLang === "zh"
                      ? (previewSnapshot.branchName || "曼谷总部")
                      : globalLang === "en"
                      ? (previewSnapshot.branchName || "Headquarters")
                      : (previewSnapshot.branchNameTh || previewSnapshot.branchName || "สำนักงานใหญ่")}
                    {previewSnapshot.branchNumber ? ` (${previewSnapshot.branchNumber})` : ""}
                  </span>
                  <span> · {globalLang === "zh" ? "税号: " : globalLang === "en" ? "Tax ID: " : "เลขประจำตัวผู้เสียภาษี: "}</span>
                  <span className="font-medium tabular-nums">{previewSnapshot.taxId || "0105565012345"}</span>
                  {previewSnapshot.socialSecurityEmployerNumber && (
                    <>
                      <span> · {globalLang === "zh" ? "社保单位号: " : globalLang === "en" ? "SSO No: " : "เลข สปส. นายจ้าง: "}</span>
                      <span className="font-medium tabular-nums">{previewSnapshot.socialSecurityEmployerNumber}</span>
                    </>
                  )}
                </p>
                {(previewSnapshot.addressTh || previewSnapshot.address) && (
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    {isZh
                      ? (previewSnapshot.address || previewSnapshot.addressTh)
                      : (previewSnapshot.addressTh || previewSnapshot.address)}
                    {previewSnapshot.phone ? ` · Tel: ${previewSnapshot.phone}` : ""}
                  </p>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right space-y-0.5 shrink-0">
              <div className="flex items-baseline sm:justify-end gap-1.5">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isZh ? "员工月度工资单" : "สลิปเงินเดือนพนักงาน"}
                </span>
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 tracking-wider">
                  SALARY SLIP
                </span>
              </div>
              <div className="text-[10.5px] text-slate-500 tabular-nums">
                <span>{isZh ? "单号: SLIP-2026-03-001" : "เลขที่: SLIP-2026-03-001"}</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {t("admin.company.previewNotice")}
        </p>
      </div>

      {/* Main Edit Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Legal Names */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-emerald-600" />
              <span>{t("admin.company.sectionLegal")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isZh ? "设置用于法律文件、社保及正式工资单抬头的中/泰/英三语官方公司全称。" : "กำหนดชื่อนิติบุคคลทางการสำหรับเอกสารราชการและสลิปเงินเดือน"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <span>{t("admin.company.nameTh")}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  value={form.companyNameTh}
                  onChange={e => setForm(p => ({ ...p, companyNameTh: e.target.value }))}
                  placeholder={t("admin.company.nameThPlaceholder")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <span>{t("admin.company.nameZh")}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  value={form.companyNameZh}
                  onChange={e => setForm(p => ({ ...p, companyNameZh: e.target.value }))}
                  placeholder={t("admin.company.nameZhPlaceholder")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t("admin.company.nameEn")}
              </label>
              <Input
                value={form.companyNameEn}
                onChange={e => setForm(p => ({ ...p, companyNameEn: e.target.value }))}
                placeholder={t("admin.company.nameEnPlaceholder")}
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Tax & Statutory Registration */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-600" />
              <span>{t("admin.company.sectionTax")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isZh ? "泰国税务局统一法人税号与泰国社会保障局单位编号。" : "ข้อมูลภาษีนิติบุคคลและเลขที่บัญชีนายจ้างสำนักงานประกันสังคม"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <Hash className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t("admin.company.taxId")}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  value={form.taxId}
                  onChange={e => setForm(p => ({ ...p, taxId: e.target.value }))}
                  placeholder={t("admin.company.taxIdPlaceholder")}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t("admin.company.ssoNumber")}</span>
                </label>
                <Input
                  value={form.socialSecurityEmployerNumber || ""}
                  onChange={e => setForm(p => ({ ...p, socialSecurityEmployerNumber: e.target.value }))}
                  placeholder={t("admin.company.ssoNumberPlaceholder")}
                  className="font-mono"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Branch & Location */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <MapPin className="h-4 w-4 text-amber-600" />
              <span>{t("admin.company.sectionBranch")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isZh ? "配置总公司或分公司网点代码及中泰文机构名称。" : "กำหนดประเภทสาขา รหัสสาขา และชื่อสาขา"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t("admin.company.branchType")}
                </label>
                <select
                  value={form.branchType}
                  onChange={e => {
                    const bType = e.target.value as "HEADQUARTERS" | "BRANCH";
                    setForm(p => ({
                      ...p,
                      branchType: bType,
                      branchNumber: bType === "HEADQUARTERS" ? "00000" : (p.branchNumber === "00000" ? "00001" : p.branchNumber),
                      branchNameTh: bType === "HEADQUARTERS" ? "สำนักงานใหญ่" : p.branchNameTh,
                      branchNameZh: bType === "HEADQUARTERS" ? "曼谷总部" : p.branchNameZh,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="HEADQUARTERS">{t("admin.company.branchHq")}</option>
                  <option value="BRANCH">{t("admin.company.branchBranch")}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <span>{t("admin.company.branchNumber")}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  value={form.branchNumber}
                  onChange={e => setForm(p => ({ ...p, branchNumber: e.target.value }))}
                  placeholder={t("admin.company.branchNumberPlaceholder")}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t("admin.company.branchNameTh")}
                </label>
                <Input
                  value={form.branchNameTh}
                  onChange={e => setForm(p => ({ ...p, branchNameTh: e.target.value }))}
                  placeholder={t("admin.company.branchNameThPlaceholder")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t("admin.company.branchNameZh")}
                </label>
                <Input
                  value={form.branchNameZh}
                  onChange={e => setForm(p => ({ ...p, branchNameZh: e.target.value }))}
                  placeholder={t("admin.company.branchNameZhPlaceholder")}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Registered Address */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-600" />
              <span>{t("admin.company.sectionAddress")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isZh ? "泰国商业发展厅 (DBD) 官方注册地址与中译地址。" : "ที่อยู่ตามทะเบียนนิติบุคคล"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                <span>{t("admin.company.addressTh")}</span>
                <span className="text-rose-500">*</span>
              </label>
              <Input
                required
                value={form.registeredAddressTh}
                onChange={e => setForm(p => ({ ...p, registeredAddressTh: e.target.value }))}
                placeholder={t("admin.company.addressThPlaceholder")}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                <span>{t("admin.company.addressZh")}</span>
                <span className="text-rose-500">*</span>
              </label>
              <Input
                required
                value={form.registeredAddressZh}
                onChange={e => setForm(p => ({ ...p, registeredAddressZh: e.target.value }))}
                placeholder={t("admin.company.addressZhPlaceholder")}
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 5: Contact & Communications */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Phone className="h-4 w-4 text-blue-600" />
              <span>{t("admin.company.sectionContact")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isZh ? "用于工资单底部联系咨询及官方通知的电话、邮箱与网址。" : "เบอร์โทรศัพท์ อีเมล และเว็บไซต์สำหรับติดต่อ"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t("admin.company.phone")}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  value={form.phone}
                  onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                  placeholder={t("admin.company.phonePlaceholder")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t("admin.company.email")}</span>
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  type="email"
                  value={form.email}
                  onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  placeholder={t("admin.company.emailPlaceholder")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t("admin.company.website")}</span>
                </label>
                <Input
                  value={form.website || ""}
                  onChange={e => setForm(p => ({ ...p, website: e.target.value }))}
                  placeholder={t("admin.company.websitePlaceholder")}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 6: Company Logo */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-purple-600" />
              <span>{t("admin.company.sectionLogo")}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              {t("admin.company.uploadLogoDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              {/* Current Logo Preview */}
              <div className="relative flex h-20 w-36 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2 overflow-hidden shrink-0">
                {form.logoUrl ? (
                  <img
                    src={form.logoUrl}
                    alt="Logo Preview"
                    className="max-h-full max-w-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="text-center text-slate-400">
                    <ImageIcon className="mx-auto h-6 w-6 mb-1 opacity-50" />
                    <span className="text-[10px]">No Logo</span>
                  </div>
                )}
              </div>

              {/* Upload and remove buttons */}
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors border border-slate-200 dark:border-slate-700">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t("admin.company.uploadLogo")}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>

                  {form.logoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setForm(p => ({ ...p, logoUrl: undefined }))}
                      className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      {t("admin.company.removeLogo")}
                    </Button>
                  )}
                </div>

                <div className="pt-1">
                  <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                    {t("admin.company.logoUrl")}
                  </label>
                  <Input
                    value={form.logoUrl || ""}
                    onChange={e => setForm(p => ({ ...p, logoUrl: e.target.value }))}
                    placeholder="https://example.com/logo.png"
                    className="text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Action Controls */}
        <div className="sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-3.5 shadow-lg backdrop-blur-md">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isDirty ? (
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                ● {isZh ? "有未保存的修改" : "มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก"}
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                ✓ {isZh ? "已是最新配置" : "ข้อมูลปัจจุบันเป็นปัจจุบันแล้ว"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              disabled={!isDirty || saving}
              onClick={handleReset}
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              {t("action.reset")}
            </Button>

            <Button
              type="submit"
              disabled={saving || !isDirty}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Save className="h-4 w-4 mr-1.5" />
              {saving ? t("action.saving") : t("action.save")}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
