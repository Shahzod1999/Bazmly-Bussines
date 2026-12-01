import en from "./en.json";
import ru from "./ru.json";

/*
 * Panel tili. Kalit — o'zbekcha matnning o'zi: tr("Saqlash"). Tarjima topilmasa o'zbekchasi chiqadi.
 *  - Til sahifa yuklanganda bir marta o'qiladi, almashganda sahifa qayta yuklanadi (setLang) — shuning uchun
 *    tr() ni modul darajasidagi konstantalarda ham ishlatsa bo'ladi.
 *  - Server (statik HTML) kontent chizmaydi: LangGate uni brauzerda, til ma'lum bo'lgach ko'rsatadi.
 *  - Backend'ga yoziladigan nomlar (dasturxon bo'limi, zal, toifa) tr() ga o'ralmaydi — faqat ko'rsatishda.
 *  - "Yanvar|sana": | dan keyingisi — kontekst (tarjimada farq qiladi), o'zbekchada ko'rinmaydi.
 */

export type Lang = "uz" | "ru" | "en";
export const LANG_KEY = "bazmly-lang";

const DICTS: Record<Exclude<Lang, "uz">, Record<string, string>> = { ru, en };

function readLang(): Lang {
  if (typeof window === "undefined") return "uz";
  try {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === "ru" || saved === "en" ? saved : "uz";
  } catch {
    return "uz";
  }
}

export const lang: Lang = readLang();

/** Apostrof turlari (‘ ’ ʻ ʼ) bir xil kalitga tushadi */
export const normalizeKey = (s: string) => s.replace(/[‘’ʻʼ`]/g, "'");

export function tr(key: string, ...args: (string | number | null | undefined)[]): string {
  // Bo'sh tarjima ham to'g'ri (masalan, inglizchada "ta" kerak emas)
  const text = (lang === "uz" ? undefined : DICTS[lang][normalizeKey(key)]) ?? key.split("|")[0];
  return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? "")) : text;
}

/** Tilni saqlaydi. Til o'zgargan bo'lsa sahifa qayta yuklanadi va true qaytadi */
export function setLang(next: Lang): boolean {
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    return false;
  }
  if (next === lang) return false;
  window.location.reload();
  return true;
}
