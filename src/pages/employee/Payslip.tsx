import { useMemo, useState } from "react";
import {
  Receipt,
  History,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Input from "@/components/ui/Input";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { formatLocalizedMonth, toMonthISO } from "@/utils/core";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";
import PayslipDocument from "@/components/payroll/PayslipDocument";
import { buildPayslipSnapshot, companyProfileToSnapshot } from "@/stores/payslipModel";
import type { PayslipItem } from "@/types/domain";

export default function EmployeePayslipPage() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const globalLang = useI18nStore(s => s.lang);
  const [monthISO, setMonthISO] = useState(toMonthISO(new Date()));
  const [selectedPayslipId, setSelectedPayslipId] = useState<string | null>(null);

  const me = db.users.find(u => u.id === userId);

  // Find all official/issued or historical payslips for this employee
  const userPayslips = useMemo(() => {
    return (db.payslipItems || []).filter(p => p.userId === userId);
  }, [db.payslipItems, userId]);

  // Find corresponding payroll item for selected month
  const currentMonthPayroll = useMemo(() => {
    return db.payrollItems.find(p => p.userId === userId && p.monthISO === monthISO);
  }, [db.payrollItems, userId, monthISO]);

  // Build active payslip snapshot (either issued official record or preview snapshot from current locked/unlocked payroll)
  const activePayslip: PayslipItem | null = useMemo(() => {
    if (selectedPayslipId) {
      const found = userPayslips.find(p => p.id === selectedPayslipId);
      if (found) return found;
    }

    // Look for issued official payslip for this month
    const issuedForMonth = userPayslips.find(
      p => p.monthISO === monthISO && (p.status === "ISSUED" || p.isOfficial)
    );
    if (issuedForMonth) return issuedForMonth;

    // Fallback: If payroll exists for this month, generate preview snapshot
    if (currentMonthPayroll && me) {
      return buildPayslipSnapshot({
        payrollItem: currentMonthPayroll,
        user: me,
        companySnapshot: companyProfileToSnapshot(db.companyProfile),
        overtimeRequests: db.overtimeRequests || [],
      });
    }

    return null;
  }, [selectedPayslipId, userPayslips, monthISO, currentMonthPayroll, me, db.overtimeRequests, db.companyProfile]);

  return (
    <div className="space-y-6 pb-24 lg:pb-8">
      {/* Top Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page-title text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Receipt className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            <span>{t("payslip.title")}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {formatLocalizedMonth(monthISO, globalLang)} · {t("payroll.officialPayslip")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t("payslip.period")}:</span>
            <Input
              type="month"
              value={monthISO}
              onChange={e => {
                setMonthISO(e.target.value);
                setSelectedPayslipId(null);
              }}
              className="w-40 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Main View Area */}
      {activePayslip ? (
        <div className="space-y-6">
          {/* History Version Switcher if multiple payslips exist for this employee */}
          {userPayslips.length > 1 && (
            <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                <History className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>{t("payroll.payslips")}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {userPayslips.map(ps => {
                  const isSelected = activePayslip?.id === ps.id;
                  return (
                    <button
                      key={ps.id}
                      onClick={() => {
                        setSelectedPayslipId(ps.id);
                        setMonthISO(ps.monthISO);
                      }}
                      className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs transition-all ${
                        isSelected
                          ? "bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-medium shadow-2xs"
                          : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200"
                      }`}
                    >
                      <span className="font-medium tabular-nums">{formatLocalizedMonth(ps.monthISO, globalLang)}</span>
                      <span className="text-[11px] opacity-75 tabular-nums">V{ps.payrollVersion}</span>
                      <Badge
                        tone={ps.status === "ISSUED" ? "good" : ps.status === "SUPERSEDED" ? "warn" : "neutral"}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {ps.status}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Render Full Bilingual Payslip Document */}
          <PayslipDocument payslip={activePayslip} />
        </div>
      ) : (
        <Card className="p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
            <Receipt className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-800 dark:text-slate-200">
            {formatLocalizedMonth(monthISO, globalLang)} {t("payroll.noRecords")}
          </h3>
          <p className="mt-2 text-xs text-slate-500 max-w-sm mx-auto">
            {t("payroll.unissued")}
          </p>
        </Card>
      )}
    </div>
  );
}
