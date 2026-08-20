import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Dialog({
  open,
  title,
  description,
  children,
  footer,
  onClose,
  className,
  containerClassName,
}: {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  className?: string;
  containerClassName?: string;
}) {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className={cn("relative mx-auto flex h-full max-w-[600px] items-end p-3 sm:items-center sm:p-4", containerClassName)}>
        <div
          className={cn(
            "w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col max-h-[90vh]",
            className,
          )}
          role="dialog"
          aria-modal="true"
        >
          <div className="flex-shrink-0 flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4 bg-white dark:bg-slate-900">
            <div className="min-w-0">
              <div className="truncate text-lg sm:text-xl font-bold leading-tight text-slate-900 dark:text-slate-100">{title}</div>
              {description ? <div className="mt-1 text-xs sm:text-sm font-normal text-slate-500 dark:text-slate-400">{description}</div> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex-shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex-shrink-0 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50 dark:bg-slate-900">{footer}</div> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

