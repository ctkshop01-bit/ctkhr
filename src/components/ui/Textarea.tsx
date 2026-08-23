import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export default function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "cthr-control min-h-24 w-full resize-y border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-400",
        className,
      )}
      {...props}
    />
  );
}

