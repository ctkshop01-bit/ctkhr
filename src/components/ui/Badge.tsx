import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "good" | "warn" | "bad" | "info" | "success" | "warning" | "danger" | "leave" | "ot";

export default function Badge({
  className,
  tone = "neutral",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  const tones: Record<Tone, string> = {
    neutral: "border-[#E7EBF3] bg-[#F7F9FC] text-[#69758C]",
    good: "border-[#32C7A0]/30 bg-[#E6F8F3] text-[#0D9488]",
    success: "border-[#32C7A0]/30 bg-[#E6F8F3] text-[#0D9488]",
    warn: "border-[#F8C95C]/40 bg-[#FEF8E7] text-[#D97706]",
    warning: "border-[#F8C95C]/40 bg-[#FEF8E7] text-[#D97706]",
    bad: "border-[#F2768B]/30 bg-[#FDF2F4] text-[#E05B72]",
    danger: "border-[#F2768B]/30 bg-[#FDF2F4] text-[#E05B72]",
    info: "border-[#4F6EF7]/30 bg-[#EEF3FF] text-[#4F6EF7]",
    leave: "border-[#7C5CF5]/30 bg-[#F0ECFE] text-[#7C5CF5]",
    ot: "border-[#FF9F76]/40 bg-[#FFF2EC] text-[#E05638]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold leading-none whitespace-nowrap select-none",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}


