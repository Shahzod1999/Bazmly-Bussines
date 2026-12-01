"use client";

// Ofitsiant buyurtmasi: Menyu ("+" va son) → stol tanlash → tasdiqlash. Figma (hamkor, telefon, dark): "Menyu" va "Buyurtmalar".
// API: /venue/orders/table-board, POST /venue/orders (stol ochish), POST /venue/orders/{id}/items.
import { tr } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { isApiError, orderService, partnerService, type MenuItemListItem, type MenuItemRead, type OrderDetailRead, type TableBoardRow, type VenueZoneRead } from "@/lib/api";
import { BackIosIcon, CheckIcon, TableIcon } from "./icons";
import { TableCard, TableLegend, ZoneChips, isOpenCheck, tableState } from "./table-card";

export type CartLine = { itemId: number; variantId: number | null; name: string; variantName: string | null; price: number; qty: number };
export const MAX_QTY = 99;

export const money = (n: number) => tr("{0} so‘m", Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " "));
const total = (cart: CartLine[]) => cart.reduce((s, l) => s + l.price * l.qty, 0);
const UNSURE_TEXT = tr("Javob kelmadi. Yana bossangiz, avval chek tekshiriladi va taomlar ikki marta yozilmaydi.");
const twoDigits = (n: number) => String(n).padStart(2, "0");

/** Savatdagi qator sonini o'zgartiradi; 0 bo'lsa qator o'chadi */
export function changeQty(cart: CartLine[], line: Omit<CartLine, "qty">, delta: number): CartLine[] {
  const i = cart.findIndex((l) => l.itemId === line.itemId && l.variantId === line.variantId);
  const qty = Math.min(MAX_QTY, (i < 0 ? 0 : cart[i].qty) + delta);
  if (i < 0) return qty > 0 ? [...cart, { ...line, qty }] : cart;
  return qty > 0 ? cart.map((l, k) => (k === i ? { ...l, qty } : l)) : cart.filter((_, k) => k !== i);
}

export function Stepper({ qty, name, onChange, className = "" }: { qty: number; name: string; onChange: (delta: number) => void; className?: string }) {
  const btn = "grid h-full w-11 place-items-center pb-1 text-[26px] leading-none active:opacity-60 disabled:opacity-30";
  return (
    <div className={`flex h-[45px] items-center justify-between rounded-full bg-white text-black ${className}`}>
      <button type="button" onClick={() => onChange(-1)} aria-label={tr("{0} — kamaytirish", name)} className={btn}>−</button>
      <span className="min-w-6 text-center text-[20px] font-medium tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" disabled={qty >= MAX_QTY} onClick={() => onChange(1)} aria-label={tr("{0} — ko‘paytirish", name)} className={btn}>+</button>
    </div>
  );
}

/** Porsiyali taom: qaysi porsiyadan nechta */
export function VariantSheet({ item, venueId, cart, onCart, onClose }: { item: MenuItemListItem; venueId: number; cart: CartLine[]; onCart: (fn: (prev: CartLine[]) => CartLine[]) => void; onClose: () => void }) {
  const [detail, setDetail] = useState<MenuItemRead | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    partnerService
      .getMenuItem(item.id, venueId)
      .then((d) => alive && setDetail(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [item.id, venueId]);
  const variants = (detail?.variants ?? []).filter((v) => v.is_active).sort((a, b) => a.sort_order - b.sort_order);
  return createPortal(
    <div className="fixed inset-0 z-[70] mx-auto flex max-w-md items-end bg-black/60" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={item.name} onClick={(e) => e.stopPropagation()} className="flex max-h-[80%] w-full flex-col rounded-t-[32px] bg-white px-[18px] pt-6 pb-[calc(24px+var(--tg-safe-bottom))] text-left dark:bg-[#3B3B3B]">
        <h2 className="text-[20px] font-bold text-black dark:text-white">{item.name}</h2>
        <div className="mt-4 flex min-h-[60px] flex-col gap-3 overflow-y-auto">
          {failed ? (
            <p role="alert" className="text-[14px] text-[#EF4444]">{tr("Taom ma’lumotini yuklab bo‘lmadi")}</p>
          ) : (
            detail &&
            (variants.length === 0 ? (
              <p className="text-[14px] text-[#646464] dark:text-white">{tr("Bu taomda porsiya kiritilmagan")}</p>
            ) : (
              variants.map((v) => {
                const line = { itemId: item.id, variantId: v.id, name: item.name, variantName: v.name, price: Number(v.effective_price) || 0 };
                const qty = cart.find((l) => l.itemId === item.id && l.variantId === v.id)?.qty ?? 0;
                return (
                  <div key={v.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[16px] font-medium text-black dark:text-white">{v.name}</span>
                      <span className="text-[14px] text-[#646464] dark:text-white/70">{money(line.price)}</span>
                    </span>
                    {qty > 0 ? (
                      <Stepper qty={qty} name={`${item.name} ${v.name}`} onChange={(d) => onCart((p) => changeQty(p, line, d))} className="w-[130px] shrink-0 border border-[#E2E8F0] dark:border-white" />
                    ) : (
                      <button type="button" onClick={() => onCart((p) => changeQty(p, line, 1))} aria-label={tr("{0} — buyurtmaga qo‘shish", `${item.name} ${v.name}`)} className="grid size-[45px] shrink-0 place-items-center rounded-full border border-[#E2E8F0] bg-white text-[26px] leading-none text-black active:scale-95 dark:border-white">+</button>
                    )}
                  </div>
                );
              })
            ))
          )}
        </div>
        <button type="button" onClick={onClose} className="mt-5 h-14 shrink-0 rounded-[20px] bg-[#FF6A00] text-[20px] font-medium text-white active:scale-[0.99]">{tr("Tayyor")}</button>
      </div>
    </div>,
    document.body
  );
}

/** Yuborilgan qatorlar chekda (avval bo'lmagan qatorlar orasida) bormi: javob yo'qolganda takror yuborib qo'ymaslik uchun */
function linesArrived(detail: OrderDetailRead, before: Set<number>, cart: CartLine[]): boolean {
  const fresh = detail.items.filter((i) => !before.has(i.id));
  return cart.every((l) => fresh.filter((i) => i.menu_item_id === l.itemId && (i.variant_id ?? null) === l.variantId).reduce((s, i) => s + i.quantity, 0) >= l.qty);
}

type Done = { number: number; table: number; total: string };

export function OrderFlow({ venueId, cart, onCart, onClose, onSent }: { venueId: number; cart: CartLine[]; onCart: (fn: (prev: CartLine[]) => CartLine[]) => void; onClose: () => void; onSent: () => void }) {
  const [board, setBoard] = useState<TableBoardRow[] | null>(null);
  const [zones, setZones] = useState<VenueZoneRead[]>([]);
  const [zone, setZone] = useState<number | "all">("all");
  const [loadError, setLoadError] = useState(false);
  const [tableId, setTableId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  /** Yuborish noaniq tugagan: chek holati tekshirilmaguncha takror yuborilmaydi */
  const [unsure, setUnsure] = useState<{ orderId: number; before: number[] } | null>(null);

  const loadBoard = useCallback(async () => {
    try {
      const rows = await orderService.getTableBoard(venueId);
      setBoard(rows);
      setLoadError(false);
      return rows;
    } catch {
      setLoadError(true);
      return null;
    }
  }, [venueId]);
  useEffect(() => {
    let alive = true;
    orderService
      .getTableBoard(venueId)
      .then((rows) => alive && setBoard(rows))
      .catch(() => alive && setLoadError(true));
    partnerService.listZones(venueId).then(setZones).catch(() => setZones([]));
    return () => {
      alive = false;
    };
  }, [venueId]);

  const row = board?.find((r) => r.table_id === tableId) ?? null;
  const check = row && isOpenCheck(row) ? row.order : null;

  const back = () => {
    if (busy) return;
    // Natija noma'lum: chiqib ketilsa, taomlar ikkinchi marta yuborilishi mumkin
    if (unsure) return setError(UNSURE_TEXT);
    setError("");
    if (row) {
      setTableId(null);
      loadBoard();
    } else onClose();
  };

  const finish = async (orderId: number, table: number, detail?: OrderDetailRead) => {
    const d = detail ?? (await orderService.getOrderDetail(orderId, venueId).catch(() => null));
    setUnsure(null);
    onSent();
    setDone({ number: d?.order.order_number ?? 0, table, total: d?.order.total_amount ?? "" });
  };

  const submit = async () => {
    if (!row || busy || cart.length === 0) return;
    setBusy(true);
    setError("");
    try {
      // Avvalgi yuborishning javobi kelmagan bo'lsa — avval chekni tekshiramiz
      if (unsure) {
        const d = await orderService.getOrderDetail(unsure.orderId, venueId);
        if (linesArrived(d, new Set(unsure.before), cart)) return await finish(unsure.orderId, row.number, d);
        setUnsure(null);
      }
      let orderId = unsure?.orderId ?? check?.id ?? null;
      let before: number[] = [];
      if (orderId !== null) before = (await orderService.getOrderDetail(orderId, venueId)).items.map((i) => i.id);
      else {
        try {
          orderId = (await orderService.openOrder(venueId, { table_id: row.table_id })).id;
        } catch (err) {
          // Stol shu orada ochilgan (409) yoki javob yo'qolgan: taxta yangilanadi, qaror foydalanuvchida
          const rows = isApiError(err) && (err.status === 409 || err.status === 0) ? await loadBoard() : null;
          const now = rows?.find((r) => r.table_id === row.table_id);
          if (now && isOpenCheck(now)) return setError(tr("Bu stol hozirgina ochilgan. Yana bossangiz, taomlar shu stolning chekiga qo‘shiladi."));
          throw err;
        }
      }
      try {
        await orderService.addOrderItems(orderId, cart.map((l) => ({ menu_item_id: l.itemId, variant_id: l.variantId, quantity: l.qty })), venueId);
      } catch (err) {
        if (isApiError(err) && (err.status === 0 || err.status >= 500)) {
          const d = await orderService.getOrderDetail(orderId, venueId).catch(() => null);
          if (!d) {
            setUnsure({ orderId, before });
            return setError(UNSURE_TEXT);
          }
          if (linesArrived(d, new Set(before), cart)) return await finish(orderId, row.number, d);
        }
        if (!check) await loadBoard();
        throw check ? err : new Error(`${err instanceof Error && err.message ? err.message : tr("Taomlar qo‘shilmadi")} ${tr("Stol ochildi, lekin cheki bo‘sh.")}`);
      }
      await finish(orderId, row.number);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : tr("Buyurtmani yuborib bo‘lmadi"));
    } finally {
      setBusy(false);
    }
  };

  const shell = "fixed inset-0 z-[70] mx-auto flex max-w-md flex-col overflow-y-auto bg-white px-[18px] pt-[calc(var(--tg-safe-top)+24px)] pb-[calc(24px+var(--tg-safe-bottom))] text-left dark:bg-[#2C2C2C]";
  const primary = "h-14 w-full shrink-0 rounded-[20px] bg-[#FF6A00] text-[20px] font-medium text-white active:scale-[0.99] disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40";

  if (done)
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label={tr("Buyurtma yuborildi")} className={`${shell} items-center text-center`}>
        <span className="mt-[12dvh] grid size-[110px] shrink-0 place-items-center rounded-full bg-[#22C55E] text-white"><CheckIcon className="size-12" /></span>
        <h2 className="mt-8 text-[28px] font-bold text-black dark:text-white">{tr("Buyurtma yuborildi")}</h2>
        <p className="mt-3 text-[16px] text-[#646464] dark:text-white">
          {tr("Stol {0}", twoDigits(done.table))}
          {done.number > 0 && ` · ${tr("Chek #{0}", done.number)}`}
        </p>
        {done.total && <p className="mt-1 text-[18px] font-semibold text-black dark:text-white">{tr("Chek jami: {0}", money(Number(done.total)))}</p>}
        <button type="button" onClick={onClose} className={`${primary} mt-auto`}>{tr("Menyuga qaytish")}</button>
      </div>,
      document.body
    );

  const header = (title: string) => (
    <button type="button" onClick={back} disabled={busy} aria-label={tr("Orqaga")} className="flex items-center gap-2.5 text-black dark:text-white">
      <BackIosIcon className="size-7" />
      <span className="text-[24px] font-bold">{title}</span>
    </button>
  );

  // ---- Tasdiqlash ----
  if (row)
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label={tr("Stol {0}", twoDigits(row.number))} className={shell}>
        {header(tr("Stol {0}", twoDigits(row.number)))}
        {check && (
          <p className="mt-3 text-[14px] text-[#646464] dark:text-white">{tr("Stolda ochiq chek bor: #{0}, {1}. Taomlar shu chekka qo‘shiladi.", check.order_number, money(Number(check.total_amount)))}</p>
        )}
        <ul aria-busy={busy} className={`mt-6 flex flex-col gap-3 ${busy || unsure ? "pointer-events-none opacity-60" : ""}`}>
          {cart.map((l) => (
            <li key={`${l.itemId}:${l.variantId}`} className="flex items-center justify-between gap-3 rounded-2xl border border-[#F1F5F9] p-4 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-semibold text-black dark:text-white">{l.name}</span>
                <span className="block truncate text-[14px] text-[#646464] dark:text-white/70">{[l.variantName, money(l.price)].filter(Boolean).join(" · ")}</span>
              </span>
              <Stepper qty={l.qty} name={[l.name, l.variantName].filter(Boolean).join(" ")} onChange={(d) => onCart((p) => changeQty(p, l, d))} className="w-[130px] shrink-0 border border-[#E2E8F0] dark:border-white" />
            </li>
          ))}
        </ul>
        {cart.length === 0 && <p className="mt-4 text-center text-[14px] text-[#646464] dark:text-white">{tr("Taom tanlanmagan")}</p>}
        <div className="mt-auto flex flex-col gap-4 pt-6">
          {error && <p role="alert" className="text-center text-[14px] text-[#EF4444]">{error}</p>}
          <p className="flex items-center justify-between text-[18px] font-semibold text-black dark:text-white"><span>{tr("Jami")}</span><span>{money(total(cart))}</span></p>
          <button type="button" onClick={submit} disabled={busy || cart.length === 0} className={primary}>
            {busy ? tr("Yuborilmoqda...") : check ? tr("Chekka qo‘shish") : tr("Buyurtma berish")}
          </button>
        </div>
      </div>,
      document.body
    );

  // ---- Stol tanlash ----
  const shown = (board ?? []).filter((r) => zone === "all" || r.zone_id === zone);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr("Stolni tanlang")} className={shell}>
      {header(tr("Stolni tanlang"))}
      <div className="mt-5 px-1.5">
        <TableLegend />
        {zones.length > 0 && <ZoneChips zones={zones} zone={zone} onZone={setZone} />}
        {loadError && !board ? (
          <div role="alert" className="mt-10 flex flex-col items-center gap-3 text-center text-black dark:text-white">
            <p>{tr("Stollarni yuklab bo‘lmadi")}</p>
            <button type="button" onClick={loadBoard} className="font-semibold text-[#FF6A00]">{tr("Qayta urinish")}</button>
          </div>
        ) : board && board.length === 0 ? (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#E2E8F0] px-6 py-10 text-center dark:border-[#5C5C5C]">
            <TableIcon className="size-8 text-[#CBD5E1]" />
            <p className="text-[14px] font-medium text-[#0F172A] dark:text-white">{tr("Stollar hali kiritilmagan. Ularni Buyurtmalar → Stollar bo‘limida kiriting.")}</p>
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-x-[28px] gap-y-5 max-[359px]:gap-x-4">
            {shown.map((r) => (
              <TableCard key={r.table_id} row={r} onPick={tableState(r) === "tolov" ? undefined : () => { setError(""); setTableId(r.table_id); }} disabled={tableState(r) === "tolov"} />
            ))}
          </ul>
        )}
      </div>
    </div>,
    document.body
  );
}
