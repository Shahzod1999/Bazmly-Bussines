"use client";

// Figma (hamkor, telefon) "Filiallar" 3148:8941 va bo'sh holat 3150:9633.
// Ma'lumot: filiallar ro'yxati + har bir filial tafsiloti (ish vaqti, hozir ochiqmi) va bugungi bronlar soni.
import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { orderService, venueService, type VenueTypeSlug } from "@/lib/api";
import { AddIcon, BackIosIcon, ScheduleIcon, StoreIcon } from "./icons";

export type BranchRow = { id: number; name: string; street?: string; house_number?: string; venue_type?: VenueTypeSlug | string };
type Extra = { open: boolean | null; hours: string; today: number | null; address: string };

const TYPE_LABEL: Record<string, string> = { restoran: tr("Restoran"), toyxona: tr("To‘yxona"), katering: tr("Katering"), bezaklar: tr("Bezaklar") };
const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const PinIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z" />
  </svg>
);

export function BranchesScreen({
  branches,
  activeId,
  onBack,
  onAdd,
  onManage,
}: {
  branches: BranchRow[];
  activeId: number | null;
  onBack: () => void;
  onAdd: () => void;
  onManage: (id: number) => void;
}) {
  const [extra, setExtra] = useState<Record<number, Extra>>({});
  const [loading, setLoading] = useState(true);
  const key = branches.map((b) => b.id).join(",");

  useEffect(() => {
    let alive = true;
    const today = isoToday();
    const todayApi = (new Date().getDay() + 6) % 7; // API: 0 = dushanba
    Promise.all(
      branches.map(async (b) => {
        const [d, list] = await Promise.all([
          venueService.getVenueDetail(b.id).catch(() => null),
          orderService.getVenueBookings(b.id, today).catch(() => null),
        ]);
        const h = d?.working_hours.find((x) => x.weekday === todayApi);
        const hours = h && !h.is_closed && h.opens_at && h.closes_at ? `${h.opens_at.slice(0, 5)} - ${h.closes_at.slice(0, 5)}` : h?.is_closed ? tr("Bugun dam olish kuni") : "";
        const v = d?.venue;
        const address = [v?.street ?? b.street, v?.house_number ?? b.house_number].filter(Boolean).join(", ");
        const today_n = list ? list.filter((x) => !["cancelled", "rejected", "no_show"].includes(x.status)).length : null;
        return [b.id, { open: d ? d.is_open_now : null, hours, today: today_n, address }] as const;
      })
    ).then((rows) => {
      if (!alive) return;
      setExtra(Object.fromEntries(rows));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const vals = branches.map((b) => extra[b.id]);
  const openN = vals.filter((x) => x?.open === true).length;
  const closedN = vals.filter((x) => x?.open === false).length;

  return (
    <div className="flex flex-col gap-5 px-5 pt-2 pb-[calc(110px+var(--tg-safe-bottom))] text-left">
      <header className="flex h-[51px] items-center justify-between">
        <div className="flex items-center gap-5">
          <button type="button" onClick={onBack} aria-label={tr("Orqaga")} className="grid h-[51px] w-10 place-items-center text-[#FF6A00] dark:text-white">
            <BackIosIcon className="size-6" />
          </button>
          <h1 className="text-[16px] font-bold text-[#111827] dark:text-white">{tr("Filiallar")}</h1>
        </div>
        <button type="button" onClick={onAdd} className="flex h-9 items-center gap-1.5 rounded-[20px] bg-[#FF6A00] px-4 text-[14px] text-white active:scale-95">
          {tr("Qo‘shish")}{" "}<AddIcon className="size-3.5" />
        </button>
      </header>

      {branches.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-4 py-16 text-center">
          <span className="grid size-24 place-items-center rounded-full bg-[#FFF7ED] text-[#FF6A00] dark:bg-[#383838] dark:text-white">
            <StoreIcon className="size-10" />
          </span>
          <h2 className="text-[20px] font-bold text-[#111827] dark:text-white">{tr("Hozircha filiallar yo‘q")}</h2>
          <p className="text-[14px] text-[#6B7280] dark:text-white">{tr("Restoran tarmoqlarini boshqarishni boshlash uchun birinchi filialingizni qo‘shing.")}</p>
          <button type="button" onClick={onAdd} className="mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-[64px] bg-[#FF6A00] text-[16px] font-medium text-white">
            {tr("Birinchi filialni qo‘shish")}{" "}<AddIcon className="size-5" />
          </button>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1 rounded-2xl border border-[#FFEDD5] bg-white p-3 dark:border-[#444444] dark:bg-[#383838]">
              <span className="text-[12px] font-medium text-[#6B7280] dark:text-white">{tr("Jami")}</span>
              <span className="text-[20px] font-bold text-[#111827] dark:text-[#FF6A00]">{branches.length}</span>
            </div>
            <div className="flex flex-col gap-2 rounded-2xl border border-[#DCFCE7] bg-white p-3 dark:border-[#444444] dark:bg-[#383838]">
              <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] dark:text-white"><i className="size-2 rounded-full bg-[#22C55E]" />{tr("Ochiq")}</span>
              <span className="text-[20px] font-bold text-[#2DCD47]">{loading ? "…" : openN}</span>
            </div>
            <div className="flex flex-col gap-2 rounded-2xl border border-[#FEE2E2] bg-white p-3 dark:border-[#444444] dark:bg-[#383838]">
              <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] dark:text-white"><i className="size-2 rounded-full bg-[#F87171]" />{tr("Yopiq")}</span>
              <span className="text-[20px] font-bold text-[#EF4444]">{loading ? "…" : closedN}</span>
            </div>
          </section>

          <div className="flex flex-col gap-5">
            {branches.map((b) => {
              const x = extra[b.id];
              const open = x?.open;
              return (
                <article key={b.id} className="overflow-hidden rounded-3xl border border-[#C6C6C6] bg-white dark:border-[#444444] dark:bg-[#383838]">
                  <div className="flex flex-col gap-5 px-5 pt-5 pb-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${open === false ? "bg-[#F3F4F6] text-[#9CA3AF] dark:bg-[#2C2C2C] dark:text-white" : "bg-[#FFF7ED] text-[#FF6A00] dark:bg-[#2C2C2C]"}`}>
                          <StoreIcon className="size-6" />
                        </span>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate text-[18px] font-bold text-[#111827] dark:text-white">{b.name}</span>
                          <span className="text-[12px] text-[#6B7280] dark:text-white/90">{b.id === activeId ? tr("Joriy filial") : TYPE_LABEL[b.venue_type ?? ""] ?? tr("Filial")}</span>
                        </div>
                      </div>
                      {open !== undefined && open !== null && (
                        <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] ${open ? "bg-[#DCFCE7] text-[#2DCD47] dark:bg-[#2DCD47] dark:text-white" : "bg-[#FEE2E2] text-[#EF4444] dark:bg-[#EF4444] dark:text-white"}`}>
                          {open ? tr("Ochiq") : tr("Yopiq")}
                          <i className={`size-1.5 rounded-full ${open ? "bg-[#2DCD47] dark:bg-white" : "bg-[#EF4444] dark:bg-white"}`} />
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-3 px-2.5 text-[14px] text-[#4B5563] dark:text-white">
                      {x?.address && (
                        <span className="flex items-start gap-3"><PinIcon className="mt-0.5 size-[18px] shrink-0 text-[#9CA3AF] dark:text-white" />{x.address}</span>
                      )}
                      {x?.hours && (
                        <span className="flex items-center gap-3"><ScheduleIcon className="size-[18px] shrink-0 text-[#9CA3AF] dark:text-white" />{x.hours}</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F7F5] p-3 dark:bg-[#2C2C2C]">
                      <span className="flex items-center gap-2 text-[14px] font-medium text-[#374151] dark:text-white">
                        <span className="grid size-8 place-items-center rounded-lg bg-[#FFEDD5] text-[#FF6A00] dark:bg-[#383838] dark:text-white">
                          <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true"><path d="M8.1 13.34l2.83-2.83L3.91 3.5a4.008 4.008 0 0 0 0 5.66l4.19 4.18zm6.78-1.81c1.53.71 3.68.21 5.27-1.38 1.91-1.91 2.28-4.65.81-6.12-1.46-1.46-4.2-1.1-6.12.81-1.59 1.59-2.09 3.74-1.38 5.27L3.7 19.87l1.41 1.41L12 14.41l6.88 6.88 1.41-1.41L13.41 13l1.47-1.47z" /></svg>
                        </span>
                        {tr("Bugungi bronlar")}
                      </span>
                      <span className="text-[18px] font-bold text-[#111827] dark:text-white">{x?.today ?? "—"}</span>
                    </div>
                  </div>
                  <div className="border-t border-[#F3F4F6] p-4 dark:border-[#4A4A4A]">
                    <button
                      type="button"
                      onClick={() => onManage(b.id)}
                      className="h-11 w-full rounded-xl bg-[#F9FAFB] px-4 text-[14px] text-[#111827] active:scale-[0.99] dark:bg-[#FF6A00] dark:text-left dark:text-white"
                    >
                      {b.id === activeId ? tr("Boshqarish") : tr("Shu filialga o‘tish")}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
