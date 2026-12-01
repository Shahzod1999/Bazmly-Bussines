"use client";

// Stol kartasi, izoh va zona tugmalari: "Buyurtmalar → Stollar" (Figma 3318:13758) va ofitsiant buyurtmasida stol tanlash
import { tr } from "@/lib/i18n";
import type { TableBoardRow, VenueZoneRead } from "@/lib/api";
import { CheckCircleIcon, GroupIcon, PaymentsIcon, PersonIcon, TableIcon } from "./icons";

type TableState = "bosh" | "jarayonda" | "yetkazildi" | "tolov" | "yakunlangan";
const TABLE_STYLE: Record<TableState, { label: string; card: string; chip: string; foot: string; num: string }> = {
  bosh: { label: tr("Bo‘sh"), card: "border border-[#F1F5F9] dark:border-[#474747]", chip: "bg-[#F1F5F9] text-[#64748B] dark:bg-[#2C2C2C] dark:text-white", foot: "text-[#94A3B8] dark:text-white", num: "text-[#1E293B]" },
  jarayonda: { label: tr("Jarayonda"), card: "border border-[#F1F5F9] border-l-4 border-l-[#FF6A00] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#FF6A00] dark:text-white", foot: "text-[#FF6A00] dark:text-white", num: "text-[#0F172A]" },
  yetkazildi: { label: tr("Yetkazildi"), card: "border border-[#F1F5F9] border-l-4 border-l-[#4CCAA0] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#ECFDF5] text-[#10B981] dark:bg-[#059669] dark:text-white", foot: "text-[#64748B] dark:text-white", num: "text-[#0F172A]" },
  tolov: { label: tr("To‘lov"), card: "border border-[#F1F5F9] border-l-4 border-l-[#3B82F6] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#EFF6FF] text-[#3B82F6] dark:bg-[#2563EB] dark:text-white", foot: "text-[#64748B] dark:text-white", num: "text-[#0F172A]" },
  yakunlangan: { label: tr("Yakunlangan"), card: "border border-[#F1F5F9] border-l-4 border-l-[#4CCAA0] dark:border-y-[#474747] dark:border-r-[#474747]", chip: "bg-[#ECFDF5] text-[#10B981] dark:bg-[#059669] dark:text-white", foot: "text-[#64748B] dark:text-white", num: "text-[#0F172A]" },
};

const STATE_OF: Record<string, TableState> = { open: "jarayonda", in_progress: "jarayonda", served: "yetkazildi", awaiting_payment: "tolov", completed: "yakunlangan", cancelled: "bosh" };
/** Chek statusi → stol holati. Noma'lum status bo'sh deb ko'rsatilmaydi: ustiga yangi chek ochilib ketmasin */
export const tableState = (row: TableBoardRow): TableState => (row.order ? STATE_OF[row.order.status] ?? "jarayonda" : "bosh");
/** Stolda yopilmagan chek bor (taom shu chekka qo'shiladi) */
export const isOpenCheck = (row: TableBoardRow) => {
  const st = tableState(row);
  return !!row.order && st !== "bosh" && st !== "yakunlangan";
};

export function TableLegend() {
  return (
    <p className="-mx-[11px] flex items-center justify-between gap-2 whitespace-nowrap text-[clamp(11px,3.55vw,14px)] font-medium min-[393px]:justify-start min-[393px]:gap-3 text-black dark:text-white">
      <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#FF6A00]" />{tr("Buyurtma jarayonda")}</span>
      <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#696969] dark:bg-white" />{tr("Bo‘sh")}</span>
      <span className="flex items-center gap-1"><i className="size-2 rounded-full bg-[#39CC3F]" />{tr("Buyurtma yetkazildi")}</span>
    </p>
  );
}

export function ZoneChips({ zones, zone, onZone }: { zones: VenueZoneRead[]; zone: number | "all"; onZone: (z: number | "all") => void }) {
  const zoneChips: { id: number | "all"; name: string }[] = [{ id: "all", name: tr("Umumiy") }, ...[...zones].sort((a, b) => a.sort_order - b.sort_order)];
  return (
    <div role="group" aria-label={tr("Zona")} className="-mx-6 mt-5 flex gap-3 overflow-x-auto px-6 scrollbar-none">
      {zoneChips.map((z) => (
        <button
          key={z.id}
          type="button"
          aria-pressed={zone === z.id}
          onClick={() => onZone(z.id)}
          className={`h-[38px] shrink-0 rounded-full border px-5 text-[14px] font-medium transition-colors ${
            zone === z.id ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" : "border-[#E2E8F0] bg-white text-black dark:border-[#5C5C5C] dark:bg-transparent dark:text-white"
          }`}
        >
          {z.name}
        </button>
      ))}
    </div>
  );
}

/** `onPick` bo'lsa, karta bosiladi */
export function TableCard({ row, onPick, disabled = false }: { row: TableBoardRow; onPick?: () => void; disabled?: boolean }) {
  const st = tableState(row);
  const s = TABLE_STYLE[st];
  const opened = row.order ? new Date(row.order.opened_at) : null;
  return (
    <li className={`relative flex h-[170px] flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-[#474747] ${s.card} ${disabled ? "opacity-50" : ""}`}>
      <div className="flex h-6 items-center justify-between">
        <span className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${s.chip}`}>{s.label}</span>
        {st === "bosh" && <TableIcon className="size-6 text-[#CBD5E1] dark:text-[#8D8D8D]" />}
        {st === "jarayonda" && opened && (
          <span className="text-[12px] font-medium text-[#94A3B8] tabular-nums dark:text-white">
            {String(opened.getHours()).padStart(2, "0")}:{String(opened.getMinutes()).padStart(2, "0")}
          </span>
        )}
        {st === "tolov" && <PaymentsIcon className="size-6 text-[#3B82F6]" />}
        {(st === "yakunlangan" || st === "yetkazildi") && <CheckCircleIcon className="size-6 text-[#10B981]" />}
      </div>
      <div className="flex h-14 items-center justify-center">
        <span className={`text-[36px] font-bold tabular-nums dark:text-white ${s.num}`}>{String(row.number).padStart(2, "0")}</span>
      </div>
      <div className={`flex items-center justify-center gap-1 text-[14px] font-medium ${s.foot}`}>
        {st === "bosh" ? <PersonIcon className="size-[18px]" /> : <GroupIcon className="size-[18px]" />}
        {row.seats}{" "}{tr("kishilik stol")}
      </div>
      {onPick && <button type="button" onClick={onPick} aria-label={`${tr("Stol {0}", String(row.number).padStart(2, "0"))}, ${s.label}`} className="absolute inset-0 rounded-2xl active:bg-black/5 dark:active:bg-white/5" />}
    </li>
  );
}
