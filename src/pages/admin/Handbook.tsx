import { useMemo, useState, useEffect } from "react";
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  History,
  Info,
  Plus,
  Save,
  Send,
  Trash2,
  Users,
  Search,
  Check,
  AlertCircle,
  Calendar,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import Dialog from "@/components/ui/Dialog";
import { useT } from "@/i18n/useT";
import { useI18nStore } from "@/stores/i18nStore";
import { useDbStore } from "@/stores/dbStore";
import { DEFAULT_HANDBOOK_SECTIONS, DEFAULT_HANDBOOK_VERSIONS } from "@/data/seedDb";
import { formatDateTimeCN } from "@/utils/core";
import type { HandbookSection, HandbookVersion } from "@/types/domain";

export default function AdminHandbook() {
  const t = useT();
  const lang = useI18nStore(s => s.lang);
  const isZh = lang === "zh";
  const db = useDbStore();

  // Active version
  const activeVersion: HandbookVersion = useMemo(() => {
    const versions = db.handbookVersions || [];
    return versions.find(v => v.status === "ACTIVE") || versions[0] || DEFAULT_HANDBOOK_VERSIONS[0];
  }, [db.handbookVersions]);

  // Draft state
  const savedDraft = db.handbookDraft;

  // Mode: "view" | "edit" | "preview"
  const [mode, setMode] = useState<"view" | "edit" | "preview">("view");

  // Editable sections (initialized from draft or active version)
  const [draftSections, setDraftSections] = useState<HandbookSection[]>(() => {
    if (savedDraft?.sections && savedDraft.sections.length > 0) {
      return structuredClone(savedDraft.sections);
    }
    return structuredClone(activeVersion.sections && activeVersion.sections.length > 0 ? activeVersion.sections : DEFAULT_HANDBOOK_SECTIONS);
  });

  const [draftVersionNumber, setDraftVersionNumber] = useState<string>(() => {
    if (savedDraft?.version) return savedDraft.version;
    const match = activeVersion.version.match(/V(\d+)\.(\d+)/i);
    if (match) {
      const major = match[1];
      const minor = parseInt(match[2], 10) + 1;
      return `V${major}.${minor}`;
    }
    return "V1.3";
  });

  const [draftEffectiveDate, setDraftEffectiveDate] = useState<string>(() => {
    return savedDraft?.effectiveDate || new Date().toISOString().slice(0, 10);
  });

  const [draftChangeSummary, setDraftChangeSummary] = useState<string>(() => {
    return savedDraft?.changeSummary || "";
  });

  const [draftChangeSummaryTh, setDraftChangeSummaryTh] = useState<string>(() => {
    return savedDraft?.changeSummaryTh || "";
  });

  // Selected section for viewing / editing
  const [selectedId, setSelectedId] = useState<string>(() => {
    const list = mode === "view" ? activeVersion.sections : draftSections;
    return list?.[0]?.id || "work_hours";
  });

  // Modals
  const [ackModalOpen, setAckModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedHistoryVersion, setSelectedHistoryVersion] = useState<HandbookVersion | null>(null);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  // Filter & search in Ack Modal
  const [ackSearch, setAckSearch] = useState("");
  const [ackFilter, setAckFilter] = useState<"all" | "confirmed" | "unconfirmed">("all");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Sync draft state if external draft changes
  useEffect(() => {
    if (savedDraft && mode === "view") {
      setDraftSections(structuredClone(savedDraft.sections));
      if (savedDraft.version) setDraftVersionNumber(savedDraft.version);
      if (savedDraft.effectiveDate) setDraftEffectiveDate(savedDraft.effectiveDate);
      if (savedDraft.changeSummary) setDraftChangeSummary(savedDraft.changeSummary);
      if (savedDraft.changeSummaryTh) setDraftChangeSummaryTh(savedDraft.changeSummaryTh);
    }
  }, [savedDraft, mode]);

  // Active employees list
  const activeEmployees = useMemo(() => {
    return (db.users || []).filter(u => u.role === "employee" && u.status !== "inactive");
  }, [db.users]);

  // Acknowledgement stats for activeVersion
  const acksForActive = useMemo(() => {
    const acks = db.handbookAcknowledgements || [];
    return acks.filter(
      a => a.handbookVersionId === activeVersion.id || a.handbookVersion === activeVersion.version
    );
  }, [db.handbookAcknowledgements, activeVersion.id, activeVersion.version]);

  const ackEmployeeMap = useMemo(() => {
    const map = new Map<string, (typeof acksForActive)[0]>();
    for (const ack of acksForActive) {
      const uid = ack.userId || ack.employeeId;
      if (uid) map.set(uid, ack);
    }
    return map;
  }, [acksForActive]);

  const confirmedCount = useMemo(() => {
    let count = 0;
    for (const emp of activeEmployees) {
      if (ackEmployeeMap.has(emp.id)) count++;
    }
    return count;
  }, [activeEmployees, ackEmployeeMap]);

  const unconfirmedCount = activeEmployees.length - confirmedCount;
  const confirmedPercent = activeEmployees.length > 0 ? Math.round((confirmedCount / activeEmployees.length) * 100) : 0;

  // Active sections based on mode
  const currentSections = useMemo(() => {
    if (mode === "view") {
      return activeVersion.sections && activeVersion.sections.length > 0
        ? activeVersion.sections
        : DEFAULT_HANDBOOK_SECTIONS;
    }
    return draftSections;
  }, [mode, activeVersion.sections, draftSections]);

  const currentSection = useMemo(() => {
    return currentSections.find(s => s.id === selectedId) || currentSections[0] || DEFAULT_HANDBOOK_SECTIONS[0];
  }, [currentSections, selectedId]);

  // Filtered employees for Ack modal
  const filteredEmployeesForAck = useMemo(() => {
    return activeEmployees.filter(emp => {
      const isAck = ackEmployeeMap.has(emp.id);
      if (ackFilter === "confirmed" && !isAck) return false;
      if (ackFilter === "unconfirmed" && isAck) return false;
      if (!ackSearch.trim()) return true;
      const q = ackSearch.toLowerCase();
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.username.toLowerCase().includes(q) ||
        (emp.department && emp.department.toLowerCase().includes(q))
      );
    });
  }, [activeEmployees, ackEmployeeMap, ackFilter, ackSearch]);

  // Draft operations
  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    try {
      await db.saveHandbookDraft({
        version: draftVersionNumber.trim() || "V1.3",
        effectiveDate: draftEffectiveDate.trim() || new Date().toISOString().slice(0, 10),
        changeSummary: draftChangeSummary.trim(),
        changeSummaryTh: draftChangeSummaryTh.trim(),
        sections: draftSections,
      });
      showToast(t("handbook.draftSaved"));
    } catch (err) {
      console.error("Save draft error:", err);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handlePublishNewVersion = async () => {
    if (!draftVersionNumber.trim() || !draftEffectiveDate.trim() || !draftChangeSummary.trim()) {
      return;
    }
    setIsPublishing(true);
    try {
      await db.publishHandbookVersion({
        version: draftVersionNumber.trim(),
        effectiveDate: draftEffectiveDate.trim(),
        changeSummary: draftChangeSummary.trim(),
        changeSummaryTh: draftChangeSummaryTh.trim() || undefined,
        sections: draftSections,
      });
      setPublishModalOpen(false);
      setMode("view");
      showToast(`${t("handbook.publishNewVersion")} (${draftVersionNumber.trim()})`);
    } catch (err) {
      console.error("Publish handbook error:", err);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleUpdateSection = (field: keyof HandbookSection, val: string) => {
    setDraftSections(prev =>
      prev.map(s => (s.id === currentSection.id ? { ...s, [field]: val } : s))
    );
  };

  const handleAddSection = () => {
    const newIdx = draftSections.length + 1;
    const newSec: HandbookSection = {
      id: `sec_${Date.now()}`,
      title: `${newIdx}. 新增章节`,
      titleTh: `${newIdx}. หัวข้อใหม่`,
      content: "请在此处输入章节正文内容...",
      contentTh: "กรุณาระบุเนื้อหาหัวข้อที่นี่...",
    };
    setDraftSections(prev => [...prev, newSec]);
    setSelectedId(newSec.id);
  };

  const handleDeleteSection = (id: string) => {
    if (draftSections.length <= 1) return;
    if (window.confirm(t("handbook.deleteSectionConfirm"))) {
      const next = draftSections.filter(s => s.id !== id);
      setDraftSections(next);
      if (selectedId === id) {
        setSelectedId(next[0]?.id || "");
      }
    }
  };

  const handleResetToDefault = () => {
    if (window.confirm("确定要重置为默认章节内容吗？未保存的草稿修改将丢失。")) {
      setDraftSections(structuredClone(DEFAULT_HANDBOOK_SECTIONS));
      setSelectedId(DEFAULT_HANDBOOK_SECTIONS[0].id);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-20 lg:pb-0">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-xs sm:text-sm font-medium shadow-lg flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {t("handbook.title")}
                </h1>
                <Badge tone="info" className="font-semibold px-2 py-0.5">
                  {mode === "view" ? activeVersion.version : `${draftVersionNumber} (Draft)`}
                </Badge>
                {mode === "edit" && (
                  <Badge tone="warn" className="text-xs">
                    {t("handbook.draftBadge")}
                  </Badge>
                )}
                {mode === "preview" && (
                  <Badge tone="info" className="text-xs">
                    {t("handbook.previewBadge")}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t("handbook.subtitle")} · {t("handbook.effectiveDate")}:{" "}
                {mode === "view" ? activeVersion.effectiveDate : draftEffectiveDate}
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {mode === "view" ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setHistoryModalOpen(true)}
                className="text-xs"
              >
                <History className="h-4 w-4" />
                {t("handbook.historyVersions")}
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setMode("edit");
                  setSelectedId(draftSections[0]?.id || "work_hours");
                }}
                className="text-xs"
              >
                <Edit3 className="h-4 w-4" />
                {t("action.edit")} / {t("handbook.saveDraft")}
              </Button>

              <Button
                size="sm"
                variant="primary"
                onClick={() => setPublishModalOpen(true)}
                className="text-xs"
              >
                <Send className="h-4 w-4" />
                {t("handbook.publishNewVersion")}
              </Button>
            </>
          ) : mode === "edit" ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMode("preview")}
                className="text-xs"
              >
                <Eye className="h-4 w-4" />
                {t("handbook.preview")}
              </Button>

              <Button
                size="sm"
                variant="secondary"
                disabled={isSavingDraft}
                onClick={handleSaveDraft}
                className="text-xs"
              >
                <Save className="h-4 w-4" />
                {isSavingDraft ? t("common.loading") : t("handbook.saveDraft")}
              </Button>

              <Button
                size="sm"
                variant="primary"
                onClick={() => setPublishModalOpen(true)}
                className="text-xs"
              >
                <Send className="h-4 w-4" />
                {t("handbook.publishNewVersion")}
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMode("view")}
                className="text-xs text-slate-500"
              >
                {t("action.cancel")}
              </Button>
            </>
          ) : (
            // preview mode
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMode("edit")}
                className="text-xs"
              >
                <Edit3 className="h-4 w-4" />
                {t("handbook.exitPreview")}
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => setPublishModalOpen(true)}
                className="text-xs"
              >
                <Send className="h-4 w-4" />
                {t("handbook.publishNewVersion")}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Compliance / Acknowledgement Status Summary Widget */}
      {mode === "view" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card
            className="cursor-pointer hover:border-blue-400 dark:hover:border-blue-700 transition-all shadow-2xs"
            onClick={() => {
              setAckFilter("all");
              setAckModalOpen(true);
            }}
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("handbook.currentVersion")}
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {activeVersion.version}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {t("handbook.effectiveDate")}: {activeVersion.effectiveDate}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                <FileText className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-700 transition-all shadow-2xs"
            onClick={() => {
              setAckFilter("confirmed");
              setAckModalOpen(true);
            }}
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("handbook.confirmedCount")}
                </div>
                <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {confirmedCount} / {activeEmployees.length}
                </div>
                <div className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                  {confirmedPercent}% {t("handbook.confirmedCount")}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:border-amber-400 dark:hover:border-amber-700 transition-all shadow-2xs"
            onClick={() => {
              setAckFilter("unconfirmed");
              setAckModalOpen(true);
            }}
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("handbook.unconfirmedCount")}
                </div>
                <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                  {unconfirmedCount}
                </div>
                <div className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-0.5">
                  {t("handbook.viewAckDetails")}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                <Users className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Change Summary banner for current view */}
      {mode === "view" && (activeVersion.changeSummary || activeVersion.changeSummaryTh) && (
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

      {/* Main Workspace Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Navigation / Chapter List */}
        <Card className="md:col-span-4 lg:col-span-4 self-start sticky top-4">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t("handbook.title")} ({currentSections.length})
              </CardTitle>
              {mode === "edit" && (
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleAddSection}
                    className="h-7 text-xs px-2 py-0 text-blue-600 dark:text-blue-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("handbook.addSection")}
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-2 pt-2 max-h-[65vh] overflow-y-auto space-y-1">
            {currentSections.map(sec => {
              const active = sec.id === currentSection.id;
              return (
                <div
                  key={sec.id}
                  className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                    active
                      ? "bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-semibold shadow-2xs"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(sec.id)}
                    className="flex-1 text-left truncate mr-2"
                  >
                    {isZh ? sec.title : sec.titleTh || sec.title}
                  </button>

                  {mode === "edit" && currentSections.length > 1 && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleDeleteSection(sec.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 p-1 rounded-md transition-all"
                      title={t("handbook.deleteSection")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}

            {mode === "edit" && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleResetToDefault}
                  className="w-full text-xs text-slate-500 dark:text-slate-400"
                >
                  {t("handbook.restoreOriginal")}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section Editor / Viewer */}
        <Card className="md:col-span-8 lg:col-span-8">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isZh ? currentSection.title : currentSection.titleTh || currentSection.title}
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isZh ? currentSection.titleTh : currentSection.title}
                </CardDescription>
              </div>
              <Badge tone="neutral" className="text-xs font-mono">
                {mode === "view" ? activeVersion.version : draftVersionNumber}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6">
            {mode === "edit" ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("handbook.editSectionTitleZh")}
                    </label>
                    <Input
                      value={currentSection.title}
                      onChange={e => handleUpdateSection("title", e.target.value)}
                      className="text-xs"
                      placeholder="1. 工作时间"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("handbook.editSectionTitleTh")}
                    </label>
                    <Input
                      value={currentSection.titleTh}
                      onChange={e => handleUpdateSection("titleTh", e.target.value)}
                      className="text-xs"
                      placeholder="1. เวลาทำงาน"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t("handbook.editSectionContentZh")}
                  </label>
                  <Textarea
                    rows={6}
                    value={currentSection.content}
                    onChange={e => handleUpdateSection("content", e.target.value)}
                    className="text-xs leading-relaxed font-mono"
                    placeholder="输入中文正文内容..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t("handbook.editSectionContentTh")}
                  </label>
                  <Textarea
                    rows={6}
                    value={currentSection.contentTh}
                    onChange={e => handleUpdateSection("contentTh", e.target.value)}
                    className="text-xs leading-relaxed font-mono"
                    placeholder="输入泰文正文内容..."
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <Button size="sm" variant="secondary" onClick={handleSaveDraft} disabled={isSavingDraft}>
                    <Save className="h-4 w-4" />
                    {isSavingDraft ? t("common.loading") : t("handbook.saveDraft")}
                  </Button>
                </div>
              </div>
            ) : (
              // View or Preview mode
              <div className="space-y-6">
                <div className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {isZh ? currentSection.content : currentSection.contentTh || currentSection.content}
                </div>

                {/* Bilingual mirror card */}
                <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400">
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isZh ? "泰文参考 (ภาษาไทย)" : "中文对照 (中文)"}
                  </div>
                  <div className="leading-relaxed whitespace-pre-wrap">
                    {isZh ? currentSection.contentTh || "—" : currentSection.content || "—"}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {t("handbook.effectiveDate")}: {mode === "view" ? activeVersion.effectiveDate : draftEffectiveDate}
                    </span>
                  </div>
                  <div>
                    {mode === "view"
                      ? `${t("handbook.publishedBy")}: ${activeVersion.publishedBy || "admin"}`
                      : t("handbook.previewBadge")}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Acknowledgement Status Modal */}
      <Dialog
        open={ackModalOpen}
        onClose={() => setAckModalOpen(false)}
        title={t("handbook.ackDialogTitle")}
        className="max-w-3xl"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("handbook.ackDialogSubtitle", { version: activeVersion.version })}
          </p>

          {/* Search & Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={ackSearch}
                onChange={e => setAckSearch(e.target.value)}
                placeholder={t("handbook.searchEmployee")}
                className="pl-8 text-xs h-9"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setAckFilter("all")}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  ackFilter === "all"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-2xs font-semibold"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {t("handbook.filterAll")} ({activeEmployees.length})
              </button>
              <button
                type="button"
                onClick={() => setAckFilter("confirmed")}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  ackFilter === "confirmed"
                    ? "bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-2xs font-semibold"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {t("handbook.filterConfirmed")} ({confirmedCount})
              </button>
              <button
                type="button"
                onClick={() => setAckFilter("unconfirmed")}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  ackFilter === "unconfirmed"
                    ? "bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-2xs font-semibold"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {t("handbook.filterUnconfirmed")} ({unconfirmedCount})
              </button>
            </div>
          </div>

          {/* Table of employees */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800 sticky top-0">
                  <tr>
                    <th className="p-3">{t("handbook.colEmployee")}</th>
                    <th className="p-3">{t("handbook.colDept")}</th>
                    <th className="p-3">{t("handbook.colStatus")}</th>
                    <th className="p-3">{t("handbook.colAckTime")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEmployeesForAck.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-slate-400">
                        {t("handbook.noAckRecords")}
                      </td>
                    </tr>
                  ) : (
                    filteredEmployeesForAck.map(emp => {
                      const ack = ackEmployeeMap.get(emp.id);
                      const isAck = Boolean(ack);
                      return (
                        <tr
                          key={emp.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-3 font-medium text-slate-900 dark:text-slate-100">
                            <div>{emp.name}</div>
                            <div className="text-[11px] text-slate-400">{emp.username}</div>
                          </td>
                          <td className="p-3 text-slate-600 dark:text-slate-400">
                            {emp.department || "—"}
                          </td>
                          <td className="p-3">
                            {isAck ? (
                              <Badge tone="good" className="gap-1 text-[11px] py-0.5">
                                <Check className="h-3 w-3" />
                                {t("handbook.statusConfirmed")}
                              </Badge>
                            ) : (
                              <Badge tone="warn" className="text-[11px] py-0.5">
                                {t("handbook.statusUnconfirmed")}
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 text-slate-500 dark:text-slate-400">
                            {ack?.acknowledgedAtISO ? formatDateTimeCN(ack.acknowledgedAtISO) : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button size="sm" variant="outline" onClick={() => setAckModalOpen(false)}>
              {t("action.close")}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* History Versions Modal */}
      <Dialog
        open={historyModalOpen}
        onClose={() => {
          setHistoryModalOpen(false);
          setSelectedHistoryVersion(null);
        }}
        title={t("handbook.historyVersions")}
        className="max-w-4xl"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t("handbook.historySubtitle")}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Version timeline list */}
            <div className="md:col-span-5 space-y-2 max-h-96 overflow-y-auto pr-1">
              {(db.handbookVersions || [DEFAULT_HANDBOOK_VERSIONS[0]]).map(v => {
                const isSelected = selectedHistoryVersion?.id === v.id || (!selectedHistoryVersion && v.id === activeVersion.id);
                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedHistoryVersion(v)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/40 shadow-2xs"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {v.version}
                        </span>
                        {v.status === "ACTIVE" ? (
                          <Badge tone="good" className="text-[10px] py-0 px-1.5">
                            {t("handbook.activeBadge")}
                          </Badge>
                        ) : (
                          <Badge tone="neutral" className="text-[10px] py-0 px-1.5">
                            {t("handbook.archivedBadge")}
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">{v.effectiveDate}</span>
                    </div>

                    <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {isZh ? v.changeSummary || v.changeSummaryTh : v.changeSummaryTh || v.changeSummary || "—"}
                    </div>

                    <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
                      <span>{v.sections?.length || 0} {isZh ? "个章节" : "หัวข้อ"}</span>
                      <span>{v.publishedAtISO ? formatDateTimeCN(v.publishedAtISO) : v.effectiveDate}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Version Viewer */}
            <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-4 max-h-96 overflow-y-auto">
              {(() => {
                const target = selectedHistoryVersion || activeVersion;
                return (
                  <div className="space-y-4 text-xs">
                    <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                          {target.version}
                        </h3>
                        <Badge tone={target.status === "ACTIVE" ? "good" : "neutral"}>
                          {target.status === "ACTIVE" ? t("handbook.activeBadge") : t("handbook.archivedBadge")}
                        </Badge>
                      </div>
                      <div className="mt-1 text-slate-500">
                        {t("handbook.effectiveDate")}: {target.effectiveDate} · {t("handbook.publishedBy")}: {target.publishedBy || "admin"}
                      </div>
                      {target.changeSummary && (
                        <div className="mt-2 p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-300 text-xs">
                          <span className="font-semibold">{t("handbook.changeSummary")}:</span>{" "}
                          {isZh ? target.changeSummary : target.changeSummaryTh || target.changeSummary}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      {(target.sections || DEFAULT_HANDBOOK_SECTIONS).map(sec => (
                        <div key={sec.id} className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                          <div className="font-bold text-slate-900 dark:text-slate-100 mb-1">
                            {isZh ? sec.title : sec.titleTh || sec.title}
                          </div>
                          <div className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {isZh ? sec.content : sec.contentTh || sec.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button size="sm" variant="outline" onClick={() => setHistoryModalOpen(false)}>
              {t("action.close")}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Publish New Version Modal */}
      <Dialog
        open={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        title={t("handbook.publishConfirmTitle")}
        className="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {t("handbook.publishConfirmDesc")}
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t("handbook.versionLabel")} <span className="text-red-500">*</span>
              </label>
              <Input
                value={draftVersionNumber}
                onChange={e => setDraftVersionNumber(e.target.value)}
                placeholder={t("handbook.versionPlaceholder")}
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t("handbook.effectiveDate")} <span className="text-red-500">*</span>
              </label>
              <Input
                type="date"
                value={draftEffectiveDate}
                onChange={e => setDraftEffectiveDate(e.target.value)}
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t("handbook.changeSummary")} (ZH) <span className="text-red-500">*</span>
              </label>
              <Textarea
                rows={3}
                value={draftChangeSummary}
                onChange={e => setDraftChangeSummary(e.target.value)}
                placeholder={t("handbook.changeSummaryPlaceholder")}
                className="text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t("handbook.changeSummary")} (TH)
              </label>
              <Textarea
                rows={2}
                value={draftChangeSummaryTh}
                onChange={e => setDraftChangeSummaryTh(e.target.value)}
                placeholder={t("handbook.changeSummaryThPlaceholder")}
                className="text-xs"
              />
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                发布后，原版本将自动归档。系统将向所有在职员工下发提醒，并在其首页与员工守则模块提示重新确认。
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button size="sm" variant="ghost" onClick={() => setPublishModalOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={
                !draftVersionNumber.trim() ||
                !draftEffectiveDate.trim() ||
                !draftChangeSummary.trim() ||
                isPublishing
              }
              onClick={handlePublishNewVersion}
            >
              <Send className="h-4 w-4" />
              {isPublishing ? t("common.loading") : t("handbook.publishNewVersion")}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
