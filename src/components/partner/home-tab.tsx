"use client";

// Figma (hamkor, telefon) "Homepage" 3122:9801 — ish vaqti, hozirgi navbat, haftalik grafik,
// restoranlar / hodimlar soni, oylik band qilishlar. Faqat backend ma'lumoti (soxta raqamlarsiz).
import { tr } from "@/lib/i18n";
import { ChartBadge, ChevronIcon, ProfileUsersIcon, StoreIcon, TimeIcon } from "./icons";

const DAYS = [tr("Dush"), tr("Sesh"), tr("Chor"), tr("Pay"), tr("Jum"), tr("Shan"), tr("Yak")];
const MONTHS = [tr("Yanvar"), tr("Fevral"), tr("Mart"), tr("Aprel"), tr("May"), tr("Iyun"), tr("Iyul"), tr("Avgust"), tr("Sentabr"), tr("Oktabr"), tr("Noyabr"), tr("Dekabr")];

function Delta({ value, tone }: { value: string | null | undefined; tone: "green" | "white" }) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return (
    <span className="flex items-center gap-1.5">
      <span className={`text-[14px] ${tone === "white" ? "font-semibold text-white" : "font-medium text-black dark:text-white"}`}>
        {n > 0 ? "+" : ""}
        {Math.round(n)}%
      </span>
      <ChartBadge className="size-5" tone={tone} />
    </span>
  );
}

const countText = (n: number | null) => (n === null ? "—" : `${n} ${tr("ta")}`);

export function HomeTab({
  hours,
  isOpen,
  queueCount,
  week,
  monthBookings,
  bookingsDelta,
  branchesTotal,
  staffTotal,
  onQueue,
  onBranches,
  onStaff,
}: {
  /** "10:00 - 22:30" yoki bo'sh */
  hours: string;
  isOpen: boolean | null;
  /** null — server bermadi (xato yoki ruxsat yo'q): nol emas, "—" ko'rsatiladi */
  queueCount: number | null;
  week: { weekday: number; bookings_count: number }[] | null;
  monthBookings: number | null;
  bookingsDelta: string | null | undefined;
  branchesTotal: number | null;
  staffTotal: number | null;
  onQueue: () => void;
  onBranches: () => void;
  onStaff: () => void;
}) {
  const [opens, closes] = hours ? hours.split(/\s*[-–]\s*/) : ["", ""];
  const bars = DAYS.map((_, weekday) => Number(week?.find((w) => w.weekday === weekday)?.bookings_count ?? 0));
  const max = Math.max(...bars, 1);
  const peak = bars.some((b) => b > 0) ? bars.indexOf(Math.max(...bars)) : -1;
  const month = MONTHS[new Date().getMonth()];

  return (
    <div className="flex flex-col gap-[26px] px-[18px] pt-[26px] pb-[calc(110px+var(--tg-safe-bottom))] text-left">
      {/* Ish vaqti */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center gap-3 text-black dark:text-white">
          <TimeIcon className="size-5" />
          <span className="text-[16px] font-medium">{tr("Ish vaqti:")}</span>
        </div>
        <div className="flex gap-2.5">
          {opens ? (
            <>
              <span className="grid h-10 min-w-[70px] place-items-center rounded-[10px] bg-[#F0F0F0] px-2.5 text-[16px] font-semibold text-black dark:bg-[#3B3B3B] dark:text-white">{opens.replace(/^0/, "")}</span>
              <span className="grid h-10 min-w-[70px] place-items-center rounded-[10px] bg-[#F0F0F0] px-2.5 text-[16px] font-semibold text-black dark:bg-[#3B3B3B] dark:text-white">{closes}</span>
            </>
          ) : (
            <span className="grid h-10 place-items-center rounded-[10px] bg-[#F0F0F0] px-2.5 text-[16px] font-semibold text-[#8D8D8D] dark:bg-[#3B3B3B]">{tr("Belgilanmagan")}</span>
          )}
          {isOpen !== null && (
            <span className={`grid h-10 place-items-center rounded-[10px] px-5 text-[16px] font-semibold ${isOpen ? "bg-[#DCFCE7] text-[#2DCD47] dark:bg-[#2DCD47] dark:text-white" : "bg-[#FEE2E2] text-[#EF4444] dark:bg-[#EF4444] dark:text-white"}`}>
              {isOpen ? tr("Ochiq") : tr("Yopiq")}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {/* Hozirgi navbat */}
        <button type="button" onClick={onQueue} className="flex h-[127px] items-center justify-between rounded-[20px] border border-[#FF6A00] bg-[#FF6A00] px-[25px] text-left text-white active:scale-[0.99]">
          <span className="flex flex-col gap-2.5">
            <span className="flex items-center gap-2.5 text-[16px] font-medium">
              {tr("Hozirgi navbat")}{" "}<ChevronIcon className="size-[18px]" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-[28px] leading-none font-semibold">{countText(queueCount)}</span>
              <span className="text-[14px]">{tr("mijoz band qilgan")}</span>
            </span>
          </span>
        </button>

        {/* 1 haftalik band qilishlar */}
        <div className="rounded-[20px] bg-[#F8EBE2] dark:bg-[#3A2D24]">
          <div className="flex items-start justify-between p-[25px] pb-0">
            <div className="flex flex-col gap-1.5">
              <span className="text-[16px] font-medium text-black dark:text-white">{tr("1 haftalik band qilishlar")}</span>
              <span className="text-[28px] leading-[35px] text-black dark:text-white">
                {peak >= 0 ? (
                  <>
                    {DAYS[peak]}/<span className="font-semibold">{bars[peak]}{" "}{tr("ta")}</span>
                  </>
                ) : (
                  <span className="font-semibold">{week ? tr("0 ta") : "—"}</span>
                )}
              </span>
            </div>
          </div>
          <div className="p-2.5 pt-[30px]">
            <div className="flex h-[131px] items-end justify-between gap-2.5">
              {bars.map((count, i) => (
                <div
                  key={i}
                  style={{ height: `${Math.max(30, Math.round((count / max) * 131))}px` }}
                  className={`flex flex-1 justify-center rounded-lg p-1.5 text-[12px] ${i === peak ? "bg-[#FF6A00] font-semibold text-white" : "bg-white font-medium text-black dark:bg-[#664D3E] dark:text-white"}`}
                >
                  {week ? count : ""}
                </div>
              ))}
            </div>
            <div className="mt-0.5 flex justify-between gap-2.5">
              {DAYS.map((d) => (
                <span key={d} className="flex-1 text-center text-[12px] leading-[22px] font-medium text-black dark:text-white">{d}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Restoranlar va hodimlar soni */}
        <div className="grid grid-cols-2 gap-[15px]">
          {[
            { title: tr("Filiallar soni"), value: branchesTotal, icon: <StoreIcon className="size-[25px]" />, onClick: onBranches },
            { title: tr("Hodimlar soni"), value: staffTotal, icon: <ProfileUsersIcon className="size-[25px]" />, onClick: onStaff },
          ].map((c) => (
            <button key={c.title} type="button" onClick={c.onClick} className="flex h-[91px] flex-col gap-2.5 rounded-[20px] bg-[#F0F0F0] p-3.5 text-left text-black active:scale-[0.99] dark:bg-[#3B3B3B] dark:text-white">
              <span className="flex items-center justify-between text-[14px] font-medium">
                {c.title} <ChevronIcon className="size-[18px]" />
              </span>
              <span className="flex items-center gap-5">
                {c.icon}
                <span className="text-[28px] leading-[35px] font-semibold">{countText(c.value)}</span>
              </span>
            </button>
          ))}
        </div>

        {/* 1 oylik band qilishlar */}
        <div className="flex h-[116px] justify-between rounded-[20px] bg-[#F0F0F0] p-3.5 text-black dark:bg-[#3B3B3B] dark:text-white">
          <div className="flex flex-col gap-2.5">
            <span className="text-[16px] font-medium">{tr("1 oylik band qilishlar")}</span>
            <span className="flex flex-col">
              <span className="text-[32px] leading-10 font-semibold">{countText(monthBookings)}</span>
              <span className="text-[14px]">{tr("mijoz band qildi")}</span>
            </span>
          </div>
          <div className="flex flex-col items-end justify-between">
            <span className="text-[16px] font-medium">{month}</span>
            <Delta value={bookingsDelta} tone="green" />
          </div>
        </div>
      </div>
    </div>
  );
}
