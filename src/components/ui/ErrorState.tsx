import { AlertTriangle, RotateCw } from "lucide-react";
import Button from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/useT";

export default function ErrorState({
  title,
  description,
  onRetry,
  retryText,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryText?: string;
  className?: string;
}) {
  const t = useT();
  const effectiveTitle = title ?? t("common.errorTitle");
  const effectiveDesc = description ?? t("common.errorDesc");
  const effectiveRetryText = retryText ?? t("action.retry");

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center p-8 text-center rounded-xl border border-rose-200/60 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/20",
        className,
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <div className="mt-3 text-sm font-semibold text-rose-800 dark:text-rose-200">{effectiveTitle}</div>
      {effectiveDesc ? (
        <div className="mt-1 max-w-sm text-xs text-rose-600/80 dark:text-rose-400/80">{effectiveDesc}</div>
      ) : null}
      {onRetry ? (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RotateCw className="h-3.5 w-3.5" />
            {effectiveRetryText}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
