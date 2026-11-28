"use client";

// Figma (hamkor, telefon): "Buyurtmalar" 3318:13758 (Stollar) va 3188:8496 (Barcha buyurtmalar).
// Ma'lumot backend'dan: bronlar (/venue/bookings) va stollar taxtasi (/venue/orders/table-board).
import { useMemo, useState } from "react";
import { Loader2, QrCode } from "lucide-react";
import type { BookingListItem, TableBoardRow, VenueZoneRead } from "@/lib/api";
import { CheckCircleIcon, GroupIcon, PaymentsIcon, PersonIcon, ScheduleIcon, TableIcon } from "./icons";

type Tab = "stollar" | "barcha" | "kutilmoqda" | "jarayonda" | "yakunlandi";
type Day = "bugun" | "ertaga" | "barchasi";

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
const WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hhmm = (t: string) => t.slice(0, 5);
const uzs = (v: string | number) => {
  const n = Math.round(Number(v) || 0);
  return n ? `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} UZS` : "—";
};

const BOOKING_CHIP: Record<string, { label: string; cls: string; circle: string }> = {
  pending: { label: "Yangi", cls: "bg-[#FEF3C7] text-[#D97706]", circle: "bg-[#FEF3C7] text-[#D97706]" },
  confirmed: { label: "Tasdiqlangan", cls: "bg-[#FFF0E5] text-[#FF6A00]", circle: "bg-[#FFF0E5] text-[#FF6A00]" },
  checked_in: { label: "Keldi", cls: "bg-[#DCFCE7] text-[#16A34A]", circle: "bg-[#DCFCE7] text-[#16A34A]" },
  completed: { label: "Yakunlandi", cls: "bg-[#EFF6FF] text-[#2563EB]", circle: "bg-[#EFF6FF] text-[#2563EB]" },
};

const chip = (on: boolean, blue = false) =>
  `flex h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-5 text-[14px] font-medium transition-colors ${
    on ? (blue ? "border-[#EFF6FF] bg-[#EFF6FF] text-[#2563EB]" : "border-[#FFF0E5] bg-[#FFF0E5] text-[#FF6A00]") : "border-[#E2E8F0] bg-white text-black"
  }`;
const Count = ({ n, blue = false }: { n: number; blue?: boolean }) => (
  <span className={`grid h-[19px] min-w-[19px] place-items-center rounded-full px-1.5 text-[12px] font-medium text-white ${blue ? "bg-[#3B82F6]" : "bg-[#FF6A00]"}`}>{n}</span>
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
}: {
  bookings: BookingListItem[];
  tableBoard: TableBoardRow[];
  zones: VenueZoneRead[];
  loading: boolean;
  onConfirm: (id: number) => void;
  onReject: (id: number) => void;
  onCheckIn: () => void;
  onCheckOut: (id: number) => void;
  onGenerateTables: () => void;
}) {
  const [tab, setTab] = useState<Tab>("stollar");
  const [day, setDay] = useState<Day>("bugun");
  const now = useMemo(() => new Date(), []);
  const today = isoDay(now);
  const tomorrow = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  const live = bookings.filter((b) => b.status !== "cancelled" && b.status !== "rejected" && b.status !== "no_show");
  const ofDay = live.filter((b) => (day === "barchasi" ? true : b.booking_date === (day === "bugun" ? today : tomorrow)));
  const lists: Record<Exclude<Tab, "stollar">, BookingListItem[]> = {
    barcha: ofDay,
    kutilmoqda: ofDay.filter((b) => b.status === "pending" || b.status === "confirmed"),
    jarayonda: ofDay.filter((b) => b.status === "checked_in"),
    yakunlandi: ofDay.filter((b) => b.status === "completed"),
  };
  const TABS: { id: Tab; label: string; n?: number; blue?: boolean }[] = [
    { id: "stollar", label: "Stollar" },
    { id: "barcha", label: "Barcha Buyurtmalar", n: lists.barcha.length },
    { id: "kutilmoqda", label: "Kelishi kutilmoqda", n: lists.kutilmoqda.length },
    { id: "jarayonda", label: "Buyurtma Jarayonda", n: lists.jarayonda.length },
    { id: "yakunlandi", label: "Yakunlandi", n: lists.yakunlandi.length, blue: true },
  ];

  return (
    <div className="flex flex-col pb-[calc(110px+env(safe-area-inset-bottom))] font-sans text-left animate-fade-in">
      {/* Sarlavha (Figma "header": p8/20, oraliq 16) */}
      <div className="flex flex-col gap-4 px-5 pt-[22px]">
        <div className="flex h-[49px] items-center justify-between">
          <h1 className="text-[20px] font-bold text-[#0F172A] dark:text-white">Buyurtmalar</h1>
          <button
            type="button"
            onClick={onCheckIn}
            aria-label="QR check-in"
            className="grid h-[49px] w-[42px] place-items-center rounded-full border border-[#F1F5F9] bg-white text-[#FF6A00] active:scale-95 dark:border-white/10 dark:bg-white/5"
          >
            <QrCode className="size-6" />
          </button>
        </div>
        <p className="text-[14px] font-medium text-[#64748B]">
          {day === "barchasi" ? "Barcha kunlar" : (() => {
            const d = day === "bugun" ? now : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WEEKDAYS[d.getDay()]}`;
          })()}
        </p>

        {tab !== "stollar" && (
          <div role="group" aria-label="Kun" className="flex h-[46px] rounded-xl border border-[#F1F5F9] bg-white p-1 dark:border-white/10 dark:bg-white/5">
            {(["bugun", "ertaga", "barchasi"] as Day[]).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={day === d}
                onClick={() => setDay(d)}
                className={`h-9 flex-1 rounded-lg text-[14px] capitalize transition-colors ${day === d ? "bg-[#FF6A00] text-white" : "font-medium text-[#64748B]"}`}
              >
                {d === "bugun" ? "Bugun" : d === "ertaga" ? "Ertaga" : "Barchasi"}
              </button>
            ))}
          </div>
        )}

        <div role="tablist" aria-label="Bo‘lim" className="-mx-5 flex gap-3 overflow-x-auto px-5 scrollbar-none">
          {TABS.map((t) => (
            <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={chip(tab === t.id, t.blue)}>
              {t.label}
              {t.n !== undefined && <Count n={t.n} blue={t.blue} />}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="size-8 animate-spin text-[#FF6A00]" />
        </div>
      ) : tab === "stollar" ? (
        <TablesView board={tableBoard} zones={zones} onGenerate={onGenerateTables} />
      ) : (
        <div className="mt-[10px] flex flex-col gap-[10px] px-[19px]">
          {lists[tab].length === 0 ? (
            <p className="py-10 text-center text-[14px] text-[#94A3B8]">Bu bo‘limda buyurtmalar yo‘q</p>
          ) : (
            lists[tab].map((b) => (
              <BookingCard key={b.id} b={b} onConfirm={onConfirm} onReject={onReject} onCheckIn={onCheckIn} onCheckOut={onCheckOut} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

type TableState = "bosh" | "jarayonda" | "tolov" | "yakunlangan";
const TABLE_STYLE: Record<TableState, { label: string; card: string; chip: string; foot: string; num: string }> = {
  bosh: { label: "Bo‘sh", card: "border border-[#F1F5F9]", chip: "bg-[#F1F5F9] text-[#64748B]", foot: "text-[#94A3B8]", num: "text-[#1E293B]" },
  jarayonda: { label: "Jarayonda", card: "border border-[#F1F5F9] border-l-4 border-l-[#FF6A00]", chip: "bg-[#FFF0E5] text-[#FF6A00]", foot: "text-[#FF6A00]", num: "text-[#0F172A]" },
  tolov: { label: "To‘lov", card: "border border-[#F1F5F9] border-l-4 border-l-[#3B82F6]", chip: "bg-[#EFF6FF] text-[#3B82F6]", foot: "text-[#64748B]", num: "text-[#0F172A]" },
  yakunlangan: { label: "Yakunlangan", card: "border border-[#F1F5F9] border-l-4 border-l-[#4CCAA0]", chip: "bg-[#ECFDF5] text-[#10B981]", foot: "text-[#64748B]", num: "text-[#0F172A]" },
};

function TablesView({ board, zones, onGenerate }: { board: TableBoardRow[]; zones: VenueZoneRead[]; onGenerate: () => void }) {
  // Figma: "Umumiy" + muassasa zonalari (Tashqari / Ichkari ...); faol — #FFF0E5, chegara #FFE1CC
  const [zone, setZone] = useState<number | "all">("all");
  const shown = zone === "all" ? board : board.filter((r) => r.zone_id === zone);
  const zoneChips: { id: number | "all"; name: string }[] = [{ id: "all", name: "Umumiy" }, ...[...zones].sort((a, b) => a.sort_order - b.sort_order)];
  return (
    <div className="mt-5 px-6">
      {/* Izoh: bitta qator, 8px nuqtalar, 14/Medium */}
      <p className="-mx-[11px] flex items-center gap-3 whitespace-nowrap text-[14px] font-medium text-black dark:text-white">
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#FF6A00]" />Buyurtma jarayonda</span>
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#696969]" />Bo‘sh</span>
        <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#39CC3F]" />Buyurtma yetkazildi</span>
      </p>

      {zones.length > 0 && (
        <div role="group" aria-label="Zona" className="-mx-6 mt-5 flex gap-3 overflow-x-auto px-6 scrollbar-none">
          {zoneChips.map((z) => (
            <button
              key={z.id}
              type="button"
              aria-pressed={zone === z.id}
              onClick={() => setZone(z.id)}
              className={`h-[38px] shrink-0 rounded-full border px-5 text-[14px] font-medium transition-colors ${
                zone === z.id ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00]" : "border-[#E2E8F0] bg-white text-black dark:bg-white/5 dark:text-white"
              }`}
            >
              {z.name}
            </button>
          ))}
        </div>
      )}

      {board.length === 0 ? (
        <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] px-6 py-10 text-center">
          <TableIcon className="size-8 text-[#CBD5E1]" />
          <p className="text-[14px] font-medium text-[#0F172A] dark:text-white">Stollar hali kiritilmagan</p>
          <button type="button" onClick={onGenerate} className="h-11 rounded-lg bg-[#FF6A00] px-5 text-[14px] font-medium text-white active:scale-95">
            8 ta stol yaratish
          </button>
        </div>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-x-[28px] gap-y-5">
          {shown.map((row) => {
            const st: TableState = !row.order ? "bosh" : row.order.status === "open" ? "jarayonda" : row.order.status === "paid" ? "tolov" : row.order.status === "closed" ? "yakunlangan" : "bosh";
            const s = TABLE_STYLE[st];
            const opened = row.order ? new Date(row.order.opened_at) : null;
            return (
              <li key={row.table_id} className={`flex h-[170px] flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-white/5 ${s.card}`}>
                <div className="flex h-6 items-center justify-between">
                  <span className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${s.chip}`}>{s.label}</span>
                  {st === "bosh" && <TableIcon className="size-6 text-[#CBD5E1]" />}
                  {st === "jarayonda" && opened && (
                    <span className="text-[12px] font-medium text-[#94A3B8] tabular-nums">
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
                  {row.seats} kishilik stol
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function BookingCard({
  b,
  onConfirm,
  onReject,
  onCheckIn,
  onCheckOut,
}: {
  b: BookingListItem;
  onConfirm: (id: number) => void;
  onReject: (id: number) => void;
  onCheckIn: () => void;
  onCheckOut: (id: number) => void;
}) {
  const c = BOOKING_CHIP[b.status] ?? BOOKING_CHIP.pending;
  return (
    <article className="relative overflow-hidden rounded-2xl border border-[#F4F7FA] bg-[#F9FBFD] dark:border-white/5 dark:bg-white/5">
      {b.status === "checked_in" && <span className="absolute left-0 top-[73px] h-32 w-1 bg-[#22C55E]" aria-hidden="true" />}
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3">
          <span className={`grid size-10 place-items-center rounded-full text-[18px] font-bold ${c.circle}`}>{b.table_number ?? "—"}</span>
          <div className="leading-tight">
            <p className="text-[16px] font-bold text-[#0F172A] dark:text-white">{b.table_number ? `Stol ${b.table_number}` : b.kind === "hall" ? "Zal" : "Stol"}</p>
            <p className="text-[12px] text-[#64748B]">Bron #{b.id}</p>
          </div>
        </div>
        <span className={`rounded px-2 py-1 text-[12px] font-medium ${c.cls}`}>{c.label}</span>
      </div>

      <div className="flex flex-col gap-1 px-4 pl-6">
        <p className="text-[20px] font-bold text-[#1E293B] dark:text-white">{b.guests_count} kishilik bron</p>
        <p className="flex items-center gap-2 text-[14px] text-[#475569] dark:text-white/70">
          <ScheduleIcon className="size-4 text-black dark:text-white" />
          <span className="tabular-nums">{hhmm(b.start_time)}</span>
          <span className="text-[#94A3B8]">· {b.booking_date.split("-").reverse().join(".")}</span>
        </p>
      </div>
      <div className="mt-3 flex items-center gap-4 px-4 pl-6 text-[14px] text-[#64748B]">
        <span className="flex items-center gap-1.5"><GroupIcon className="size-[18px]" />{b.guests_count} kishi</span>
        {b.table_number && <span className="flex items-center gap-1.5"><TableIcon className="size-[18px]" />Stol {String(b.table_number).padStart(2, "0")}</span>}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] px-4 pt-3 pb-4 dark:border-white/10">
        <span className="text-[14px] font-medium text-[#64748B]">Jami summa:</span>
        <span className="text-[20px] font-bold text-[#0F172A] dark:text-white">{uzs(b.total_amount)}</span>
      </div>

      {(b.status === "pending" || b.status === "confirmed" || b.status === "checked_in") && (
        <div className="flex gap-2.5 px-4 pb-4">
          {b.status === "pending" && (
            <>
              <button type="button" onClick={() => onReject(b.id)} className="h-11 flex-1 rounded-lg border border-[#FF6A00] bg-white text-[15px] text-[#FF6A00] active:scale-[0.98]">
                Rad etish
              </button>
              <button type="button" onClick={() => onConfirm(b.id)} className="h-11 flex-1 rounded-lg bg-[#FF6A00] text-[15px] text-white active:scale-[0.98]">
                Tasdiqlash
              </button>
            </>
          )}
          {b.status === "confirmed" && (
            <button type="button" onClick={onCheckIn} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-[#FF6A00] bg-white text-[15px] text-[#FF6A00] active:scale-[0.98]">
              <QrCode className="size-4" /> QR orqali kiritish
            </button>
          )}
          {b.status === "checked_in" && (
            <button type="button" onClick={() => onCheckOut(b.id)} className="h-11 flex-1 rounded-lg bg-[#FF6A00] text-[15px] text-white active:scale-[0.98]">
              Tashrifni yakunlash
            </button>
          )}
        </div>
      )}
    </article>
  );
}
