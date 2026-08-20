import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Receipt,
  TrendingDown,
  TrendingUp,
  Lock,
  CheckCircle2,
  Sparkles,
  Printer,
  ShieldCheck,
  FileText,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { formatLocalizedMonth, formatTHBFromCents, getLocalizedLineItemTitle, monthISOFromDateTimeISO, toMonthISO } from "@/utils/core";
import { useI18nStore } from "@/stores/i18nStore";
import { useT } from "@/i18n/useT";

export default function EmployeePayroll() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const t = useT();
  const globalLang = useI18nStore(s => s.lang);
  const [monthISO, setMonthISO] = useState(toMonthISO(new Date()));

  const me = db.users.find(u => u.id === userId);
  const payroll = db.payrollItems.find(p => p.userId === userId && p.monthISO === monthISO);

  const overtimeApproved = useMemo(
    () =>
      db.overtimeRequests
        .filter(r => r.userId === userId && r.status === "approved" && monthISOFromDateTimeISO(r.startISO) === monthISO)
        .reduce((sum, r) => sum + r.overtimePayCents, 0),
    [db.overtimeRequests, monthISO, userId],
  );

  const lineItems = payroll?.lineItems || [];
  const earningsItems = lineItems.filter(
    li => li.category === "EARNING" || li.category === "ALLOWANCE" || li.category === "earnings"
  );
  const deductionsItems = lineItems.filter(
    li => li.category === "DEDUCTION" || li.category === "deductions"
  );

  return (
    <div className="space-y-6 pb-24 lg:pb-0">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page-title text-slate-900 dark:text-slate-100">{t("employee.payroll.title")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("employee.payroll.subtitle", { month: formatLocalizedMonth(monthISO, globalLang) })}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="month"
            value={monthISO}
            onChange={e => setMonthISO(e.target.value)}
            className="w-44"
          />
          <Link to="/app/payslip">
            <Button variant="primary">
              <FileText className="h-4 w-4 mr-1.5" />
              {t("payroll.officialPayslip")}
            </Button>
          </Link>
          {payroll && (
            <a
              href={`/print/payslip/${payroll.id}?userId=${payroll.userId}&month=${payroll.monthISO}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="secondary">
                <Printer className="h-4 w-4 mr-1.5" />
                {t("action.print")}
              </Button>
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <span>{formatLocalizedMonth(monthISO, globalLang)} {t("employee.payroll.netPay")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={payroll ? "good" : "warn"}>
                  {payroll ? t("payroll.issued") : t("payroll.unissued")}
                </Badge>
                {payroll?.isLocked ? (
                  <Badge tone="good" className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                    <Lock className="h-3 w-3" />
                    {t("payroll.locked")}
                  </Badge>
                ) : (
                  <Badge tone="neutral" className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    {t("payroll.draft")}
                  </Badge>
                )}
              </div>
            </CardTitle>
            <CardDescription>
              {t("employee.payroll.breakdownDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                {formatTHBFromCents(payroll?.netPayCents ?? 0)}
              </div>
              {payroll?.status && (
                <Badge tone="neutral" className="text-xs text-sky-600 dark:text-sky-400">
                  {t("common.status")}: {payroll.status}
                </Badge>
              )}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("employee.payroll.baseSalary")}</div>
                <div className="mt-2 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatTHBFromCents(payroll?.baseSalaryCents ?? me?.baseSalaryCents ?? 0)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  {t("employee.payroll.overtimePay")} (50 ฿/{globalLang === "th" ? "ชม." : "h"})
                </div>
                <div className="mt-2 text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {(payroll?.overtimePayCents ?? overtimeApproved) > 0
                    ? `+${formatTHBFromCents(payroll?.overtimePayCents ?? overtimeApproved)}`
                    : formatTHBFromCents(0)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {t("overtime.approvedMinutesTag", { minutes: payroll?.approvedOtMinutes ?? 0 })}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <TrendingDown className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  {t("employee.payroll.deductions")}
                </div>
                <div className="mt-2 text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                  {(payroll?.deductionsCents ?? 0) > 0
                    ? `-${formatTHBFromCents(payroll?.deductionsCents ?? 0)}`
                    : formatTHBFromCents(0)}
                </div>
              </div>
            </div>

            {!payroll ? (
              <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {t("payroll.noRecords")}
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  <span>{t("payroll.lineItems")}</span>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {/* Earnings */}
                  <div className="rounded-xl border border-emerald-200/60 dark:border-emerald-900/30 bg-emerald-50/30 dark:bg-emerald-950/10 p-4">
                    <div className="flex items-center justify-between pb-2 border-b border-emerald-100 dark:border-emerald-900/20">
                      <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">{t("payroll.earnings")}</span>
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                        {earningsItems.reduce((s, i) => s + i.amountCents, 0) > 0
                          ? `+${formatTHBFromCents(earningsItems.reduce((s, i) => s + i.amountCents, 0))}`
                          : formatTHBFromCents(0)}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {earningsItems.map(item => (
                        <div key={item.id} className="flex items-start justify-between text-xs gap-2">
                          <div>
                            <div className="text-slate-800 dark:text-slate-200 font-medium">
                              {getLocalizedLineItemTitle(item, globalLang)}
                            </div>
                            {item.description && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.description}</div>
                            )}
                            {item.quantity ? (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {item.quantity} {item.unit || ""} {item.rate ? `@ ฿${(item.rate / 100).toFixed(2)}` : ""}
                              </div>
                            ) : null}
                            {item.isManual && (
                              <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">{t("payroll.adjustment")}</div>
                            )}
                          </div>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex-shrink-0 tabular-nums">
                            {item.amountCents > 0 ? `+${formatTHBFromCents(item.amountCents)}` : formatTHBFromCents(0)}
                          </span>
                        </div>
                      ))}
                      {earningsItems.length === 0 && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">{t("common.none")}</span>
                      )}
                    </div>
                  </div>

                  {/* Deductions */}
                  <div className="rounded-xl border border-rose-200/60 dark:border-rose-900/30 bg-rose-50/30 dark:bg-rose-950/10 p-4">
                    <div className="flex items-center justify-between pb-2 border-b border-rose-100 dark:border-rose-900/20">
                      <span className="text-xs font-semibold text-rose-800 dark:text-rose-300">{t("payroll.deductions")}</span>
                      <span className="text-xs text-rose-700 dark:text-rose-400 font-bold tabular-nums">
                        {deductionsItems.reduce((s, i) => s + i.amountCents, 0) > 0
                          ? `-${formatTHBFromCents(deductionsItems.reduce((s, i) => s + i.amountCents, 0))}`
                          : formatTHBFromCents(0)}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {deductionsItems.map(item => (
                        <div key={item.id} className="flex items-start justify-between text-xs gap-2">
                          <div>
                            <div className="text-slate-800 dark:text-slate-200 font-medium">
                              {getLocalizedLineItemTitle(item, globalLang)}
                            </div>
                            {item.description && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.description}</div>
                            )}
                            {item.quantity ? (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {item.quantity} {item.unit || ""} {item.rate ? `@ ฿${(item.rate / 100).toFixed(2)}` : ""}
                              </div>
                            ) : null}
                            {item.adjustmentReason && (
                              <div className="text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                                {item.adjustmentReason}
                              </div>
                            )}
                          </div>
                          <span className="font-semibold text-rose-700 dark:text-rose-400 flex-shrink-0 tabular-nums">
                            {item.amountCents > 0 ? `-${formatTHBFromCents(item.amountCents)}` : formatTHBFromCents(0)}
                          </span>
                        </div>
                      ))}
                      {deductionsItems.length === 0 && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">{t("common.none")}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Upstream Attendance Metric Summary */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">{t("employee.payroll.breakdown")}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{t("employee.payroll.breakdownDesc")}</div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{t("employee.payroll.paidLeaveDays")}</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{payroll?.paidLeaveDays ?? 0} {t("common.days")}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{t("employee.payroll.unpaidLeaveDays")} ({t("employee.payroll.unpaidLeaveDeduction")})</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {payroll?.unpaidLeaveDays ?? 0} {t("common.days")} ({formatTHBFromCents(payroll?.unpaidLeaveDeductionCents ?? 0)})
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{t("employee.payroll.missingDays")} ({t("employee.payroll.missingDeduction")})</div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {payroll?.missingDays ?? 0} {t("common.days")} ({formatTHBFromCents(payroll?.missingDeductionCents ?? 0)})
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Policy Explanations & Notes */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>{t("employee.payroll.note")}</span>
            </CardTitle>
            <CardDescription>{t("employee.payroll.noteDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-3 text-sm text-slate-700 dark:text-slate-300">
            {/* Thailand Social Security */}
            <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs text-emerald-800 dark:text-emerald-400 font-semibold">{t("payroll.sso")}</div>
                {payroll?.socialSecurityPolicySnapshot?.name && (
                  <Badge tone="neutral" className="text-[10px] text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40">
                    {payroll.socialSecurityPolicySnapshot.name}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t("socialSecurity.desc")}
              </div>
              {payroll && payroll.socialSecurityEmployeeCents ? (
                <div className="pt-1 flex items-center justify-between text-xs border-t border-emerald-200/60 dark:border-emerald-900/40">
                  <span className="text-slate-500 dark:text-slate-400">{t("payroll.deductions")}:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium tabular-nums">
                    -{formatTHBFromCents(payroll.socialSecurityEmployeeCents)} / +{formatTHBFromCents(payroll.socialSecurityEmployerCents || 0)}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Thailand Personal Income Tax (PIT) */}
            <div className="rounded-xl border border-sky-200/70 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs text-sky-800 dark:text-sky-400 font-semibold">{t("payroll.pit")}</div>
                {payroll?.taxCalculationSnapshot?.taxPolicySnapshot?.name && (
                  <Badge tone="neutral" className="text-[10px] text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800/40">
                    {payroll.taxCalculationSnapshot.taxPolicySnapshot.name}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t("tax.withholdingMethod")}
              </div>
              {payroll && (payroll.taxWithholdingCents || 0) > 0 ? (
                <div className="pt-1 flex items-center justify-between text-xs border-t border-sky-200/60 dark:border-sky-900/40">
                  <span className="text-slate-500 dark:text-slate-400">{t("payroll.pit")}:</span>
                  <span className="text-sky-700 dark:text-sky-300 font-medium tabular-nums">
                    -{formatTHBFromCents(payroll.taxWithholdingCents || 0)}
                  </span>
                </div>
              ) : (
                <div className="pt-1 text-xs text-slate-500 dark:text-slate-400 border-t border-sky-200/60 dark:border-sky-900/40">
                  {t("tax.progressiveBands")}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-1">
              <div className="text-xs text-slate-600 dark:text-slate-400 font-semibold">{t("employee.payroll.overtimePay")}</div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {t("overtime.rateInfo")}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-1">
              <div className="text-xs text-slate-600 dark:text-slate-400 font-semibold">{t("payroll.deductions")}</div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {t("payroll.breakdownDesc")}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
