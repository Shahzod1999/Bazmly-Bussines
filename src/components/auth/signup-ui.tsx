"use client";

import { tr } from "@/lib/i18n";
import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronRight, X } from "lucide-react";

/* Akkaunt ochish (Figma "Restoraningizni kiriting" oqimi) uchun qismlar: tanlov tugmalari, qator-tugma, ochiluvchi ro'yxat */

/** Tanlov tugmasi: tanlangani — to'q orange va ⊗, tanlanmagani — chegara va bo'sh doira */
export function ChoiceChip({
  label,
  selected,
  onClick,
  size = "md",
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  size?: "md" | "sm";
}) {
  const h = size === "md" ? "h-[47px] pl-4 pr-2.5 text-[20px] gap-3" : "h-[42px] pl-3.5 pr-2 text-[15px] gap-2.5";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`flex shrink-0 items-center rounded-full border font-medium transition-colors cursor-pointer ${h} ${
        selected
          ? "border-[#E85102] bg-[#E85102] text-white"
          : "border-[#D0D5DD] bg-white text-black dark:border-white/20 dark:bg-white/5 dark:text-white"
      }`}
    >
      {label}
      {selected ? (
        <span className="grid size-6 place-items-center rounded-full bg-white text-[#E85102]" aria-hidden="true">
          <X className="size-4 stroke-[2.5]" />
        </span>
      ) : (
        <span className="size-6 rounded-full border-[1.5px] border-black dark:border-white/70" aria-hidden="true" />
      )}
    </button>
  );
}

/** Maydon ko'rinishidagi tugma: qiymat (yoki placeholder) va o'ng tomonda belgi */
export function RowButton({
  value,
  placeholder,
  onClick,
  icon,
  ariaLabel,
}: {
  value?: string | null;
  placeholder: string;
  onClick: () => void;
  icon?: React.ReactNode;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="flex h-[55px] w-full min-w-0 items-center justify-between gap-3 rounded-[20px] border border-[#D0D5DD] bg-white px-4 text-left text-lg font-medium text-black cursor-pointer active:scale-[0.99] dark:border-white/10 dark:bg-white/5 dark:text-white"
    >
      <span className={`truncate ${value ? "" : "text-[#98A2B3]"}`}>{value || placeholder}</span>
      <span className="shrink-0 text-black dark:text-white">{icon ?? <ChevronRight className="size-6 stroke-[1.75]" />}</span>
    </button>
  );
}

/** Ochiluvchi ro'yxat (Figma: ochilganda orange chegara, ostida soya bilan ro'yxat) */
export function Dropdown<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = tr("Belgilash"),
  disabled,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative flex flex-col gap-2.5">
      <span className="text-base font-semibold text-black dark:text-white">{label}</span>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${current?.label ?? placeholder}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className={`flex h-[55px] w-full items-center justify-between gap-3 rounded-[20px] border bg-white px-4 text-left text-lg font-medium text-black cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white/5 dark:text-white ${
          open ? "border-2 border-[#E85102]" : "border-[#D0D5DD] dark:border-white/10"
        }`}
      >
        <span className={`truncate ${current ? "" : "text-black/80 dark:text-white/70"}`}>{current?.label ?? placeholder}</span>
        <ChevronDown className={`size-6 shrink-0 stroke-[2] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-[280px] overflow-y-auto rounded-[16px] bg-white shadow-[0_12px_32px_rgba(0,0,0,0.14)] animate-fade-in dark:bg-[#3A3A3A]"
        >
          {options.length === 0 && <li className="px-4 py-4 text-base text-[#667085]">{tr("Yuklanmoqda…")}</li>}
          {options.map((o) => (
            <li key={o.value} role="option" aria-selected={o.value === value} className="border-b border-[#F2F4F7] last:border-0 dark:border-white/5">
              <button
                type="button"
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={`w-full px-4 py-4 text-left text-lg cursor-pointer hover:bg-[#FFF5EF] dark:hover:bg-white/5 ${
                  o.value === value ? "font-semibold text-[#E85102]" : "text-black dark:text-white"
                }`}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Raqamli maydon, o'ng tomonda belgi (Figma "Stollar": 0 va jadval belgisi) */
export function NumberField({
  label,
  value,
  onChange,
  icon,
  hint,
  max = 5,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  icon: React.ReactNode;
  hint?: string;
  max?: number;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2.5">
      <span className="text-base font-semibold text-black dark:text-white">{label}</span>
      <span className="relative block">
        <input
          inputMode="numeric"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, max))}
          placeholder="0"
          className="block h-[55px] w-full rounded-[20px] border border-[#D0D5DD] bg-white px-4 pr-12 text-lg font-medium text-black outline-none placeholder:text-[#98A2B3] focus:border-[#E85102] dark:border-white/10 dark:bg-white/5 dark:text-white"
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#D0D5DD] dark:text-white/30">{icon}</span>
      </span>
      {hint && <span className="text-[13px] text-[#667085] dark:text-white/55">{hint}</span>}
    </label>
  );
}

/** Hafta kunlari: 0 = Dushanba … 6 = Yakshanba (backend weekday bilan bir xil) */
export const WEEKDAYS = [tr("Dush"), tr("Sesh"), tr("Chor"), tr("Pay"), tr("Jum"), tr("Shan"), tr("Yak")] as const;

/** Tanlangan kunlar matni: ketma-ket bo'lsa "Dush/Jum", aks holda "Dush, Chor, Jum" */
export function daysLabel(days: number[]): string {
  const d = [...days].sort((a, b) => a - b);
  if (d.length === 0) return "";
  if (d.length === 7) return tr("Har kuni");
  const contiguous = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  if (contiguous && d.length > 2) return `${WEEKDAYS[d[0]]}/${WEEKDAYS[d[d.length - 1]]}`;
  return d.map((x) => WEEKDAYS[x]).join(", ");
}
