import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Printer, ArrowLeft, FileText, AlertCircle, ShieldAlert } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";
import { formatLocalizedMonth } from "@/utils/core";
import { buildPayslipSnapshot, companyProfileToSnapshot } from "@/stores/payslipModel";
import PayslipDocument from "@/components/payroll/PayslipDocument";
import Button from "@/components/ui/Button";

export default function PrintPayslip() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const userIdQuery = searchParams.get("userId");
  const monthQuery = searchParams.get("month");

  const navigate = useNavigate();
  const { token, userId, role } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const globalLang = useI18nStore(s => s.lang);
  const [isPrinted, setIsPrinted] = useState(false);
  const isSelfServiceRole = role === "employee" || role === "manager";

  // If unauthenticated, redirect to login
  useEffect(() => {
    if (!token) {
      navigate("/login", { replace: true });
    }
  }, [token, navigate]);

  // Resolve target payslip snapshot safely and immutably
  const { payslip, isForbidden, notFound } = useMemo(() => {
    if (!token) return { payslip: null, isForbidden: false, notFound: false };

    // 1. Check existing issued/saved payslips in dbStore
    let found = (db.payslipItems || []).find(
      p => p.id === id || p.payslipNumber === id || (p.userId === (userIdQuery || id) && p.monthISO === monthQuery)
    );

    // 2. If not found in payslipItems, check payrollItems for preview snapshot
    if (!found) {
      const payrollItem = (db.payrollItems || []).find(
        p => p.id === id || (p.userId === (userIdQuery || id) && p.monthISO === monthQuery)
      );

      if (payrollItem) {
        const emp = (db.users || []).find(u => u.id === payrollItem.userId);
        if (emp) {
          found = buildPayslipSnapshot({
            payrollItem,
            user: emp,
            companySnapshot: companyProfileToSnapshot(db.companyProfile),
            overtimeRequests: db.overtimeRequests || [],
          });
        }
      }
    }

    if (!found) {
      return { payslip: null, isForbidden: false, notFound: true };
    }

    // 3. Enforce security: self-service roles can only view their own payslip.
    if (isSelfServiceRole && found.userId !== userId) {
      return { payslip: null, isForbidden: true, notFound: false };
    }

    return { payslip: found, isForbidden: false, notFound: false };
  }, [token, id, userIdQuery, monthQuery, db.payslipItems, db.payrollItems, db.users, db.overtimeRequests, db.companyProfile, isSelfServiceRole, userId]);

  // Attempt automatic print on initial page load in full window
  useEffect(() => {
    if (payslip && !isPrinted) {
      const timer = setTimeout(() => {
        try {
          window.print();
          setIsPrinted(true);
        } catch (err) {
          console.warn("[PrintPayslip auto-print notice]:", err);
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [payslip, isPrinted]);

  const isZh = globalLang === "zh";

  if (!token) {
    return null;
  }

  if (isForbidden) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900 p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-800 p-8 text-center shadow-lg border border-rose-200 dark:border-rose-900">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 mb-4">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {t("payslip.accessDenied")}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {isZh
              ? "您无权查看其他员工的工资单。请使用被授权的账号登录。"
              : "คุณไม่มีสิทธิ์เข้าถึงสลิปเงินเดือนของพนักงานท่านอื่น โปรดเข้าสู่ระบบด้วยบัญชีที่ถูกต้อง"}
          </p>
          <div className="mt-6">
            <Button variant="primary" onClick={() => navigate(role === "owner" || role === "admin" ? "/admin/payroll" : "/app/payslip")}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              {t("payslip.backToApp")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !payslip) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900 p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-800 p-8 text-center shadow-lg border border-slate-200 dark:border-slate-700">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-500 mb-4">
            <AlertCircle className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isZh ? "未找到工资单记录" : "ไม่พบข้อมูลสลิปเงินเดือน"}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {isZh
              ? "该月份工资单可能尚未核算或已删除。"
              : "สลิปเงินเดือนงวดนี้อาจยังไม่ได้คำนวณหรือถูกลบออก"}
          </p>
          <div className="mt-6">
            <Button variant="primary" onClick={() => navigate(role === "owner" || role === "admin" ? "/admin/payroll" : "/app/payslip")}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              {t("payslip.backToApp")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 py-6 px-4 sm:px-6 print:p-0 print:bg-white">
      {/* Top Floating Control Bar - Excluded from Print Output */}
      <div className="no-print mx-auto mb-6 max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-4 shadow-md backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(role === "owner" || role === "admin" ? "/admin/payroll" : "/app/payslip")}
              className="text-xs"
            >
              <ArrowLeft className="h-4 w-4 mr-1" />
              {t("payslip.backToApp")}
            </Button>

            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {formatLocalizedMonth(payslip.monthISO, globalLang)} · {payslip.employeeSnapshot.name}
              </span>
              <span className="text-xs text-slate-500 font-medium tabular-nums hidden sm:inline">
                ({payslip.payslipNumber})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.print()}
              className="text-xs font-semibold px-4"
            >
              <Printer className="h-4 w-4 mr-1.5" />
              {t("payslip.printAction")} / {t("payslip.saveAsPdf")}
            </Button>
          </div>
        </div>

        <div className="mt-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <span>
            💡 {t("payslip.printStandaloneNotice")}
          </span>
        </div>
      </div>

      {/* Payslip Document Render Target */}
      <div className="mx-auto max-w-4xl">
        <PayslipDocument payslip={payslip} isStandalone={true} />
      </div>
    </div>
  );
}
