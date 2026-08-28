import { useEffect, useState } from "react";
import { useI18nStore } from "@/stores/i18nStore";
import {
  Printer,
  Building2,
  FileCheck,
  Receipt,
  ExternalLink,
} from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import type { PayslipItem } from "@/types/domain";
import { formatLocalizedMonth, formatTHBFromCents, getLocalizedLineItemTitle } from "@/utils/core";

interface PayslipDocumentProps {
  payslip: PayslipItem;
  onPrint?: () => void;
  showAdminActions?: boolean;
  onIssueOfficial?: () => void;
  onVoid?: () => void;
  isStandalone?: boolean;
}

export default function PayslipDocument({
  payslip,
  onPrint,
  showAdminActions = false,
  onIssueOfficial,
  onVoid,
  isStandalone = false,
}: PayslipDocumentProps) {
  const globalLang = useI18nStore(s => s.lang);
  const [hideZero, setHideZero] = useState(true);
  const [docLang, setDocLang] = useState<"zh" | "th" | "en">(globalLang || "zh");

  // Synchronize language with global store when not overridden
  useEffect(() => {
    setDocLang(globalLang || "zh");
  }, [globalLang]);

  const isZh = docLang === "zh";
  const isTh = docLang === "th";
  const isEn = docLang === "en";

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else {
      try {
        window.print();
      } catch (err) {
        console.warn("[PayslipDocument window.print error]:", err);
      }
    }
  };

  const printRouteUrl = `/print/payslip/${payslip.id}?userId=${payslip.userId}&month=${payslip.monthISO}`;

  const filteredEarnings = hideZero
    ? (payslip.earnings || []).filter(e => e.amountCents > 0)
    : payslip.earnings || [];

  const filteredDeductions = hideZero
    ? (payslip.deductions || []).filter(d => d.amountCents > 0)
    : payslip.deductions || [];

  const isOfficial = payslip.isOfficial || payslip.status === "ISSUED";
  const isPreview = !isOfficial || payslip.status === "PREVIEW" || payslip.status === "DRAFT";
  const isVoided = payslip.status === "VOIDED";
  const isSuperseded = payslip.status === "SUPERSEDED";

  // Attendance and Leave Impact Calculation
  const approvedOtMins = payslip.approvedOtMinutes || 0;
  const approvedOtHours = (approvedOtMins / 60).toFixed(1);
  const totalLateMins = payslip.attendanceDetails?.totalLateMinutes || 0;
  const totalEarlyLeaveMins = payslip.attendanceDetails?.totalEarlyLeaveMinutes || 0;
  const unpaidDays = (payslip.attendanceDetails?.unpaidLeaveDays || 0) + (payslip.attendanceDetails?.missingDays || 0);

  return (
    <div className="space-y-4">
      {/* Top Interactive Action Bar - Screen Only (Hidden during print) */}
      {!isStandalone && (
        <div className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 shadow-xs backdrop-blur-md space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Badge
                tone={isOfficial ? "good" : isVoided ? "danger" : isSuperseded ? "warn" : "neutral"}
                className="text-xs px-2.5 py-1"
              >
                {isOfficial
                  ? (isEn ? "Official Issued" : isTh ? "สลิปเงินเดือนฉบับทางการ" : "官方正式工资单")
                  : isVoided
                  ? (isEn ? "Voided" : isTh ? "ยกเลิกแล้ว" : "已作废")
                  : isSuperseded
                  ? (isEn ? "Superseded" : isTh ? "ถูกแทนที่" : "已更正替换")
                  : (isEn ? "Preview" : isTh ? "ตัวอย่าง" : "核对预览")}
              </Badge>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                {payslip.payslipNumber}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-0.5">
                <button
                  type="button"
                  onClick={() => setDocLang("zh")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    isZh ? "bg-emerald-600 text-white shadow-2xs font-semibold" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  中文
                </button>
                <button
                  type="button"
                  onClick={() => setDocLang("th")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    isTh ? "bg-emerald-600 text-white shadow-2xs font-semibold" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  ไทย
                </button>
                <button
                  type="button"
                  onClick={() => setDocLang("en")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    isEn ? "bg-emerald-600 text-white shadow-2xs font-semibold" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  English
                </button>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setHideZero(!hideZero)}
                className="text-xs"
              >
                {hideZero
                  ? (isEn ? "Show 0 ฿ Items" : isTh ? "แสดงทุกรายการ" : "显示 0 ฿ 项目")
                  : (isEn ? "Hide 0 ฿ Items" : isTh ? "ซ่อน 0 ฿" : "隐藏 0 ฿ 项目")}
              </Button>

              {showAdminActions && isPreview && onIssueOfficial && (
                <Button variant="primary" size="sm" onClick={onIssueOfficial} className="text-xs">
                  <FileCheck className="h-4 w-4 mr-1" />
                  {isEn ? "Issue Official" : isTh ? "ออกสลิปทางการ" : "正式签发工资单"}
                </Button>
              )}

              {showAdminActions && isOfficial && onVoid && (
                <Button variant="danger" size="sm" onClick={onVoid} className="text-xs">
                  {isEn ? "Void Payslip" : isTh ? "ยกเลิกสลิป" : "作废此单"}
                </Button>
              )}

              <a
                href={printRouteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 transition-colors shadow-2xs"
              >
                <ExternalLink className="h-3.5 w-3.5 mr-1" />
                {isEn ? "Open Print View" : isTh ? "เปิดหน้าพิมพ์" : "打开打印版"}
              </a>

              <Button variant="secondary" size="sm" onClick={handlePrint} className="text-xs">
                <Printer className="h-4 w-4 mr-1" />
                {isEn ? "Print A4" : isTh ? "พิมพ์ A4" : "打印 A4 工资单"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Payslip Document */}
      <div className="payslip-print-card relative mx-auto w-full max-w-[210mm] rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 sm:p-7 text-slate-900 dark:text-slate-100 shadow-md print:border-none print:shadow-none print:p-0 print:m-0 print:w-full print:max-w-[210mm] print:bg-white print:text-black">
        
        {/* Preview / Void Watermark */}
        {isPreview && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-10 select-none">
            <span className="rotate-[-25deg] text-6xl sm:text-7xl font-black uppercase tracking-widest text-amber-500 print:text-gray-300">
              PREVIEW
            </span>
          </div>
        )}
        {isVoided && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-15 select-none">
            <span className="rotate-[-25deg] text-6xl sm:text-8xl font-black uppercase tracking-widest text-rose-500 print:text-gray-400">
              VOIDED
            </span>
          </div>
        )}

        {/* Company Header & Document Title */}
        <div className="border-b-2 border-slate-800 dark:border-slate-200 pb-3 print:border-black">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              {payslip.companySnapshot.logoUrl ? (
                <img
                  src={payslip.companySnapshot.logoUrl}
                  alt="Company Logo"
                  className="h-10 max-w-[120px] object-contain rounded shrink-0 print:grayscale"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/40 p-2 text-emerald-700 dark:text-emerald-400 print:bg-transparent print:p-0 print:text-black shrink-0">
                  <Building2 className="h-6 w-6" />
                </div>
              )}
              <div className="space-y-0.5">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 print:text-black">
                  {isZh
                    ? (payslip.companySnapshot.name || "CTHR 科技（泰国）有限公司")
                    : isTh
                    ? (payslip.companySnapshot.nameTh || "บริษัท ซีทีเอชอาร์ เทคโนโลยี (ประเทศไทย) จำกัด")
                    : (payslip.companySnapshot.nameEn || payslip.companySnapshot.name || "CTHR Technology (Thailand) Co., Ltd.")}
                </h1>
                <p className="text-[10.5px] text-slate-600 dark:text-slate-400 print:text-gray-700">
                  <span>{isEn ? "Branch: " : isTh ? "สาขา: " : "分支/网点: "}</span>
                  <span className="font-medium">
                    {isZh
                      ? (payslip.companySnapshot.branchName || "曼谷总部")
                      : (payslip.companySnapshot.branchNameTh || payslip.companySnapshot.branchName || "Headquarters")}
                  </span>
                  <span> · {isEn ? "Tax ID: " : isTh ? "เลขประจำตัวผู้เสียภาษี: " : "税号: "}</span>
                  <span className="font-medium tabular-nums">{payslip.companySnapshot.taxId || "0105565012345"}</span>
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right space-y-0.5 shrink-0">
              <div className="flex items-baseline sm:justify-end gap-1.5">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 print:text-black">
                  {isEn ? "Monthly Salary Slip" : isTh ? "สลิปเงินเดือนพนักงาน" : "员工月度工资单"}
                </h2>
              </div>
              <div className="flex items-center sm:justify-end gap-2 text-[11px] text-slate-600 dark:text-slate-400 print:text-gray-700 tabular-nums">
                <span>{isEn ? "No.:" : isTh ? "เลขที่:" : "单号:"} <strong className="text-slate-900 dark:text-slate-100 print:text-black">{payslip.payslipNumber}</strong></span>
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[10px] font-bold text-slate-700 dark:text-slate-300 print:border print:border-gray-400 print:bg-gray-100 print:text-black">
                  V{payslip.payrollVersion}
                </span>
                <span>· {isEn ? "Date:" : isTh ? "วันที่:" : "日期:"} {payslip.issuedAtISO ? payslip.issuedAtISO.split("T")[0] : payslip.createdAtISO.split("T")[0]}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Employee Profile Grid */}
        <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 text-xs print:border-gray-300 print:bg-gray-50 print:text-black">
          <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 sm:grid-cols-4">
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Employee Name" : isTh ? "ชื่อ-นามสกุล" : "员工姓名"}</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 print:text-black text-sm">{payslip.employeeSnapshot.name}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Employee ID" : isTh ? "รหัสพนักงาน" : "员工工号"}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 print:text-black tabular-nums">{payslip.employeeSnapshot.employeeCode}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Department" : isTh ? "แผนก" : "所属部门"}</span>
              <span className="text-slate-800 dark:text-slate-200 font-medium print:text-black">{payslip.employeeSnapshot.department || "—"}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Position" : isTh ? "ตำแหน่ง" : "岗位职务"}</span>
              <span className="text-slate-800 dark:text-slate-200 font-medium print:text-black">{payslip.employeeSnapshot.position || "—"}</span>
            </div>

            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Payroll Period" : isTh ? "งวดประจำเดือน" : "薪资周期"}</span>
              <span className="font-bold text-emerald-800 dark:text-emerald-400 print:text-black tabular-nums">
                {formatLocalizedMonth(payslip.monthISO, docLang)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Payment Date" : isTh ? "วันที่จ่ายเงิน" : "发薪日期"}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 print:text-black tabular-nums">
                {payslip.paymentDate || (payslip.issuedAtISO ? payslip.issuedAtISO.split("T")[0] : payslip.createdAtISO.split("T")[0])}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Social Security / Tax ID" : isTh ? "เลขประกันสังคม / ภาษี" : "社保 / 税号"}</span>
              <span className="text-slate-700 dark:text-slate-300 print:text-black tabular-nums">{payslip.employeeSnapshot.socialSecurityNumberMasked || payslip.employeeSnapshot.taxIdMasked || "—"}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-gray-600 block">{isEn ? "Status" : isTh ? "สถานะ" : "状态"}</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 print:text-black">
                {isOfficial ? (isEn ? "Official" : isTh ? "ฉบับทางการ" : "官方正式") : (isEn ? "Preview" : isTh ? "ฉบับร่าง" : "审核预览")}
              </span>
            </div>
          </div>
        </div>

        {/* Two-Column Table: Earnings vs Deductions */}
        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
          {/* Earnings Column */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 p-3 print:border-gray-300 print:bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5 print:border-gray-300">
              <div className="flex items-center gap-1.5">
                <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400 print:text-black" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 print:text-black text-xs">
                  {isEn ? "Earnings" : isTh ? "รายการเงินได้" : "应发项目"}
                </h3>
              </div>
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-400 print:text-black tabular-nums">
                +{formatTHBFromCents(payslip.grossEarningsCents)}
              </span>
            </div>

            <div className="mt-2 space-y-1.5 text-xs">
              {filteredEarnings.map((item, idx) => (
                <div key={item.id || idx} className="flex items-start justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/60 print:border-gray-100">
                  <div>
                    <span className="font-medium text-slate-800 dark:text-slate-200 print:text-black">
                      {getLocalizedLineItemTitle(item, docLang)}
                    </span>
                    {item.description && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 print:text-gray-500">{item.description}</p>
                    )}
                  </div>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 print:text-black flex-shrink-0 tabular-nums whitespace-nowrap">
                    {item.amountCents > 0 ? `+${formatTHBFromCents(item.amountCents)}` : formatTHBFromCents(0)}
                  </span>
                </div>
              ))}
              {filteredEarnings.length === 0 && (
                <div className="py-2 text-center text-slate-400 print:text-gray-400">{isEn ? "No earnings" : isTh ? "ไม่มีรายการเงินได้" : "无应发项目"}</div>
              )}
            </div>
          </div>

          {/* Deductions Column */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 p-3 print:border-gray-300 print:bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5 print:border-gray-300">
              <div className="flex items-center gap-1.5">
                <Receipt className="h-4 w-4 text-rose-600 dark:text-rose-400 print:text-black" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 print:text-black text-xs">
                  {isEn ? "Deductions" : isTh ? "รายการหัก" : "扣除款项"}
                </h3>
              </div>
              <span className="text-xs font-bold text-rose-700 dark:text-rose-400 print:text-black tabular-nums whitespace-nowrap">
                {payslip.deductionsCents > 0 ? `-${formatTHBFromCents(payslip.deductionsCents)}` : formatTHBFromCents(0)}
              </span>
            </div>

            <div className="mt-2 space-y-1.5 text-xs">
              {filteredDeductions.map((item, idx) => (
                <div key={item.id || idx} className="flex items-start justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/60 print:border-gray-100">
                  <div>
                    <span className="font-medium text-slate-800 dark:text-slate-200 print:text-black">
                      {getLocalizedLineItemTitle(item, docLang)}
                    </span>
                    {item.description && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 print:text-gray-500">{item.description}</p>
                    )}
                  </div>
                  <span className="font-semibold text-rose-600 dark:text-rose-400 print:text-black flex-shrink-0 tabular-nums whitespace-nowrap">
                    {item.amountCents > 0 ? `-${formatTHBFromCents(item.amountCents)}` : formatTHBFromCents(0)}
                  </span>
                </div>
              ))}
              {filteredDeductions.length === 0 && (
                <div className="py-2 text-center text-slate-400 print:text-gray-400">{isEn ? "No deductions" : isTh ? "ไม่มีรายการหัก" : "本月无扣款"}</div>
              )}
            </div>
          </div>
        </div>

        {/* Payroll Summary */}
        <div className="mt-3.5 rounded-xl border-2 border-emerald-600/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 print:border-black print:bg-gray-100">
          <div className="grid gap-2 sm:grid-cols-3 items-center">
            <div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 print:text-gray-700 block font-medium">
                {isEn ? "Total Gross" : isTh ? "รวมเงินได้ทั้งสิ้น" : "应发工资总额"}
              </span>
              <span className="text-lg font-bold text-slate-900 dark:text-slate-100 print:text-black tabular-nums whitespace-nowrap">
                {formatTHBFromCents(payslip.grossEarningsCents)}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 print:text-gray-700 block font-medium">
                {isEn ? "Total Deductions" : isTh ? "รวมรายการหักทั้งสิ้น" : "扣款合计"}
              </span>
              <span className="text-lg font-bold text-rose-600 dark:text-rose-400 print:text-black tabular-nums whitespace-nowrap">
                {payslip.deductionsCents > 0 ? `-${formatTHBFromCents(payslip.deductionsCents)}` : formatTHBFromCents(0)}
              </span>
            </div>

            <div className="sm:border-l sm:border-emerald-300 dark:sm:border-emerald-800/60 sm:pl-3 print:border-black">
              <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400 print:text-black block">
                {isEn ? "★ Net Pay" : isTh ? "★ เงินได้สุทธิที่ได้รับ" : "★ 本月实发工资"}
              </span>
              <span className="text-2xl sm:text-3xl font-black text-emerald-800 dark:text-emerald-400 print:text-black tracking-tight tabular-nums whitespace-nowrap">
                {formatTHBFromCents(payslip.netPayCents)}
              </span>
            </div>
          </div>
        </div>

        {/* Attendance & Statutory Impact */}
        <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 text-[11px] text-slate-600 dark:text-slate-300 print:border-gray-300 print:bg-gray-50 print:text-black">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200 print:text-black">
                {isEn ? "Attendance Summary: " : isTh ? "สรุปผลกระทบเวลาทำงาน: " : "考勤与核算影响摘要: "}
              </span>
              <span className="tabular-nums">
                {isEn
                  ? `Approved OT ${approvedOtMins} mins (${approvedOtHours} hrs) | Late/Early ${totalLateMins + totalEarlyLeaveMins} mins | Unpaid/Absent ${unpaidDays} days`
                  : isTh
                  ? `ล่วงเวลาอนุมัติ ${approvedOtMins} นาที (${approvedOtHours} ชม.) | มาสาย/ออกก่อน ${totalLateMins + totalEarlyLeaveMins} นาที | ลาไม่รับค่าจ้าง/ขาด ${unpaidDays} วัน`
                  : `核准加班 ${approvedOtMins} 分钟 (${approvedOtHours} 小时) | 迟到早退 ${totalLateMins + totalEarlyLeaveMins} 分钟 | 缺勤/无薪假 ${unpaidDays} 天`}
              </span>
            </div>
          </div>
        </div>

        {/* Signature Area */}
        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4 print:border-gray-400 print:mt-6 text-xs text-slate-600 print:text-black">
          <div className="grid grid-cols-2 gap-8 text-center pt-2">
            <div className="border-t border-dashed border-slate-400 dark:border-slate-600 pt-1.5 print:border-black">
              <span className="font-medium block">
                {isEn ? "Authorized Signature" : isTh ? "ลายมือชื่อผู้มีอำนาจ / ฝ่ายการเงิน" : "财务/主管核发"}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 print:text-gray-600 mt-1 block">
                {isEn ? "Sign: __________________ Date: ________" : isTh ? "ลงชื่อ: __________________ วันที่: ________" : "签字: __________________ 日期: ________"}
              </span>
            </div>
            <div className="border-t border-dashed border-slate-400 dark:border-slate-600 pt-1.5 print:border-black">
              <span className="font-medium block">
                {isEn ? "Employee Acknowledgment" : isTh ? "ลายมือชื่อพนักงานผู้รับเงิน" : "员工确认签收"}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 print:text-gray-600 mt-1 block">
                {isEn ? "Sign: __________________ Date: ________" : isTh ? "ลงชื่อ: __________________ วันที่: ________" : "签字: __________________ 日期: ________"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
