import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export default function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-[50px] w-full rounded-[14px] border border-[#E1E6EF] bg-white px-4 text-sm font-medium text-[#17213A] outline-none transition focus:border-[#4F6EF7] focus:ring-4 focus:ring-[#4F6EF7]/10 disabled:bg-[#F7F9FC] disabled:text-[#94A3B8]",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

