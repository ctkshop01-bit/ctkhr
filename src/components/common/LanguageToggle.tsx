import { Languages } from "lucide-react";
import Button from "@/components/ui/Button";
import { useI18nStore } from "@/stores/i18nStore";

export default function LanguageToggle({ variant = "secondary" }: { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const { lang, toggleLang } = useI18nStore();
  const label = lang === "zh" ? "中文" : lang === "th" ? "ไทย" : "English";
  return (
    <Button variant={variant} size="sm" onClick={toggleLang}>
      <Languages className="h-4 w-4" />
      {label}
    </Button>
  );
}

