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
        aria-label="Close modal backdrop"
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-xs transition-opacity cursor-pointer"
        onClick={onClose}
      />
      <div className={cn("relative mx-auto flex h-full max-w-[600px] items-end p-3 sm:items-center sm:p-4 pointer-events-none", containerClassName)}>
        <div
          className={cn(
            "w-full overflow-hidden rounded-[24px] border border-[#E7EBF3] bg-white text-[#17213A] shadow-xl flex flex-col max-h-[90vh] pointer-events-auto transition-all animate-slide-up",
            className,
          )}
          role="dialog"
          aria-modal="true"
        >
          <div className="flex-shrink-0 flex items-start justify-between gap-3 border-b border-[#E7EBF3] px-6 py-4.5 bg-white">
            <div className="min-w-0">
              <div className="truncate text-lg sm:text-xl font-bold leading-tight text-[#17213A]">{title}</div>
              {description ? <div className="mt-1 text-xs sm:text-sm font-normal text-[#69758C]">{description}</div> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex-shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7EBF3] bg-[#F7F9FC] hover:bg-[#EEF3FF] text-[#69758C] hover:text-[#4F6EF7] transition-colors cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer ? <div className="flex-shrink-0 border-t border-[#E7EBF3] px-6 py-4 bg-[#F7F9FC]">{footer}</div> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

