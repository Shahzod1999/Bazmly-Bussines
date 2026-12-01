"use client";

import React, { useEffect, useState } from "react";
import { SPLASH_KEY } from "@/lib/theme-script";

const HOLD_MS = 2200;
const EXIT_MS = 900;
const WORD = "bussines";

/** logo.png (289×71) dagi harflar chegarasi, piksel: B | a | z | m | l | y */
const LOGO_W = 289;
const CUTS = [0, 57, 107, 150, 222, 241, LOGO_W];
const PIECES = CUTS.slice(0, -1).map((from, i) => ({
  left: (from / LOGO_W) * 100,
  right: ((LOGO_W - CUTS[i + 1]) / LOGO_W) * 100,
  /** Harf "B" ning o'ng chetidan boshlab joyiga sirg'aladi (px) */
  dx: i === 0 ? 0 : -(from - 40),
}));
/** "B" belgisining markazi (logo.png ichida, px) — halqalar shu yerdan tarqaladi */
const MARK = { x: 28, y: 36 };

/**
 * Ilova ochilganda yuklanish ekrani (globals.css: .splash*).
 * Figma: light — oq fon, orange logo; dark — #2B2B2B fon, oq logo. Mavzuni layout'dagi skript birinchi
 * chizishdan oldin qo'yadi, shuning uchun qorong'i rejimda oq ekran "miltillamaydi".
 * Kirish: aniq chegarali nur kengayadi; "B" belgisi aylanib, sakrab chiqadi va undan ikki halqa tarqaladi;
 * "azmly" harflari "B" orqasidan chapdan o'ngga sirg'alib chiqadi (logo.png ning clip-path bo'laklari —
 * alohida rasm kerak emas); "bussines" chapdan o'ngga ochiladi, keyin "Biznes uchun".
 * Chiqish: markazdan to'q sariq to'lqin, ortidan sahifa ochiladi. Ilova ochilganda bir marta ko'rinadi.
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
        <div className="splash-logo">
          {/* "B" tushganda tarqaladigan halqalar */}
          {[0, 1].map((k) => (
            <span key={k} className="splash-ring" style={{ left: MARK.x, top: MARK.y, animationDelay: `${0.56 + k * 0.18}s` }} />
          ))}
          {PIECES.map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src="/logo.png"
              alt=""
              width={LOGO_W}
              height={71}
              draggable={false}
              className={`${i === 0 ? "splash-mark" : "splash-piece"} dark:brightness-0 dark:invert`}
              style={
                {
                  clipPath: `inset(-20% ${p.right}% -20% ${p.left}%)`,
                  transformOrigin: `${p.left + (100 - p.left - p.right) / 2}% 60%`,
                  animationDelay: `${i === 0 ? 0.12 : 0.6 + (i - 1) * 0.07}s`,
                  "--dx": `${p.dx}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
        <span className="splash-word text-[36px] font-semibold leading-[44px] tracking-[-0.01em] text-[#E85102] dark:text-white">{WORD}</span>
      </div>
      <span className="splash-tag" aria-hidden="true">
        Biznes uchun
      </span>
    </div>
  );
}
