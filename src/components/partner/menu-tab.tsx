"use client";

// Figma (hamkor, telefon) "Menyu" 3318:14454 va bo'sh holat 3197:9246.
import { tr } from "@/lib/i18n";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { MenuCategoryRead, MenuItemListItem } from "@/lib/api";
import { BellIcon, CutleryIcon } from "./icons";
import { OrderFlow, Stepper, VariantSheet, changeQty, type CartLine } from "./order-flow";

const price = (v: string | null) => {
  const n = Math.round(Number(v) || 0);
  return tr("{0} so‘m", n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " "));
};

const SearchIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 11.5C21 16.7467 16.7467 21 11.5 21C6.25329 21 2 16.7467 2 11.5C2 6.25329 6.25329 2 11.5 2C16.7467 2 21 6.25329 21 11.5Z" />
    <path d="M22 22L20 20" />
  </svg>
);

export function MenuTab({
  categories,
  items,
  totalCount,
  selected,
  loading,
  hasNotice,
  onSelectCategory,
  onAddCategory,
  onAddItem,
  onDeleteItem,
  onBell,
  cateringSlot,
  venueId,
  cart,
  onCart,
}: {
  categories: MenuCategoryRead[];
  items: MenuItemListItem[];
  totalCount: number;
  selected: number | "all";
  loading: boolean;
  hasNotice: boolean;
  onSelectCategory: (id: number | "all") => void;
  onAddCategory: () => void;
  onAddItem: () => void;
  onDeleteItem: (item: MenuItemListItem) => void;
  onBell: () => void;
  /** To'yxona: taomlar o'rniga dasturxon paketlari bo'limi */
  cateringSlot?: React.ReactNode;
  venueId: number | null;
  /** Ofitsiant buyurtmasi: tanlangan taomlar (bo'lim almashganda ham saqlanadi) */
  cart: CartLine[];
  onCart: (fn: (prev: CartLine[]) => CartLine[]) => void;
}) {
  const [ordering, setOrdering] = useState(false);
  const [variantItem, setVariantItem] = useState<MenuItemListItem | null>(null);
  const count = cart.reduce((n, l) => n + l.qty, 0);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  const chip = (on: boolean) =>
    `flex h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-5 text-[14px] font-medium transition-colors ${
      on ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#474747] dark:bg-transparent dark:text-white"
    }`;

  const header = (
    <div className="flex h-[31px] items-center justify-between px-5 pt-[37px] box-content">
      <h1 className="text-[20px] font-bold text-[#0F172A] dark:text-white">{tr("Menyu")}</h1>
      <button type="button" onClick={onBell} aria-label={tr("Kutilayotgan buyurtmalar")} className="relative grid size-[31px] place-items-center rounded-[14.5px] bg-[#F2F2F2] text-[#292D32]">
        <BellIcon className="size-[19px]" />
        {hasNotice && <span className="absolute right-[4px] top-[1px] size-1 rounded-full bg-[#FF6A00]" aria-hidden="true" />}
      </button>
    </div>
  );


  // To'yxona: taomlar menyusi o'rniga dasturxon paketlari (ro'yxat va bo'sh holat — CateringPackages)
  if (cateringSlot) {
    return (
      <div className="flex flex-1 flex-col overflow-x-clip pb-[calc(110px+var(--tg-safe-bottom))]">
        {header}
        {cateringSlot}
      </div>
    );
  }

  // Hali yuklanmagan: bo'sh holat noto'g'ri chiqib ketmasin
  if (loading && totalCount === 0 && categories.length === 0) return <div className="flex flex-1 flex-col">{header}</div>;

  // Bo'sh holat (Figma 3197:9246): umuman taom yo'q
  if (!loading && totalCount === 0 && categories.length === 0) {
    return (
      <div className="flex flex-1 flex-col overflow-x-clip pb-[calc(110px+var(--tg-safe-bottom))]">
        {header}
        <div className="relative mt-[124px] flex flex-col items-center gap-10 px-6 text-center">
          <span className="pointer-events-none absolute -left-[119px] top-[140px] size-64 rounded-full bg-[#FFF8F2] blur-[50px] dark:bg-[#3C3028]" aria-hidden="true" />
          <span className="pointer-events-none absolute -right-[104px] top-[196px] size-72 rounded-full bg-[#FFF0E5] blur-[50px] dark:bg-[#3C3028]" aria-hidden="true" />
          <span className="relative grid size-[183px] place-items-center rounded-full bg-[#FFFAF7] text-[#FF6A00] dark:bg-[#474747] dark:text-white">
            <CutleryIcon className="size-[69px]" />
          </span>
          <div className="relative flex flex-col gap-3">
            <h2 className="text-[24px] font-bold text-[#111827] dark:text-white">{tr("Hozircha menyu yo‘q")}</h2>
            <p className="text-[14px] text-[#6B7280] dark:text-white">{tr("Buyurtmalarni oson belgilash uchun")}<br />{tr("menyuingizni kiriting")}</p>
          </div>
          <button type="button" onClick={onAddItem} className="relative flex h-14 w-full items-center justify-center gap-2 rounded-[60px] bg-[#FF6A00] text-[16px] font-medium text-white active:scale-[0.99]">
            {tr("Menyuni kiritish")}{" "}<Plus className="size-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col text-left ${count > 0 ? "pb-[calc(190px+var(--tg-safe-bottom))]" : "pb-[calc(110px+var(--tg-safe-bottom))]"}`}>
      {header}

      <div className="mt-[35px] flex flex-col gap-[30px] px-[18px]">
        {/* Toifalar */}
        <div role="tablist" aria-label={tr("Toifalar")} className="-mx-[18px] flex gap-3 overflow-x-auto px-[18px] scrollbar-none">
          <button type="button" role="tab" aria-selected={selected === "all"} onClick={() => onSelectCategory("all")} className={chip(selected === "all")}>
            {tr("Barchasi")}
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={selected === c.id} onClick={() => onSelectCategory(c.id)} className={chip(selected === c.id)}>
              {c.name}
              {selected === c.id && !!c.item_count && (
                <span className="grid h-[19px] min-w-[20px] place-items-center rounded-full bg-[#FF6A00] px-1.5 text-[12px] font-medium text-white dark:bg-white dark:text-[#FF6A00]">{c.item_count}</span>
              )}
            </button>
          ))}
          <button type="button" onClick={onAddCategory} className="flex h-[38px] shrink-0 items-center gap-1 rounded-full border border-dashed border-[#E2E8F0] px-4 text-[14px] font-medium text-[#475569] dark:border-[#5C5C5C] dark:text-white">
            <Plus className="size-4" />{" "}{tr("Toifa")}
          </button>
        </div>

        <div className="flex flex-col gap-[30px]">
          <div className="flex flex-col gap-4">
            <span className="text-[16px] font-medium text-black dark:text-white">
              {tr("Menu")}{" "}<span className="text-[#FF6A00] dark:text-white">({totalCount}{" "}{tr("mahsulot)")}</span>
            </span>
            <label className="flex h-11 items-center gap-2.5 rounded-[14px] bg-[#F3F3F3] px-3.5 dark:bg-[#474747]">
              <SearchIcon className="size-6 shrink-0 text-[#FF6A00] dark:text-[#8D8D8D]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Qidirish")} className="min-w-0 flex-1 bg-transparent text-[16px] text-black outline-none placeholder:text-[#7A7A7A] dark:text-white dark:placeholder:text-[#8D8D8D]" />
            </label>
          </div>

          <button type="button" onClick={onAddItem} className="flex h-[58px] items-center justify-center gap-1.5 rounded-[20px] bg-[#FF6A00] text-[20px] font-medium text-white active:scale-[0.99]">
            {tr("Taom qo‘shish")}{" "}<Plus className="size-5" />
          </button>

          {loading && shown.length === 0 ? null : shown.length === 0 ? (
            <p className="py-8 text-center text-[14px] text-[#94A3B8]">{q ? tr("Hech narsa topilmadi") : tr("Bu toifada taomlar yo‘q")}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-[13px] gap-y-5">
              {shown.map((item) => {
                const qty = cart.reduce((n, l) => (l.itemId === item.id ? n + l.qty : n), 0);
                const available = item.is_available && item.status === "active";
                const change = (d: number) => onCart((p) => changeQty(p, { itemId: item.id, variantId: null, name: item.name, variantName: null, price: Number(item.effective_price) || 0 }, d));
                return (
                  <li key={item.id} className="flex flex-col">
                    <div className="relative aspect-[172/166] overflow-hidden rounded-[18px] bg-[#F3F3F3] ring-1 ring-inset ring-white/15 dark:bg-[#3B3B3B]">
                      {item.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.photo_url} alt="" className={`size-full object-cover ${available ? "" : "opacity-40"}`} />
                      ) : (
                        <CutleryIcon className="absolute inset-0 m-auto size-10 text-[#FF6A00]/40" />
                      )}
                      <button type="button" onClick={() => onDeleteItem(item)} aria-label={tr("{0} — menyudan olib tashlash", item.name)} className="absolute right-0 top-0 grid size-11 place-items-center">
                        <span className="grid size-8 place-items-center rounded-full bg-black/55 text-white"><Trash2 className="size-4" /></span>
                      </button>
                      {!available ? (
                        <span className="absolute bottom-2 left-2 rounded-lg bg-black/70 px-2 py-1 text-[12px] font-medium text-white">{tr("Mavjud emas")}</span>
                      ) : qty > 0 && !item.has_variants ? (
                        <Stepper qty={qty} name={item.name} onChange={change} className="absolute inset-x-1.5 bottom-1.5" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => (item.has_variants ? setVariantItem(item) : change(1))}
                          aria-label={tr("{0} — buyurtmaga qo‘shish", item.name)}
                          className="absolute bottom-1.5 right-1.5 grid h-[45px] min-w-[45px] place-items-center rounded-full bg-white px-2 text-[20px] font-medium text-black active:scale-95"
                        >
                          {qty > 0 ? qty : <Plus className="size-6" />}
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 text-[20px] leading-[30px] font-bold text-[#181818] dark:text-white">{item.effective_price === null && item.price_from ? tr("{0} dan", price(item.price_from)) : price(item.effective_price)}</p>
                    <p className="truncate text-[16px] leading-5 text-[#646464] dark:text-white">{item.name}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {count > 0 && venueId !== null && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(110px+var(--tg-safe-bottom))] z-40 mx-auto max-w-md px-[18px]">
          <button type="button" onClick={() => setOrdering(true)} className="pointer-events-auto h-14 w-full rounded-[28px] bg-[#FF6A00] text-[20px] font-medium text-white shadow-lg active:scale-[0.99]">
            {tr("Keyingisi")} ({count})
          </button>
        </div>
      )}
      {variantItem && venueId !== null && <VariantSheet item={variantItem} venueId={venueId} cart={cart} onCart={onCart} onClose={() => setVariantItem(null)} />}
      {ordering && venueId !== null && <OrderFlow venueId={venueId} cart={cart} onCart={onCart} onClose={() => setOrdering(false)} onSent={() => onCart(() => [])} />}
    </div>
  );
}
