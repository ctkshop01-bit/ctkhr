import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline" | "success" | "warning";
type Size = "sm" | "md" | "lg";

export default function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
}) {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none select-none text-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6EF7]/20 active:scale-[0.98] cursor-pointer rounded-[14px]";

  const variants: Record<Variant, string> = {
    primary:
      "bg-gradient-to-r from-[#4F6EF7] to-[#7C5CF5] hover:brightness-105 text-white font-bold shadow-xs border border-transparent",
    secondary:
      "bg-white text-[#17213A] border border-[#E7EBF3] hover:bg-[#F7F9FC] hover:border-[#DCE3EE] shadow-2xs",
    ghost: "bg-transparent text-[#17213A] hover:bg-[#F7F9FC]",
    success: "bg-[#32C7A0] text-white hover:bg-[#2BB390] font-bold shadow-xs border border-transparent",
    warning: "bg-[#FEF8E7] text-[#B45309] border border-[#F8C95C] hover:bg-[#FDF3D6] font-bold",
    danger:
      "bg-[#F2768B] text-white hover:bg-[#E05B72] font-bold shadow-xs border border-transparent",
    outline:
      "border border-[#E7EBF3] text-[#17213A] hover:bg-[#F7F9FC] font-semibold bg-white",
  };

  const sizes: Record<Size, string> = {
    sm: "min-h-[44px] px-3.5 text-xs leading-none",
    md: "min-h-[48px] px-4.5 text-sm leading-5",
    lg: "min-h-[52px] px-6 text-base leading-6",
  };

  return (
    <button className={cn(base, variants[variant], sizes[size], className)} {...props} />
  );
}

