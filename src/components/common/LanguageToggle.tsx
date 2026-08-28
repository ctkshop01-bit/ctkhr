import { Languages } from "lucide-react";
import Button from "@/components/ui/Button";
import { useI18nStore } from "@/stores/i18nStore";

export default function LanguageToggle({ variant = "secondary" }: { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const { lang, toggleLang } = useI18nStore();
  const label = lang === "zh" ? "中文" : lang === "th" ? "ไทย" : "EN";
  return (
    <Button 
      variant={variant} 
      size="sm" 
      onClick={toggleLang}
      className="shrink-0 min-h-[44px] min-w-[44px] px-2.5 text-xs font-bold rounded-xl flex items-center gap-1.5"
    >
      <Languages className="h-4 w-4 shrink-0 text-[#4F6EF7]" />
      <span className="whitespace-nowrap">{label}</span>
    </Button>
  );
}

