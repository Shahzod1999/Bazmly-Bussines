"use client";

import { tr } from "@/lib/i18n";
import React, { useLayoutEffect } from "react";
import { ChevronLeft } from "lucide-react";
import { isApiError } from "@/lib/api";

/* Kirish va ro'yxatdan o'tish ekranlari uchun umumiy qismlar (dizayn: 55px maydonlar, 20px burchak, #E85102) */

export function Screen({
  title,
  stepKey,
  subtitle,
  onBack,
  error,
  children,
  footer,
}: {
  title: string;
  /** Sarlavha ekran ichida o'zgarsa (faoliyat turi): shu kalit ekranni qayta chizilishdan saqlaydi */
  stepKey?: string;
  subtitle?: string;
  onBack?: () => void;
  error?: string | null;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const screenKey = stepKey ?? title;
  // Yangi qadam doim tepadan boshlanadi (avvalgi qadamning aylantirilgan joyida qolib sakramasin)
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [screenKey]);
  return (
    <div key={screenKey} className="flex-1 flex flex-col justify-between gap-8 min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-120px)] text-left">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 -ml-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label={tr("Orqaga")}
                className="p-1 rounded-lg cursor-pointer text-zinc-950 dark:text-white hover:opacity-75"
              >
                <ChevronLeft className="h-7 w-7 stroke-[2.5px]" />
              </button>
            )}
            <h2 className="text-2xl leading-[30px] font-bold text-black dark:text-white">{title}</h2>
          </div>
          {subtitle && <p className="text-base leading-5 font-medium text-[#667085] dark:text-white/70">{subtitle}</p>}
        </div>
        {error && (
          <p role="alert" className="rounded-2xl bg-red-500/10 border border-red-500/20 p-3 text-sm text-red-500 font-semibold">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-5">{children}</div>
      </div>
      {footer && <div className="flex flex-col gap-3 pb-2">{footer}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-2.5">
      <span className="text-base font-semibold text-black dark:text-white">{label}</span>
      {children}
      {hint && <span className="text-[13px] text-[#667085] dark:text-white/55">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "block w-full min-w-0 max-w-full appearance-none h-[55px] px-4 rounded-[20px] border outline-none text-lg font-medium placeholder:text-[#98A2B3] bg-white border-[#D0D5DD] text-black focus:border-[#E85102] dark:bg-white/5 dark:border-white/10 dark:text-white";

/**
 * iOS (Telegram WebView ham) `type="time"` maydoniga o'z ichki kengligini beradi va u
 * katakdan chiqib ketadi — kenglik majburan cheklanadi, qiymat chapga tekislanadi.
 * iOS qiymatni katak tepasiga qo'yadi: qator balandligi katak balandligiga (55 − 2 chegara) teng — vertikal markazda.
 */
export const timeInputCls = `${inputCls} py-0 leading-[53px] [&::-webkit-date-and-time-value]:leading-[53px] [&::-webkit-date-and-time-value]:text-left [&::-webkit-date-and-time-value]:min-h-[1.5em] [&::-webkit-calendar-picker-indicator]:opacity-60 dark:[color-scheme:dark]`;

/** Ikki ustunli qator: ustunlar kontent kengligiga qarab cho'zilmaydi */
export const twoCols = "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3";

export function PrimaryButton({
  children,
  onClick,
  disabled,
  loading,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className="w-full h-[55px] rounded-[20px] bg-[#E85102] disabled:bg-[#FADCCC] dark:disabled:bg-[#E85102]/30 text-[#FCFCFD] text-xl font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
    >
      {children}
    </button>
  );
}

export function LinkButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="self-center text-[15px] font-semibold text-[#E85102] cursor-pointer py-1">
      {children}
    </button>
  );
}

/** +998 dan keyingi 9 raqam */
export function PhoneInput({ value, onChange, autoFocus }: { value: string; onChange: (digits: string) => void; autoFocus?: boolean }) {
  return (
    <div className="flex gap-2.5">
      <div className="h-[55px] px-4 rounded-[20px] border border-[#D0D5DD] dark:border-white/10 bg-white dark:bg-white/5 flex items-center text-lg font-medium text-black dark:text-white shrink-0">
        +998
      </div>
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        autoFocus={autoFocus}
        value={formatPhone(value)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^998(?=\d{9})/, "").slice(0, 9))}
        placeholder="90 123 45 67"
        className={`${inputCls} min-w-0`}
      />
    </div>
  );
}

export function formatPhone(digits: string): string {
  const d = digits.slice(0, 9);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
}

export const toE164 = (digits: string) => `+998${digits}`;

export const MIN_PASSWORD = 8;

/** Foydalanuvchiga o'zgarishsiz ko'rsatiladigan xato matni */
export class UserFacingError extends Error {}

/** Backend xatosini foydalanuvchiga tushunarli matnga aylantirish */
export function authError(err: unknown, fallback: string): string {
  if (err instanceof UserFacingError) return err.message;
  if (isApiError(err)) {
    switch (err.code) {
      case "phone_has_no_telegram":
        return tr("Bu raqamda Telegram yo‘q. Tasdiqlash kodi Telegram orqali yuboriladi — Telegram ulangan raqamni kiriting.");
      case "too_many_requests":
      case "rate_limited":
        return tr("Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.");
    }
    if (err.status === 429) return tr("Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.");
    if (err.status === 0) return tr("Internet aloqasini tekshiring.");
    return err.message || fallback;
  }
  return fallback;
}
