"use client";

// Buyurtmalar → "Zallar" (faqat to'yxona): restoran stollari o'rniga.
//  1) Zallar holati: har bir zal (kichik, katta ...) kartasi — tanlangan kundagi seanslar: bo'sh / band / yopiq
//  2) Zal bosilganda — restoran "Stollar" ko'rinishidagi kabi zal stollari xaritasi. Har bir stol 8–10 kishilik;
//     stollar soni = sig'im / 10. Band seansda mehmonlar soniga qarab (10 kishidan) stollar "Band" bo'ladi.
// Ma'lumot: GET /venue/hall/settings (zallar, seanslar), /venue/hall/events (bronlar), /venue/hall/blocks (yopiq joylar).
import { tr } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import {
  blockCovers,
  hallService,
  holdsSlot,
  type HallBlockRead,
  type HallEventRead,
  type HallEventStage,
  type HallEventType,
  type HallRoom,
  type HallSettingsRead,
} from "@/lib/api";
import { BackIosIcon, GroupIcon, PersonIcon, TableIcon } from "./icons";

/** Bitta stol: kamida 8, ko'pi bilan 10 mehmon */
export const TABLE_MIN = 8;
export const TABLE_MAX = 10;

export const STAGE: Record<HallEventStage, string> = {
  new: tr("Yangi"),
  contacted: tr("Bog‘lanildi"),
  viewed: tr("Ko‘rib ketdi"),
  deposit: tr("Zaklad olindi"),
  held: tr("Band qilingan"),
  completed: tr("O‘tkazildi"),
  cancelled: tr("Bekor qilindi"),
};
export const EVENT: Record<HallEventType, string> = {
  wedding: tr("To‘y"),
  nahor: tr("Nahor oshi"),
  fotiha: tr("Fotiha"),
  birthday: tr("Tug‘ilgan kun"),
  corporate: tr("Korporativ"),
  other: tr("Tadbir"),
};
const MON = [tr("yanvar"), tr("fevral"), tr("mart"), tr("aprel"), tr("may"), tr("iyun"), tr("iyul"), tr("avgust"), tr("sentyabr"), tr("oktyabr"), tr("noyabr"), tr("dekabr")];
const WD = [tr("Yak"), tr("Du"), tr("Se"), tr("Chor"), tr("Pay"), tr("Ju"), tr("Sha")];
const dayShort = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MON[m - 1].slice(0, 3)}, ${WD[new Date(y, m - 1, d).getDay()]}`;
};
const tablesFor = (people: number) => Math.ceil(people / TABLE_MAX);

type SlotState = { kind: "bosh" } | { kind: "band"; ev: HallEventRead } | { kind: "yopiq"; block: HallBlockRead };

const chipCls = (on: boolean) =>
  `h-[38px] shrink-0 rounded-full border px-5 text-[14px] font-medium transition-colors ${
    on ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" : "border-[#E2E8F0] bg-white text-black dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white"
  }`;

export function HallsBoard({ venueId, days }: { venueId: number; days: string[] }) {
  const [settings, setSettings] = useState<HallSettingsRead | null>(null);
  const [events, setEvents] = useState<HallEventRead[]>([]);
  const [blocks, setBlocks] = useState<HallBlockRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  /** Ochilgan zal (stollar xaritasi) */
  const [openHall, setOpenHall] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [sessionKey, setSessionKey] = useState<string | null>(null);
  const from = days[0];
  const to = days[days.length - 1];

  const load = useCallback(
    () =>
      Promise.all([hallService.getSettings(venueId), hallService.getEvents(venueId, from, to), hallService.getBlocks(venueId, from, to)])
        .then(([s, e, b]) => {
          setSettings(s);
          setEvents(e.filter((x) => x.stage !== "cancelled"));
          setBlocks(b);
          setError("");
        })
        .catch((e) => setError(e?.message || tr("Zallar ma’lumotini yuklab bo‘lmadi")))
        .finally(() => setLoading(false)),
    [venueId, from, to]
  );

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return null;
  if (error || !settings) {
    return (
      <div className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] dark:border-[#5C5C5C] px-6 py-8 text-center">
        <p role="alert" className="text-[14px] text-[#EF4444]">{error || tr("Ma’lumot yo‘q")}</p>
        <button type="button" onClick={() => { setLoading(true); load(); }} className="h-10 rounded-lg border border-[#FF6A00] px-5 text-[14px] text-[#FF6A00]">
          {tr("Qayta urinish")}
        </button>
      </div>
    );
  }
  if (settings.halls.length === 0) {
    return <p className="px-5 py-10 text-center text-[14px] text-[#94A3B8]">{tr("Zallar hali kiritilmagan")}</p>;
  }

  const activeDay = day && days.includes(day) ? day : days[0];
  const slot = (hall: HallRoom, d: string, s: string): SlotState => {
    const ev = events.find((e) => holdsSlot(e.stage) && e.event_date === d && e.hall_key === hall.key && e.session_key === s);
    if (ev) return { kind: "band", ev };
    const block = blocks.find((b) => blockCovers(b, d, hall.key, s));
    return block ? { kind: "yopiq", block } : { kind: "bosh" };
  };
  const dayChips = days.length > 1 && (
    <div role="group" aria-label={tr("Kun")} className="-mx-5 flex gap-3 overflow-x-auto px-5 scrollbar-none">
      {days.map((d) => (
        <button key={d} type="button" aria-pressed={activeDay === d} onClick={() => setDay(d)} className={chipCls(activeDay === d)}>
          {dayShort(d)}
        </button>
      ))}
    </div>
  );

  // ---------- 2) Zal stollari xaritasi ----------
  const hall = settings.halls.find((h) => h.key === openHall);
  if (hall) {
    const sessions = settings.sessions;
    const session = sessions.find((s) => s.key === sessionKey) ?? sessions[0];
    const st = session ? slot(hall, activeDay, session.key) : ({ kind: "bosh" } as SlotState);
    const total = tablesFor(hall.capacity);
    const busy = st.kind === "band" ? Math.min(total, tablesFor(st.ev.guests)) : st.kind === "yopiq" ? total : 0;
    return (
      <div className="mt-5 flex flex-col gap-5 px-6">
        <div className="-ml-2 flex items-center gap-1">
          <button type="button" onClick={() => setOpenHall(null)} aria-label={tr("Zallarga qaytish")} className="grid size-10 place-items-center text-[#FF6A00] dark:text-white">
            <BackIosIcon className="size-6" />
          </button>
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold text-[#0F172A] dark:text-white">{tr(hall.name)}</h2>
            <p className="text-[13px] text-[#64748B] dark:text-white">
              {hall.capacity}{" "}{tr("kishi ·")}{" "}{total}{" "}{tr("ta stol (")}{TABLE_MIN}–{TABLE_MAX}{" "}{tr("kishilik)")}
            </p>
          </div>
        </div>

        {dayChips}
        {sessions.length > 0 && (
          <div role="group" aria-label={tr("Seans")} className="-mx-6 flex gap-3 overflow-x-auto px-6 scrollbar-none">
            {sessions.map((s) => (
              <button key={s.key} type="button" aria-pressed={session?.key === s.key} onClick={() => setSessionKey(s.key)} className={chipCls(session?.key === s.key)}>
                {s.label} {s.starts_at}–{s.ends_at}
              </button>
            ))}
          </div>
        )}

        {st.kind === "band" && (
          <div className="rounded-2xl border border-[#F1F5F9] border-l-4 border-l-[#FF6A00] bg-white p-3.5 dark:border-y-[#3B3B3B] dark:border-r-[#3B3B3B] dark:bg-[#3B3B3B]">
            <p className="text-[14px] font-semibold text-[#0F172A] dark:text-white">
              {EVENT[st.ev.event_type]} · {st.ev.contact_name}
            </p>
            <p className="text-[13px] text-[#64748B] dark:text-white tabular-nums">
              {st.ev.guests}{" "}{tr("mehmon ·")}{" "}{busy}{" "}{tr("ta stol band ·")}{" "}{STAGE[st.ev.stage]}
            </p>
          </div>
        )}
        {st.kind === "yopiq" && (
          <p className="rounded-2xl border border-[#F1F5F9] border-l-4 border-l-[#94A3B8] bg-white p-3.5 text-[14px] text-[#64748B] dark:border-y-[#3B3B3B] dark:border-r-[#3B3B3B] dark:bg-[#3B3B3B] dark:text-white">
            {tr("Seans yopilgan")}{st.block.reason ? `: ${st.block.reason}` : ""}
          </p>
        )}

        <p className="-mx-[11px] flex items-center gap-3 whitespace-nowrap text-[14px] font-medium text-black dark:text-white">
          <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#FF6A00]" />{tr("Band")}</span>
          <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#696969]" />{tr("Bo‘sh")}</span>
          {st.kind === "yopiq" && <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#94A3B8]" />{tr("Yopiq")}</span>}
        </p>

        <ul className="grid grid-cols-2 gap-x-[28px] gap-y-5">
          {Array.from({ length: total }, (_, i) => {
            const taken = i < busy;
            const closed = st.kind === "yopiq";
            return (
              <li
                key={i}
                className={`flex h-[150px] flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-[#474747] ${
                  taken && !closed ? "border border-[#F1F5F9] border-l-4 border-l-[#FF6A00] dark:border-y-[#474747] dark:border-r-[#474747]" : "border border-[#F1F5F9] dark:border-[#474747]"
                }`}
              >
                <div className="flex h-6 items-center justify-between">
                  <span
                    className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${
                      closed ? "bg-[#F1F5F9] text-[#94A3B8] dark:bg-[#2C2C2C] dark:text-white/60" : taken ? "bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" : "bg-[#F1F5F9] text-[#64748B] dark:bg-[#2C2C2C] dark:text-white"
                    }`}
                  >
                    {closed ? tr("Yopiq") : taken ? tr("Band") : tr("Bo‘sh")}
                  </span>
                  <TableIcon className={`size-6 ${taken && !closed ? "text-[#FF6A00]" : "text-[#CBD5E1] dark:text-[#8D8D8D]"}`} />
                </div>
                <div className="flex flex-1 items-center justify-center">
                  <span className={`text-[32px] font-bold tabular-nums dark:text-white ${taken && !closed ? "text-[#0F172A]" : "text-[#1E293B]"}`}>{String(i + 1).padStart(2, "0")}</span>
                </div>
                <div className={`flex items-center justify-center gap-1 text-[13px] font-medium ${taken && !closed ? "text-[#FF6A00] dark:text-white" : "text-[#94A3B8] dark:text-white"}`}>
                  {taken ? <GroupIcon className="size-[18px]" /> : <PersonIcon className="size-[18px]" />}
                  {TABLE_MIN}–{TABLE_MAX}{" "}{tr("kishi")}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  // ---------- 1) Zallar holati ----------
  return (
    <div className="mt-5 flex flex-col gap-4 px-5">
      {dayChips}
      {settings.halls.map((h) => {
        const slots = settings.sessions.map((s) => ({ s, st: slot(h, activeDay, s.key) }));
        const bandCount = slots.filter((x) => x.st.kind === "band").length;
        const free = slots.filter((x) => x.st.kind === "bosh").length;
        const status =
          slots.length === 0 ? null : free === slots.length ? { label: tr("Bo‘sh"), cls: "bg-[#F1F5F9] text-[#475569] dark:bg-[#474747] dark:text-white" } : free === 0 ? { label: bandCount ? tr("To‘liq band") : tr("Yopiq"), cls: "bg-[#E5E7EB] text-[#64748B] dark:bg-[#474747] dark:text-white/70" } : { label: bandCount ? tr("Qisman band") : tr("Qisman yopiq"), cls: "bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#664D3E] dark:text-white" };
        return (
          <button
            key={h.key}
            type="button"
            onClick={() => {
              setOpenHall(h.key);
              setSessionKey(null);
            }}
            className="flex flex-col gap-3 rounded-2xl border border-[#F1F5F9] bg-white p-4 text-left active:scale-[0.99] dark:border-[#3B3B3B] dark:bg-[#3B3B3B]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[18px] font-bold text-[#0F172A] dark:text-white">{tr(h.name)}</p>
                <p className="text-[13px] text-[#64748B] dark:text-white">
                  {h.capacity}{" "}{tr("kishi ·")}{" "}{tablesFor(h.capacity)}{" "}{tr("ta stol")}
                </p>
              </div>
              {status && <span className={`shrink-0 rounded-md px-2.5 py-1 text-[12px] font-medium ${status.cls}`}>{status.label}</span>}
            </div>
            <div className="flex flex-col gap-2">
              {slots.map(({ s, st }) => (
                <div key={s.key} className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2 dark:bg-[#2C2C2C]">
                  <span className="text-[13px] font-medium text-[#0F172A] dark:text-white">
                    {s.label} <span className="text-[#94A3B8] tabular-nums">{s.starts_at}–{s.ends_at}</span>
                  </span>
                  <span className={`shrink-0 text-[12px] font-medium ${st.kind === "band" ? "text-[#FF6A00]" : st.kind === "yopiq" ? "text-[#94A3B8]" : "text-[#64748B] dark:text-white/70"}`}>
                    {st.kind === "band" ? tr("{0} mehmon · {1} stol", st.ev.guests, tablesFor(st.ev.guests)) : st.kind === "yopiq" ? tr("Yopiq") : tr("Bo‘sh")}
                  </span>
                </div>
              ))}
            </div>
            <span className="self-end text-[13px] font-medium text-[#FF6A00]">{tr("Stollarni ko‘rish ›")}</span>
          </button>
        );
      })}
    </div>
  );
}
