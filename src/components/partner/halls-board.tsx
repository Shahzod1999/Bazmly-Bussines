"use client";

// Buyurtmalar → "Zallar" (faqat to'yxona): restoran stollari o'rniga.
//  - Zal oqimi: tanlangan zal va kun(lar) bo'yicha har bir seans — bo'sh / band (bron) / yopiq
//  - Stollar boshqaruvi: bitta stoldagi mehmonlar va bitta ofitsiantga stollar → zalga sig'adigan stollar,
//    kerakli ofitsiantlar; band seansda mehmonlar soniga qarab stollar soni
// Ma'lumot: GET /venue/hall/settings, /venue/hall/events, /venue/hall/blocks.
// Saqlash: PUT /venue/hall/settings (faqat table_size va tables_per_waiter almashadi).
import { useCallback, useEffect, useState } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { hallService, type HallBlockRead, type HallEventRead, type HallEventStage, type HallEventType, type HallSettingsRead } from "@/lib/api";

const STAGE: Record<HallEventStage, { label: string; cls: string }> = {
  new: { label: "Yangi", cls: "bg-[#FFF0E5] text-[#FF6A00]" },
  contacted: { label: "Bog‘lanildi", cls: "bg-[#EFF6FF] text-[#3B82F6]" },
  viewed: { label: "Ko‘rib ketdi", cls: "bg-[#EFF6FF] text-[#3B82F6]" },
  deposit: { label: "Zaklad olindi", cls: "bg-[#ECFDF5] text-[#10B981]" },
  held: { label: "Band qilingan", cls: "bg-[#ECFDF5] text-[#10B981]" },
  completed: { label: "O‘tkazildi", cls: "bg-[#F1F5F9] text-[#64748B]" },
  cancelled: { label: "Bekor qilindi", cls: "bg-[#FEF2F2] text-[#EF4444]" },
};
const EVENT: Record<HallEventType, string> = {
  wedding: "To‘y",
  nahor: "Nahor oshi",
  fotiha: "Fotiha",
  birthday: "Tug‘ilgan kun",
  corporate: "Korporativ",
  other: "Tadbir",
};
const MON = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const WD = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const dayTitle = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${d} ${MON[m - 1]}, ${WD[dt.getDay()]}`;
};
const ceilDiv = (a: number, b: number) => (b > 0 ? Math.ceil(a / b) : 0);

function Stepper({ label, hint, value, min, max, onChange }: { label: string; hint: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-[#0F172A] dark:text-white">{label}</p>
        <p className="text-[12px] text-[#64748B] dark:text-white/60">{hint}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" aria-label={`${label}: kamaytirish`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-9 place-items-center rounded-full border border-[#E2E8F0] text-[#0F172A] disabled:opacity-40 dark:border-white/15 dark:text-white">
          <Minus className="size-4" />
        </button>
        <span className="w-8 text-center text-[18px] font-bold tabular-nums text-[#0F172A] dark:text-white">{value}</span>
        <button type="button" aria-label={`${label}: oshirish`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-9 place-items-center rounded-full border border-[#E2E8F0] text-[#0F172A] disabled:opacity-40 dark:border-white/15 dark:text-white">
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function HallsBoard({ venueId, days, onToast }: { venueId: number; days: string[]; onToast: (msg: string) => void }) {
  const [settings, setSettings] = useState<HallSettingsRead | null>(null);
  const [events, setEvents] = useState<HallEventRead[]>([]);
  const [blocks, setBlocks] = useState<HallBlockRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hallKey, setHallKey] = useState<string | null>(null);
  const [tableSize, setTableSize] = useState<number | null>(null);
  const [perWaiter, setPerWaiter] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const from = days[0];
  const to = days[days.length - 1];

  const load = useCallback(
    () =>
      Promise.all([hallService.getSettings(venueId), hallService.getEvents(venueId, from, to), hallService.getBlocks(venueId, from, to)])
        .then(([s, e, b]) => {
          setSettings(s);
          setEvents(e);
          setBlocks(b);
          setError("");
        })
        .catch((e) => setError(e?.message || "Zallar ma’lumotini yuklab bo‘lmadi"))
        .finally(() => setLoading(false)),
    [venueId, from, to]
  );

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="size-8 animate-spin text-[#FF6A00]" />
      </div>
    );
  }
  if (error || !settings) {
    return (
      <div className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] px-6 py-8 text-center">
        <p role="alert" className="text-[14px] text-[#EF4444]">{error || "Ma’lumot yo‘q"}</p>
        <button type="button" onClick={() => { setLoading(true); load(); }} className="h-10 rounded-lg border border-[#FF6A00] px-5 text-[14px] text-[#FF6A00]">
          Qayta urinish
        </button>
      </div>
    );
  }

  const halls = settings.halls;
  const hall = halls.find((h) => h.key === hallKey) ?? halls[0];
  const ts = tableSize ?? settings.table_size;
  const pw = perWaiter ?? settings.tables_per_waiter;
  const dirty = ts !== settings.table_size || pw !== settings.tables_per_waiter;
  const live = events.filter((e) => e.stage !== "cancelled");

  const save = async () => {
    setSaving(true);
    try {
      const saved = await hallService.saveSettings(venueId, settings, { table_size: ts, tables_per_waiter: pw });
      setSettings(saved);
      setTableSize(null);
      setPerWaiter(null);
      onToast("Stollar sozlamasi saqlandi");
    } catch (e: unknown) {
      onToast((e as Error)?.message || "Saqlab bo‘lmadi");
    } finally {
      setSaving(false);
    }
  };

  if (!hall) {
    return <p className="px-5 py-10 text-center text-[14px] text-[#94A3B8]">Zallar hali kiritilmagan</p>;
  }

  const hallTables = ceilDiv(hall.capacity, ts);
  return (
    <div className="mt-5 flex flex-col gap-6 px-5">
      {/* Zallar */}
      <div role="group" aria-label="Zal" className="-mx-5 flex gap-3 overflow-x-auto px-5 scrollbar-none">
        {halls.map((h) => (
          <button
            key={h.key}
            type="button"
            aria-pressed={hall.key === h.key}
            onClick={() => setHallKey(h.key)}
            className={`flex h-[44px] shrink-0 flex-col items-start justify-center rounded-2xl border px-4 text-left transition-colors ${
              hall.key === h.key ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00]" : "border-[#E2E8F0] bg-white text-black dark:bg-white/5 dark:text-white"
            }`}
          >
            <span className="text-[14px] font-semibold leading-4">{h.name}</span>
            <span className="text-[11px] font-medium leading-4 opacity-70">{h.capacity} kishi</span>
          </button>
        ))}
      </div>

      {/* Zal oqimi */}
      <section className="flex flex-col gap-3">
        <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white">{hall.name} oqimi</h2>
        {days.map((day) => (
          <div key={day} className="flex flex-col gap-2">
            {days.length > 1 && <p className="text-[13px] font-semibold text-[#64748B]">{dayTitle(day)}</p>}
            {settings.sessions.map((s) => {
              const ev = live.find((e) => e.event_date === day && e.hall_key === hall.key && e.session_key === s.key);
              const block = blocks.find((b) => b.block_date === day && b.hall_key === hall.key && b.session_key === s.key);
              return (
                <div
                  key={s.key}
                  className={`flex flex-col gap-1.5 rounded-2xl border bg-white p-3.5 dark:bg-white/5 ${
                    ev ? "border-[#F1F5F9] border-l-4 border-l-[#FF6A00]" : block ? "border-[#F1F5F9] border-l-4 border-l-[#94A3B8]" : "border-[#F1F5F9] dark:border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#0F172A] dark:text-white">
                      {s.label} <span className="font-medium text-[#94A3B8] tabular-nums">{s.starts_at}–{s.ends_at}</span>
                    </span>
                    {ev ? (
                      <span className={`shrink-0 rounded-md px-2 py-0.5 text-[12px] font-medium ${STAGE[ev.stage].cls}`}>{STAGE[ev.stage].label}</span>
                    ) : block ? (
                      <span className="shrink-0 rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[12px] font-medium text-[#64748B]">Yopiq</span>
                    ) : (
                      <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[12px] font-medium text-[#10B981]">Bo‘sh</span>
                    )}
                  </div>
                  {ev && (
                    <>
                      <p className="text-[14px] text-[#0F172A] dark:text-white">
                        {EVENT[ev.event_type]} · {ev.contact_name}
                      </p>
                      <p className="text-[13px] text-[#64748B] tabular-nums">
                        {ev.guests} mehmon · {ceilDiv(ev.guests, ts)} ta stol · {ceilDiv(ceilDiv(ev.guests, ts), pw)} ofitsiant
                      </p>
                    </>
                  )}
                  {block?.reason && !ev && <p className="text-[13px] text-[#64748B]">{block.reason}</p>}
                </div>
              );
            })}
            {settings.sessions.length === 0 && <p className="text-[13px] text-[#94A3B8]">Seanslar kiritilmagan</p>}
          </div>
        ))}
      </section>

      {/* Stollar boshqaruvi */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#F1F5F9] bg-white p-4 dark:border-white/10 dark:bg-white/5">
        <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white">Stollar boshqaruvi</h2>
        <Stepper label="Bitta stolda" hint="Nechta mehmon o‘tiradi" value={ts} min={1} max={50} onChange={setTableSize} />
        <Stepper label="Bitta ofitsiantga" hint="Nechta stol biriktiriladi" value={pw} min={1} max={50} onChange={setPerWaiter} />
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#FFF8F2] p-3 dark:bg-white/5">
            <p className="text-[24px] font-bold tabular-nums text-[#FF6A00]">{hallTables}</p>
            <p className="text-[12px] text-[#64748B]">{hall.name}ga sig‘adigan stol</p>
          </div>
          <div className="rounded-xl bg-[#FFF8F2] p-3 dark:bg-white/5">
            <p className="text-[24px] font-bold tabular-nums text-[#FF6A00]">{ceilDiv(hallTables, pw)}</p>
            <p className="text-[12px] text-[#64748B]">to‘liq zal uchun ofitsiant</p>
          </div>
        </div>
        <p className="text-[12px] text-[#94A3B8]">Sozlama barcha zallar uchun umumiy.</p>
        {dirty && (
          <button type="button" disabled={saving} onClick={save} className="h-12 rounded-[16px] bg-[#FF6A00] text-[16px] font-semibold text-white disabled:opacity-60 active:scale-[0.99]">
            {saving ? "Saqlanmoqda..." : "Saqlash"}
          </button>
        )}
      </section>
    </div>
  );
}
