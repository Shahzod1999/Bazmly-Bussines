"use client";

// Figma (hamkor, telefon): "Buyurtmalar" 3318:13758 (Stollar) va 3188:8496 (Barcha buyurtmalar).
// Ma'lumot backend'dan: bronlar (/venue/bookings) va stollar taxtasi (/venue/orders/table-board).
import { tr } from "@/lib/i18n";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { HallsBoard } from "./halls-board";
import { HallsCalendar } from "./halls-calendar";
import type { BookingListItem, TableBoardRow, VenueZoneRead } from "@/lib/api";
import { BackIosIcon, CheckCircleIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, FilterListIcon, GroupIcon, PaymentsIcon, PersonIcon, ScheduleIcon, TableIcon } from "./icons";

type Tab = "stollar" | "zallar" | "sanalar" | "barcha" | "kutilmoqda" | "jarayonda" | "yakunlandi" | "keldi" | "bekor";
type Day = "bugun" | "ertaga" | "barchasi" | { date: string };

const MONTHS = [tr("Yanvar|sana"), tr("Fevral|sana"), tr("Mart|sana"), tr("Aprel|sana"), tr("May|sana"), tr("Iyun|sana"), tr("Iyul|sana"), tr("Avgust|sana"), tr("Sentyabr|sana"), tr("Oktyabr|sana"), tr("Noyabr|sana"), tr("Dekabr|sana")];
const WEEKDAYS = [tr("Yakshanba"), tr("Dushanba"), tr("Seshanba"), tr("Chorshanba"), tr("Payshanba"), tr("Juma"), tr("Shanba")];
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hhmm = (t: string) => t.slice(0, 5);
const uzs = (v: string | number) => {
  const n = Math.round(Number(v) || 0);
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} UZS`;
};

const BOOKING_CHIP: Record<string, { label: string; cls: string }> = {
  pending: { label: tr("Yangi"), cls: "border border-[#FDE68A] bg-[#FEF3C7] text-[#D97706] dark:border-[#D97706] dark:bg-[#D97706] dark:text-white" },
  confirmed: { label: tr("Kutilmoqda"), cls: "border border-[#FFEDD5] bg-[#FFF7ED] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" },
  checked_in: { label: tr("Jarayonda"), cls: "bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" },
  completed: { label: tr("Yakunlandi"), cls: "bg-[#EFF6FF] text-[#3B82F6] dark:bg-[#3B82F6] dark:text-white" },
  cancelled: { label: tr("Bekor qilindi"), cls: "bg-[#FEE2E2] text-[#EF4444] dark:bg-[#EF4444] dark:text-white" },
  rejected: { label: tr("Rad etildi"), cls: "bg-[#FEE2E2] text-[#EF4444] dark:bg-[#EF4444] dark:text-white" },
  no_show: { label: tr("Kelmadi"), cls: "bg-[#F3F4F6] text-[#6B7280] dark:bg-[#616161] dark:text-white" },
};
/** "Kutilayotgan mijozlar" (Figma 3150:10417): kelgan mijoz — yashil "Keldi" */
const KELDI_CHIP = { label: tr("Keldi"), cls: "bg-[#22C55E] text-white dark:bg-[#2DCD47]" };

const chip = (on: boolean, blue = false) =>
  `flex h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-5 text-[14px] font-medium transition-colors ${
    on ? (blue ? "border-[#EFF6FF] bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6] dark:bg-[#3B82F6] dark:text-white" : "border-[#FFF0E5] bg-[#FFF0E5] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white") : "border-[#E2E8F0] bg-white text-black dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white"
  }`;
const Count = ({ n, blue = false, on = false }: { n: number; blue?: boolean; on?: boolean }) => (
  <span className={`grid h-[19px] min-w-[19px] place-items-center rounded-full px-1.5 text-[12px] font-medium text-white ${blue ? "bg-[#3B82F6]" : "bg-[#FF6A00]"} ${on ? `dark:bg-white ${blue ? "dark:text-[#3B82F6]" : "dark:text-[#FF6A00]"}` : ""}`}>{n}</span>
);

export function OrdersTab({
  bookings,
  tableBoard,
  zones,
  loading,
  onConfirm,
  onReject,
  onCheckIn,
  onCheckOut,
  onGenerateTables,
  mode = "orders",
  onBack,
  onDaysChange,
  hallVenueId = null,
}: {
  bookings: BookingListItem[];
  tableBoard: TableBoardRow[];
  zones: VenueZoneRead[];
  loading: boolean;
  onConfirm: (id: number) => void;
  onReject: (id: number) => void;
  onCheckIn: () => void;
  onCheckOut: (id: number) => void;
  onGenerateTables: (counts: Record<string, number>) => Promise<boolean>;
  /** "queue" — Asosiy'dagi "Hozirgi navbat"dan ochiladigan "Kutilayotgan mijozlar" (Figma 3150:10417) */
  mode?: "orders" | "queue";
  onBack?: () => void;
  /** Tanlangan kunlar (backend bitta so'rovda bitta kun beradi; "Barchasi" — bugundan 7 kun) */
  onDaysChange?: (days: string[]) => void;
  /** To'yxona filiali: restoran "Stollar" o'rniga "Zallar" (zal oqimi + stollar boshqaruvi) */
  hallVenueId?: number | null;
}) {
  const queue = mode === "queue";
  const [tab, setTab] = useState<Tab>(queue ? "kutilmoqda" : hallVenueId ? "zallar" : "stollar");
  const [day, setDay] = useState<Day>("bugun");
  const now = useMemo(() => new Date(), []);
  const today = isoDay(now);
  const tomorrow = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  const live = bookings.filter((b) => b.status !== "cancelled" && b.status !== "rejected" && b.status !== "no_show");
  const [pickerOpen, setPickerOpen] = useState(false);
  const dayIso = day === "barchasi" ? null : day === "bugun" ? today : day === "ertaga" ? tomorrow : day.date;
  const days = useMemo(
    () => (dayIso ? [dayIso] : Array.from({ length: 7 }, (_, i) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)))),
    [dayIso, now]
  );
  useEffect(() => {
    onDaysChange?.(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayIso]);
  const ofDay = live.filter((b) => (dayIso ? b.booking_date === dayIso : true));
  const allOfDay = bookings.filter((b) => (dayIso ? b.booking_date === dayIso : true));
  const lists: Record<Exclude<Tab, "stollar" | "zallar" | "sanalar">, BookingListItem[]> = {
    barcha: queue ? allOfDay : ofDay,
    keldi: ofDay.filter((b) => b.status === "checked_in"),
    bekor: allOfDay.filter((b) => b.status === "cancelled" || b.status === "rejected" || b.status === "no_show"),
    kutilmoqda: ofDay.filter((b) => b.status === "pending" || b.status === "confirmed"),
    jarayonda: ofDay.filter((b) => b.status === "checked_in"),
    yakunlandi: ofDay.filter((b) => b.status === "completed"),
  };
  const QUEUE_TABS: { id: Tab; label: string; n?: number; blue?: boolean }[] = [
    { id: "barcha", label: tr("Hammasi") },
    { id: "kutilmoqda", label: tr("Kutilmoqda"), n: lists.kutilmoqda.length },
    { id: "keldi", label: tr("Keldi") },
    { id: "bekor", label: tr("Bekor qilindi") },
  ];
  const ORDER_TABS: { id: Tab; label: string; n?: number; blue?: boolean }[] = [
    ...(hallVenueId
      ? [{ id: "zallar" as const, label: tr("Zallar") }, { id: "sanalar" as const, label: tr("Sanalar") }]
      : [{ id: "stollar" as const, label: tr("Stollar") }]),
    { id: "barcha", label: tr("Barcha Buyurtmalar"), n: lists.barcha.length },
    { id: "kutilmoqda", label: tr("Kelishi kutilmoqda"), n: lists.kutilmoqda.length },
    { id: "jarayonda", label: tr("Buyurtma Jarayonda"), n: lists.jarayonda.length },
    { id: "yakunlandi", label: tr("Yakunlandi"), n: lists.yakunlandi.length, blue: true },
  ];
  const TABS = queue ? QUEUE_TABS : ORDER_TABS;

  return (
    <div className="flex flex-col pb-[calc(110px+var(--tg-safe-bottom))] font-sans text-left">
      {/* Sarlavha (Figma "header": p8/20, oraliq 16) */}
      <div className="flex flex-col gap-4 px-5 pt-[22px]">
        <div className="flex h-[49px] items-center justify-between">
          {queue ? (
            <div className="flex items-center gap-2">
              <button type="button" onClick={onBack} aria-label={tr("Orqaga")} className="-ml-2 grid h-[49px] w-10 place-items-center text-[#FF6A00] dark:text-white">
                <BackIosIcon className="size-6" />
              </button>
              <h1 className="text-[18px] font-bold text-[#0F172A] dark:text-white">{tr("Kutilayotgan mijozlar")}</h1>
            </div>
          ) : (
            <h1 className="text-[20px] font-bold text-[#0F172A] dark:text-white">{tr("Buyurtmalar")}</h1>
          )}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label={tr("Sana bo‘yicha filtr")}
            className="grid h-[49px] w-[42px] place-items-center rounded-full border border-[#F1F5F9] bg-white text-[#FF6A00] active:scale-95 dark:border-[#3B3B3B] dark:bg-[#3B3B3B] dark:text-white"
          >
            <FilterListIcon className="size-6" />
          </button>
        </div>
        <p className="text-[14px] font-medium text-[#64748B] dark:text-white">
          {dayIso ? (() => {
            const [y, m, dd] = dayIso.split("-").map(Number);
            const d = new Date(y, m - 1, dd);
            return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WEEKDAYS[d.getDay()]}`;
          })() : tr("Bugundan boshlab 7 kun")}
        </p>

        {tab !== "stollar" && tab !== "sanalar" && (
          <div role="group" aria-label={tr("Kun")} className="flex h-[46px] rounded-xl border border-[#F1F5F9] bg-white p-1 dark:border-[#5C5C5C] dark:bg-[#3B3B3B]">
            {(["bugun", "ertaga", "barchasi"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={day === d}
                onClick={() => setDay(d)}
                className={`h-9 flex-1 rounded-lg text-[14px] transition-colors ${day === d ? "bg-[#FF6A00] text-white" : "font-medium text-[#64748B] dark:text-white"}`}
              >
                {d === "bugun" ? tr("Bugun") : d === "ertaga" ? tr("Ertaga") : tr("Barchasi")}
              </button>
            ))}
          </div>
        )}

        <div role="tablist" aria-label={tr("Bo‘lim")} className="-mx-5 flex gap-3 overflow-x-auto px-5 scrollbar-none">
          {TABS.map((t) => (
            <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={(e) => { setTab(t.id); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }} className={chip(tab === t.id, t.blue)}>
              {t.label}
              {t.n !== undefined && <Count n={t.n} blue={t.blue} on={tab === t.id} />}
            </button>
          ))}
        </div>
      </div>

      {tab === "sanalar" ? (
        hallVenueId && <HallsCalendar venueId={hallVenueId} />
      ) : tab === "zallar" && hallVenueId ? (
        <HallsBoard venueId={hallVenueId} days={days} />
      ) : loading && (tab === "stollar" || tab === "zallar" ? tableBoard.length === 0 : lists[tab].length === 0) ? null : tab === "stollar" || tab === "zallar" ? (
        <TablesView board={tableBoard} zones={zones} onGenerate={onGenerateTables} />
      ) : (
        <div className="mt-[10px] flex flex-col gap-4 px-[19px]">
          {lists[tab].length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[#94A3B8]">{tr("Bu bo‘limda buyurtmalar yo‘q")}</p>
          ) : (
            <>
              {lists[tab].map((b) =>
                queue && b.status === "checked_in" ? (
                  <SummaryCard key={b.id} b={b} withTable={false} chip={KELDI_CHIP} />
                ) : queue && (b.status === "pending" || b.status === "confirmed") ? (
                  <WaitingCard key={b.id} b={b} onConfirm={onConfirm} onReject={onReject} onCheckIn={onCheckIn} />
                ) : queue ? (
                  <SummaryCard key={b.id} b={b} withTable={false} />
                ) : tab === "kutilmoqda" ? (
                  <WaitingCard key={b.id} b={b} onConfirm={onConfirm} onReject={onReject} onCheckIn={onCheckIn} />
                ) : tab === "jarayonda" ? (
                  <InProgressCard key={b.id} b={b} onCheckOut={onCheckOut} />
                ) : (
                  <SummaryCard key={b.id} b={b} withTable={tab === "barcha"} />
                )
              )}
              <p className="flex h-8 items-center justify-center text-[14px] text-[#94A3B8]">{queue ? tr("Barcha mijozlar ko‘rsatildi") : tr("Barcha buyurtmalar ko‘rsatildi")}</p>
            </>
          )}
        </div>
      )}

      {pickerOpen && (
        <DatePickerSheet
          initial={dayIso ?? today}
          onClose={() => setPickerOpen(false)}
          onPick={(iso) => {
            setDay(iso === today ? "bugun" : iso === tomorrow ? "ertaga" : { date: iso });
            if (tab === "stollar" || tab === "sanalar") setTab("barcha");
            setPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}

type TableState = "bosh" | "jarayonda" | "tolov" | "yakunlangan";
const TABLE_STYLE: Record<TableState, { label: string; card: string; chip: string; foot: string; num: string }> = {
  bosh: { label: tr("Bo‘sh"), card: "border border-[#F1F5F9] dark:border-[#474747]", chip: "bg-[#F1F5F9] text-[#64748B] dark:bg-[#2C2C2C] dark:text-white", foot: "text-[#94A3B8] dark:text-white", num: "text-[#1E293B]" },
  jarayonda: { label: tr("Jarayonda"), card: "border border-[#F1F5F9] border-l-4 border-l-[#FF6A00] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#FF6A00] dark:text-white", foot: "text-[#FF6A00] dark:text-white", num: "text-[#0F172A]" },
  tolov: { label: tr("To‘lov"), card: "border border-[#F1F5F9] border-l-4 border-l-[#3B82F6] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#EFF6FF] text-[#3B82F6] dark:bg-[#2563EB] dark:text-white", foot: "text-[#64748B] dark:text-white", num: "text-[#0F172A]" },
  yakunlangan: { label: tr("Yakunlangan"), card: "border border-[#F1F5F9] border-l-4 border-l-[#4CCAA0] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#ECFDF5] text-[#10B981] dark:bg-[#059669] dark:text-white", foot: "text-[#64748B] dark:text-white", num: "text-[#0F172A]" },
};

function TablesView({ board, zones, onGenerate }: { board: TableBoardRow[]; zones: VenueZoneRead[]; onGenerate: (counts: Record<string, number>) => Promise<boolean> }) {
  // Figma: "Umumiy" + muassasa zonalari (Tashqari / Ichkari ...); faol — #FFF0E5, chegara #FFE1CC
  const [zone, setZone] = useState<number | "all">("all");
  const [adding, setAdding] = useState(false);
  const shown = zone === "all" ? board : board.filter((r) => r.zone_id === zone);
  const zoneChips: { id: number | "all"; name: string }[] = [{ id: "all", name: tr("Umumiy") }, ...[...zones].sort((a, b) => a.sort_order - b.sort_order)];
  return (
    <div className="mt-5 px-6">
      {adding && <TableCountsSheet onClose={() => setAdding(false)} onSubmit={onGenerate} />}
      {/* Izoh: bitta qator, 8px nuqtalar, 14/Medium */}
      <p className="-mx-[11px] flex items-center justify-between gap-2 whitespace-nowrap text-[clamp(11px,3.55vw,14px)] font-medium min-[393px]:justify-start min-[393px]:gap-3 text-black dark:text-white">
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#FF6A00]" />{tr("Buyurtma jarayonda")}</span>
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#696969] dark:bg-white" />{tr("Bo‘sh")}</span>
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#39CC3F]" />{tr("Buyurtma yetkazildi")}</span>
      </p>

      {zones.length > 0 && (
        <div role="group" aria-label={tr("Zona")} className="-mx-6 mt-5 flex gap-3 overflow-x-auto px-6 scrollbar-none">
          {zoneChips.map((z) => (
            <button
              key={z.id}
              type="button"
              aria-pressed={zone === z.id}
              onClick={() => setZone(z.id)}
              className={`h-[38px] shrink-0 rounded-full border px-5 text-[14px] font-medium transition-colors ${
                zone === z.id ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" : "border-[#E2E8F0] bg-white text-black dark:border-[#5C5C5C] dark:bg-transparent dark:text-white"
              }`}
            >
              {z.name}
            </button>
          ))}
        </div>
      )}

      {board.length === 0 ? (
        <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] dark:border-[#5C5C5C] px-6 py-10 text-center">
          <TableIcon className="size-8 text-[#CBD5E1]" />
          <p className="text-[14px] font-medium text-[#0F172A] dark:text-white">{tr("Stollar hali kiritilmagan")}</p>
          <button type="button" onClick={() => setAdding(true)} className="h-11 rounded-lg bg-[#FF6A00] px-5 text-[14px] font-medium text-white active:scale-95">
            {tr("Stollarni kiritish")}
          </button>
        </div>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-x-[28px] gap-y-5">
          {shown.map((row) => {
            const st: TableState = !row.order ? "bosh" : row.order.status === "open" ? "jarayonda" : row.order.status === "paid" ? "tolov" : row.order.status === "closed" ? "yakunlangan" : "bosh";
            const s = TABLE_STYLE[st];
            const opened = row.order ? new Date(row.order.opened_at) : null;
            return (
              <li key={row.table_id} className={`flex h-[170px] flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-[#474747] ${s.card}`}>
                <div className="flex h-6 items-center justify-between">
                  <span className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${s.chip}`}>{s.label}</span>
                  {st === "bosh" && <TableIcon className="size-6 text-[#CBD5E1] dark:text-[#8D8D8D]" />}
                  {st === "jarayonda" && opened && (
                    <span className="text-[12px] font-medium text-[#94A3B8] tabular-nums dark:text-white">
                      {String(opened.getHours()).padStart(2, "0")}:{String(opened.getMinutes()).padStart(2, "0")}
                    </span>
                  )}
                  {st === "tolov" && <PaymentsIcon className="size-6 text-[#3B82F6]" />}
                  {st === "yakunlangan" && <CheckCircleIcon className="size-6 text-[#10B981]" />}
                </div>
                <div className="flex h-14 items-center justify-center">
                  <span className={`text-[36px] font-bold tabular-nums dark:text-white ${s.num}`}>{String(row.number).padStart(2, "0")}</span>
                </div>
                <div className={`flex items-center justify-center gap-1 text-[14px] font-medium ${s.foot}`}>
                  {st === "bosh" ? <PersonIcon className="size-[18px]" /> : <GroupIcon className="size-[18px]" />}
                  {row.seats}{" "}{tr("kishilik stol")}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const tableLabel = (b: BookingListItem) => (b.table_number ? tr("Stol {0}", String(b.table_number).padStart(2, "0")) : b.kind === "hall" ? tr("Zal") : tr("Stol"));

/** Stol doirasi + "Stol N" + izoh, o'ngda vaqt belgisi (Figma 3188:8496 / 3317:13240 kartasi tepasi) */
function TableHead({ b, border = false }: { b: BookingListItem; border?: boolean }) {
  return (
    <div className={`flex items-center justify-between p-4 ${border ? "border-b border-[#F1F5F9] dark:border-[#4C4C4C]" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-[#FFF0E5] text-[18px] font-bold text-[#FF6A00] dark:bg-[#2C2C2C]">{b.table_number ?? "—"}</span>
        <div className="flex flex-col">
          <span className="text-[16px] leading-5 font-bold text-[#0F172A] dark:text-white">{b.table_number ? tr("Stol {0}", b.table_number) : tableLabel(b)}</span>
          <span className="text-[12px] leading-5 text-[#64748B] dark:text-white/80">{tr("Bron #")}{b.id}</span>
        </div>
      </div>
      <span className="flex items-center gap-1 rounded bg-[#FFF0E5] px-2 py-1 text-[12px] text-[#FF6A00] tabular-nums dark:bg-[#2C2C2C] dark:text-white">
        <ScheduleIcon className="size-4" />
        {hhmm(b.start_time)}
      </span>
    </div>
  );
}

/** To'yxona broni: mijoz tanlagan dasturxon (backend `catering` maydonini bersa) */
function CateringLine({ b, inset }: { b: BookingListItem; inset: boolean }) {
  if (b.kind !== "hall" || b.catering === undefined) return null;
  const c = b.catering;
  return (
    <div className={`flex items-start justify-between gap-3 text-[14px] ${inset ? "px-4 pl-6" : ""}`}>
      <span className="text-[#64748B] dark:text-white">{tr("Dasturxon")}</span>
      {c ? (
        <span className="text-right">
          <span className="block font-bold text-[#0F172A] dark:text-white">{tr("Tayyor ·")}{" "}{c.name}</span>
          <span className="block text-[12px] text-[#64748B] tabular-nums dark:text-white/80">
            {b.guests_count} × {uzs(c.price_per_guest)} = {uzs(c.total)}
          </span>
        </span>
      ) : (
        <span className="font-medium text-[#334155] dark:text-white/80">{tr("O‘zlari tayyorlaydi")}</span>
      )}
    </div>
  );
}

const Total = ({ b, inset }: { b: BookingListItem; inset: boolean }) => (
  <div className={`flex items-center justify-between border-t border-[#E2E8F0] pt-3 dark:border-[#4C4C4C] ${inset ? "px-4" : ""}`}>
    <span className="text-[14px] font-medium text-[#64748B] dark:text-white">{tr("Jami summa:")}</span>
    <span className="text-[20px] font-bold text-[#0F172A] dark:text-white">{uzs(b.total_amount)}</span>
  </div>
);

/** Barcha / Yakunlandi (Figma 3188:8496, 3317:12935) */
function SummaryCard({ b, withTable, chip }: { b: BookingListItem; withTable: boolean; chip?: { label: string; cls: string } }) {
  const c = chip ?? BOOKING_CHIP[b.status] ?? BOOKING_CHIP.pending;
  return (
    <article className={`flex flex-col gap-3 rounded-2xl border border-[#F4F7FA] bg-[#F9FBFD] pb-4 dark:border-[#3B3B3B] dark:bg-[#3B3B3B] ${withTable ? "" : "pt-4"}`}>
      {withTable && <TableHead b={b} />}
      <div className="flex items-start justify-between pl-6 pr-4">
        <div className="flex flex-col gap-1">
          <span className="text-[18px] leading-7 font-bold text-[#334155] dark:text-white">{b.guests_count}{" "}{tr("kishilik bron")}</span>
          <span className="flex h-6 items-center gap-2 text-[14px] text-[#475569] dark:text-white">
            <ScheduleIcon className="size-4 text-black dark:text-white" />
            <span className="tabular-nums">{hhmm(b.start_time)}</span>
            <span className="text-[#94A3B8]">· {b.booking_date.split("-").reverse().join(".")}</span>
          </span>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-[12px] font-bold ${c.cls}`}>{c.label}</span>
      </div>
      <div className="flex h-7 items-center gap-4 pl-6 text-[14px] text-[#64748B] dark:text-white">
        <span className="flex items-center gap-1.5"><GroupIcon className="size-[18px]" />{b.guests_count}{" "}{tr("kishi")}</span>
        {b.table_number && <span className="flex items-center gap-1.5"><TableIcon className="size-[18px]" />{tableLabel(b)}</span>}
      </div>
      <CateringLine b={b} inset />
      <Total b={b} inset />
    </article>
  );
}

/** Kelishi kutilmoqda (Figma 3197:8614) */
function WaitingCard({
  b,
  onConfirm,
  onReject,
  onCheckIn,
}: {
  b: BookingListItem;
  onConfirm: (id: number) => void;
  onReject: (id: number) => void;
  onCheckIn: () => void;
}) {
  const c = BOOKING_CHIP[b.status] ?? BOOKING_CHIP.pending;
  return (
    <article className="flex flex-col gap-5 rounded-2xl border border-[#F1F5F9] bg-white p-4 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
      <div className="flex items-start justify-between pl-2">
        <div className="flex flex-col gap-1">
          <span className="text-[18px] leading-7 font-bold text-[#0F172A] dark:text-white">{tr("Bron #")}{b.id}</span>
          <span className="flex h-6 items-center gap-2 text-[14px] text-[#334155] dark:text-white">
            <ScheduleIcon className="size-4 text-[#FF6A00] dark:text-white" />
            <span className="tabular-nums">{hhmm(b.start_time)}</span>
            <span className="text-[#94A3B8]">· {b.booking_date.split("-").reverse().join(".")}</span>
          </span>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-[12px] font-bold ${c.cls}`}>{c.label}</span>
      </div>
      <div className="flex gap-4">
        <span className="flex h-10 items-center gap-1.5 rounded-lg bg-[#F8FAFC] px-3 text-[14px] text-[#475569] dark:bg-[#2C2C2C] dark:text-white">
          <GroupIcon className="size-[18px] text-[#94A3B8] dark:text-white" />{b.guests_count}{" "}{tr("kishi")}
        </span>
        {b.table_number && (
          <span className="flex h-10 items-center gap-1.5 rounded-lg bg-[#F8FAFC] px-3 text-[14px] text-[#475569] dark:bg-[#2C2C2C] dark:text-white">
            <TableIcon className="size-[18px] text-[#94A3B8] dark:text-white" />{tableLabel(b)}
          </span>
        )}
      </div>
      <CateringLine b={b} inset={false} />
      <div className="flex gap-3">
        {b.status === "pending" ? (
          <button type="button" onClick={() => onConfirm(b.id)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF6A00] text-[14px] text-white active:scale-[0.98]">
            {tr("Tasdiqlash")}{" "}<CheckIcon className="size-[18px]" />
          </button>
        ) : (
          <button type="button" onClick={onCheckIn} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF6A00] text-[14px] text-white active:scale-[0.98]">
            {tr("Keldi")}{" "}<CheckCircleIcon className="size-[18px]" />
          </button>
        )}
        {b.status === "pending" && (
          <button type="button" onClick={() => onReject(b.id)} className="h-12 flex-1 rounded-xl border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#475569] active:scale-[0.98] dark:border-[#2C2C2C] dark:bg-[#2C2C2C] dark:text-white">
            {tr("Bekor qilish")}
          </button>
        )}
      </div>
    </article>
  );
}

/** Buyurtma jarayonda (Figma 3317:13240) */
function InProgressCard({ b, onCheckOut }: { b: BookingListItem; onCheckOut: (id: number) => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <article className="overflow-hidden rounded-xl border border-[#F1F5F9] bg-white dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
      <TableHead b={b} border />
      <div className="flex flex-col gap-4 p-4">
        <p className="flex items-center gap-4 text-[14px] text-[#334155] dark:text-white">
          <span className="flex items-center gap-1.5"><GroupIcon className="size-[18px] text-[#94A3B8] dark:text-white" />{b.guests_count}{" "}{tr("kishi")}</span>
          <span className="text-[#94A3B8]">{b.booking_date.split("-").reverse().join(".")}</span>
        </p>
        <CateringLine b={b} inset={false} />
        <Total b={b} inset={false} />
        <button type="button" onClick={() => setAsk(true)} className="flex h-12 items-center justify-center gap-2 rounded-lg bg-[#FF6A00] text-[14px] text-white active:scale-[0.98]">
          {tr("Yakunlash")}{" "}<CheckIcon className="size-[18px]" />
        </button>
      </div>
      {ask && (
        <FinishDialog
          onClose={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false);
            onCheckOut(b.id);
          }}
        />
      )}
    </article>
  );
}

/** "Buyurtmani yakunlaysizmi?" tasdig'i. Chek chop etilmaydi (API'da yo'q), shuning uchun matnda ham yo'q */
function FinishDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[60] mx-auto flex max-w-md items-center justify-center bg-black/60 px-[27px]" onClick={onClose}>
      <div role="alertdialog" aria-modal="true" aria-label={tr("Buyurtmani yakunlaysizmi?")} onClick={(e) => e.stopPropagation()} className="flex w-full max-w-[339px] flex-col items-center rounded-2xl bg-white px-6 pt-6 pb-3 text-center dark:bg-[#3B3B3B]">
        <span className="grid size-[78px] place-items-center rounded-full bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#2C2C2C] dark:text-white">
          <svg viewBox="0 0 24 24" className="size-9" fill="currentColor" aria-hidden="true"><path d="M19.5 3.5 18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2v14H3v3c0 1.66 1.34 3 3 3h12c1.66 0 3-1.34 3-3V2l-1.5 1.5zM19 19c0 .55-.45 1-1 1s-1-.45-1-1v-3H8V5h11v14zM9 7h6v2H9zm7 0h2v2h-2zM9 10h6v2H9zm7 0h2v2h-2z" /></svg>
        </span>
        <h2 className="mt-5 text-[20px] font-bold text-[#0F172A] dark:text-white">{tr("Buyurtmani yakunlaysizmi?")}</h2>
        <p className="mt-6 max-w-[240px] text-[15px] leading-[18px] text-[#64748B] dark:text-white">{tr("Mijoz tashrifi yakunlanadi va stol bo‘shaydi.")}</p>
        <button type="button" onClick={onConfirm} className="mt-8 flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF6A00] text-[16px] font-medium text-white active:scale-[0.99]">
          {tr("Ha, yakunlash")}{" "}<CheckIcon className="size-5" />
        </button>
        <button type="button" onClick={onClose} className="mt-2 h-[52px] w-full text-[16px] font-medium text-[#475569] dark:text-white">
          {tr("Bekor qilish")}
        </button>
      </div>
    </div>,
    document.body
  );
}

const TABLE_SIZES = ["2", "4", "6", "8", "10"];

/** Stollar sonini sig'im bo'yicha kiritish (bir marta, stollar yo'q paytda: server ularni raqamlangan stollarga yoyadi) */
function TableCountsSheet({ onClose, onSubmit }: { onClose: () => void; onSubmit: (counts: Record<string, number>) => Promise<boolean> }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const counts = Object.fromEntries(TABLE_SIZES.map((s) => [s, Number(values[s] || 0)]).filter(([, n]) => Number(n) > 0)) as Record<string, number>;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return createPortal(
    <div className="fixed inset-0 z-[70] mx-auto flex max-w-md flex-col overflow-y-auto bg-white px-[18px] pt-[calc(var(--tg-safe-top)+24px)] pb-[max(24px,var(--tg-safe-bottom))] text-left dark:bg-[#2C2C2C]">
      <button type="button" onClick={onClose} aria-label={tr("Orqaga")} className="flex items-center gap-2.5 text-black dark:text-white">
        <BackIosIcon className="size-7" />
        <span className="text-[24px] font-bold">{tr("Stollar soni")}</span>
      </button>
      <p className="mt-3 max-w-[260px] text-[16px] text-black dark:text-white">{tr("Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!")}</p>
      <div className="mt-10 flex flex-col gap-5">
        {TABLE_SIZES.map((s) => (
          <label key={s} className="flex flex-col gap-3">
            <span className="text-[16px] font-semibold text-black dark:text-white">{tr("{0} kishilik stollar soni", s === "10" ? "10+" : s)}</span>
            <input
              inputMode="numeric"
              value={values[s] ?? ""}
              onChange={(e) => setValues((p) => ({ ...p, [s]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
              placeholder="0"
              className="h-[55px] w-full rounded-lg border border-[#D0D5DD] bg-white px-4 text-[20px] text-black outline-none focus:border-[#E85102] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white dark:placeholder:text-[#8D8D8D]"
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={total === 0 || busy}
        onClick={async () => {
          setBusy(true);
          const ok = await onSubmit(counts);
          setBusy(false);
          if (ok) onClose();
        }}
        className="mt-10 h-14 w-full shrink-0 rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40"
      >
        {tr("Tasdiqlash")}
      </button>
    </div>,
    document.body
  );
}

/** Sana tanlash (Figma 3223:9156): qoraytirilgan fon, oq kalendar, pastda "Izlash" */
const MON_SHORT = [tr("Yan"), tr("Fev"), tr("Mar"), tr("Apr"), tr("May"), tr("Iyun"), tr("Iyul"), tr("Avg"), tr("Sen"), tr("Okt"), tr("Noy"), tr("Dek")];
const WD_SHORT = [tr("YAK"), tr("DU"), tr("SE"), tr("CHO"), tr("PAY"), tr("JU"), tr("SHA")];
function DatePickerSheet({ initial, onClose, onPick }: { initial: string; onClose: () => void; onPick: (iso: string) => void }) {
  const [y0, m0] = initial.split("-").map(Number);
  const [view, setView] = useState({ y: y0, m: m0 - 1 });
  const [sel, setSel] = useState(initial);
  const first = new Date(view.y, view.m, 1);
  const start = new Date(view.y, view.m, 1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const rows = cells[35].getMonth() === view.m ? 6 : 5;
  const today = isoDay(new Date());
  const shift = (k: number) => setView((v) => ({ y: new Date(v.y, v.m + k, 1).getFullYear(), m: new Date(v.y, v.m + k, 1).getMonth() }));
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/60 px-[10px]" onClick={onClose}>
      <div role="dialog" aria-label={tr("Sana tanlash")} className="w-full max-w-[373px] rounded-[17px] bg-white p-[14px] shadow-xl dark:bg-[#3B3B3B]" onClick={(e) => e.stopPropagation()}>
        <div className="flex h-[51px] items-center justify-between">
          <span className="text-[18px] font-medium text-[#FF6A00] dark:text-white">{MON_SHORT[view.m]} {view.y}</span>
          <span className="flex gap-2 text-[#FF6A00] dark:text-white">
            <button type="button" aria-label={tr("Oldingi oy")} onClick={() => shift(-1)} className="grid size-[35px] place-items-center"><ChevronLeftIcon className="size-6" /></button>
            <button type="button" aria-label={tr("Keyingi oy")} onClick={() => shift(1)} className="grid size-[35px] place-items-center"><ChevronRightIcon className="size-6" /></button>
          </span>
        </div>
        <div className="grid grid-cols-7 text-center text-[13px] font-medium text-[#C6C6C6] dark:text-[#8D8D8D]">
          {WD_SHORT.map((w) => <span key={w}>{w}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-y-[9px] py-[9px]">
          {cells.slice(0, rows * 7).map((d) => {
            const iso = isoDay(d);
            const out = d.getMonth() !== view.m;
            const on = iso === sel;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSel(iso)}
                className={`mx-auto grid size-[37px] place-items-center rounded-full text-[18px] tabular-nums ${
                  on ? "bg-[#FF6A00] font-medium text-white" : out ? "text-[#919191]" : iso === today ? "font-semibold text-[#FF6A00] dark:bg-[#9F9F9F] dark:text-white" : "text-black dark:text-white"
                }`}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" onClick={(e) => { e.stopPropagation(); onPick(sel); }} className="mt-6 h-14 w-full max-w-[357px] rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] active:scale-[0.98]">
        {tr("Izlash")}
      </button>
    </div>,
    document.body
  );
}
