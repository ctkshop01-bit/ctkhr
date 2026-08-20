import { cn } from "@/lib/utils";

export type TabOption = { key: string; label: string; count?: number };

export default function Tabs({
  options,
  value,
  onChange,
  className,
}: {
  options: TabOption[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/80 p-0.5", className)}>
      {options.map(opt => {
        const active = opt.key === value;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={cn(
              "h-8 rounded-md px-3 text-xs sm:text-sm font-medium transition-all select-none whitespace-nowrap",
              active
                ? "bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-2xs font-semibold"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50",
            )}
          >
            <span>{opt.label}</span>
            {typeof opt.count === "number" ? (
              <span className={cn(
                "ml-1.5 rounded-full px-1.5 py-0.2 text-[10px]",
                active ? "bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200" : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
              )}>
                {opt.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}


