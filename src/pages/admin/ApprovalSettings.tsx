import { useEffect, useMemo, useState } from "react";
import Button from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDbStore } from "@/stores/dbStore";
import { useT } from "@/i18n/useT";

const emptyApprovalSettings = {
  leaveReviewerUserId: null,
  overtimeReviewerUserId: null,
  attendanceReviewerUserId: null,
} as const;

const reviewerSections = [
  { key: "leave", settingKey: "leaveReviewerUserId", labelKey: "admin.approvals.leave" },
  { key: "overtime", settingKey: "overtimeReviewerUserId", labelKey: "admin.approvals.overtime" },
  { key: "attendance", settingKey: "attendanceReviewerUserId", labelKey: "admin.approvals.abnormal" },
] as const;

export default function ApprovalSettings() {
  const db = useDbStore();
  const t = useT();
  const approvalSettings = db.approvalSettings ?? emptyApprovalSettings;
  const [draftSettings, setDraftSettings] = useState(approvalSettings);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const recentLogs = useMemo(
    () =>
      db.approvalLogs
        .slice()
        .sort((a, b) => (a.createdAtISO < b.createdAtISO ? 1 : -1))
        .slice(0, 6),
    [db.approvalLogs],
  );

  const activeReviewerOptions = useMemo(
    () => db.users.filter(user => user.status === "active" && (user.role === "owner" || user.role === "admin")),
    [db.users],
  );

  const invalidSections = useMemo(
    () =>
      reviewerSections.filter(section => {
        const reviewerUserId = approvalSettings[section.settingKey];
        if (!reviewerUserId) return false;
        return !db.users.some(user => user.id === reviewerUserId && user.status === "active" && (user.role === "owner" || user.role === "admin"));
      }),
    [approvalSettings, db.users],
  );

  const isDirty = reviewerSections.some(
    section => draftSettings[section.settingKey] !== approvalSettings[section.settingKey],
  );

  useEffect(() => {
    setDraftSettings(approvalSettings);
  }, [approvalSettings]);

  const getUserName = (userId: string | null) => {
    if (!userId) return t("admin.approvalSettings.unset");
    const user = db.users.find(item => item.id === userId);
    if (!user) return t("admin.approvalSettings.unset");
    return `${user.name} (${user.username}) · ${user.role.toUpperCase()} · ${user.status}`;
  };

  return (
    <div className="grid gap-6">
      <Card className="border border-slate-200 bg-white shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-lg font-semibold text-slate-900">{t("admin.approvalSettings.title")}</CardTitle>
          <CardDescription className="text-sm text-slate-500">{t("admin.approvalSettings.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 pt-4">
          <div className="grid gap-4 md:grid-cols-3">
            {reviewerSections.map(section => (
              <div key={section.key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition-colors hover:border-slate-300">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t(section.labelKey)}</div>
                <select
                  className="mt-2.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-2xs outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  value={draftSettings[section.settingKey] ?? ""}
                  onChange={e => {
                    const nextValue = e.target.value || null;
                    setDraftSettings(current => ({ ...current, [section.settingKey]: nextValue }));
                    setSaveState("idle");
                  }}
                >
                  <option value="">{t("admin.approvalSettings.unset")}</option>
                  {activeReviewerOptions.map(user => (
                    <option key={user.id} value={user.id}>
                      {user.name} ({user.username}) · {user.role.toUpperCase()} · {user.status}
                    </option>
                  ))}
                </select>
                <div className="mt-3 text-xs text-slate-600">
                  {t("admin.approvalSettings.currentReviewer", {
                    reviewer: getUserName(approvalSettings[section.settingKey]),
                  })}
                </div>
                {invalidSections.some(item => item.key === section.key) ? (
                  <div className="mt-2.5 text-xs font-medium text-amber-700 bg-amber-50 rounded-lg p-2.5 border border-amber-200">{t("admin.approvalSettings.invalidConfigured")}</div>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className={`text-xs font-medium ${saveState === "saved" ? "text-emerald-700" : saveState === "error" ? "text-rose-600" : "text-slate-500"}`}>
              {saveState === "saved"
                ? t("admin.approvalSettings.saved")
                : saveState === "error"
                  ? t("admin.approvalSettings.saveError")
                  : t("admin.approvalSettings.saveHint")}
            </div>
            <Button
              type="button"
              disabled={!isDirty || saveState === "saving"}
              className="min-w-28 bg-blue-600 hover:bg-blue-700 text-white font-medium"
              onClick={async () => {
                setSaveState("saving");
                try {
                  await db.updateApprovalSettings(draftSettings);
                  setSaveState("saved");
                } catch {
                  setSaveState("error");
                }
              }}
            >
              {saveState === "saving" ? t("admin.approvalSettings.saving") : t("admin.approvalSettings.save")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border border-slate-200 bg-white shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-100">
          <CardTitle className="text-lg font-semibold text-slate-900">{t("admin.approvalSettings.logTitle")}</CardTitle>
          <CardDescription className="text-sm text-slate-500">{t("admin.approvalSettings.logDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 pt-4">
          {recentLogs.length ? (
            recentLogs.map(log => (
              <div key={log.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition-colors hover:border-slate-300">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 border border-blue-200/60">
                    {t(`admin.approvals.${log.requestType === "attendance" ? "abnormal" : log.requestType}`)}
                  </span>
                  <div className="text-xs text-slate-400 font-mono">{new Date(log.createdAtISO).toLocaleString()}</div>
                </div>
                <div className="mt-2.5 text-xs text-slate-700 font-medium">
                  {t("admin.approvalSettings.logLine", {
                    reviewer: getUserName(log.reviewerUserId),
                    decision: log.decision,
                  })}
                </div>
                {log.note ? <div className="mt-2 rounded-lg bg-white p-2.5 text-xs text-slate-600 border border-slate-200/60">{log.note}</div> : null}
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-sm text-slate-500">
              {t("admin.approvalSettings.noLogs")}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
