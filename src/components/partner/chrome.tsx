"use client";

// Figma (hamkor, telefon) — "Buyurtmalar" 3318:13758:
// tepada 45px avatar + muassasa nomi (20/SemiBold) + 31px qo'ng'iroqcha,
// pastda 5 tabli menyu: 98px oq panel, soya 0 -4 12 #933D00/10%, elementlar 57px, yozuvlar 12/Bold.
import { tr } from "@/lib/i18n";
import { Building2, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { BellIcon, CutleryIcon, HomeIcon, ReceiptIcon, SettingIcon, UserIcon } from "./icons";

export type PanelTab = "home" | "bookings" | "menu" | "staff" | "settings";

const TABS: { key: PanelTab; label: string; icon: (p: { className?: string; active?: boolean }) => ReactNode }[] = [
  { key: "home", label: tr("Asosiy"), icon: HomeIcon },
  { key: "bookings", label: tr("Buyurtmalar"), icon: ReceiptIcon },
  { key: "menu", label: tr("Menyu"), icon: CutleryIcon },
  { key: "staff", label: tr("Hodimlar"), icon: UserIcon },
  { key: "settings", label: tr("Sozlamalar"), icon: SettingIcon },
];

export function PanelTopBar({
  name,
  avatarUrl,
  hasNotice,
  onNameClick,
  onBellClick,
  children,
}: {
  name: string;
  avatarUrl?: string | null;
  hasNotice: boolean;
  onNameClick: () => void;
  onBellClick: () => void;
  /** Masalan, filial almashtirish ro'yxati (nom ostida ochiladi) */
  children?: ReactNode;
}) {
  return (
    <header className="relative z-30 flex items-center justify-between gap-3 px-[18px] pt-2.5">
      <div className="relative min-w-0 flex-1">
        <button type="button" onClick={onNameClick} className="flex max-w-full min-w-0 items-center gap-3.5 text-left">
          <span className="grid size-[45px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#F2F2F2]">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="size-full object-cover" />
            ) : (
              <Building2 className="size-5 text-[#FF6A00]" aria-hidden="true" />
            )}
          </span>
          <span className="truncate text-[20px] leading-[22px] font-semibold text-black dark:text-white">{name}</span>
          <ChevronDown className="size-4 shrink-0 text-[#8D8D8D]" aria-hidden="true" />
        </button>
        {children}
      </div>
      <button
        type="button"
        onClick={onBellClick}
        aria-label={tr("Kutilayotgan buyurtmalar")}
        className="relative grid size-[31px] shrink-0 place-items-center rounded-[14.5px] bg-[#F2F2F2] text-[#292D32]"
      >
        <BellIcon className="size-[19px]" />
        {hasNotice && <span className="absolute right-[4px] top-[1px] size-1 rounded-full bg-[#FF6A00]" aria-hidden="true" />}
      </button>
    </header>
  );
}

export function PanelBottomNav({ active, onChange, dark }: { active: PanelTab; onChange: (t: PanelTab) => void; dark: boolean }) {
  return (
    <nav
      aria-label={tr("Panel menyusi")}
      className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-md items-start justify-between px-[18px] pt-7 pb-[max(24px,var(--tg-safe-bottom))] shadow-[0_-4px_12px_rgba(147,61,0,0.1)] ${
        dark ? "bg-[#373737] shadow-[0_-4px_12px_rgba(0,0,0,0.25)]" : "bg-white"
      }`}
    >
      {TABS.map((t) => {
        const isActive = active === t.key;
        const Icon = t.icon;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            aria-current={isActive ? "page" : undefined}
            className={`flex w-[57px] cursor-pointer flex-col items-center gap-[3px] transition-colors ${isActive ? "text-[#FF6A00] dark:text-white" : "text-[#8D8D8D]"}`}
          >
            <Icon className="size-6" active={isActive} />
            <span className="whitespace-nowrap text-[clamp(10.5px,3.3vw,12px)] leading-[19px] font-bold">{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
