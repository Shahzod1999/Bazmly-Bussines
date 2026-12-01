"use client";

import React, { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { THEME_KEY } from "@/lib/theme-script";

type Theme = "light" | "dark";

/** Bosilgan joy: yangi mavzu shu nuqtadan doira bo'lib ochiladi */
export type ThemeOrigin = { x: number; y: number };

type ThemeContextType = {
  theme: Theme;
  toggleTheme: (origin?: ThemeOrigin) => void;
};

const REVEAL_MS = 620;
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Manba: <html> dagi `dark` klassi. Uni sahifa chizilishidan oldin themeInitScript (layout) qo'yadi.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const currentTheme = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light");

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;
  listeners.forEach((listener) => listener());
}

function revealTheme(next: Theme, origin?: ThemeOrigin) {
  const root = document.documentElement;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduced || typeof document.startViewTransition !== "function") {
    // Eski WebView: doira yo'q, ranglar ohista almashadi
    if (!reduced) {
      root.classList.add("theme-fade");
      window.setTimeout(() => root.classList.remove("theme-fade"), 450);
    }
    applyTheme(next);
    return;
  }

  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  root.classList.add("theme-reveal");
  const transition = document.startViewTransition(() => {
    flushSync(() => applyTheme(next));
  });
  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: REVEAL_MS, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    })
    .catch(() => {
      // Brauzer animatsiyani o'tkazib yubordi — mavzu baribir almashgan
    });
  transition.finished.catch(() => {}).finally(() => root.classList.remove("theme-reveal"));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore<Theme>(subscribe, currentTheme, () => "light");

  const toggleTheme = useCallback((origin?: ThemeOrigin) => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Saqlab bo'lmasa ham mavzu joriy sessiyada almashadi
    }
    revealTheme(next, origin);
  }, []);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
