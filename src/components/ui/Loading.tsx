import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/useT";

export default function Loading({
  text,
  className,
}: {
  text?: string;
  className?: string;
}) {
  const t = useT();
  const effectiveText = text ?? t("action.loading");

  return (
    <div className={cn("flex flex-col items-center justify-center p-8 text-center", className)}>
      <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
      {effectiveText ? <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">{effectiveText}</div> : null}
    </div>
  );
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-slate-200 dark:bg-slate-800", className)}
      {...props}
    />
  );
}
