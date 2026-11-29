"use client";

// Sozlamalar → "Dasturxon paketlari": to'yxonaning tayyor dasturxon paketlari.
// Manba: GET /api/v1/venue/hall/settings (`catering`); har bir o'zgarish darhol
// PUT /api/v1/venue/hall/settings bilan saqlanadi (qolgan maydonlar GET'dagidek).
// Figma (hamkor, Registration → "Qo‘shimcha xizmatlar"): ro'yxat — har xizmatga nom va narx qatori
// qalamcha bilan + "Xizmat qo‘shish +"; "Dasturxon tuzash" shakli (3635:45527) — nom, narx, "Taomlar"
// (har taom alohida maydon) + "Taom qo‘shish +", pastda "Qo‘shish +".
// Figma'dagi taom narxi maydoni yo'q: backend'da (HallCateringSchema.items) taom faqat matn.
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CATERING_LIMITS, hallService, type HallCatering, type HallSettingsRead } from "@/lib/api";
import { ArrowLeftIcon } from "./settings-icons";

const toInt = (v: string) => String(Math.round(Number(v) || 0));
const fmt = (v: string) => (v ? Number(v).toLocaleString("ru-RU").replace(/[,\s ]/g, " ") : "");
/** Figma: "7 mln so‘m", "14 mln so‘m" */
function short(v: string): string {
  const n = Number(v) || 0;
  const t = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (n >= 1_000_000) return `${t(n / 1_000_000)} mln so‘m`;
  if (n >= 1_000) return `${t(n / 1_000)} ming so‘m`;
  return `${n} so‘m`;
}
const dishes = (items?: string) => (items ?? "").split("\n").map((s) => s.trim()).filter(Boolean);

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

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13.26 3.6 5.05 12.29c-.31.33-.61.98-.67 1.43l-.37 3.24c-.13 1.17.71 1.97 1.87 1.77l3.22-.55c.45-.08 1.08-.41 1.39-.75l8.21-8.69c1.42-1.5 2.06-3.21-.15-5.3-2.2-2.07-3.87-1.34-5.29.16Z" />
      <path d="M11.89 5.05a6.126 6.126 0 0 0 5.45 5.15" />
    </svg>
  );
}

type Draft = { name: string; price: string; dishes: string[] };
const emptyDraft: Draft = { name: "", price: "", dishes: [""] };

// Figma o'lchamlari (393 kenglikdagi freym): maydon 51px, radius 12, oraliq 15; ikkilamchi tugma 55px
const field = "h-[51px] w-full rounded-[12px] border border-[#2C2C2C]/70 bg-white px-[15px] text-[16px] text-black outline-none placeholder:text-[#98A2B3] focus:border-[#E85102] dark:border-white/30 dark:bg-white/5 dark:text-white";
const label = "text-[16px] font-semibold text-black dark:text-white";
const outline = "h-[55px] w-full rounded-[20px] border border-[#D0D5DD] bg-white text-[18px] font-medium text-black active:scale-[0.99] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-white";
const primary = "h-14 w-full rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] disabled:bg-[#FADCCC] active:scale-[0.99]";
const shell = "flex min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-110px)] flex-col px-[18px] pt-[38px] pb-[calc(110px+var(--tg-safe-bottom))] text-left animate-fade-in";
const HINT = "Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!";

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="flex items-center gap-2.5 text-left text-black dark:text-white">
        <ArrowLeftIcon className="size-8 shrink-0" />
        <span className="text-[24px] font-bold">{title}</span>
      </button>
      <p className="max-w-[260px] text-[16px] font-medium text-black dark:text-white/80">{HINT}</p>
    </div>
  );
}

/** Ro'yxatdagi qator: Figma'dagi qalamchali maydon ko'rinishi */
function Row({ text, onClick, ariaLabel }: { text: string; onClick: () => void; ariaLabel: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className={`${field} flex items-center justify-between gap-3 text-left`}>
      <span className="truncate">{text}</span>
      <PencilIcon className="size-6 shrink-0 text-black dark:text-white" />
    </button>
  );
}

export function CateringPackages({ venueId, onBack, onToast }: { venueId: number; onBack: () => void; onToast: (msg: string) => void }) {
  const [settings, setSettings] = useState<HallSettingsRead | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  /** null — ro'yxat; -1 — yangi paket; aks holda tahrirlanayotgan paket indeksi */
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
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
        .catch((e) => setLoadError(e?.message || "Paketlarni yuklab bo'lmadi"))
        .finally(() => setLoading(false)),
    [venueId]
  );

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const load = () => {
    setLoading(true);
    setLoadError("");
    fetchSettings();
  };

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
      setError((e as Error)?.message || "Saqlab bo'lmadi");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (index: number) => {
    const p = packages[index];
    const list = p ? dishes(p.items) : [];
    setDraft(p ? { name: p.name, price: toInt(p.price_per_guest), dishes: list.length ? list : [""] } : emptyDraft);
    setConfirmDelete(false);
    setError("");
    setEditing(index);
  };

  // ---- "Dasturxon tuzash": paketni qo'shish / tahrirlash ----
  if (editing !== null && settings) {
    const isNew = editing < 0;
    const original = isNew ? null : packages[editing];
    const setDish = (i: number, v: string) => setDraft({ ...draft, dishes: draft.dishes.map((d, k) => (k === i ? v.replace(/\n/g, " ") : d)) });
    const removeDish = (i: number) => setDraft({ ...draft, dishes: draft.dishes.length > 1 ? draft.dishes.filter((_, k) => k !== i) : [""] });
    const save = async () => {
      const name = draft.name.trim();
      const items = draft.dishes.map((d) => d.trim()).filter(Boolean).join("\n");
      if (!name) return setError("Paket nomini kiriting");
      if (!draft.price || Number(draft.price) <= 0) return setError("Bir kishilik narxni kiriting");
      if (!items) return setError("Kamida bitta taom kiriting");
      if (items.length > CATERING_LIMITS.itemsMax) return setError(`Taomlar jami ${CATERING_LIMITS.itemsMax} belgidan oshmasin`);
      const pkg: HallCatering = original
        ? { ...original, name, price_per_guest: draft.price, items }
        : { key: makeKey(name, new Set(packages.map((p) => p.key))), name, price_per_guest: draft.price, items };
      const next = isNew ? [...packages, pkg] : packages.map((p, i) => (i === editing ? pkg : p));
      if (await persist(next, isNew ? "Paket qo'shildi" : "Paket saqlandi")) setEditing(null);
    };
    const remove = async () => {
      if (await persist(packages.filter((_, i) => i !== editing), "Paket o'chirildi")) setEditing(null);
    };

    return (
      <div className={shell}>
        <Header title="Dasturxon tuzash" onBack={() => !saving && setEditing(null)} />
        <div className="mt-10 flex flex-col gap-[15px]">
          <span className={label}>Dasturxon paketi</span>
          <input value={draft.name} maxLength={CATERING_LIMITS.nameMax} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Paket nomini yozing" aria-label="Paket nomi" className={field} />
          <input
            inputMode="numeric"
            value={fmt(draft.price)}
            onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10) })}
            placeholder="Bir kishilik narxini yozing"
            aria-label="Bir kishilik narx, so‘m"
            className={field}
          />
          <span className="-mt-1.5 text-[13px] text-[#8D8D8D]">So‘m, bir mehmon uchun. Xizmat haqi shu narx ichida.</span>

          <span className={`${label} mt-2`}>Taomlar</span>
          {draft.dishes.map((d, i) => (
            <div key={i} className="relative">
              <input
                value={d}
                onChange={(e) => setDish(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && d.trim()) {
                    e.preventDefault();
                    setDraft({ ...draft, dishes: [...draft.dishes.slice(0, i + 1), "", ...draft.dishes.slice(i + 1)] });
                  }
                }}
                autoFocus={i > 0 && i === draft.dishes.length - 1 && !d}
                placeholder="Taom nomini yozing"
                aria-label={`${i + 1}-taom`}
                className={`${field} pr-12`}
              />
              {(draft.dishes.length > 1 || d) && (
                <button type="button" onClick={() => removeDish(i)} aria-label={`${i + 1}-taomni olib tashlash`} className="absolute top-1/2 right-3 grid size-7 -translate-y-1/2 place-items-center rounded-full text-[#8D8D8D] active:bg-black/5">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setDraft({ ...draft, dishes: [...draft.dishes, ""] })} className={outline}>
            Taom qo‘shish +
          </button>
          {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button type="button" disabled={saving} onClick={save} className={primary}>
            {saving ? "Saqlanmoqda..." : isNew ? "Qo‘shish +" : "Saqlash"}
          </button>
          {!isNew &&
            (confirmDelete ? (
              <div ref={(el) => el?.scrollIntoView({ block: "center", behavior: "smooth" })} className="flex flex-col gap-2 rounded-[20px] border border-[#EF4444]/40 p-3">
                <p className="text-center text-[14px] text-black dark:text-white">“{original?.name}” paketi o‘chirilsinmi?</p>
                <div className="flex gap-2">
                  <button type="button" disabled={saving} onClick={() => setConfirmDelete(false)} className="h-11 flex-1 rounded-[14px] border border-[#D0D5DD] text-[16px] text-black dark:border-white/15 dark:text-white">
                    Yo‘q
                  </button>
                  <button type="button" disabled={saving} onClick={remove} className="h-11 flex-1 rounded-[14px] bg-[#EF4444] text-[16px] font-semibold text-white disabled:opacity-60">
                    Ha, o‘chirish
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" disabled={saving} onClick={() => setConfirmDelete(true)} className="h-12 w-full rounded-[20px] text-[18px] font-medium text-[#EF4444]">
                Paketni o‘chirish
              </button>
            ))}
        </div>
      </div>
    );
  }

  // ---- Ro'yxat: har paketga nom va narx qatori (qalamcha bilan), pastda "Paket qo‘shish +" ----
  const full = packages.length >= CATERING_LIMITS.maxPackages;
  return (
    <div className={shell}>
      <Header title="Dasturxon paketlari" onBack={onBack} />
      <div className="mt-10 flex flex-col gap-[15px]">
        <span className={label}>Tayyor dasturxon paketlari</span>
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-7 animate-spin text-[#E85102]" aria-label="Yuklanmoqda" />
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p role="alert" className="text-[15px] text-[#EF4444]">{loadError}</p>
            <button type="button" onClick={load} className="h-10 rounded-[11px] border border-[#E85102] px-5 text-[15px] text-[#E85102]">
              Qayta urinish
            </button>
          </div>
        ) : (
          <>
            {packages.length === 0 && <p className="text-[15px] text-[#8D8D8D]">Hali paket qo‘shilmagan. Mijozlar bron qilishda shu paketlardan birini tanlaydi.</p>}
            {packages.map((p, i) => (
              <div key={p.key} className={`flex flex-col gap-[15px] ${i > 0 ? "mt-2" : ""}`}>
                <Row text={p.name} onClick={() => openEditor(i)} ariaLabel={`${p.name} paketini tahrirlash`} />
                <Row text={`${short(p.price_per_guest)} / kishi`} onClick={() => openEditor(i)} ariaLabel={`${p.name} narxini tahrirlash`} />
              </div>
            ))}
            {settings && (
              <>
                <button type="button" disabled={full} onClick={() => openEditor(-1)} className={`${outline} text-[20px]`}>
                  Paket qo‘shish +
                </button>
                {full && <p className="text-center text-[13px] text-[#8D8D8D]">Ko‘pi bilan {CATERING_LIMITS.maxPackages} ta paket qo‘shish mumkin</p>}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
