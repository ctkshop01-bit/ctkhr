import { useMemo, useState } from "react";
import { CheckCircle2, ShieldCheck, BookOpen, Calendar, Info, Check } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { useT } from "@/i18n/useT";
import { useI18nStore } from "@/stores/i18nStore";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { DEFAULT_HANDBOOK_SECTIONS, DEFAULT_HANDBOOK_VERSIONS } from "@/data/seedDb";
import { formatDateTimeCN } from "@/utils/core";
import type { HandbookSection, HandbookVersion } from "@/types/domain";

export default function EmployeeHandbook() {
  const t = useT();
  const lang = useI18nStore(s => s.lang);
  const isZh = lang === "zh";
  const { userId } = useAuthStore();
  const db = useDbStore();

  const [hasAgreedCheck, setHasAgreedCheck] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Active version
  const activeVersion: HandbookVersion = useMemo(() => {
    const versions = db.handbookVersions || [];
    return versions.find(v => v.status === "ACTIVE") || versions[0] || DEFAULT_HANDBOOK_VERSIONS[0];
  }, [db.handbookVersions]);

  const sections: HandbookSection[] = useMemo(() => {
    return activeVersion.sections && activeVersion.sections.length > 0
      ? activeVersion.sections
      : DEFAULT_HANDBOOK_SECTIONS;
  }, [activeVersion.sections]);

  const [selectedId, setSelectedId] = useState<string>(() => sections[0]?.id || "work_hours");

  // Keep selectedId valid if sections change
  const currentSection = useMemo(() => {
    return sections.find(s => s.id === selectedId) || sections[0] || DEFAULT_HANDBOOK_SECTIONS[0];
  }, [sections, selectedId]);

  // Check acknowledgement status for this specific version
  const acknowledgement = useMemo(() => {
    const acks = db.handbookAcknowledgements || [];
    return acks.find(
      a => (a.userId === userId || a.employeeId === userId) &&
           (a.handbookVersionId === activeVersion.id || a.handbookVersion === activeVersion.version)
    );
  }, [db.handbookAcknowledgements, userId, activeVersion.id, activeVersion.version]);

  const isAcknowledged = Boolean(acknowledgement);

  const handleConfirmAcknowledge = async () => {
    if (!hasAgreedCheck || submitting || isAcknowledged) return;
    setSubmitting(true);
    try {
      await db.acknowledgeHandbook({
        handbookVersionId: activeVersion.id,
        handbookVersion: activeVersion.version,
      });
    } catch (err) {
      console.error("Failed to acknowledge handbook:", err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pb-24 lg:pb-0 space-y-4 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {t("handbook.title")}
                </h1>
                <Badge tone="info" className="font-semibold px-2 py-0.5">
                  {activeVersion.version}
                </Badge>
                <Badge tone="neutral" className="text-xs">
                  {t("handbook.activeBadge")}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t("handbook.subtitle")} · {t("handbook.effectiveDate")}: {activeVersion.effectiveDate}
              </p>
            </div>
          </div>
        </div>

        <div>
          {isAcknowledged ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <span>{t("handbook.alreadyAckBadge")}</span>
                {acknowledgement?.acknowledgedAtISO && (
                  <span className="ml-1 opacity-75 hidden sm:inline">
                    ({formatDateTimeCN(acknowledgement.acknowledgedAtISO)})
                  </span>
                )}
              </div>
            </div>
          ) : (
            <Badge tone="warn" className="px-3 py-1 text-xs">
              {t("handbook.statusUnconfirmed")}
            </Badge>
          )}
        </div>
      </div>

      {/* Change Summary Card if available */}
      {(activeVersion.changeSummary || activeVersion.changeSummaryTh) && (
        <div className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/70 dark:bg-blue-950/20 p-3.5 sm:p-4 text-xs sm:text-sm text-blue-950 dark:text-blue-200">
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-blue-900 dark:text-blue-300">
                {t("handbook.changeSummaryTitle")} ({activeVersion.version}):
              </span>{" "}
              <span>
                {isZh
                  ? activeVersion.changeSummary || activeVersion.changeSummaryTh
                  : activeVersion.changeSummaryTh || activeVersion.changeSummary}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Unacknowledged Notice Banner */}
      {!isAcknowledged && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-4 text-amber-900 dark:text-amber-200 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">
                  {t("handbook.ackRequiredBanner")}
                </div>
                <div className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                  {t("handbook.effectiveDate")}: {activeVersion.effectiveDate} · {t("handbook.versionLabel")}: {activeVersion.version}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hasAgreedCheck}
                  onChange={e => setHasAgreedCheck(e.target.checked)}
                  className="rounded border-amber-400 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <span>{t("handbook.ackCheckboxLabel")}</span>
              </label>

              <Button
                size="sm"
                variant="primary"
                disabled={!hasAgreedCheck || submitting}
                onClick={handleConfirmAcknowledge}
                className="text-xs"
              >
                {submitting ? t("common.loading") : t("handbook.confirmAckBtn")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Chapter Selector */}
      <div className="block md:hidden">
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 block">
          {t("handbook.title")} ({sections.length})
        </label>
        <select
          value={currentSection.id}
          onChange={e => setSelectedId(e.target.value)}
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-2.5 text-xs font-medium"
        >
          {sections.map(sec => (
            <option key={sec.id} value={sec.id}>
              {isZh ? sec.title : sec.titleTh || sec.title}
            </option>
          ))}
        </select>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Desktop Navigation Directory */}
        <Card className="hidden md:block md:col-span-4 lg:col-span-4 self-start sticky top-4">
          <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t("handbook.title")}
              </CardTitle>
              <span className="text-[11px] font-medium text-slate-400">
                {sections.length} {isZh ? "个章节" : "หัวข้อ"}
              </span>
            </div>
          </CardHeader>
          <CardContent className="p-2 pt-2 max-h-[70vh] overflow-y-auto">
            <div className="space-y-1">
              {sections.map(sec => {
                const active = sec.id === currentSection.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSelectedId(sec.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium transition-all flex items-center justify-between ${
                      active
                        ? "bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-semibold shadow-2xs"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className="truncate pr-2">{isZh ? sec.title : sec.titleTh || sec.title}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Content Reader */}
        <Card className="md:col-span-8 lg:col-span-8">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isZh ? currentSection.title : currentSection.titleTh || currentSection.title}
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isZh ? currentSection.titleTh : currentSection.title}
                </CardDescription>
              </div>
              <Badge tone="neutral" className="text-xs font-mono">
                {activeVersion.version}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-6">
            <div className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
              {isZh ? currentSection.content : currentSection.contentTh || currentSection.content}
            </div>

            {/* Bilingual preview if other language has content */}
            <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400">
              <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isZh ? "泰文参考 (ภาษาไทย)" : "中文对照 (中文)"}
              </div>
              <div className="leading-relaxed whitespace-pre-wrap">
                {isZh ? currentSection.contentTh || "—" : currentSection.content || "—"}
              </div>
            </div>

            {/* Bottom acknowledgement section */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Calendar className="h-3.5 w-3.5" />
                <span>
                  {t("handbook.effectiveDate")}: {activeVersion.effectiveDate}
                </span>
              </div>

              {!isAcknowledged ? (
                <div className="flex items-center gap-2.5">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={hasAgreedCheck}
                      onChange={e => setHasAgreedCheck(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                    />
                    <span>{t("handbook.ackCheckboxLabel")}</span>
                  </label>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!hasAgreedCheck || submitting}
                    onClick={handleConfirmAcknowledge}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {submitting ? t("common.loading") : t("handbook.confirmAckBtn")}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <Check className="h-4 w-4" />
                  <span>
                    {t("handbook.alreadyAckBadge")}
                    {acknowledgement?.acknowledgedAtISO && ` (${formatDateTimeCN(acknowledgement.acknowledgedAtISO)})`}
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
