"use client";

// Figma (hamkor, telefon) "Menyu" 3318:14454 va bo'sh holat 3197:9246.
import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { MenuCategoryRead, MenuItemListItem } from "@/lib/api";
import { BellIcon, CutleryIcon } from "./icons";

const price = (v: string | null) => {
  const n = Math.round(Number(v) || 0);
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so‘m`;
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
  onCatering,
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
  /** To'yxona: tayyor dasturxon paketlari ekrani */
  onCatering?: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  const chip = (on: boolean) =>
    `flex h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-5 text-[14px] font-medium transition-colors ${
      on ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00]" : "border-[#E2E8F0] bg-white text-[#475569] dark:bg-white/5 dark:text-white/70"
    }`;

  const header = (
    <div className="flex h-[31px] items-center justify-between px-5 pt-[37px] box-content">
      <h1 className="text-[20px] font-bold text-[#0F172A] dark:text-white">Menyu</h1>
      <button type="button" onClick={onBell} aria-label="Kutilayotgan buyurtmalar" className="relative grid size-[31px] place-items-center rounded-[14.5px] bg-[#F2F2F2] text-[#292D32] dark:bg-white/10 dark:text-white">
        <BellIcon className="size-[19px]" />
        {hasNotice && <span className="absolute right-[4px] top-[1px] size-1 rounded-full bg-[#FF6A00]" aria-hidden="true" />}
      </button>
    </div>
  );

  const cateringButton = (extra = "") =>
    onCatering && (
    <button
      type="button"
      onClick={onCatering}
      className={`relative ${extra} flex h-[58px] w-full items-center justify-between rounded-[20px] border border-[#FFE1CC] bg-[#FFF8F2] px-5 text-left active:scale-[0.99] dark:border-white/10 dark:bg-white/5`}
    >
      <span className="flex items-center gap-3">
        <CutleryIcon className="size-6 text-[#FF6A00]" />
        <span className="flex flex-col">
          <span className="text-[16px] font-semibold text-[#0F172A] dark:text-white">Dasturxon paketlari</span>
          <span className="text-[12px] text-[#64748B] dark:text-white/60">Mijozlar bronda tanlaydigan tayyor dasturxon</span>
        </span>
      </span>
      <span className="text-[22px] leading-none text-[#FF6A00]" aria-hidden="true">›</span>
    </button>
  );

  // To'yxona: taomlar menyusi yo'q — o'rtada belgi, uning ostida "Dasturxon paketlari"
  if (onCatering) {
    return (
      <div className="flex flex-1 flex-col overflow-x-clip pb-[calc(110px+var(--tg-safe-bottom))] animate-fade-in">
        {header}
        <div className="relative flex flex-1 flex-col items-center justify-center gap-10 px-[18px] text-center">
          <span className="pointer-events-none absolute -left-[119px] top-[40px] size-64 rounded-full bg-[#FFF8F2] blur-[50px]" aria-hidden="true" />
          <span className="pointer-events-none absolute -right-[104px] top-[96px] size-72 rounded-full bg-[#FFF0E5] blur-[50px]" aria-hidden="true" />
          <span className="relative grid size-[183px] place-items-center rounded-full bg-[#FFFAF7] text-[#FF6A00] dark:bg-white/5">
            <CutleryIcon className="size-[69px]" />
          </span>
          {cateringButton()}
        </div>
      </div>
    );
  }

  // Bo'sh holat (Figma 3197:9246): umuman taom yo'q
  if (!loading && totalCount === 0 && categories.length === 0) {
    return (
      <div className="flex flex-1 flex-col overflow-x-clip pb-[calc(110px+var(--tg-safe-bottom))] animate-fade-in">
        {header}
        <div className="relative mt-[124px] flex flex-col items-center gap-10 px-6 text-center">
          <span className="pointer-events-none absolute -left-[119px] top-[140px] size-64 rounded-full bg-[#FFF8F2] blur-[50px]" aria-hidden="true" />
          <span className="pointer-events-none absolute -right-[104px] top-[196px] size-72 rounded-full bg-[#FFF0E5] blur-[50px]" aria-hidden="true" />
          <span className="relative grid size-[183px] place-items-center rounded-full bg-[#FFFAF7] text-[#FF6A00]">
            <CutleryIcon className="size-[69px]" />
          </span>
          <div className="relative flex flex-col gap-3">
            <h2 className="text-[24px] font-bold text-[#111827] dark:text-white">Hozircha menyu yo‘q</h2>
            <p className="text-[14px] text-[#6B7280]">Buyurtmalarni oson belgilash uchun<br />menyuingizni kiriting</p>
          </div>
          <button type="button" onClick={onAddItem} className="relative flex h-14 w-full items-center justify-center gap-2 rounded-[60px] bg-[#FF6A00] text-[16px] font-medium text-white active:scale-[0.99]">
            Menyuni kiritish <Plus className="size-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-[calc(110px+var(--tg-safe-bottom))] text-left animate-fade-in">
      {header}

      <div className="mt-[35px] flex flex-col gap-[30px] px-[18px]">
        {/* Toifalar */}
        <div role="tablist" aria-label="Toifalar" className="-mx-[18px] flex gap-3 overflow-x-auto px-[18px] scrollbar-none">
          <button type="button" role="tab" aria-selected={selected === "all"} onClick={() => onSelectCategory("all")} className={chip(selected === "all")}>
            Barchasi
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={selected === c.id} onClick={() => onSelectCategory(c.id)} className={chip(selected === c.id)}>
              {c.name}
              {selected === c.id && !!c.item_count && (
                <span className="grid h-[19px] min-w-[20px] place-items-center rounded-full bg-[#FF6A00] px-1.5 text-[12px] font-medium text-white">{c.item_count}</span>
              )}
            </button>
          ))}
          <button type="button" onClick={onAddCategory} className="flex h-[38px] shrink-0 items-center gap-1 rounded-full border border-dashed border-[#E2E8F0] px-4 text-[14px] font-medium text-[#475569]">
            <Plus className="size-4" /> Toifa
          </button>
        </div>

        <div className="flex flex-col gap-[30px]">
          <div className="flex flex-col gap-4">
            <span className="text-[16px] font-medium text-black dark:text-white">
              Menu <span className="text-[#FF6A00]">({totalCount} mahsulot)</span>
            </span>
            <label className="flex h-11 items-center gap-2.5 rounded-[14px] bg-[#F3F3F3] px-3.5 dark:bg-white/10">
              <SearchIcon className="size-6 shrink-0 text-[#FF6A00]" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Qidirish" className="min-w-0 flex-1 bg-transparent text-[16px] text-black outline-none placeholder:text-[#7A7A7A] dark:text-white" />
            </label>
          </div>

          <button type="button" onClick={onAddItem} className="flex h-[58px] items-center justify-center gap-1.5 rounded-[20px] bg-[#FF6A00] text-[20px] font-medium text-white active:scale-[0.99]">
            Taom qo‘shish <Plus className="size-5" />
          </button>

          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="size-7 animate-spin text-[#FF6A00]" /></div>
          ) : shown.length === 0 ? (
            <p className="py-8 text-center text-[14px] text-[#94A3B8]">{q ? "Hech narsa topilmadi" : "Bu toifada taomlar yo‘q"}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-[13px] gap-y-5">
              {shown.map((item) => (
                <li key={item.id} className="flex flex-col">
                  <div className="relative aspect-[172/166] overflow-hidden rounded-[18px] bg-[#F3F3F3] ring-1 ring-inset ring-white/15 dark:bg-white/10">
                    {item.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.photo_url} alt="" className="size-full object-cover" />
                    ) : (
                      <CutleryIcon className="absolute inset-0 m-auto size-10 text-[#FF6A00]/40" />
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item)}
                      aria-label={`${item.name} — menyudan olib tashlash`}
                      className="absolute bottom-1.5 right-1.5 grid size-[45px] place-items-center rounded-full bg-white text-black active:scale-95"
                    >
                      <Trash2 className="size-5" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-[20px] leading-[30px] font-bold text-[#181818] dark:text-white">{price(item.effective_price)}</p>
                  <p className="truncate text-[16px] leading-5 text-[#646464] dark:text-white/60">{item.name}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
