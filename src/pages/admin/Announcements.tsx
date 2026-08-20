import { useMemo, useState } from "react";
import { Megaphone, Pin, Plus, Trash2, Users, Calendar, Eye, CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import EmptyState from "@/components/ui/EmptyState";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useDbStore } from "@/stores/dbStore";
import { useI18nStore } from "@/stores/i18nStore";
import { formatLocalizedDate, formatLocalizedDateTime } from "@/utils/core";
import { useT } from "@/i18n/useT";
import type { Announcement } from "@/types/domain";

export default function AdminAnnouncements() {
  const db = useDbStore();
  const lang = useI18nStore(s => s.lang);
  const t = useT();
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [pinned, setPinned] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [viewingStatsAnnouncement, setViewingStatsAnnouncement] = useState<Announcement | null>(null);

  const activeEmployees = useMemo(
    () => db.users.filter(u => u.role === "employee" && u.status === "active"),
    [db.users]
  );

  const list = useMemo(() => {
    const items = db.announcements.slice();
    items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.createdAtISO < b.createdAtISO ? 1 : -1;
    });
    return items;
  }, [db.announcements]);

  const handlePublish = () => {
    if (!title.trim() || !content.trim()) return;
    db.upsertAnnouncement({
      title: title.trim(),
      content: content.trim(),
      pinned,
    });
    setTitle("");
    setContent("");
    setPinned(false);
    setCreateOpen(false);
  };

  // Build employee read detail map for selected announcement
  const readDetailList = useMemo(() => {
    if (!viewingStatsAnnouncement) return [];
    const reads = db.announcementReads.filter(r => r.announcementId === viewingStatsAnnouncement.id);
    const readMap = new Map(reads.map(r => [r.userId, r.readAtISO]));

    return activeEmployees.map(emp => {
      const readAtISO = readMap.get(emp.id);
      return {
        id: emp.id,
        name: emp.name,
        username: emp.username,
        department: emp.department || "—",
        isRead: Boolean(readAtISO),
        readAtISO,
      };
    }).sort((a, b) => {
      if (a.isRead !== b.isRead) return a.isRead ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [viewingStatsAnnouncement, db.announcementReads, activeEmployees]);

  const selectedStats = useMemo(() => {
    if (!viewingStatsAnnouncement) return { total: 0, read: 0, unread: 0 };
    const total = activeEmployees.length;
    const reads = db.announcementReads.filter(r => r.announcementId === viewingStatsAnnouncement.id);
    const readUserIds = new Set(reads.map(r => r.userId));
    const read = activeEmployees.filter(u => readUserIds.has(u.id)).length;
    const unread = Math.max(0, total - read);
    return { total, read, unread };
  }, [viewingStatsAnnouncement, db.announcementReads, activeEmployees]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t("nav.announcements")}</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t("announcement.title")}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} size="sm">
          <Plus className="h-4 w-4" />
          {t("announcement.createModalTitle")}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            {t("announcement.title")} ({list.length})
          </CardTitle>
          <CardDescription>{t("announcement.pinLabel")}</CardDescription>
        </CardHeader>
        <CardContent>
          {list.length ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map(a => {
                const readsForThis = db.announcementReads.filter(r => r.announcementId === a.id);
                const readUserIds = new Set(readsForThis.map(r => r.userId));
                const readCount = activeEmployees.filter(u => readUserIds.has(u.id)).length;
                const unreadCount = Math.max(0, activeEmployees.length - readCount);

                return (
                  <div key={a.id} className="py-4 flex flex-col sm:flex-row items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {a.pinned ? (
                          <Badge tone="good" className="gap-1 text-xs">
                            <Pin className="h-3 w-3" />
                            {t("announcement.pinned")}
                          </Badge>
                        ) : null}
                        <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{a.title}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">{a.content}</p>
                      
                      <div className="mt-2.5 flex items-center gap-3 flex-wrap">
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                          <Calendar className="h-3 w-3" />
                          <span>{formatLocalizedDate(a.createdAtISO, lang)}</span>
                        </div>

                        {/* Read statistics button */}
                        <button
                          type="button"
                          onClick={() => setViewingStatsAnnouncement(a)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-950/60 dark:hover:text-blue-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                          title={t("announcement.readStatusTitle")}
                        >
                          <Users className="h-3 w-3 text-slate-400" />
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            {t("announcement.readCount", { count: readCount })}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            {t("announcement.unreadCount", { count: unreadCount })}
                          </span>
                          <Eye className="h-2.5 w-2.5 ml-0.5 text-slate-400" />
                        </button>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0 self-end sm:self-start"
                      onClick={() => setDeleteTargetId(a.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Megaphone}
              title={t("announcement.empty")}
              description={t("announcement.contentPH")}
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("announcement.publish")}
                </Button>
              }
            />
          )}
        </CardContent>
      </Card>

      {/* Publish Modal */}
      <Dialog
        open={createOpen}
        title={t("announcement.createModalTitle")}
        onClose={() => setCreateOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button onClick={handlePublish}>
              {t("action.publish")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t("announcement.titleLabel")}</label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder={t("announcement.titlePH")} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t("announcement.contentLabel")}</label>
            <Textarea value={content} onChange={e => setContent(e.target.value)} placeholder={t("announcement.contentPH")} />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="pinned"
              checked={pinned}
              onChange={e => setPinned(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="pinned" className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              {t("announcement.pinLabel")}
            </label>
          </div>
        </div>
      </Dialog>

      {/* Read Statistics Modal */}
      <Dialog
        open={Boolean(viewingStatsAnnouncement)}
        title={t("announcement.readStatusTitle")}
        onClose={() => setViewingStatsAnnouncement(null)}
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setViewingStatsAnnouncement(null)}>
              {t("action.close")}
            </Button>
          </div>
        }
      >
        {viewingStatsAnnouncement && (
          <div className="space-y-4">
            {/* Header info */}
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {viewingStatsAnnouncement.title}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <Calendar className="h-3 w-3" />
                <span>{formatLocalizedDate(viewingStatsAnnouncement.createdAtISO, lang)}</span>
              </div>
            </div>

            {/* Summary statistics badges */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t("announcement.totalEmployees")}</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100">{selectedStats.total}</div>
              </div>
              <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 text-center">
                <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{t("status.read")}</div>
                <div className="mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-400">{selectedStats.read}</div>
              </div>
              <div className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/20 text-center">
                <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">{t("status.unread")}</div>
                <div className="mt-0.5 text-base font-bold text-amber-700 dark:text-amber-400">{selectedStats.unread}</div>
              </div>
            </div>

            {/* Employee reading list */}
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {t("announcement.readDetails")} ({readDetailList.length})
              </div>
              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {readDetailList.map(item => (
                  <div key={item.id} className="p-2.5 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {item.username} · {item.department}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {item.isRead ? (
                        <div>
                          <Badge tone="good" className="text-[10px] py-0 px-1.5 inline-flex items-center gap-1">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {t("status.read")}
                          </Badge>
                          {item.readAtISO && (
                            <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1 justify-end">
                              <Clock className="h-2.5 w-2.5" />
                              <span>{formatLocalizedDateTime(item.readAtISO, lang)}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <Badge tone="neutral" className="text-[10px] py-0 px-1.5">
                          {t("status.unread")}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title={t("common.confirmAction")}
        message={t("announcement.deleteConfirm")}
        danger
        confirmText={t("action.delete")}
        onConfirm={() => {
          if (deleteTargetId) {
            db.deleteAnnouncement(deleteTargetId);
            setDeleteTargetId(null);
          }
        }}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
