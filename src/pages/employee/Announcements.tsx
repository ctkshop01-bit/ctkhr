import { useMemo, useState } from "react";
import { Megaphone, Pin, Calendar, ChevronRight, Building2, CheckCircle2 } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { useAuthStore } from "@/stores/authStore";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { formatLocalizedDate } from "@/utils/core";
import { useT } from "@/i18n/useT";

export default function EmployeeAnnouncements() {
  const { userId } = useAuthStore();
  const db = useDbStore();
  const lang = useI18nStore(s => s.lang);
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);

  const reads = useMemo(
    () => new Set(db.announcementReads.filter(r => r.userId === userId).map(r => r.announcementId)),
    [db.announcementReads, userId]
  );

  const list = useMemo(() => {
    const items = db.announcements.slice();
    items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.createdAtISO < b.createdAtISO ? 1 : -1;
    });
    return items;
  }, [db.announcements]);

  const current = openId ? db.announcements.find(a => a.id === openId) : undefined;

  const handleOpen = (announcementId: string) => {
    setOpenId(announcementId);
    if (userId && !reads.has(announcementId)) {
      db.markAnnouncementRead(announcementId, userId);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t("employee.ann.title")}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t("employee.ann.subtitle")}
        </p>
      </div>

      {/* Announcement List */}
      <div className="space-y-3">
        {list.length > 0 ? (
          list.map(a => {
            const isRead = reads.has(a.id);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => handleOpen(a.id)}
                className={`w-full text-left rounded-xl p-4 sm:p-5 transition-all duration-150 cursor-pointer group border shadow-2xs hover:shadow-sm ${
                  a.pinned
                    ? "bg-gradient-to-br from-amber-50/50 via-white to-white dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900 border-amber-200 dark:border-amber-900/40 hover:border-amber-300 dark:hover:border-amber-800"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    {a.pinned && (
                      <Badge tone="good" className="gap-1 font-medium shrink-0 text-xs">
                        <Pin className="h-3 w-3" />
                        {t("announcement.pinned")}
                      </Badge>
                    )}
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                      {a.title}
                    </h2>
                  </div>
                  <Badge tone={isRead ? "neutral" : "warn"} className="shrink-0 text-xs">
                    {isRead ? t("status.read") : t("status.unread")}
                  </Badge>
                </div>

                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed font-normal">
                  {a.content}
                </p>

                <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                    <span>{formatLocalizedDate(a.createdAtISO, lang)}</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 font-medium transition-colors">
                    <span>{t("action.viewDetail")}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </button>
            );
          })
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <EmptyState
              icon={Megaphone}
              title={t("employee.ann.empty")}
              description={t("employee.ann.emptyDesc")}
            />
          </div>
        )}
      </div>

      {/* Announcement Detail Modal */}
      <Dialog
        open={Boolean(current)}
        title={current?.title ?? t("employee.ann.title")}
        onClose={() => setOpenId(null)}
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setOpenId(null)}>
              {t("action.close")}
            </Button>
          </div>
        }
      >
        {current && (
          <div className="space-y-4">
            {/* Meta Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-3 flex-wrap">
                {current.pinned && (
                  <Badge tone="good" className="gap-1 font-medium text-xs">
                    <Pin className="h-3 w-3" />
                    {t("announcement.pinned")}
                  </Badge>
                )}
                <div className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t("announcement.publisherCompany")}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>{formatLocalizedDate(current.createdAtISO, lang)}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t("status.read")}</span>
              </div>
            </div>

            {/* Content Body */}
            <div className="whitespace-pre-wrap text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 p-4 sm:p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 min-h-[140px]">
              {current.content}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
