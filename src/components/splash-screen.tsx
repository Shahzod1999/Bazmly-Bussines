"use client";

import React, { useEffect, useState } from "react";
import { SPLASH_KEY } from "@/lib/theme-script";

const HOLD_MS = 1900;
const EXIT_MS = 900;
const WORD = "bussines";

/**
 * Ilova ochilganda yuklanish ekrani (globals.css: .splash*).
 * Figma: light — oq fon, orange logo; dark — #2B2B2B fon, oq logo. Mavzuni layout'dagi skript birinchi
 * chizishdan oldin qo'yadi, shuning uchun qorong'i rejimda oq ekran "miltillamaydi".
 * Kirish: logo chapdan ochiladi, "bussines" harflab chiqadi. Chiqish: markazdan to'q sariq to'lqin,
 * ortidan sahifa ochiladi. Ilova ochilganda bir marta ko'rinadi.
 */
export default function SplashScreen() {
  const [phase, setPhase] = useState<"in" | "out" | "done">("in");

  useEffect(() => {
    if (document.documentElement.dataset.splash === "off") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase("done");
      return;
    }
    try {
      sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      // sessionStorage yo'q — keyingi yuklanishda yana ko'rinadi
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = reduced ? 900 : HOLD_MS;
    const exit = setTimeout(() => setPhase("out"), hold);
    const remove = setTimeout(() => setPhase("done"), hold + EXIT_MS);
    return () => {
      clearTimeout(exit);
      clearTimeout(remove);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div className={`splash ${phase === "out" ? "splash-out" : ""}`} role="status" aria-label="Bazmly Business yuklanmoqda">
      <div className="splash-center" aria-hidden="true">
        <span className="splash-glow" />
        <span className="splash-ring" />
        <span className="splash-ring" style={{ animationDelay: "1.1s" }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={289} height={71} className="splash-logo dark:brightness-0 dark:invert" />
        <span className="flex text-[36px] font-semibold leading-[44px] tracking-[-0.01em] text-[#E85102] dark:text-white">
          {[...WORD].map((ch, i) => (
            <span key={i} className="splash-letter" style={{ animationDelay: `${0.5 + i * 0.05}s` }}>
              {ch}
            </span>
          ))}
        </span>
      </div>
      <span className="splash-tag" aria-hidden="true">
        Biznes uchun
      </span>
    </div>
  );
}
