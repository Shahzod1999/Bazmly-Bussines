"use client";

import React, { useEffect, useState } from "react";

/*
 * Ilova ochilganda yuklanish ekrani (Figma: light — oq fon, orange logo; dark — #2B2B2B fon, oq logo).
 * Mavzu `dark` klassidan olinadi: layout'dagi skript uni birinchi chizishdan oldin qo'yadi, shuning uchun
 * qorong'i rejimda oq ekran "miltillamaydi".
 */
export default function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setFadeOut(true), 1600);
    const removeTimer = setTimeout(() => setVisible(false), 2100);
    return () => {
      clearTimeout(timer);
      clearTimeout(removeTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Bazmly Business yuklanmoqda"
      className={`fixed inset-0 z-[9999] mx-auto flex max-w-md flex-col items-center bg-white transition-opacity duration-500 ease-out dark:bg-[#2B2B2B] ${
        fadeOut ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 animate-splash-in">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Bazmly" width={289} height={71} className="h-auto w-[289px] dark:brightness-0 dark:invert" />
        <span className="text-[36px] font-semibold leading-[44px] tracking-[-0.01em] text-[#E85102] dark:text-white">bussines</span>
      </div>
      <span className="pb-[calc(40px+var(--tg-safe-bottom,0px))] text-[18px] font-medium text-[#4B4B4B] dark:text-white/75">Biznes uchun</span>
    </div>
  );
}
