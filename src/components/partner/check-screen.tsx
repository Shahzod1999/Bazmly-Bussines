"use client";

// Buyurtmalar → Stollar → band stol: chek (taomlar, to'lovlar), to'lovni qayd etish, yopish va bekor qilish.
// API: /venue/orders/{id}, /payments, /close (to'lov summani qoplamaguncha 422), /cancel.
import { tr } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { isApiError, orderService, type OrderDetailRead, type OrderItemStatus, type OrderPaymentMethod, type ReceiptRead } from "@/lib/api";
import { BackIosIcon, CheckIcon } from "./icons";
import { money } from "./order-flow";

const METHODS: [OrderPaymentMethod, string][] = [
  ["cash", tr("Naqd")],
  ["card", tr("Karta")],
  ["transfer", tr("O‘tkazma")],
  ["click", "Click"],
  ["payme", "Payme"],
  ["other", tr("Boshqa")],
];
const METHOD_LABEL = Object.fromEntries(METHODS) as Record<string, string>;
const ITEM_STATUS: Record<OrderItemStatus, string> = {
  new: tr("Yangi"),
  sent_to_kitchen: tr("Oshxonada"),
  cooking: tr("Tayyorlanmoqda"),
  ready: tr("Tayyor"),
  served: tr("Yetkazildi"),
  cancelled: tr("Bekor qilindi"),
};
const cents = (v: string | number) => Math.round((Number(v) || 0) * 100);
const twoDigits = (n: number) => String(n).padStart(2, "0");
/** Javob yo'qolgan bo'lishi mumkin: amal bajarilgan-bajarilmagani noma'lum */
const ambiguous = (err: unknown) => isApiError(err) && (err.status === 0 || err.status >= 500);
const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

export function CheckScreen({
  venueId,
  orderId,
  tableNumber,
  onClose,
  onChanged,
  onAddDishes,
}: {
  venueId: number;
  orderId: number;
  tableNumber: number;
  onClose: () => void;
  /** Chek o'zgardi: stollar taxtasi yangilansin */
  onChanged: () => void;
  onAddDishes: () => void;
}) {
  const [detail, setDetail] = useState<OrderDetailRead | null>(null);
  /** Ko'rinib turgan chek eskirgan bo'lishi mumkin: yangilanmaguncha to'lov va yopish yopiq */
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<OrderPaymentMethod>("cash");
  const [given, setGiven] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [ended, setEnded] = useState<{ kind: "completed" | "cancelled"; receipt: ReceiptRead | null } | null>(null);

  useEffect(() => {
    let alive = true;
    orderService
      .getOrderDetail(orderId, venueId)
      .then((d) => alive && setDetail(d))
      .catch(() => alive && setStale(true));
    return () => {
      alive = false;
    };
  }, [orderId, venueId]);

  /** Chekning serverdagi holati; olib bo'lmasa — amallar yopiladi */
  const refresh = useCallback(async (): Promise<OrderDetailRead | null> => {
    try {
      const d = await orderService.getOrderDetail(orderId, venueId);
      setDetail(d);
      setStale(false);
      return d;
    } catch {
      setStale(true);
      return null;
    }
  }, [orderId, venueId]);

  const end = async (d: OrderDetailRead | null, kind: "completed" | "cancelled", receipt: ReceiptRead | null) => {
    if (d) setDetail(d);
    setEnded({ kind, receipt: receipt ?? (kind === "completed" ? await orderService.getReceipt(orderId, venueId).catch(() => null) : null) });
    onChanged();
  };
  /** Boshqa qurilmada yopilgan bo'lsa, yakun ekrani ko'rsatiladi */
  const endedElsewhere = async (d: OrderDetailRead) => {
    if (d.order.status !== "completed" && d.order.status !== "cancelled") return false;
    await end(d, d.order.status, null);
    return true;
  };

  const items = (detail?.items ?? []).filter((i) => i.status !== "cancelled");
  const due = detail ? Math.max(0, cents(detail.order.total_amount) - cents(detail.paid_amount)) : 0;
  const hasPayment = !!detail && (detail.payments.length > 0 || cents(detail.paid_amount) > 0);
  const givenCents = Number(given || 0) * 100;
  // Butun so'mda kiritiladi: tiyinli qoldiq yaxlitlangan summa bilan ham to'liq yopiladi
  const covers = givenCents >= Math.floor(due / 100) * 100;
  const change = method === "cash" ? Math.max(0, givenCents - due) : 0;
  const payProblem = givenCents <= 0 ? tr("Summani kiriting") : method !== "cash" && givenCents > Math.ceil(due / 100) * 100 ? tr("Summa qoldiqdan ko‘p") : "";

  const openPay = () => {
    setError("");
    setMethod("cash");
    setGiven(String(Math.ceil(due / 100)));
    setPaying(true);
  };

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const pay = () =>
    run(async () => {
      if (!detail || payProblem) return setError(payProblem);
      // Summa eskirgan chekdan olinmasin (boshqa ofitsiant taom qo'shgan yoki to'lov olgan bo'lishi mumkin)
      const now = await refresh();
      if (!now) return setError(tr("Chekni yangilab bo‘lmadi. Internet aloqasini tekshiring."));
      if (await endedElsewhere(now)) return;
      if (cents(now.order.total_amount) !== cents(detail.order.total_amount) || cents(now.paid_amount) !== cents(detail.paid_amount)) {
        setPaying(false);
        return setError(tr("Chek o‘zgardi. Summani qayta tekshiring."));
      }
      const amount = covers ? due : givenCents;
      try {
        await orderService.addOrderPayment(orderId, { method, amount: (amount / 100).toFixed(2), ...(change > 0 ? { change_amount: (change / 100).toFixed(2) } : {}) }, venueId);
      } catch (err) {
        if (!ambiguous(err)) return setError(messageOf(err, tr("To‘lovni yozib bo‘lmadi")));
        const known = new Set(now.payments.map((p) => p.id));
        const after = await refresh();
        onChanged();
        if (!after) {
          setPaying(false);
          return setError(tr("Javob kelmadi: to‘lov yozilgan bo‘lishi mumkin. Avval chekni yangilang."));
        }
        if (!after.payments.some((p) => !known.has(p.id) && p.method === method && cents(p.amount) === amount)) return setError(messageOf(err, tr("To‘lovni yozib bo‘lmadi")));
        return setPaying(false);
      }
      setPaying(false);
      onChanged();
      if (!(await refresh())) setError(tr("To‘lov yozildi, lekin chekni yangilab bo‘lmadi."));
    });

  const closeCheck = () =>
    run(async () => {
      try {
        const receipt = await orderService.closeOrder(orderId, venueId);
        await end(null, "completed", receipt);
      } catch (err) {
        const after = await refresh();
        if (after && (await endedElsewhere(after))) return;
        setError(after || !ambiguous(err) ? messageOf(err, tr("Chekni yopib bo‘lmadi")) : tr("Javob kelmadi. Avval chekni yangilang."));
      }
    });

  const cancelCheck = () =>
    run(async () => {
      try {
        await orderService.cancelOrder(orderId, reason.trim() || null, venueId);
        setCancelling(false);
        await end(null, "cancelled", null);
      } catch (err) {
        setCancelling(false);
        const after = await refresh();
        if (after && (await endedElsewhere(after))) return;
        setError(after || !ambiguous(err) ? messageOf(err, tr("Chekni bekor qilib bo‘lmadi")) : tr("Javob kelmadi. Avval chekni yangilang."));
      }
    });

  const shell = "fixed inset-0 z-[70] mx-auto flex max-w-md flex-col overflow-y-auto bg-white px-[18px] pt-[calc(var(--tg-safe-top)+24px)] pb-[calc(24px+var(--tg-safe-bottom))] text-left dark:bg-[#2C2C2C]";
  const primary = "h-14 w-full shrink-0 rounded-[20px] bg-[#FF6A00] text-[20px] font-medium text-white active:scale-[0.99] disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40";
  const secondary = "h-12 w-full shrink-0 rounded-[20px] border border-[#E2E8F0] text-[16px] font-medium text-black active:scale-[0.99] disabled:opacity-50 dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
  const sheet = "flex max-h-[90%] w-full flex-col overflow-y-auto rounded-t-[32px] bg-white px-[18px] pt-6 pb-[calc(24px+var(--tg-safe-bottom))] text-left dark:bg-[#3B3B3B]";
  const title = tr("Stol {0}", twoDigits(tableNumber));
  const line = (label: string, value: string, strong = false) => (
    <p className={`flex items-center justify-between gap-3 ${strong ? "text-[18px] font-semibold text-black dark:text-white" : "text-[14px] text-[#646464] dark:text-white/80"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
  );

  if (ended) {
    const done = ended.kind === "completed";
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label={title} className={`${shell} items-center text-center`}>
        {done && <span className="mt-[12dvh] grid size-[110px] shrink-0 place-items-center rounded-full bg-[#22C55E] text-white"><CheckIcon className="size-12" /></span>}
        <h2 className={`${done ? "mt-8" : "mt-[20dvh]"} text-[28px] font-bold text-black dark:text-white`}>{done ? tr("Chek yopildi") : tr("Chek bekor qilindi")}</h2>
        <p className="mt-3 text-[16px] text-[#646464] dark:text-white">
          {title}
          {ended.receipt && ` · ${tr("Chek raqami: {0}", ended.receipt.receipt_number)}`}
        </p>
        {done && detail && <p className="mt-1 text-[18px] font-semibold text-black dark:text-white">{tr("Chek jami: {0}", money(Number(detail.order.total_amount)))}</p>}
        <button type="button" onClick={onClose} className={`${primary} mt-auto`}>{tr("Stollarga qaytish")}</button>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className={shell}>
      <button type="button" onClick={onClose} disabled={busy} aria-label={tr("Orqaga")} className="flex items-center gap-2.5 text-black dark:text-white">
        <BackIosIcon className="size-7" />
        <span className="text-[24px] font-bold">{title}</span>
      </button>
      {detail && (
        <>
          <p className="mt-2 text-[14px] text-[#646464] dark:text-white/80">{tr("Chek #{0}", detail.order.order_number)}</p>
          {items.length === 0 ? (
            <p className="mt-6 text-center text-[14px] text-[#646464] dark:text-white">{tr("Chekda taom yo‘q")}</p>
          ) : (
            <ul className="mt-6 flex flex-col gap-3">
              {items.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#F1F5F9] p-4 dark:border-[#3B3B3B] dark:bg-[#3B3B3B]">
                  <span className="min-w-0">
                    <span className="block truncate text-[16px] font-semibold text-black dark:text-white">{[i.name_snapshot, i.variant_name_snapshot].filter(Boolean).join(" · ")}</span>
                    <span className="block text-[14px] text-[#646464] dark:text-white/70">{[`${i.quantity} × ${money(Number(i.unit_price))}`, ITEM_STATUS[i.status]].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 text-[16px] font-semibold text-black tabular-nums dark:text-white">{money(Number(i.total_price))}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 flex flex-col gap-2">
            {cents(detail.order.discount_amount) > 0 && line(tr("Chegirma"), `−${money(Number(detail.order.discount_amount))}`)}
            {cents(detail.order.service_charge) > 0 && line(tr("Xizmat haqi"), money(Number(detail.order.service_charge)))}
            {line(tr("Jami"), money(Number(detail.order.total_amount)), true)}
            {detail.payments.map((p) => (
              <div key={p.id}>{line([METHOD_LABEL[p.method] ?? p.method, p.change_amount && cents(p.change_amount) > 0 && tr("qaytim {0}", money(Number(p.change_amount)))].filter(Boolean).join(" · "), money(Number(p.amount)))}</div>
            ))}
            {hasPayment && line(tr("Qoldi"), money(due / 100), true)}
          </div>
        </>
      )}
      <div className="mt-auto flex flex-col gap-3 pt-6">
        {error && !paying && !cancelling && <p role="alert" className="text-center text-[14px] text-[#EF4444]">{error}</p>}
        {stale ? (
          <>
            {!error && <p role="alert" className="text-center text-[14px] text-[#EF4444]">{tr("Chekni yuklab bo‘lmadi")}</p>}
            <button type="button" disabled={busy} onClick={() => run(async () => { const d = await refresh(); if (!d) setError(tr("Chekni yangilab bo‘lmadi. Internet aloqasini tekshiring.")); else await endedElsewhere(d); })} className={primary}>{tr("Yangilash")}</button>
          </>
        ) : (
          detail && (
            <>
              {items.length > 0 && (due > 0 ? <button type="button" disabled={busy} onClick={openPay} className={primary}>{tr("To‘lov qabul qilish")}</button> : <button type="button" disabled={busy} onClick={closeCheck} className={primary}>{tr("Chekni yopish")}</button>)}
              <button type="button" disabled={busy} onClick={onAddDishes} className={secondary}>{tr("Menyudan taom qo‘shish")}</button>
              {!hasPayment && <button type="button" disabled={busy} onClick={() => { setError(""); setReason(""); setCancelling(true); }} className="h-11 text-[16px] font-medium text-[#EF4444] disabled:opacity-50">{tr("Chekni bekor qilish")}</button>}
            </>
          )
        )}
      </div>

      {paying && (
        <div className="fixed inset-0 z-[75] mx-auto flex max-w-md items-end bg-black/60" onClick={() => !busy && setPaying(false)}>
          <div role="dialog" aria-modal="true" aria-label={tr("To‘lov qabul qilish")} onClick={(e) => e.stopPropagation()} className={sheet}>
            <h2 className="text-[20px] font-bold text-black dark:text-white">{tr("To‘lov qabul qilish")}</h2>
            <p className="mt-1 text-[14px] text-[#646464] dark:text-white/80">{tr("Qoldi")}: {money(due / 100)}</p>
            <div role="radiogroup" aria-label={tr("To‘lov turi")} className="mt-4 grid grid-cols-3 gap-2.5">
              {METHODS.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={method === id} disabled={busy} onClick={() => { setMethod(id); setError(""); }} className={`h-11 rounded-full border px-2 text-[14px] font-medium ${method === id ? "border-[#FF6A00] bg-[#FF6A00] text-white" : "border-[#E2E8F0] text-black dark:border-[#5C5C5C] dark:text-white"}`}>
                  {label}
                </button>
              ))}
            </div>
            <label className="mt-5 flex flex-col gap-2">
              <span className="text-[16px] font-medium text-black dark:text-white">{method === "cash" ? tr("Mijoz bergan summa") : tr("Summa")}</span>
              <input inputMode="numeric" disabled={busy} value={given.replace(/\B(?=(\d{3})+(?!\d))/g, " ")} onChange={(e) => { setGiven(e.target.value.replace(/\D/g, "").slice(0, 10)); setError(""); }} className="h-[55px] w-full rounded-lg border border-[#D0D5DD] bg-white px-4 text-[20px] text-black outline-none focus:border-[#E85102] dark:border-[#5C5C5C] dark:bg-[#2C2C2C] dark:text-white" />
            </label>
            {change > 0 && <p className="mt-3 text-[18px] font-semibold text-black dark:text-white">{tr("Qaytim: {0}", money(change / 100))}</p>}
            {error && <p role="alert" className="mt-3 text-[14px] text-[#EF4444]">{error}</p>}
            <button type="button" disabled={busy || !!payProblem} onClick={pay} className={`${primary} mt-5`}>{busy ? tr("Saqlanmoqda...") : tr("To‘lovni yozish")}</button>
          </div>
        </div>
      )}

      {cancelling && (
        <div className="fixed inset-0 z-[75] mx-auto flex max-w-md items-end bg-black/60" onClick={() => !busy && setCancelling(false)}>
          <div role="alertdialog" aria-modal="true" aria-label={tr("Chekni bekor qilasizmi?")} onClick={(e) => e.stopPropagation()} className={sheet}>
            <h2 className="text-[20px] font-bold text-black dark:text-white">{tr("Chekni bekor qilasizmi?")}</h2>
            <p className="mt-2 text-[14px] text-[#646464] dark:text-white/80">{tr("Chek bekor bo‘ladi va stol bo‘shaydi. Buni ortga qaytarib bo‘lmaydi.")}</p>
            <textarea value={reason} disabled={busy} maxLength={500} rows={3} onChange={(e) => setReason(e.target.value)} placeholder={tr("Sababi (ixtiyoriy)")} aria-label={tr("Sababi (ixtiyoriy)")} className="mt-4 w-full rounded-lg border border-[#D0D5DD] bg-white p-4 text-[16px] text-black outline-none focus:border-[#E85102] dark:border-[#5C5C5C] dark:bg-[#2C2C2C] dark:text-white" />
            <button type="button" disabled={busy} onClick={cancelCheck} className="mt-5 h-14 w-full shrink-0 rounded-[20px] bg-[#EF4444] text-[18px] font-medium text-white disabled:opacity-50">{tr("Ha, bekor qilish")}</button>
            <button type="button" disabled={busy} onClick={() => setCancelling(false)} className="mt-2 h-12 text-[16px] font-medium text-[#475569] dark:text-white">{tr("Yo‘q")}</button>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
