import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/i18n/translations";

type I18nState = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
};

export const useI18nStore = create<I18nState>()(
  persist(
    (set, get) => ({
      lang: "zh",
      setLang: lang => set({ lang }),
      toggleLang: () => {
        const current = get().lang;
        const next: Lang = current === "zh" ? "th" : current === "th" ? "en" : "zh";
        set({ lang: next });
      },
    }),
    { name: "am_i18n_v1", partialize: s => ({ lang: s.lang }) },
  ),
);

