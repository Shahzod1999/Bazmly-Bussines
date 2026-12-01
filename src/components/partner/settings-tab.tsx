"use client";

// Figma (hamkor, telefon) "Settings" 3299:10567: markazda 150px avatar, nom, joylashuv, ikki tugma,
// ro'yxat kartasi (Xabarlar, Mode, Tillar, Yordam, Akkauntdan chiqish).
// Tahrirlash 3303:12732; vaqt 3305:13031, ish kunlari 3305:13275, joylar 3305:13061, til 3314:10875.
import { lang, setLang, tr, type Lang } from "@/lib/i18n";
import React, { useState } from "react";
import type { VenueTypeSlug } from "@/lib/api";
import { Building2, Moon, X } from "lucide-react";
import { PhotosScreen } from "./photos-screen";
import { AddressScreen, type VenueAddress } from "./address-screen";
import { ArrowLeftIcon, ArrowRightIcon, BellIcon, HelpIcon, LanguageIcon, LocationPinIcon, LogoutIcon, SunIcon } from "./settings-icons";

export type VenueSettings = {
  name: string;
  venueType: VenueTypeSlug;
  totalSeats: number | null;
  minAdvanceDays: number;
  opens: string; // "HH:MM"
  closes: string;
  /** 0 = dushanba ... 6 = yakshanba (API tartibi) */
  workdays: boolean[];
  address: VenueAddress;
};

const LANGS: { code: Lang; label: string }[] = [
  { code: "uz", label: "O‘zbek tili" },
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
];
const DAYS = [tr("Dush"), tr("Sesh"), tr("Chor"), tr("Pay"), tr("Jum"), tr("Shan"), tr("Yak")];
const TYPES: { id: VenueTypeSlug; label: string }[] = [
  { id: "restoran", label: tr("Restoran") },
  { id: "toyxona", label: tr("To‘yxona") },
  { id: "katering", label: tr("Katering") },
];
export function daysLabel(w: boolean[]): string {
  const on = w.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  if (on.length === 0) return tr("Belgilanmagan");
  if (on.length === 7) return tr("Har kuni");
  const contiguous = on.every((d, k) => k === 0 || d === on[k - 1] + 1);
  return contiguous && on.length > 1 ? `${DAYS[on[0]]} / ${DAYS[on[on.length - 1]]}` : on.map((i) => DAYS[i]).join(", ");
}
const same = (a: VenueSettings, b: VenueSettings) => JSON.stringify(a) === JSON.stringify(b);

/** Figma radio-chip: tanlangan — #E85102, oq doiracha; aks holda — oq, #D0D5DD chegara, bo'sh doiracha */
function Choice({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={`flex h-[42px] shrink-0 items-center gap-2.5 rounded-[20px] pr-2.5 pl-4 text-[16px] font-medium ${on ? "bg-[#E85102] text-white" : "border border-[#D0D5DD] bg-white text-[#2C2C2C] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white"}`}
    >
      {label}
      <span className={`grid size-[22px] place-items-center rounded-full ${on ? "bg-white" : "border border-[#2C2C2C] bg-[#FDFAFE] dark:border-[#5C5C5C] dark:bg-[#2C2C2C]"}`}>
        {on && <span className="size-2.5 rounded-full bg-[#E85102] dark:hidden" />}
        {on && <X className="hidden size-3.5 stroke-[2.5] text-[#E85102] dark:block" aria-hidden="true" />}
      </span>
    </button>
  );
}

/** Kichik ekran (vaqt / kunlar / joylar / til): orqaga + 24/Bold sarlavha, izoh, pastda "Tasdiqlash" */
function SubScreen({ title, hint, onBack, onConfirm, confirmLabel = tr("Tasdiqlash"), children }: { title: string; hint: string; onBack: () => void; onConfirm: () => void; confirmLabel?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-110px)] flex-col px-[18px] pt-[38px] pb-[calc(110px+var(--tg-safe-bottom))] text-left">
      <div className="flex flex-col gap-4">
        <button type="button" onClick={onBack} className="flex items-center gap-2.5 text-black dark:text-white">
          <ArrowLeftIcon className="size-8" />
          <span className="text-[24px] font-bold">{title}</span>
        </button>
        <p className="max-w-[260px] text-[16px] font-medium text-black dark:text-white">{hint}</p>
      </div>
      <div className="mt-10 flex flex-col gap-5">{children}</div>
      <div className="mt-auto pt-8">
        <button type="button" onClick={onConfirm} className="h-14 w-full rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] active:scale-[0.99]">
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

export function SettingsTab({
  name,
  location,
  photo,
  venueId,
  onPhotosSaved,
  venue,
  dark,
  saving,
  onSave,
  onAddBranch,
  onMessages,
  onToggleTheme,
  onHelp,
  onLogout,
}: {
  name: string;
  location: string;
  photo: string | null;
  venueId: number | null;
  /** Rasmlar saqlandi (birinchisi muqova) */
  onPhotosSaved: (urls: string[]) => void;
  /** Backenddan yuklangan filial sozlamalari (yuklanmagan bo'lsa null) */
  venue: VenueSettings | null;
  dark: boolean;
  saving: boolean;
  /** true — saqlandi */
  onSave: (v: VenueSettings) => Promise<boolean>;
  onAddBranch: () => void;
  onMessages: () => void;
  /** Bosilgan nuqta — yangi mavzu shu yerdan ochiladi */
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onHelp: () => void;
  onLogout: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [sub, setSub] = useState<null | "time" | "days" | "seats" | "lang" | "address" | "photos">(null);
  const [form, setForm] = useState<VenueSettings | null>(null);
  const [draft, setDraft] = useState<VenueSettings | null>(null);
  const [langDraft, setLangDraft] = useState<Lang>(lang);
  const [error, setError] = useState("");
  const set = (p: Partial<VenueSettings>) => setForm((f) => (f ? { ...f, ...p } : f));

  const avatar = (
    <span className="relative grid size-[150px] place-items-center overflow-hidden rounded-full bg-[#F2F2F2] dark:bg-[#3B3B3B]">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        <Building2 className="size-14 text-[#FF6A00]" aria-hidden="true" />
      )}
    </span>
  );

  const box = "flex h-[55px] w-full items-center justify-between rounded-[20px] border border-[#D0D5DD] bg-white px-4 text-left text-[16px] font-medium text-black dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
  const input = "h-[55px] w-full rounded-lg border border-[#D0D5DD] bg-white px-4 text-[20px] text-black outline-none focus:border-[#E85102] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";

  // ---- Kichik ekranlar ----
  if (editing && form && sub && draft) {
    const back = () => setSub(null);
    const apply = () => {
      if (sub === "time" && (!draft.opens || !draft.closes)) return setError(tr("Ikkala vaqtni ham tanlang"));
      if (sub === "days" && !draft.workdays.some(Boolean)) return setError(tr("Kamida bitta ish kunini belgilang"));
      setError("");
      setForm(draft);
      setSub(null);
    };
    if (sub === "address")
      return (
        <AddressScreen
          value={draft.address}
          onBack={back}
          onConfirm={(address) => {
            setForm({ ...form, address });
            setSub(null);
          }}
        />
      );
    if (sub === "photos") return venueId === null ? null : <PhotosScreen venueId={venueId} onBack={back} onSaved={onPhotosSaved} />;
    if (sub === "time")
      return (
        <SubScreen title={tr("Vaqt sozlamalari")} hint={tr("Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!")} onBack={back} onConfirm={apply}>
          {([["opens", tr("Ish boshlash vaqti")], ["closes", tr("Ish tugash vaqti")]] as const).map(([k, l]) => (
            <label key={k} className="flex flex-col gap-3.5">
              <span className="text-[16px] font-semibold text-black dark:text-white">{l}</span>
              <input type="time" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} className={input} />
            </label>
          ))}
          {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
        </SubScreen>
      );
    if (sub === "days")
      return (
        <SubScreen title={tr("Vaqt sozlamalari")} hint={tr("Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!")} onBack={back} onConfirm={apply} confirmLabel={tr("Belgilash")}>
          <div className="flex flex-col gap-3.5">
            <span className="text-[16px] font-semibold text-black dark:text-white">{tr("Hafta davomidagi ish kunlarini kiriting")}</span>
            <div className="flex h-[55px] items-center rounded-lg border-2 border-[#E85102] px-4 text-[20px] text-black dark:text-white">{daysLabel(draft.workdays)}</div>
          </div>
          <div className="grid grid-cols-5 gap-2.5 rounded-2xl border border-[#D0D5DD] p-2.5 dark:border-[#5C5C5C]">
            {DAYS.map((d, i) => {
              const on = draft.workdays[i];
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDraft({ ...draft, workdays: draft.workdays.map((x, k) => (k === i ? !x : x)) })}
                  className={`h-[52px] rounded-lg text-[16px] font-semibold ${on ? "bg-[#E85102] text-white" : "border border-[#E85102] bg-white text-[#E85102] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white"}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
        </SubScreen>
      );
    if (sub === "seats")
      return (
        <SubScreen title={tr("Joylar soni")} hint={tr("Ma‘lumotlarni to‘g‘ri kiritilishiga e‘tiborli bo‘ling!")} onBack={back} onConfirm={apply}>
          <label className="flex flex-col gap-3.5">
            <span className="text-[16px] font-semibold text-black dark:text-white">{tr("Restorandagi umumiy joylar soni")}</span>
            <input
              inputMode="numeric"
              value={draft.totalSeats ?? ""}
              onChange={(e) => {
                const n = e.target.value.replace(/\D/g, "").slice(0, 5);
                setDraft({ ...draft, totalSeats: n ? Number(n) : null });
              }}
              placeholder="0"
              className={input}
            />
          </label>
        </SubScreen>
      );
  }

  // ---- Tahrirlash (3303:12732) ----
  if (editing && form) {
    const dirty = !!venue && !same(form, venue);
    return (
      <div className="flex flex-col pb-[calc(110px+var(--tg-safe-bottom))]">
        <div className="relative flex h-8 items-center justify-center px-5 pt-[38px] box-content">
          <button type="button" onClick={() => setEditing(false)} aria-label={tr("Orqaga")} className="absolute left-5 text-black dark:text-white">
            <ArrowLeftIcon className="size-8" />
          </button>
          <h1 className="text-[20px] font-bold text-black dark:text-white">{tr("Sozlamalar")}</h1>
        </div>
        <div className="mt-6 flex flex-col items-center gap-3">
          {avatar}
          <label className="flex h-12 max-w-[calc(100%-36px)] items-center gap-5 rounded-[20px] border-2 border-[#F2F2F2] bg-white px-4 dark:border-[#5C5C5C] dark:bg-[#3B3B3B]">
            <input
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
              aria-label={tr("Muassasa nomi")}
              size={Math.max(6, form.name.length)}
              className="min-w-0 bg-transparent text-center text-[18px] font-semibold text-black outline-none dark:text-white"
            />
            <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-black dark:text-white" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13.26 3.6 5.05 12.29c-.31.33-.61.98-.67 1.43l-.37 3.24c-.13 1.17.71 1.97 1.87 1.77l3.22-.55c.45-.08 1.08-.41 1.39-.75l8.21-8.69c1.42-1.5 2.06-3.21-.15-5.3-2.2-2.07-3.87-1.34-5.29.16Z" />
              <path d="M11.89 5.05a6.126 6.126 0 0 0 5.45 5.15M3 22h18" />
            </svg>
          </label>
          {location && (
            <p className="flex items-center gap-2.5 text-[16px] font-medium text-black dark:text-white">
              <LocationPinIcon className="size-[22px] shrink-0" />
              {location}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-5 px-[18px] text-left">
          <div className="flex flex-col gap-3.5">
            <span className="text-[16px] font-medium text-black dark:text-white">{tr("Faoliyat turini tanlang")}</span>
            <div role="radiogroup" className="-mx-[18px] flex gap-4 overflow-x-auto px-[18px] scrollbar-none">
              {TYPES.map((t) => <Choice key={t.id} on={form.venueType === t.id} label={t.label} onClick={() => set({ venueType: t.id })} />)}
            </div>
          </div>
          {([
            ["address", tr("Manzil"), [form.address.street, form.address.house].filter(Boolean).join(", ") || tr("Kiritilmagan")],
            ["photos", tr("Rasmlar"), tr("Muassasa rasmlarini o‘zgartirish")],
            ["seats", tr("Restorandagi umumiy joylar sonini kiriting"), form.totalSeats ? tr("{0} ta", form.totalSeats) : tr("Kiritilmagan")],
            ["time", tr("Ish vaqtini belgilang"), form.opens && form.closes ? `${form.opens} - ${form.closes}` : tr("Belgilanmagan")],
            ["days", tr("Ish kunlarini belgilang"), daysLabel(form.workdays)],
          ] as const).map(([k, l, v]) => (
            <div key={k} className="flex flex-col gap-3.5">
              <span className="text-[16px] font-medium text-black dark:text-white">{l}</span>
              <button type="button" onClick={() => { setError(""); setDraft(form); setSub(k); }} className={box}>
                <span className="truncate">{v}</span>
                <ArrowRightIcon className="size-8 shrink-0 text-black dark:text-white" />
              </button>
            </div>
          ))}
          <div className="flex flex-col gap-3.5">
            <span className="text-[16px] font-medium text-black dark:text-white">{tr("Minimal oldindan band qilish vaqti")}</span>
            <div role="radiogroup" className="flex flex-wrap gap-x-5 gap-y-3 max-[374px]:gap-x-2.5">
              {[1, 2, 3].map((d) => <Choice key={d} on={form.minAdvanceDays === d} label={tr("{0} kun", d)} onClick={() => set({ minAdvanceDays: d })} />)}
            </div>
          </div>
          {error && <p role="alert" className="text-center text-[14px] text-[#EF4444]">{error}</p>}
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={async () => {
              if (!form.name.trim()) return setError(tr("Muassasa nomini kiriting"));
              setError("");
              if (await onSave({ ...form, name: form.name.trim() })) setEditing(false);
            }}
            className="mt-2 h-14 rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40 active:scale-[0.99]"
          >
            {saving ? tr("Saqlanmoqda...") : tr("Saqlash")}
          </button>
        </div>
      </div>
    );
  }

  // ---- Til sozlamalari (3314:10875) ----
  if (sub === "lang")
    return (
      <SubScreen
        title={tr("Til sozlamalari")}
        hint={tr("Ilovani o‘zingizga qulay tilda boshqaring")}
        onBack={() => setSub(null)}
        onConfirm={() => {
          // Til almashsa sahifa qayta yuklanadi
          if (!setLang(langDraft)) setSub(null);
        }}
      >
        <div role="radiogroup" aria-label={tr("Til")} className="flex flex-col gap-5">
          {LANGS.map((l) => {
            const on = l.code === langDraft;
            return (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setLangDraft(l.code)}
                className={`flex h-[65px] items-center gap-5 rounded-[20px] px-5 text-left ${on ? "bg-[#E85102] text-white shadow-[0_4px_12px_rgba(232,81,2,0.25)]" : "bg-[#F2F2F2] text-black dark:bg-[#3B3B3B] dark:text-white"}`}
              >
                <span className={`grid size-[35px] place-items-center rounded-full text-[12px] font-bold uppercase ${on ? "bg-white text-[#E85102]" : "bg-white text-[#8D8D8D] dark:bg-[#5C5C5C] dark:text-white"}`}>{l.code}</span>
                <span className="text-[24px] font-semibold">{l.label}</span>
              </button>
            );
          })}
        </div>
      </SubScreen>
    );

  const rows: { label: string; icon: React.ReactNode; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; toggle?: boolean }[] = [
    { label: tr("Xabarlar"), icon: <BellIcon className="size-6 text-[#8D8D8D] dark:text-white" />, onClick: onMessages },
    { label: tr("Mode"), icon: dark ? <Moon className="size-6 fill-white text-white" aria-hidden="true" /> : <SunIcon className="size-6 text-[#8D8D8D]" />, onClick: (e) => {
        // Doira almashtirgichning o'zidan tarqaladi (klaviaturadan bosilganda ham)
        const box = (e.currentTarget.querySelector('[role="switch"]') ?? e.currentTarget).getBoundingClientRect();
        onToggleTheme({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
      }, toggle: true },
    { label: tr("Tillar"), icon: <LanguageIcon className="size-6 text-[#8D8D8D] dark:text-white" />, onClick: () => {
        setLangDraft(lang);
        setSub("lang");
      } },
    { label: tr("Yordam"), icon: <HelpIcon className="size-[25px] text-[#8D8D8D] dark:text-white" />, onClick: onHelp },
    { label: tr("Akkauntdan chiqish"), icon: <LogoutIcon className="size-6 text-[#8D8D8D] dark:text-white" />, onClick: onLogout },
  ];

  // Asosiy ekran (Figma 3299:10567): butun ekranga sig'adi, aylantirilmaydi — o'lchamlar ekran balandligiga
  // qarab kichrayadi (Telegram to'liq ekran: yuqori zona va pastki menyu chiqarib tashlanadi)
  return (
    <div className="flex h-[calc(var(--tg-viewport-height)-var(--tg-safe-top))] flex-col items-center overflow-hidden [@media(max-height:560px)]:h-auto [@media(max-height:560px)]:overflow-visible pb-[calc(110px+var(--tg-safe-bottom))]">
      <h1 className="flex shrink-0 items-center pt-[clamp(8px,3dvh,38px)] text-[clamp(18px,2.4dvh,20px)] font-bold text-black dark:text-white">{tr("Sozlamalar")}</h1>

      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-evenly">
        <div className="flex flex-col items-center text-center">
          <span className="relative grid size-[clamp(72px,13dvh,150px)] place-items-center overflow-hidden rounded-full bg-[#F2F2F2] dark:bg-[#3B3B3B]">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="size-full object-cover" />
            ) : (
              <Building2 className="size-[38%] text-[#FF6A00]" aria-hidden="true" />
            )}
          </span>
          <h2 className="mt-2 max-w-[calc(100vw-50px)] truncate text-[clamp(16px,2.2dvh,18px)] leading-tight font-semibold text-black dark:text-white">{name}</h2>
          {location && (
            <p className="mt-[clamp(4px,1dvh,11px)] flex items-center gap-2 text-[13px] font-medium text-black dark:text-white">
              <LocationPinIcon className="size-[18px] shrink-0" />
              <span className="truncate">{location}</span>
            </p>
          )}
          <div className="mt-[clamp(10px,1.8dvh,17px)] flex gap-[14px]">
            <button type="button" disabled={!venue} onClick={() => { if (venue) { setForm(venue); setSub(null); setError(""); setEditing(true); } }} className="h-[35px] min-w-[124px] rounded-[11px] border border-[#E85102] bg-white px-3 text-[15px] text-[#E85102] disabled:opacity-50 dark:border-[#606060] dark:bg-[#606060] dark:text-white">
              {tr("Tahrirlash")}
            </button>
            <button type="button" onClick={onAddBranch} className="h-[35px] min-w-[124px] rounded-[11px] bg-[#E85102] px-3 text-[15px] text-white">
              {tr("Filial qo‘shish")}
            </button>
          </div>
        </div>

        <div className="flex w-[calc(100%-50px)] flex-col gap-[clamp(6px,1.5dvh,20px)] rounded-[20px] border-2 border-[#F2F2F2] bg-white px-4 py-[clamp(8px,1.4dvh,12px)] dark:border-[#5C5C5C] dark:bg-transparent">
          {rows.map((r) => (
            <button key={r.label} type="button" onClick={r.onClick} className="flex h-[clamp(36px,5.2dvh,44px)] items-center justify-between rounded-[10px] bg-[#F2F2F2] px-2.5 text-left dark:bg-[#3B3B3B]">
              <span className="flex items-center gap-4">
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
    </div>
  );
}
