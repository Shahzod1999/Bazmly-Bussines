"use client";

// Sozlamalar → "Dasturxon paketlari": to'yxonaning tayyor dasturxon paketlari.
// Manba: GET /api/v1/venue/hall/settings (`catering`); har bir o'zgarish darhol
// PUT /api/v1/venue/hall/settings bilan saqlanadi (qolgan maydonlar GET'dagidek).
// Uslub — Sozlamalarning ichki ekranlari (Figma 3305:*): orqaga + 24/Bold sarlavha, #E85102 tugma.
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CATERING_LIMITS, hallService, type HallCatering, type HallSettingsRead } from "@/lib/api";
import { ArrowLeftIcon, ArrowRightIcon } from "./settings-icons";

const fmt = (v: string) => (v ? Number(v).toLocaleString("ru-RU").replace(/,/g, " ") : "0");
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

type Draft = { name: string; price: string; items: string };
const emptyDraft: Draft = { name: "", price: "", items: "" };

function Header({ title, hint, onBack }: { title: string; hint?: string; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="flex items-center gap-2.5 text-left text-black dark:text-white">
        <ArrowLeftIcon className="size-8 shrink-0" />
        <span className="text-[24px] font-bold">{title}</span>
      </button>
      {hint && <p className="max-w-[300px] text-[16px] font-medium text-black dark:text-white/80">{hint}</p>}
    </div>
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
    setDraft(p ? { name: p.name, price: String(Math.round(Number(p.price_per_guest) || 0)), items: dishes(p.items).join("\n") } : emptyDraft);
    setConfirmDelete(false);
    setError("");
    setEditing(index);
  };

  const input = "h-[55px] w-full rounded-lg border border-[#D0D5DD] bg-white px-4 text-[18px] text-black outline-none focus:border-[#E85102] dark:border-white/15 dark:bg-white/5 dark:text-white";
  const label = "text-[16px] font-semibold text-black dark:text-white";
  const primary = "h-14 w-full rounded-[20px] bg-[#E85102] text-[22px] font-semibold text-[#FCFCFD] disabled:bg-[#FADCCC] active:scale-[0.99]";
  const shell = "flex min-h-[calc(100dvh-110px)] flex-col px-[18px] pt-[38px] pb-[calc(110px+env(safe-area-inset-bottom))] text-left animate-fade-in";

  // ---- Paketni qo'shish / tahrirlash ----
  if (editing !== null && settings) {
    const isNew = editing < 0;
    const original = isNew ? null : packages[editing];
    const save = async () => {
      const name = draft.name.trim();
      const items = dishes(draft.items).join("\n");
      if (!name) return setError("Paket nomini kiriting");
      if (!draft.price || Number(draft.price) <= 0) return setError("Bir kishilik narxni kiriting");
      if (!items) return setError("Kamida bitta taom kiriting");
      if (items.length > CATERING_LIMITS.itemsMax) return setError(`Tarkib ${CATERING_LIMITS.itemsMax} belgidan oshmasin`);
      const pkg: HallCatering = original
        ? { ...original, name, price_per_guest: draft.price, items }
        : { key: makeKey(name, new Set(packages.map((p) => p.key))), name, price_per_guest: draft.price, items };
      const next = isNew ? [...packages, pkg] : packages.map((p, i) => (i === editing ? pkg : p));
      if (await persist(next, isNew ? "Paket qo'shildi" : "Paket saqlandi")) setEditing(null);
    };
    const remove = async () => {
      if (await persist(packages.filter((_, i) => i !== editing), "Paket o'chirildi")) setEditing(null);
    };
    const lines = dishes(draft.items).length;

    return (
      <div className={shell}>
        <Header title={isNew ? "Yangi paket" : "Paketni tahrirlash"} hint="Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!" onBack={() => !saving && setEditing(null)} />
        <div className="mt-10 flex flex-col gap-5">
          <label className="flex flex-col gap-3.5">
            <span className={label}>Paket nomi</span>
            <input value={draft.name} maxLength={CATERING_LIMITS.nameMax} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Masalan: Premium" className={input} />
          </label>
          <label className="flex flex-col gap-3.5">
            <span className={label}>Bir kishilik narx (so‘m)</span>
            <input
              inputMode="numeric"
              value={draft.price ? fmt(draft.price) : ""}
              onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10) })}
              placeholder="0"
              className={input}
            />
            <span className="text-[13px] text-[#8D8D8D]">Xizmat haqi shu narx ichida hisoblanadi</span>
          </label>
          <label className="flex flex-col gap-3.5">
            <span className={label}>Tarkibi — har qatorda bitta taom</span>
            <textarea
              value={draft.items}
              onChange={(e) => setDraft({ ...draft, items: e.target.value })}
              rows={7}
              placeholder={"Meva assortisi\nGo‘sht assortisi\n6 xil salat"}
              className="w-full rounded-lg border border-[#D0D5DD] bg-white px-4 py-3 text-[16px] leading-6 text-black outline-none focus:border-[#E85102] dark:border-white/15 dark:bg-white/5 dark:text-white"
            />
            <span className="text-[13px] text-[#8D8D8D]">{lines} ta taom</span>
          </label>
          {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
        </div>
        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button type="button" disabled={saving} onClick={save} className={primary}>
            {saving ? "Saqlanmoqda..." : isNew ? "Qo‘shish" : "Saqlash"}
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

  // ---- Ro'yxat ----
  const full = packages.length >= CATERING_LIMITS.maxPackages;
  return (
    <div className={shell}>
      <Header title="Dasturxon paketlari" hint="Mijozlar bron qilishda shu paketlardan birini tanlaydi" onBack={onBack} />
      <div className="mt-8 flex flex-col gap-3">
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
        ) : packages.length === 0 ? (
          <p className="rounded-[20px] bg-[#F2F2F2] px-4 py-6 text-center text-[15px] text-[#8D8D8D] dark:bg-white/10">Hali paket qo‘shilmagan</p>
        ) : (
          packages.map((p, i) => {
            const list = dishes(p.items);
            return (
              <button key={p.key} type="button" onClick={() => openEditor(i)} className="flex items-center gap-3 rounded-[20px] border border-[#D0D5DD] bg-white px-4 py-3.5 text-left dark:border-white/15 dark:bg-white/5">
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[18px] font-semibold text-black dark:text-white">{p.name}</span>
                    <span className="shrink-0 text-[15px] font-semibold text-[#E85102]">{fmt(String(Math.round(Number(p.price_per_guest) || 0)))} so‘m</span>
                  </span>
                  <span className="truncate text-[13px] text-[#8D8D8D]">
                    {list.length ? `${list.length} ta taom · ${list.slice(0, 3).join(", ")}${list.length > 3 ? "…" : ""}` : "Tarkibi kiritilmagan"} · 1 kishi
                  </span>
                </span>
                <ArrowRightIcon className="size-6 shrink-0 text-black dark:text-white" />
              </button>
            );
          })
        )}
      </div>
      {!loading && !loadError && settings && (
        <div className="mt-auto flex flex-col gap-2 pt-8">
          {full && <p className="text-center text-[13px] text-[#8D8D8D]">Ko‘pi bilan {CATERING_LIMITS.maxPackages} ta paket qo‘shish mumkin</p>}
          <button type="button" disabled={full} onClick={() => openEditor(-1)} className={primary}>
            Paket qo‘shish
          </button>
        </div>
      )}
    </div>
  );
}
