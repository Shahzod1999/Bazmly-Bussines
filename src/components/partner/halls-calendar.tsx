"use client";

// Buyurtmalar → "Sanalar" (faqat to'yxona): har zal (sig'imi bilan) uchun oylik kalendar — bo'sh / qisman / to'liq band / yopiq kunlar.
// Kun bosilganda seanslar ochiladi (Nahor osh, Kunduzi, Kechki): mijoz bilan band qilish, kunni yopish yoki qayta ochish.
// Ranglar dizayn tizimidan: bo'sh — oddiy, qisman — orange nuqta, band — kulrang, yopiq — kulrang chizilgan (mini ilova bilan bir xil).
// Seanslar ro'yxati "Seanslar" oynasida, zallar (nomi, sig'imi) "Zallar" oynasida tahrirlanadi (hall/settings → sessions, halls).
// Ma'lumot: GET hall/settings (zallar, seanslar), hall/events (bronlar), hall/blocks (yopiq). Yozish: PUT hall/events, PUT/DELETE hall/blocks.
import { tr } from "@/lib/i18n";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import {
  HALL_ALL,
  NAHOR_SESSION,
  blockCovers,
  hasMorningSession,
  hallService,
  holdsSlot,
  newHallUid,
  type HallBlockRead,
  type HallEventRead,
  type HallEventType,
  type HallRoom,
  type HallSession,
  type HallSettingsRead,
} from "@/lib/api";
import { PhoneInput, toE164 } from "@/components/auth/ui";
import { ChevronLeftIcon, ChevronRightIcon, GroupIcon } from "./icons";
import { EVENT, STAGE } from "./halls-board";

const MONTHS = [tr("Yanvar"), tr("Fevral"), tr("Mart"), tr("Aprel"), tr("May"), tr("Iyun"), tr("Iyul"), tr("Avgust"), tr("Sentabr"), tr("Oktabr"), tr("Noyabr"), tr("Dekabr")];
const WEEK = [tr("Dush"), tr("Sesh"), tr("Chor"), tr("Pay"), tr("Jum"), tr("Shan"), tr("Yak")];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type MonthData = { key: string; events: HallEventRead[]; blocks: HallBlockRead[] };
type Local = { addBlock: (b: HallBlockRead) => void; removeBlock: (uid: string) => void; putEvent: (ev: HallEventRead) => void };
type Slot = { kind: "free"; leads: HallEventRead[] } | { kind: "event"; ev: HallEventRead } | { kind: "block"; block: HallBlockRead };
type DayState = "free" | "partial" | "full" | "closed";

const DAY_CLS: Record<DayState, string> = {
  free: "bg-white text-[#0F172A] border border-[#E2E8F0] dark:bg-[#2C2C2C] dark:border-[#5C5C5C] dark:text-white",
  partial: "bg-white text-[#0F172A] border border-[#E2E8F0] dark:bg-[#2C2C2C] dark:border-[#5C5C5C] dark:text-white",
  full: "bg-[#E5E7EB] text-[#64748B] dark:bg-[#474747] dark:text-white/60",
  closed: "bg-[#E5E7EB] text-[#9CA3AF] line-through dark:bg-[#474747] dark:text-white/40",
};
/** Seans boshlanishiga qarab tadbir turi: ertalab — nahor osh, qolgani — nikoh to'yi */
const defaultEventType = (s: HallSession): HallEventType => (s.starts_at < "11:00" ? "nahor" : "wedding");
const NAHOR = NAHOR_SESSION;
const hasMorning = hasMorningSession;
const LEGEND: { state: DayState; label: string }[] = [
  { state: "free", label: tr("Bo‘sh") },
  { state: "partial", label: tr("Qisman band") },
  { state: "full", label: tr("Band") },
  { state: "closed", label: tr("Yopiq") },
];
const EVENT_TYPES: HallEventType[] = ["wedding", "nahor", "fotiha", "birthday", "corporate", "other"];

export function HallsCalendar({ venueId }: { venueId: number }) {
  const [now] = useState(() => new Date());
  const today = iso(now);
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [settings, setSettings] = useState<HallSettingsRead | null>(null);
  const [data, setData] = useState<MonthData | null>(null);
  const [error, setError] = useState("");
  const [hallKey, setHallKey] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [editSessions, setEditSessions] = useState(false);
  const [editHalls, setEditHalls] = useState(false);

  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const { y, m } = view;
  const key = `${venueId}:${y}-${m}`;
  /** Oxirgi so'ralgan oy: tez almashtirilganda kechikkan eski javob yangisini bosib ketmasin */
  const wanted = useRef("");
  /** Oylar keshi: qaytib kelinganda kalendar darhol chiziladi, yangilash orqa fonda */
  const cache = useRef(new Map<string, MonthData>());
  const settingsLoaded = useRef(false);

  const fetchMonth = useCallback(
    async (yy: number, mm: number): Promise<MonthData> => {
      const from = iso(new Date(yy, mm, 1));
      const to = iso(new Date(yy, mm + 1, 0));
      const [events, blocks] = await Promise.all([hallService.getEvents(venueId, from, to), hallService.getBlocks(venueId, from, to)]);
      const month = { key: `${venueId}:${yy}-${mm}`, events: events.filter((e) => e.stage !== "cancelled"), blocks };
      cache.current.set(month.key, month);
      return month;
    },
    [venueId]
  );

  const load = useCallback(async () => {
    const mine = `${venueId}:${y}-${m}`;
    wanted.current = mine;
    const cached = cache.current.get(mine);
    if (cached) setData(cached);
    try {
      const [s, month] = await Promise.all([settingsLoaded.current ? null : hallService.getSettings(venueId), fetchMonth(y, m)]);
      if (s) {
        settingsLoaded.current = true;
        setSettings(s);
        // Avval saqlangan zallar ham mijoz ilovasiga yetib borsin (o'zgarmagan bo'lsa so'rov yuborilmaydi)
        if (!s.is_default) hallService.syncVenueHalls(venueId, s.halls).catch(() => {});
      }
      if (wanted.current !== mine) return;
      setData(month);
      setError("");
      // Keyingi oy oldindan: "›" bosilganda kutish bo'lmasin
      const next = new Date(y, m + 1, 1);
      if (!cache.current.has(`${venueId}:${next.getFullYear()}-${next.getMonth()}`)) fetchMonth(next.getFullYear(), next.getMonth()).catch(() => {});
    } catch (err) {
      if (wanted.current === mine && !cached) setError(err instanceof Error && err.message ? err.message : tr("Zallar ma’lumotini yuklab bo‘lmadi"));
    }
  }, [venueId, y, m, fetchMonth]);

  /** Kun oynasidagi o'zgarish darhol kalendarga (va keshga) yoziladi — butun oyni qayta yuklamasdan */
  const mutate = useCallback((fn: (d: MonthData) => MonthData) => {
    setData((d) => {
      if (!d) return d;
      const next = fn(d);
      cache.current.set(next.key, next);
      return next;
    });
  }, []);
  const local = {
    addBlock: (b: HallBlockRead) => mutate((d) => ({ ...d, blocks: [...d.blocks.filter((x) => x.uid !== b.uid), b] })),
    removeBlock: (uid: string) => mutate((d) => ({ ...d, blocks: d.blocks.filter((x) => x.uid !== uid) })),
    putEvent: (ev: HallEventRead) =>
      mutate((d) => ({ ...d, events: [...d.events.filter((x) => x.uid !== ev.uid), ...(ev.stage === "cancelled" ? [] : [ev])] })),
  };

  useEffect(() => {
    // Keshdagi oy darhol, yangisi javob kelgach
    load();
  }, [load]);

  if (error) {
    return (
      <div className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] px-6 py-8 text-center dark:border-[#5C5C5C]">
        <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>
        <button type="button" onClick={load} className="h-10 rounded-lg border border-[#FF6A00] px-5 text-[14px] text-[#FF6A00]">
          {tr("Qayta urinish")}
        </button>
      </div>
    );
  }
  if (!settings) return null;
  const hallsSheet = editHalls && (
    <HallsSheet
      halls={settings.halls}
      onClose={() => setEditHalls(false)}
      onSave={async (halls) => {
        const next = await hallService.saveSettings(venueId, settings, { halls });
        // Mijoz ilovasi uchun: sig'im va zallar ro'yxati venue'ga ham yoziladi
        await hallService.syncVenueHalls(venueId, next.halls);
        setSettings(next);
        setEditHalls(false);
      }}
    />
  );
  if (settings.halls.length === 0) {
    return (
      <div className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] px-6 py-8 text-center dark:border-[#5C5C5C]">
        <p className="text-[14px] text-[#94A3B8]">{tr("Zallar hali kiritilmagan")}</p>
        <button type="button" onClick={() => setEditHalls(true)} className="h-10 rounded-lg border border-[#FF6A00] px-5 text-[14px] text-[#FF6A00]">
          {tr("Zallarni kiritish")}
        </button>
        {hallsSheet}
      </div>
    );
  }

  const halls = [...settings.halls].sort((a, b) => a.capacity - b.capacity);
  const hall = halls.find((h) => h.key === hallKey) ?? halls[0];
  // Oy almashganda yangi ma'lumot kelguncha eski oyniki ko'rsatilmaydi
  const current = data?.key === key ? data : null;

  const slot = (h: HallRoom, d: string, s: HallSession): Slot => {
    const here = current?.events.filter((e) => e.event_date === d && e.hall_key === h.key && e.session_key === s.key) ?? [];
    const ev = here.find((e) => holdsSlot(e.stage));
    if (ev) return { kind: "event", ev };
    const block = current?.blocks.find((b) => blockCovers(b, d, h.key, s.key));
    return block ? { kind: "block", block } : { kind: "free", leads: here };
  };
  const dayState = (h: HallRoom, d: string): DayState => {
    const slots = settings.sessions.map((s) => slot(h, d, s).kind);
    if (slots.every((k) => k === "free")) return "free";
    if (slots.some((k) => k === "free")) return "partial";
    return slots.some((k) => k === "event") ? "full" : "closed";
  };

  const monthDays = Array.from({ length: daysInMonth }, (_, i) => iso(new Date(view.y, view.m, i + 1)));
  const lead = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // dushanbadan
  const freeDays = (h: HallRoom) => monthDays.filter((d) => d >= today && dayState(h, d) === "free").length;
  const shift = (k: number) => {
    const d = new Date(view.y, view.m + k, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  const atCurrentMonth = view.y === now.getFullYear() && view.m === now.getMonth();

  return (
    <div className="mt-5 flex flex-col gap-4 px-5">
      {/* Zallar: nomi va sig'imi; "Tahrirlash" — nom, sig'im, qo'shish/olib tashlash */}
      <div className="-mb-1 flex items-center justify-between gap-3">
        <span className="text-[16px] font-semibold text-[#0F172A] dark:text-white">{tr("Zallar")}</span>
        <button type="button" onClick={() => setEditHalls(true)} className="flex h-10 items-center gap-1.5 rounded-lg px-3 text-[14px] font-medium text-[#FF6A00]">
          <Pencil className="size-4" aria-hidden="true" />
          {tr("Tahrirlash")}
        </button>
      </div>
      <div role="group" aria-label={tr("Zallar")} className="grid grid-cols-2 gap-3">
        {halls.map((h) => {
          const on = h.key === hall.key;
          return (
            <button
              key={h.key}
              type="button"
              aria-pressed={on}
              onClick={() => setHallKey(h.key)}
              className={`flex flex-col gap-1.5 rounded-2xl border p-3.5 text-left ${on ? "border-[#FF6A00] bg-[#FF6A00] text-white" : "border-[#E2E8F0] bg-white text-[#0F172A] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white"}`}
            >
              <span className="truncate text-[16px] font-bold">{tr(h.name)}</span>
              <span className="flex items-center gap-1.5 text-[13px]">
                <GroupIcon className="size-[18px] shrink-0" />
                {tr("{0} kishigacha", h.capacity)}
              </span>
              <span className={`text-[13px] ${on ? "text-white/90" : "text-[#64748B] dark:text-white/70"}`}>{current ? tr("{0} kun bo‘sh", freeDays(h)) : " "}</span>
            </button>
          );
        })}
      </div>

      {/* Oylik kalendar */}
      <div className="rounded-2xl border border-[#F1F5F9] bg-white p-3.5 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
        <div className="flex h-11 items-center justify-between text-[#0F172A] dark:text-white">
          <span className="pl-1 text-[18px] font-medium">
            {MONTHS[view.m]} {view.y}
          </span>
          <span className="flex gap-1 text-[#FF6A00] dark:text-white">
            <button type="button" aria-label={tr("Oldingi oy")} disabled={atCurrentMonth} onClick={() => shift(-1)} className="grid size-11 place-items-center disabled:opacity-30"><ChevronLeftIcon className="size-6" /></button>
            <button type="button" aria-label={tr("Keyingi oy")} onClick={() => shift(1)} className="grid size-11 place-items-center"><ChevronRightIcon className="size-6" /></button>
          </span>
        </div>
        <div className="grid grid-cols-7 text-center text-[12px] font-medium text-[#94A3B8] dark:text-[#8D8D8D]">
          {WEEK.map((w) => <span key={w} className="py-1.5">{w}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {monthDays.map((d) => {
            const past = d < today;
            const state = current && !past ? dayState(hall, d) : null;
            return (
              <button
                key={d}
                type="button"
                disabled={past || !current}
                onClick={() => setDay(d)}
                aria-label={`${d.split("-").reverse().join(".")}${state ? `: ${LEGEND.find((l) => l.state === state)?.label}` : ""}`}
                className={`relative grid aspect-square place-items-center rounded-xl text-[15px] font-medium tabular-nums ${state ? DAY_CLS[state] : "text-[#CBD5E1] dark:text-white/25"} ${d === today ? "ring-2 ring-[#FF6A00]" : ""}`}
              >
                {Number(d.slice(8))}
                {state === "partial" && <i aria-hidden="true" className="absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-[#FF6A00]" />}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[12px] text-[#475569] dark:text-white">
          {LEGEND.map((l) => (
            <span key={l.state} className="flex items-center gap-1.5">
              <i className={`relative grid size-4 place-items-center rounded ${DAY_CLS[l.state]}`}>
                {l.state === "partial" && <b className="size-1.5 rounded-full bg-[#FF6A00]" />}
              </i>
              {l.label}
            </span>
          ))}
        </div>
      </div>
      <p className="text-center text-[13px] text-[#64748B] dark:text-white/70">{tr("Band yoki yopiq kunni kiritish uchun sanani bosing")}</p>

      {/* Seanslar: bir kunda zal necha marta band qilinadi */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#F1F5F9] bg-white p-4 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[16px] font-semibold text-[#0F172A] dark:text-white">{tr("Seanslar")}</span>
          <button type="button" onClick={() => setEditSessions(true)} className="flex h-10 items-center gap-1.5 rounded-lg px-3 text-[14px] font-medium text-[#FF6A00]">
            <Pencil className="size-4" aria-hidden="true" />
            {tr("Tahrirlash")}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[...settings.sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((s) => (
            <span key={s.key} className="rounded-full bg-[#F1F5F9] px-3 py-1.5 text-[13px] text-[#334155] dark:bg-[#2C2C2C] dark:text-white">
              {s.label} <span className="tabular-nums text-[#64748B] dark:text-white/70">{s.starts_at}–{s.ends_at}</span>
            </span>
          ))}
        </div>
        {!hasMorning(settings.sessions) && (
          <button
            type="button"
            onClick={async () => {
              try {
                const next = await hallService.saveSettings(venueId, settings, { sessions: [{ ...NAHOR, label: tr(NAHOR.label) }, ...settings.sessions] });
                setSettings(next);
              } catch (err) {
                setError(err instanceof Error && err.message ? err.message : tr("Saqlab bo'lmadi"));
              }
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-[#FF6A00] text-[14px] font-medium text-[#FF6A00]"
          >
            <Plus className="size-4" /> {tr("Nahor osh seansini qo‘shish (06:00–10:00)")}
          </button>
        )}
      </div>

      {hallsSheet}

      {editSessions && (
        <SessionsSheet
          sessions={settings.sessions}
          onClose={() => setEditSessions(false)}
          onSave={async (sessions) => {
            const next = await hallService.saveSettings(venueId, settings, { sessions });
            setSettings(next);
            setEditSessions(false);
          }}
        />
      )}

      {day && current && (
        <DaySheet
          key={`${hall.key}:${day}`}
          venueId={venueId}
          hall={hall}
          day={day}
          sessions={[...settings.sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at))}
          slot={(s) => slot(hall, day, s)}
          local={local}
          onClose={() => setDay(null)}
        />
      )}
    </div>
  );
}

function DaySheet({
  venueId,
  hall,
  day,
  sessions,
  slot,
  local,
  onClose,
}: {
  venueId: number;
  hall: HallRoom;
  day: string;
  sessions: HallSession[];
  slot: (s: HallSession) => Slot;
  local: Local;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Mijoz bilan band qilish formasi qaysi seans uchun ochilgan */
  const [bookFor, setBookFor] = useState<HallSession | null>(null);
  /** Bekor qilish tasdig'i so'ralayotgan bron */
  const [confirmUid, setConfirmUid] = useState<string | null>(null);

  const fail = (err: unknown) => setError(err instanceof Error && err.message ? err.message : tr("Saqlab bo'lmadi"));
  /** Bron: javob kelgach kalendarga yoziladi (butun oy qayta yuklanmaydi) */
  const run = async (action: () => Promise<HallEventRead>) => {
    setBusy(true);
    setError("");
    try {
      local.putEvent(await action());
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  };
  // Yopish / ochish — darhol (optimistik): ekran kutmaydi, so'rov orqa fonda; xato bo'lsa holat qaytariladi
  const block = (s: HallSession) => {
    const b: HallBlockRead = { uid: newHallUid(), block_date: day, hall_key: hall.key, session_key: s.key, reason: "" };
    setError("");
    local.addBlock(b);
    hallService.saveBlock(venueId, b.uid, { block_date: b.block_date, hall_key: b.hall_key, session_key: b.session_key, reason: "" }).catch((err) => {
      local.removeBlock(b.uid);
      fail(err);
    });
  };
  const unblock = (b: HallBlockRead) => {
    setError("");
    local.removeBlock(b.uid);
    hallService.deleteBlock(venueId, b.uid).catch((err) => {
      local.addBlock(b);
      fail(err);
    });
  };
  const free = sessions.filter((s) => slot(s).kind === "free");
  // Barcha zallarga tegishli yopiqlik bu yerda sanalmaydi: uni ochish boshqa zallarni ham ochadi (alohida tugma)
  const closedBlocks = [...new Map(sessions.map(slot).flatMap((x) => (x.kind === "block" && x.block.hall_key !== HALL_ALL ? [[x.block.uid, x.block] as const] : []))).values()];

  const small = "h-11 flex-1 rounded-xl text-[14px] font-medium disabled:opacity-50";
  return createPortal(
    <div className="fixed inset-0 z-[60] mx-auto flex max-w-md flex-col justify-end bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Kun holati")}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100%-var(--tg-safe-top)-24px)] flex-col gap-4 overflow-y-auto rounded-t-[24px] bg-white px-5 pt-5 pb-[calc(24px+var(--tg-safe-bottom))] text-left dark:bg-[#2C2C2C]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-[#0F172A] dark:text-white">{day.split("-").reverse().join(".")}</h2>
            <p className="text-[14px] text-[#64748B] dark:text-white">
              {tr(hall.name)} · {tr("{0} kishigacha", hall.capacity)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("Yopish")} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#F1F5F9] text-[#0F172A] dark:bg-[#3B3B3B] dark:text-white">
            <X className="size-5" />
          </button>
        </div>

        {error && <p role="alert" className="rounded-xl bg-[#FEE2E2] p-3 text-[14px] text-[#B91C1C]">{error}</p>}

        {bookFor ? (
          <BookForm
            hall={hall}
            session={bookFor}
            busy={busy}
            onBack={() => {
              setError("");
              setBookFor(null);
            }}
            onSubmit={async (v) => {
              const ok = await run(() =>
                hallService.saveEvent(venueId, newHallUid(), { ...v, stage: "deposit", source: "phone", event_date: day, hall_key: hall.key, session_key: bookFor.key })
              );
              if (ok) setBookFor(null);
            }}
          />
        ) : (
          <>
            {sessions.map((s) => {
              const st = slot(s);
              return (
                <section key={s.key} className="flex flex-col gap-3 rounded-2xl border border-[#F1F5F9] bg-[#F9FBFD] p-4 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[16px] font-semibold text-[#0F172A] dark:text-white">
                      {s.label} <span className="font-normal text-[#64748B] tabular-nums dark:text-white/80">{s.starts_at}–{s.ends_at}</span>
                    </span>
                    <span className={`shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-bold text-white ${st.kind === "free" ? "bg-[#94A3B8]" : st.kind === "event" ? "bg-[#FF6A00]" : "bg-[#616161]"}`}>
                      {st.kind === "free" ? tr("Bo‘sh") : st.kind === "event" ? tr("Band") : tr("Yopiq")}
                    </span>
                  </div>

                  {st.kind === "free" &&
                    st.leads.map((e) => (
                      <p key={e.uid} className="text-[13px] text-[#64748B] dark:text-white/80">
                        {tr("So‘rov")}: {e.contact_name} · {tr("{0} mehmon", e.guests)} · {STAGE[e.stage]}
                      </p>
                    ))}
                  {st.kind === "free" && (
                    <div className="flex gap-3">
                      <button type="button" disabled={busy} onClick={() => { setError(""); setBookFor(s); }} className={`${small} bg-[#FF6A00] text-white`}>{tr("Band qilish")}</button>
                      <button type="button" disabled={busy} onClick={() => block(s)} className={`${small} border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#2C2C2C] dark:bg-[#2C2C2C] dark:text-white`}>{tr("Yopish")}</button>
                    </div>
                  )}
                  {st.kind === "block" && (
                    <>
                      {(st.block.hall_key === HALL_ALL || st.block.session_key === HALL_ALL) && (
                        <p className="text-[13px] text-[#64748B] dark:text-white/70">
                          {st.block.hall_key === HALL_ALL ? tr("Barcha zallar uchun yopilgan. Ochilsa, hammasi ochiladi.") : tr("Kun bo‘yi yopilgan. Ochilsa, barcha seanslar ochiladi.")}
                        </p>
                      )}
                      {st.block.reason && <p className="text-[14px] text-[#64748B] dark:text-white">{st.block.reason}</p>}
                      <button type="button" disabled={busy} onClick={() => unblock(st.block)} className={`${small} flex-none border border-[#FF6A00] bg-white text-[#FF6A00] dark:bg-transparent`}>{tr("Qayta ochish")}</button>
                    </>
                  )}
                  {st.kind === "event" && (
                    <>
                      <div className="text-[14px] text-[#334155] dark:text-white">
                        <p className="font-semibold">{EVENT[st.ev.event_type]} · {st.ev.contact_name}</p>
                        <p className="tabular-nums">{tr("{0} mehmon", st.ev.guests)} · {STAGE[st.ev.stage]}</p>
                        {st.ev.contact_phone && <a href={`tel:${st.ev.contact_phone}`} className="text-[#FF6A00] tabular-nums">{st.ev.contact_phone}</a>}
                      </div>
                      {st.ev.booking_id !== null || st.ev.source === "bazmly" ? (
                        <p className="text-[13px] text-[#64748B] dark:text-white/70">{tr("Bron Bazmly orqali kelgan. Uni buyurtmalar ro‘yxatida boshqaring.")}</p>
                      ) : confirmUid === st.ev.uid ? (
                        <div className="flex gap-3">
                          <button type="button" disabled={busy} onClick={() => setConfirmUid(null)} className={`${small} border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#2C2C2C] dark:bg-[#2C2C2C] dark:text-white`}>{tr("Yo‘q")}</button>
                          <button type="button" disabled={busy} onClick={async () => { if (await run(() => hallService.cancelEvent(venueId, st.ev))) setConfirmUid(null); }} className={`${small} bg-[#EF4444] text-white`}>{tr("Ha, bekor qilish")}</button>
                        </div>
                      ) : (
                        <button type="button" disabled={busy} onClick={() => setConfirmUid(st.ev.uid)} className={`${small} flex-none border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#2C2C2C] dark:bg-[#2C2C2C] dark:text-white`}>{tr("Bronni bekor qilish")}</button>
                      )}
                    </>
                  )}
                </section>
              );
            })}

            {sessions.length > 1 && free.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => free.forEach(block)}
                className="h-12 rounded-xl border border-[#E2E8F0] text-[15px] font-medium text-[#475569] disabled:opacity-50 dark:border-[#5C5C5C] dark:text-white"
              >
                {tr("Kun bo‘yi yopish")}
              </button>
            )}
            {closedBlocks.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => closedBlocks.forEach(unblock)}
                className="h-12 rounded-xl border border-[#FF6A00] text-[15px] font-medium text-[#FF6A00] disabled:opacity-50"
              >
                {tr("Kun bo‘yi ochish")}
              </button>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

function BookForm({
  hall,
  session,
  busy,
  onBack,
  onSubmit,
}: {
  hall: HallRoom;
  session: HallSession;
  busy: boolean;
  onBack: () => void;
  onSubmit: (v: { contact_name: string; contact_phone: string; event_type: HallEventType; guests: number }) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState("");
  const [type, setType] = useState<HallEventType>(() => defaultEventType(session));
  const count = Number(guests);
  const over = count > hall.capacity;
  const valid = name.trim() && phone.length === 9 && count > 0 && !over;
  const label = "text-[14px] font-medium text-[#374151] dark:text-white";
  const input = "h-[52px] w-full rounded-[14px] border border-[#D0D5DD] bg-white px-4 text-[16px] text-black outline-none placeholder:text-[#98A2B3] focus:border-[#FF6A00] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) onSubmit({ contact_name: name.trim(), contact_phone: toE164(phone), event_type: type, guests: count });
      }}
    >
      <p className="text-[15px] font-semibold text-[#0F172A] dark:text-white">
        {tr("Band qilish")} · {session.label} {session.starts_at}–{session.ends_at}
      </p>
      <div role="radiogroup" aria-label={tr("Tadbir turi")} className="flex flex-wrap gap-2">
        {EVENT_TYPES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)} className={`h-10 rounded-full border px-4 text-[14px] ${type === t ? "border-[#FF6A00] bg-[#FF6A00] text-white" : "border-[#E2E8F0] bg-white text-black dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white"}`}>
            {EVENT[t]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={label}>{tr("Mijoz ismi")}</span>
        <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className={label}>{tr("Telefon raqami")}</span>
        <PhoneInput value={phone} onChange={setPhone} />
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={label}>{tr("Mehmonlar soni")}</span>
        <input inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder={tr("{0} kishigacha", hall.capacity)} className={input} />
        {over && <span role="alert" className="text-[13px] text-[#EF4444]">{tr("Zal sig‘imi {0} kishi", hall.capacity)}</span>}
      </label>
      <div className="flex gap-3">
        <button type="button" disabled={busy} onClick={onBack} className="h-[52px] flex-1 rounded-[14px] border border-[#E2E8F0] text-[16px] font-medium text-[#475569] disabled:opacity-50 dark:border-[#5C5C5C] dark:text-white">{tr("Orqaga")}</button>
        <button type="submit" disabled={!valid || busy} className="h-[52px] flex-1 rounded-[14px] bg-[#FF6A00] text-[16px] font-semibold text-white disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40">{tr("Saqlash")}</button>
      </div>
    </form>
  );
}

/** Seanslarni tahrirlash: nomi, boshlanish va tugash vaqti; qo'shish va olib tashlash */
function SessionsSheet({
  sessions,
  onSave,
  onClose,
}: {
  sessions: HallSession[];
  onSave: (sessions: HallSession[]) => Promise<void>;
  onClose: () => void;
}) {
  const [rows, setRows] = useState(() => [...sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((x) => ({ ...x, isNew: false })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const time = /^\d{2}:\d{2}$/;
  const invalid = rows.length === 0 || rows.some((r) => !r.label.trim() || !time.test(r.starts_at) || !time.test(r.ends_at) || r.starts_at === r.ends_at);
  const keyFor = (base: string) => {
    let k = base;
    for (let i = 2; rows.some((r) => r.key === k); i++) k = `${base}-${i}`;
    return k;
  };
  const update = (i: number, patch: Partial<HallSession>) => setRows(rows.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  // iOS: vaqt qiymati katak markazida (qator balandligi = 44 − 2 chegara)
  const timeCenter = "block min-w-0 appearance-none py-0 leading-[42px] [&::-webkit-date-and-time-value]:leading-[42px] [&::-webkit-date-and-time-value]:text-left [&::-webkit-date-and-time-value]:min-h-[1.5em]";
  const input = "h-11 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-[15px] text-black outline-none focus:border-[#FF6A00] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
  return createPortal(
    <div className="fixed inset-0 z-[60] mx-auto flex max-w-md flex-col justify-end bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Seanslar")}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100%-var(--tg-safe-top)-24px)] flex-col gap-4 overflow-y-auto rounded-t-[24px] bg-white px-5 pt-5 pb-[calc(24px+var(--tg-safe-bottom))] dark:bg-[#2C2C2C]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-[#0F172A] dark:text-white">{tr("Seanslar")}</h2>
            <p className="text-[14px] text-[#64748B] dark:text-white/80">{tr("Har bir seans alohida band qilinadi. Barcha zallar uchun bir xil.")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("Yopish")} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#F1F5F9] text-[#0F172A] dark:bg-[#3B3B3B] dark:text-white">
            <X className="size-5" />
          </button>
        </div>
        {error && <p role="alert" className="rounded-xl bg-[#FEE2E2] p-3 text-[14px] text-[#B91C1C]">{error}</p>}
        {rows.map((r, i) => (
          <div key={r.key} className="flex flex-col gap-2 rounded-2xl border border-[#F1F5F9] bg-[#F9FBFD] p-3 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
            <div className="flex items-center gap-2">
              <input value={r.label} maxLength={60} aria-label={tr("Seans nomi")} placeholder={tr("Seans nomi")} onChange={(e) => update(i, { label: e.target.value })} className={input} />
              <button
                type="button"
                aria-label={tr("Seansni olib tashlash")}
                disabled={rows.length === 1}
                onClick={() => setRows(rows.filter((_, k) => k !== i))}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-[#64748B] disabled:opacity-30 dark:text-white/70"
              >
                <Trash2 className="size-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="time" value={r.starts_at} aria-label={tr("Boshlanishi")} onChange={(e) => update(i, { starts_at: e.target.value })} className={`${input} ${timeCenter}`} />
              <input type="time" value={r.ends_at} aria-label={tr("Tugashi")} onChange={(e) => update(i, { ends_at: e.target.value })} className={`${input} ${timeCenter}`} />
            </div>
            {!r.isNew && <p className="text-[12px] text-[#94A3B8]">{tr("Olib tashlansa, shu seansdagi bronlar kalendarda ko‘rinmay qoladi")}</p>}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {!hasMorning(rows) && (
            <button type="button" onClick={() => setRows([{ ...NAHOR, key: keyFor(NAHOR.key), label: tr(NAHOR.label), isNew: true }, ...rows])} className="h-10 rounded-full border border-[#FF6A00] px-4 text-[14px] text-[#FF6A00]">
              + {tr("Nahor osh")}
            </button>
          )}
          <button type="button" onClick={() => setRows([...rows, { key: keyFor("seans"), label: "", starts_at: "", ends_at: "", isNew: true }])} className="h-10 rounded-full border border-[#E2E8F0] px-4 text-[14px] text-[#475569] dark:border-[#5C5C5C] dark:text-white">
            + {tr("Boshqa seans")}
          </button>
        </div>
        <button
          type="button"
          disabled={invalid || busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onSave(rows.map((r) => ({ key: r.key, label: r.label.trim(), starts_at: r.starts_at, ends_at: r.ends_at })).sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
            } catch (err) {
              setError(err instanceof Error && err.message ? err.message : tr("Saqlab bo'lmadi"));
            } finally {
              setBusy(false);
            }
          }}
          className="h-[52px] rounded-[14px] bg-[#FF6A00] text-[16px] font-semibold text-white disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40"
        >
          {busy ? tr("Saqlanmoqda...") : tr("Saqlash")}
        </button>
      </div>
    </div>,
    document.body
  );
}

const HALL_CAPACITY_MAX = 5000;

/** Zallarni tahrirlash: nomi va sig'imi; Kichik / Katta zal yoki boshqa zal qo'shish, olib tashlash. Kalit o'zgarmaydi — bronlar zalga bog'liq qoladi */
function HallsSheet({
  halls,
  onSave,
  onClose,
}: {
  halls: HallRoom[];
  onSave: (halls: HallRoom[]) => Promise<void>;
  onClose: () => void;
}) {
  const [rows, setRows] = useState(() =>
    [...halls].sort((a, b) => a.capacity - b.capacity).map((h) => ({ key: h.key, name: h.name, capacity: String(h.capacity), isNew: false }))
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cap = (v: string) => Number(v);
  const bad = (r: (typeof rows)[number]) => !r.name.trim() || !Number.isInteger(cap(r.capacity)) || cap(r.capacity) < 1 || cap(r.capacity) > HALL_CAPACITY_MAX;
  const small = rows.find((r) => r.key === "kichik");
  const big = rows.find((r) => r.key === "katta");
  const order = small && big && !bad(small) && !bad(big) && cap(small.capacity) > cap(big.capacity) ? tr("Kichik zal sig‘imi kattasidan oshmasin") : "";
  const names = rows.map((r) => r.name.trim().toLowerCase());
  const dupName = names.some((n, i) => n && names.indexOf(n) !== i) ? tr("Zal nomlari takrorlanmasin") : "";
  const invalid = rows.length === 0 || rows.some(bad) || Boolean(order) || Boolean(dupName);
  const keyFor = (base: string) => {
    let k = base;
    for (let i = 2; rows.some((r) => r.key === k); i++) k = `${base}-${i}`;
    return k;
  };
  const update = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const add = (key: string, name: string) => setRows([...rows, { key: keyFor(key), name, capacity: "", isNew: true }]);
  const input = "h-11 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-[15px] text-black outline-none placeholder:text-[#98A2B3] focus:border-[#FF6A00] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
  return createPortal(
    <div className="fixed inset-0 z-[60] mx-auto flex max-w-md flex-col justify-end bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Zallar")}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100%-var(--tg-safe-top)-24px)] flex-col gap-4 overflow-y-auto rounded-t-[24px] bg-white px-5 pt-5 pb-[calc(24px+var(--tg-safe-bottom))] dark:bg-[#2C2C2C]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-[#0F172A] dark:text-white">{tr("Zallar")}</h2>
            <p className="text-[14px] text-[#64748B] dark:text-white/80">{tr("Zal nomi va sig‘imi mijoz ilovasida ko‘rinadi.")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={tr("Yopish")} className="grid size-11 shrink-0 place-items-center rounded-full bg-[#F1F5F9] text-[#0F172A] dark:bg-[#3B3B3B] dark:text-white">
            <X className="size-5" />
          </button>
        </div>
        {error && <p role="alert" className="rounded-xl bg-[#FEE2E2] p-3 text-[14px] text-[#B91C1C]">{error}</p>}
        {rows.map((r, i) => (
          <div key={r.key} className="flex flex-col gap-2 rounded-2xl border border-[#F1F5F9] bg-[#F9FBFD] p-3 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
            <div className="flex items-center gap-2">
              <input value={r.name} maxLength={60} aria-label={tr("Zal nomi")} placeholder={tr("Zal nomi")} onChange={(e) => update(i, { name: e.target.value })} className={input} />
              <button
                type="button"
                aria-label={tr("Zalni olib tashlash")}
                disabled={rows.length === 1}
                onClick={() => setRows(rows.filter((_, k) => k !== i))}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-[#64748B] disabled:opacity-30 dark:text-white/70"
              >
                <Trash2 className="size-5" />
              </button>
            </div>
            <label className="flex items-center gap-2">
              <GroupIcon className="size-5 shrink-0 text-[#64748B] dark:text-white/70" />
              <input
                inputMode="numeric"
                value={r.capacity}
                aria-label={tr("Sig‘imi (kishi)")}
                placeholder={tr("Sig‘imi (kishi)")}
                onChange={(e) => update(i, { capacity: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                className={input}
              />
              <span className="shrink-0 text-[14px] text-[#64748B] dark:text-white/70">{tr("kishi")}</span>
            </label>
            {r.capacity !== "" && cap(r.capacity) > HALL_CAPACITY_MAX && (
              <p role="alert" className="text-[12px] text-[#EF4444]">{tr("Ko‘pi bilan {0} kishi", HALL_CAPACITY_MAX)}</p>
            )}
            {!r.isNew && <p className="text-[12px] text-[#94A3B8]">{tr("Olib tashlansa, shu zaldagi bronlar kalendarda ko‘rinmay qoladi")}</p>}
          </div>
        ))}
        {(order || dupName) && <p role="alert" className="text-[13px] text-[#EF4444]">{order || dupName}</p>}
        <div className="flex flex-wrap gap-2">
          {!small && (
            <button type="button" onClick={() => add("kichik", "Kichik zal")} className="h-10 rounded-full border border-[#FF6A00] px-4 text-[14px] text-[#FF6A00]">
              + {tr("Kichik zal")}
            </button>
          )}
          {!big && (
            <button type="button" onClick={() => add("katta", "Katta zal")} className="h-10 rounded-full border border-[#FF6A00] px-4 text-[14px] text-[#FF6A00]">
              + {tr("Katta zal")}
            </button>
          )}
          <button type="button" onClick={() => add("zal", "")} className="h-10 rounded-full border border-[#E2E8F0] px-4 text-[14px] text-[#475569] dark:border-[#5C5C5C] dark:text-white">
            + {tr("Boshqa zal")}
          </button>
        </div>
        <button
          type="button"
          disabled={invalid || busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onSave(rows.map((r) => ({ key: r.key, name: r.name.trim(), capacity: cap(r.capacity) })).sort((a, b) => a.capacity - b.capacity));
            } catch (err) {
              setError(err instanceof Error && err.message ? err.message : tr("Saqlab bo'lmadi"));
            } finally {
              setBusy(false);
            }
          }}
          className="h-[52px] rounded-[14px] bg-[#FF6A00] text-[16px] font-semibold text-white disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40"
        >
          {busy ? tr("Saqlanmoqda...") : tr("Saqlash")}
        </button>
      </div>
    </div>,
    document.body
  );
}
