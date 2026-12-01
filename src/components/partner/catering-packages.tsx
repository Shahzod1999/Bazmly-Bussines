"use client";

// Menyu (to'yxona) → dasturxon paketlari. Alohida ro'yxat ekrani yo'q: paketlar Menyu ekranining o'zida,
// bo'sh bo'lsa — Figma "Menyu" bo'sh holati (3197:9246) dizayni. "Dasturxon tuzash" (Figma 3635:45527) —
// to'liq ekran: nom, bir kishilik narx va taomlar bo'limlar bo'yicha (Mevalar, Assorti, ...).
//
// Saqlash: GET/PUT /api/v1/venue/hall/settings (`catering`), qolgan maydonlar GET'dagidek.
// Backend'da taomlar bitta matn (`items`, har qatorda bittasi, 1000 belgigacha) — bo'limlar shu matnda
// "Mevalar: Olma, Uzum" ko'rinishidagi qatorlar bo'lib saqlanadi; mijoz ilovasi ham har qatorni shunday ko'rsatadi.
// Dasturxon rasmlari paketning `photos` maydonida (birinchisi — muqova); yuklash: ./catering-photos.tsx.
import { tr } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Plus } from "lucide-react";
import { CATERING_LIMITS, hallService, type CateringPhoto, type HallCatering, type HallSettingsRead } from "@/lib/api";
import { CateringPhotos } from "./catering-photos";
import { ArrowLeftIcon } from "./settings-icons";
import { CutleryIcon } from "./icons";

/** Dasturxon bo'limlari — taomlar dasturxonda qanday turishiga qarab */
export const SECTIONS = [
  { key: "mevalar", label: "Mevalar", ph: tr("Masalan: Uzum") },
  { key: "assorti", label: "Assorti", ph: tr("Masalan: Go‘sht assortisi") },
  { key: "salatlar", label: "Salatlar", ph: tr("Masalan: Olivye") },
  { key: "asosiy", label: "Asosiy taom", ph: tr("Masalan: To‘y oshi") },
  { key: "shirinliklar", label: "Shirinliklar", ph: tr("Masalan: Tort") },
  { key: "ichimliklar", label: "Ichimliklar", ph: tr("Masalan: Kompot") },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"] | "boshqa";
type Dishes = Record<SectionKey, string[]>;
const OTHER_LABEL = "Boshqa";
const emptyDishes = (): Dishes => ({ mevalar: [], assorti: [], salatlar: [], asosiy: [], shirinliklar: [], ichimliklar: [], boshqa: [] });

/** `items` matni → bo'limlar. Bo'lim nomi bilan boshlanmagan qator (eski paketlar) — "Boshqa" */
export function parseDishes(items?: string): Dishes {
  const out = emptyDishes();
  for (const raw of (items ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([^:]{2,30}):\s*(.*)$/);
    const sec = m && SECTIONS.find((s) => s.label.toLowerCase() === m[1].trim().toLowerCase());
    if (sec && m) out[sec.key].push(...m[2].split(",").map((d) => d.trim()).filter(Boolean));
    else out.boshqa.push(line);
  }
  return out;
}

/** Bo'limlar → `items` matni: har bo'lim bitta qator, "Boshqa" taomlari — alohida qatorlar */
export function serializeDishes(d: Dishes): string {
  const clean = (list: string[]) => list.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lines = SECTIONS.filter((s) => clean(d[s.key]).length).map((s) => `${s.label}: ${clean(d[s.key]).join(", ")}`);
  return [...lines, ...clean(d.boshqa)].join("\n");
}

const toInt = (v: string) => String(Math.round(Number(v) || 0));
const fmt = (v: string) => (v ? Number(v).toLocaleString("ru-RU").replace(/[,\s ]/g, " ") : "");
function short(v: string): string {
  const n = Number(v) || 0;
  const t = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (n >= 1_000_000) return tr("{0} mln so‘m", t(n / 1_000_000));
  if (n >= 1_000) return tr("{0} ming so‘m", t(n / 1_000));
  return tr("{0} so‘m", n);
}

/** Yangi paket uchun kalit: nomdan lotin harflari, takrorlanmasa — raqam qo'shiladi */
function makeKey(name: string, taken: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[‘’ʻʼ'`]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, CATERING_LIMITS.keyMax - 4) || "paket";
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
  return key;
}

type Draft = { name: string; price: string; dishes: Dishes; photos: CateringPhoto[] };

/** Saqlashga tayyor rasmlar: bo'sh izoh — null, qolgan maydonlar (spots va h.k.) o'zgarmaydi */
const cleanPhotos = (list: CateringPhoto[]) =>
  list.filter((p) => p.url).map((p) => ({ ...p, caption: p.caption?.replace(/\s+/g, " ").trim() || null }));

// Figma o'lchamlari (393 kenglikdagi freym): maydon 51px, radius 12, oraliq 15
const field = "h-[51px] w-full rounded-[12px] border border-[#2C2C2C]/70 bg-white px-[15px] text-[16px] text-black outline-none placeholder:text-[#98A2B3] focus:border-[#E85102] dark:border-white/30 dark:bg-white/5 dark:text-white";
const label = "text-[16px] font-semibold text-black dark:text-white";
const primary = "h-14 w-full rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] disabled:bg-[#FADCCC] active:scale-[0.99]";

export function CateringPackages({ venueId, onToast }: { venueId: number; onToast: (msg: string) => void }) {
  const [settings, setSettings] = useState<HallSettingsRead | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  /** null — Menyu ko'rinishi; -1 — yangi paket; aks holda tahrirlanayotgan paket indeksi */
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>({ name: "", price: "", dishes: emptyDishes(), photos: [] });
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fetchSettings = useCallback(
    () =>
      hallService
        .getSettings(venueId)
        .then((s) => {
          setSettings(s);
          setLoadError("");
        })
        .catch((e) => setLoadError(e?.message || tr("Paketlarni yuklab bo'lmadi")))
        .finally(() => setLoading(false)),
    [venueId]
  );

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const packages = settings?.catering ?? [];

  const persist = async (next: HallCatering[], okMsg: string) => {
    if (!settings) return false;
    setSaving(true);
    setError("");
    try {
      const saved = await hallService.saveCatering(venueId, settings, next);
      setSettings(saved);
      onToast(okMsg);
      return true;
    } catch (e: unknown) {
      setError((e as Error)?.message || tr("Saqlab bo'lmadi"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (index: number) => {
    const p = packages[index];
    setDraft(
      p
        ? { name: p.name, price: toInt(p.price_per_guest), dishes: parseDishes(p.items), photos: [...(p.photos ?? [])] }
        : { name: "", price: "", dishes: emptyDishes(), photos: [] }
    );
    setUploading(false);
    setConfirmDelete(false);
    setError("");
    setEditing(index);
  };

  // ---------- "Dasturxon tuzash" (to'liq ekran) ----------
  if (editing !== null && settings) {
    const isNew = editing < 0;
    const original = isNew ? null : packages[editing];
    const setSection = (k: SectionKey, list: string[]) => setDraft({ ...draft, dishes: { ...draft.dishes, [k]: list } });
    const itemsText = serializeDishes(draft.dishes);
    const save = async () => {
      const name = draft.name.trim();
      if (!name) return setError(tr("Paket nomini kiriting"));
      if (!draft.price || Number(draft.price) <= 0) return setError(tr("Bir kishilik narxni kiriting"));
      if (!itemsText) return setError(tr("Kamida bitta taom kiriting"));
      if (itemsText.length > CATERING_LIMITS.itemsMax) return setError(tr("Taomlar jami {0} belgidan oshmasin (hozir {1})", CATERING_LIMITS.itemsMax, itemsText.length));
      if (uploading) return setError(tr("Rasmlar yuklanmoqda, biroz kuting"));
      const photos = cleanPhotos(draft.photos);
      const pkg: HallCatering = original
        ? { ...original, name, price_per_guest: draft.price, items: itemsText, photos }
        : { key: makeKey(name, new Set(packages.map((p) => p.key))), name, price_per_guest: draft.price, items: itemsText, photos };
      const next = isNew ? [...packages, pkg] : packages.map((p, i) => (i === editing ? pkg : p));
      if (await persist(next, isNew ? tr("Paket qo'shildi") : tr("Paket saqlandi"))) setEditing(null);
    };
    const remove = async () => {
      if (await persist(packages.filter((_, i) => i !== editing), tr("Paket o'chirildi"))) setEditing(null);
    };
    const sections: { key: SectionKey; label: string; ph: string }[] = [
      ...SECTIONS,
      ...(draft.dishes.boshqa.length ? [{ key: "boshqa" as const, label: OTHER_LABEL, ph: tr("Taom nomini yozing") }] : []),
    ];

    // Portal: Menyu konteyneri animatsiyasi o'z qatlamini yaratadi, oyna uning ichida pastki menyu ostida qolardi
    return createPortal(
      <div className="fixed inset-0 z-[70] mx-auto flex max-w-md flex-col overflow-y-auto bg-[var(--background)] px-[18px] pt-[calc(var(--tg-safe-top)+24px)] pb-[calc(24px+var(--tg-safe-bottom))] text-left animate-fade-in">
        <div className="flex flex-col gap-4">
          <button type="button" onClick={() => !saving && setEditing(null)} className="flex items-center gap-2.5 text-left text-black dark:text-white">
            <ArrowLeftIcon className="size-8 shrink-0" />
            <span className="text-[24px] font-bold">{tr("Dasturxon tuzash")}</span>
          </button>
          <p className="max-w-[260px] text-[16px] font-medium text-black dark:text-white/80">{tr("Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!")}</p>
        </div>

        <div className="mt-8 flex flex-col gap-[15px]">
          <span className={label}>{tr("Dasturxon paketi")}</span>
          <input value={draft.name} maxLength={CATERING_LIMITS.nameMax} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={tr("Paket nomini yozing")} aria-label={tr("Paket nomi")} className={field} />
          <input
            inputMode="numeric"
            value={fmt(draft.price)}
            onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10) })}
            placeholder={tr("Bir kishilik narxini yozing")}
            aria-label={tr("Bir kishilik narx, so‘m")}
            className={field}
          />
          <span className="-mt-1.5 text-[13px] text-[#8D8D8D]">{tr("So‘m, bir mehmon uchun. Xizmat haqi shu narx ichida.")}</span>
        </div>

        <div className="mt-6">
          <CateringPhotos venueId={venueId} photos={draft.photos} onChange={(update) => setDraft((d) => ({ ...d, photos: update(d.photos) }))} onBusyChange={setUploading} />
        </div>

        <div className="mt-6 flex flex-col gap-6">
          {sections.map((sec) => {
            const list = draft.dishes[sec.key];
            const count = list.filter((d) => d.trim()).length;
            return (
              <section key={sec.key} className="flex flex-col gap-[12px]">
                <div className="flex items-center justify-between">
                  <span className={label}>
                    {tr(sec.label)}
                    {count > 0 && <span className="ml-1.5 text-[14px] font-medium text-[#FF6A00]">{count}</span>}
                  </span>
                  <button type="button" onClick={() => setSection(sec.key, [...list, ""])} className="flex h-9 items-center gap-1 rounded-full border border-[#D0D5DD] px-3.5 text-[14px] font-medium text-black active:scale-95 dark:border-white/15 dark:text-white">
                    {tr("Taom qo‘shish")}{" "}<Plus className="size-4" />
                  </button>
                </div>
                {list.map((d, i) => (
                  <div key={i} className="relative">
                    <input
                      value={d}
                      // Bo'lim qatori "Nom: a, b" — vergul va yangi qator taom nomida bo'lmasin
                      onChange={(e) => setSection(sec.key, list.map((x, k) => (k === i ? e.target.value.replace(/[,\n]/g, " ") : x)))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && d.trim()) {
                          e.preventDefault();
                          setSection(sec.key, [...list.slice(0, i + 1), "", ...list.slice(i + 1)]);
                        }
                      }}
                      autoFocus={!d && i === list.length - 1}
                      placeholder={sec.ph}
                      aria-label={tr("{0}: {1}-taom", tr(sec.label), i + 1)}
                      className={`${field} pr-12`}
                    />
                    <button type="button" onClick={() => setSection(sec.key, list.filter((_, k) => k !== i))} aria-label={tr("{0}: {1}-taomni olib tashlash", tr(sec.label), i + 1)} className="absolute top-1/2 right-3 grid size-7 -translate-y-1/2 place-items-center rounded-full text-[#8D8D8D] active:bg-black/5">
                      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </div>
                ))}
              </section>
            );
          })}
          {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button type="button" disabled={saving || uploading} onClick={save} className={primary}>
            {saving ? tr("Saqlanmoqda...") : uploading ? tr("Rasm yuklanmoqda...") : isNew ? tr("Qo‘shish +") : tr("Saqlash")}
          </button>
          {!isNew &&
            (confirmDelete ? (
              <div ref={(el) => el?.scrollIntoView({ block: "center", behavior: "smooth" })} className="flex flex-col gap-2 rounded-[20px] border border-[#EF4444]/40 p-3">
                <p className="text-center text-[14px] text-black dark:text-white">“{original?.name}{tr("” paketi o‘chirilsinmi?")}</p>
                <div className="flex gap-2">
                  <button type="button" disabled={saving} onClick={() => setConfirmDelete(false)} className="h-11 flex-1 rounded-[14px] border border-[#D0D5DD] text-[16px] text-black dark:border-white/15 dark:text-white">
                    {tr("Yo‘q")}
                  </button>
                  <button type="button" disabled={saving} onClick={remove} className="h-11 flex-1 rounded-[14px] bg-[#EF4444] text-[16px] font-semibold text-white disabled:opacity-60">
                    {tr("Ha, o‘chirish")}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={saving} onClick={() => setConfirmDelete(true)} className="h-12 w-full rounded-[20px] text-[18px] font-medium text-[#EF4444]">
                {tr("Paketni o‘chirish")}
              </button>
            ))}
        </div>
      </div>,
      document.body
    );
  }

  // ---------- Menyu ko'rinishi ----------
  if (loading) {
    return (
      <div className="flex flex-1 justify-center py-24">
        <Loader2 className="size-8 animate-spin text-[#FF6A00]" aria-label={tr("Yuklanmoqda")} />
      </div>
    );
  }
  if (loadError || !settings) {
    return (
      <div className="mt-24 flex flex-col items-center gap-3 px-6 text-center">
        <p role="alert" className="text-[15px] text-[#EF4444]">{loadError || tr("Ma’lumot yo‘q")}</p>
        <button type="button" onClick={() => { setLoading(true); fetchSettings(); }} className="h-10 rounded-[11px] border border-[#E85102] px-5 text-[15px] text-[#E85102]">
          {tr("Qayta urinish")}
        </button>
      </div>
    );
  }

  // Bo'sh holat — Figma "Menyu" bo'sh holati dizaynida
  if (packages.length === 0) {
    return (
      <div className="relative mt-[124px] flex flex-col items-center gap-10 px-6 text-center">
        <span className="pointer-events-none absolute -left-[119px] top-[140px] size-64 rounded-full bg-[#FFF8F2] blur-[50px]" aria-hidden="true" />
        <span className="pointer-events-none absolute -right-[104px] top-[196px] size-72 rounded-full bg-[#FFF0E5] blur-[50px]" aria-hidden="true" />
        <span className="relative grid size-[183px] place-items-center rounded-full bg-[#FFFAF7] text-[#FF6A00] dark:bg-white/5">
          <CutleryIcon className="size-[69px]" />
        </span>
        <div className="relative flex flex-col gap-3">
          <h2 className="text-[24px] font-bold text-[#111827] dark:text-white">{tr("Dasturxon paketlari")}</h2>
          <p className="text-[14px] text-[#6B7280]">{tr("Mijozlar bron qilishda tanlaydigan")}<br />{tr("tayyor dasturxonlarni kiriting")}</p>
        </div>
        <button type="button" onClick={() => openEditor(-1)} className="relative flex h-14 w-full items-center justify-center gap-2 rounded-[60px] bg-[#FF6A00] text-[16px] font-medium text-white active:scale-[0.99]">
          {tr("Paketlarni kiritish")}{" "}<Plus className="size-5" />
        </button>
      </div>
    );
  }

  const full = packages.length >= CATERING_LIMITS.maxPackages;
  return (
    <div className="mt-[35px] flex flex-col gap-4 px-[18px] text-left">
      <span className="text-[16px] font-medium text-black dark:text-white">
        {tr("Dasturxon paketlari")}{" "}<span className="text-[#FF6A00]">({packages.length}{" "}{tr("ta)")}</span>
      </span>
      {packages.map((p, i) => {
        const d = parseDishes(p.items);
        const parts = [
          ...SECTIONS.map((s) => ({ label: s.label, n: d[s.key].length })),
          { label: OTHER_LABEL, n: d.boshqa.length },
          { label: tr("Rasmlar"), n: p.photos?.length ?? 0 },
        ].filter((x) => x.n > 0);
        return (
          <button key={p.key} type="button" onClick={() => openEditor(i)} className="flex flex-col gap-3 rounded-[20px] border border-[#F1F5F9] bg-white p-4 text-left shadow-[0_2px_8px_rgba(0,0,0,0.04)] active:scale-[0.99] dark:border-white/10 dark:bg-white/5">
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                {p.photos?.[0]?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photos[0].url} alt="" className="size-11 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#FFF0E5] text-[#FF6A00]">
                    <CutleryIcon className="size-5" />
                  </span>
                )}
                <span className="truncate text-[18px] font-bold text-[#111827] dark:text-white">{p.name}</span>
              </span>
              <span className="shrink-0 pt-0.5 text-[15px] font-semibold text-[#FF6A00]">
                {short(p.price_per_guest)}
                <span className="text-[12px] font-medium text-[#6B7280]">{" "}{tr("/ kishi")}</span>
              </span>
            </div>
            {parts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {parts.map((x) => (
                  <span key={x.label} className="rounded-full bg-[#F3F3F3] px-3 py-1 text-[12px] font-medium text-[#475569] dark:bg-white/10 dark:text-white/70">
                    {tr(x.label)} · {x.n}
                  </span>
                ))}
              </div>
            )}
          </button>
        );
      })}
      <button type="button" disabled={full} onClick={() => openEditor(-1)} className="mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-[60px] bg-[#FF6A00] text-[16px] font-medium text-white disabled:opacity-50 active:scale-[0.99]">
        {tr("Paket qo‘shish")}{" "}<Plus className="size-5" />
      </button>
      {full && <p className="text-center text-[13px] text-[#8D8D8D]">{tr("Ko‘pi bilan")}{" "}{CATERING_LIMITS.maxPackages}{" "}{tr("ta paket qo‘shish mumkin")}</p>}
    </div>
  );
}
