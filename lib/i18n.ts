// Bangla / English for the app's own words. Each string is written in place
// with its Bangla beside it: t("Create table", "টেবিল খুলুন").
//   - In components: const t = useT();
//   - Outside components (alerts, helpers): tNow("…", "…")
import { languagePref, usePref } from "@/lib/prefs";

export type Lang = "en" | "bn";
export type T = (en: string, bn: string) => string;

// One function per language, so it is stable across renders (safe in effect deps).
const FNS: Record<Lang, T> = { en: (en) => en, bn: (_en, bn) => bn };
const pick = (lang: Lang): T => FNS[lang] ?? FNS.en;

export function useLang(): [Lang, (l: Lang) => void] {
  return usePref(languagePref);
}

export function useT(): T {
  const [lang] = usePref(languagePref);
  return pick(lang);
}

export const tNow: T = (en, bn) => pick(languagePref.get())(en, bn);

/** Bengali digits for numbers shown in Bangla (scores stay Western for clarity). */
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const bnDigits = (s: string | number) => String(s).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
