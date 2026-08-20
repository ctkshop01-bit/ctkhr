import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import { AlertCircle } from "lucide-react";
import { useT } from "@/i18n/useT";

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmText,
  cancelText,
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const effectiveConfirmText = confirmText ?? t("action.confirm");
  const effectiveCancelText = cancelText ?? t("action.cancel");

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            {effectiveCancelText}
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
            {effectiveConfirmText}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-3 py-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</div>
      </div>
    </Dialog>
  );
}
