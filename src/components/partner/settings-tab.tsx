"use client";

// Figma (hamkor, telefon) "Settings" 3299:10567: markazda 150px avatar, nom, joylashuv, ikki tugma,
// ro'yxat kartasi (Xabarlar, Mode, Tillar, Yordam, Akkauntdan chiqish). Tahrirlash — 3303:12732 uslubida.
import { useState } from "react";
import { Building2 } from "lucide-react";
import { ArrowLeftIcon, ArrowRightIcon, BellIcon, HelpIcon, LanguageIcon, LocationPinIcon, LogoutIcon, SunIcon } from "./settings-icons";

export function SettingsTab({
  name,
  location,
  photo,
  hours,
  dark,
  saving,
  dirty,
  onNameChange,
  onHoursChange,
  onSave,
  onAddBranch,
  onMessages,
  onToggleTheme,
  onLanguages,
  onHelp,
  onLogout,
}: {
  name: string;
  location: string;
  photo: string | null;
  hours: string;
  dark: boolean;
  saving: boolean;
  dirty: boolean;
  onNameChange: (v: string) => void;
  onHoursChange: (v: string) => void;
  onSave: () => Promise<void> | void;
  onAddBranch: () => void;
  onMessages: () => void;
  onToggleTheme: () => void;
  onLanguages: () => void;
  onHelp: () => void;
  onLogout: () => void;
}) {
  const [editing, setEditing] = useState(false);

  const avatar = (
    <span className="relative grid size-[150px] place-items-center overflow-hidden rounded-full bg-[#F2F2F2] dark:bg-white/10">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        <Building2 className="size-14 text-[#FF6A00]" aria-hidden="true" />
      )}
    </span>
  );

  const field = `h-[52px] w-full rounded-[12px] border border-[#E2E8F0] bg-white px-4 text-[16px] font-medium text-black outline-none focus:border-[#FF6A00] dark:border-white/10 dark:bg-white/5 dark:text-white`;

  if (editing) {
    return (
      <div className="flex flex-col pb-[calc(110px+env(safe-area-inset-bottom))] animate-fade-in">
        <div className="relative flex h-8 items-center justify-center px-5 pt-[38px] box-content">
          <button type="button" onClick={() => setEditing(false)} aria-label="Orqaga" className="absolute left-5 text-black dark:text-white">
            <ArrowLeftIcon className="size-8" />
          </button>
          <h1 className="text-[20px] font-bold text-black dark:text-white">Sozlamalar</h1>
        </div>
        <div className="mt-6 flex flex-col items-center">{avatar}</div>
        <div className="mt-6 flex flex-col gap-4 px-[25px] text-left">
          <label className="flex flex-col gap-2">
            <span className="text-[14px] font-medium text-[#475569]">Muassasa nomi</span>
            <input value={name} onChange={(e) => onNameChange(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[14px] font-medium text-[#475569]">Ish vaqtini belgilang</span>
            <input value={hours} onChange={(e) => onHoursChange(e.target.value)} placeholder="09:00 - 23:00" className={field} />
          </label>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={async () => {
              await onSave();
            }}
            className="mt-2 h-14 rounded-[64px] bg-[#E85102] text-[20px] font-bold text-white disabled:bg-[#FADCCC] active:scale-[0.99]"
          >
            {saving ? "Saqlanmoqda..." : "Saqlash"}
          </button>
        </div>
      </div>
    );
  }

  const rows: { label: string; icon: React.ReactNode; onClick: () => void; toggle?: boolean }[] = [
    { label: "Xabarlar", icon: <BellIcon className="size-6 text-[#8D8D8D]" />, onClick: onMessages },
    { label: "Mode", icon: <SunIcon className="size-6 text-[#8D8D8D]" />, onClick: onToggleTheme, toggle: true },
    { label: "Tillar", icon: <LanguageIcon className="size-6 text-[#8D8D8D]" />, onClick: onLanguages },
    { label: "Yordam", icon: <HelpIcon className="size-[25px] text-[#8D8D8D]" />, onClick: onHelp },
    { label: "Akkauntdan chiqish", icon: <LogoutIcon className="size-6 text-[#8D8D8D]" />, onClick: onLogout },
  ];

  return (
    <div className="flex flex-col items-center pb-[calc(110px+env(safe-area-inset-bottom))] animate-fade-in">
      <h1 className="flex h-8 items-center pt-[38px] text-[20px] font-bold text-black box-content dark:text-white">Sozlamalar</h1>

      <div className="mt-6 flex flex-col items-center text-center">
        {avatar}
        <h2 className="mt-2 text-[18px] leading-[23px] font-semibold text-black dark:text-white">{name}</h2>
        {location && (
          <p className="mt-[11px] flex items-center gap-2.5 text-[13px] font-medium text-black dark:text-white/70">
            <LocationPinIcon className="size-[19px] shrink-0" />
            {location}
          </p>
        )}
        <div className="mt-[17px] flex gap-[17px]">
          <button type="button" onClick={() => setEditing(true)} className="h-[35px] min-w-[124px] rounded-[11px] border border-[#E85102] bg-white px-3 text-[15px] text-[#E85102] dark:bg-transparent">
            Tahrirlash
          </button>
          <button type="button" onClick={onAddBranch} className="h-[35px] min-w-[124px] rounded-[11px] bg-[#E85102] px-3 text-[15px] text-white">
            Filial qo‘shish
          </button>
        </div>
      </div>

      <div className="mt-[23px] flex w-[calc(100%-50px)] flex-col gap-5 rounded-[20px] border-2 border-[#F2F2F2] bg-white px-4 py-3 dark:border-white/5 dark:bg-transparent">
        {rows.map((r) => (
          <button key={r.label} type="button" onClick={r.onClick} className="flex h-11 items-center justify-between rounded-[10px] bg-[#F2F2F2] px-2.5 text-left dark:bg-white/10">
            <span className="flex items-center gap-5">
              {r.icon}
              <span className="text-[16px] font-medium text-black dark:text-white">{r.label}</span>
            </span>
            {r.toggle ? (
              <span role="switch" aria-checked={dark} className={`relative h-5 w-[37px] rounded-[20px] transition-colors ${dark ? "bg-[#3B95FF]" : "bg-[#D9D9D9]"}`}>
                <span className={`absolute top-[3px] size-3.5 rounded-full bg-white transition-all ${dark ? "left-5" : "left-[3px]"}`} />
              </span>
            ) : (
              <ArrowRightIcon className="size-6 text-black dark:text-white" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
