"use client";

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { getTelegramWebApp } from "@/lib/telegram";
import { THEME_CHOICE_KEY } from "@/lib/theme-script";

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

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Qurilma mavzusi: Telegram ichida Telegram'niki (u tizimga ergashadi), tashqarida tizim sozlamasi */
function deviceTheme(): Theme {
  const webApp = getTelegramWebApp();
  if (webApp?.initData && webApp.colorScheme) return webApp.colorScheme;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** Qo'lda tanlangan mavzu; qurilma mavzusi tanlangandan keyin o'zgargan bo'lsa, tanlov bekor qilinadi */
function manualChoice(device: Theme): Theme | null {
  try {
    const [theme, chosenOn] = (localStorage.getItem(THEME_CHOICE_KEY) ?? "").split("@");
    if (chosenOn === device && (theme === "dark" || theme === "light")) return theme;
    localStorage.removeItem(THEME_CHOICE_KEY);
  } catch {
    // localStorage yo'q — qurilma mavzusi
  }
  return null;
}

function syncWithDevice() {
  const device = deviceTheme();
  const next = manualChoice(device) ?? device;
  if (next !== currentTheme()) applyTheme(next);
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
    const device = deviceTheme();
    try {
      if (next === device) localStorage.removeItem(THEME_CHOICE_KEY);
      else localStorage.setItem(THEME_CHOICE_KEY, `${next}@${device}`);
    } catch {
      // Saqlab bo'lmasa ham mavzu joriy sessiyada almashadi
    }
    revealTheme(next, origin);
  }, []);

  // Qurilmada mavzu almashsa panel ham almashadi. Ilova yig'ilgan paytda almashgan bo'lsa — qayta ochilganda
  useEffect(() => {
    syncWithDevice();
    const media = window.matchMedia(DARK_QUERY);
    const webApp = getTelegramWebApp();
    const onVisible = () => {
      if (!document.hidden) syncWithDevice();
    };
    // Eski Safari (14 gacha) addEventListener'siz
    if (media.addEventListener) media.addEventListener("change", syncWithDevice);
    else media.addListener(syncWithDevice);
    document.addEventListener("visibilitychange", onVisible);
    webApp?.onEvent?.("themeChanged", syncWithDevice);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", syncWithDevice);
      else media.removeListener(syncWithDevice);
      document.removeEventListener("visibilitychange", onVisible);
      webApp?.offEvent?.("themeChanged", syncWithDevice);
    };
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
