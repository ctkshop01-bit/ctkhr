import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import Button from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { loadAuditLogPage } from "@/lib/sharedApi";
import type { AuditLogItem } from "@/types/domain";
import { useT } from "@/i18n/useT";

const PAGE_SIZE = 25;

export default function AuditLog() {
  const t = useT();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    setState("loading");
    loadAuditLogPage(page, PAGE_SIZE)
      .then(result => {
        if (!active) return;
        setItems(result.items);
        setTotal(result.total);
        setHasMore(result.hasMore);
        setState("ready");
      })
      .catch(() => active && setState("error"));
    return () => { active = false; };
  }, [page]);

  const stateText = (value: unknown) => value == null ? "—" : JSON.stringify(value);

  return <div className="grid gap-4 pb-24 lg:pb-0">
    <Card className="bg-white">
      <CardHeader><div><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-blue-600"/>{t("admin.audit.title")}</CardTitle><CardDescription>{t("admin.audit.subtitle")}</CardDescription></div></CardHeader>
      <CardContent className="grid gap-4 pt-0">
        {state === "error" ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{t("admin.audit.loadError")}</div> : state === "loading" ? <div className="p-8 text-center text-sm text-slate-500">{t("common.loading")}</div> : items.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">{t("admin.audit.empty")}</div> : <div className="overflow-x-auto"><Table><thead><tr><Th>{t("admin.audit.time")}</Th><Th>{t("admin.audit.actor")}</Th><Th>{t("admin.audit.action")}</Th><Th>{t("admin.audit.target")}</Th><Th>{t("admin.audit.change")}</Th></tr></thead><tbody>{items.map(item => <Tr key={item.id}><Td className="whitespace-nowrap">{new Date(item.createdAtISO).toLocaleString()}</Td><Td><div className="font-medium">{item.actorUserId || "system"}</div><div className="text-xs text-slate-500">{item.actorRole || "system"}</div></Td><Td className="font-medium">{item.action}</Td><Td><div>{item.entityType || "—"}</div><div className="text-xs text-slate-500">{item.entityId || "—"}</div></Td><Td><details className="max-w-sm"><summary className="cursor-pointer text-blue-700">{t("admin.audit.viewChange")}</summary><div className="mt-2 grid gap-1 break-all text-xs text-slate-600"><div>{t("admin.audit.before")}: {stateText(item.before)}</div><div>{t("admin.audit.after")}: {stateText(item.after)}</div></div></details></Td></Tr>)}</tbody></Table></div>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"><div className="text-sm text-slate-500">{t("admin.audit.total", { total })}</div><div className="flex items-center gap-2"><Button variant="secondary" disabled={page <= 1 || state === "loading"} onClick={() => setPage(value => value - 1)}><ChevronLeft className="h-4 w-4"/>{t("admin.audit.previous")}</Button><span className="min-w-16 text-center text-sm">{t("admin.audit.page", { page })}</span><Button variant="secondary" disabled={!hasMore || state === "loading"} onClick={() => setPage(value => value + 1)}>{t("admin.audit.next")}<ChevronRight className="h-4 w-4"/></Button></div></div>
      </CardContent>
    </Card>
  </div>;
}
