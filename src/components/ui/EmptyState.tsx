import type { ReactNode } from "react";
import { FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export default function EmptyState({
  icon: Icon = FolderOpen,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ElementType;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center p-8 text-center rounded-[20px] border border-dashed border-[#E7EBF3] bg-white text-[#17213A]",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF3FF] text-[#4F6EF7] shadow-2xs">
        <Icon className="h-6 w-6" />
      </div>
      <div className="mt-3.5 text-base font-bold text-[#17213A]">{title}</div>
      {description ? (
        <div className="mt-1 max-w-sm text-xs font-semibold text-[#69758C] leading-relaxed">{description}</div>
      ) : null}
      {action ? <div className="mt-4.5">{action}</div> : null}
    </div>
  );
}
