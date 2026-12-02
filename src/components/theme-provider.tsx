"use client";

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { getTelegramWebApp } from "@/lib/telegram";
import { THEME_CHOICE_KEY } from "@/lib/theme-script";

type Theme = "light" | "dark";

type ThemeContextType = {
  theme: Theme;
  toggleTheme: () => void;
};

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
  // Mavzu animatsiyasiz almashadi: hover uchun qo'yilgan transition'lar ranglarni sekin o'tkazmasin
  root.classList.add("theme-switching");
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;
  listeners.forEach((listener) => listener());
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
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

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore<Theme>(subscribe, currentTheme, () => "light");

  const toggleTheme = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    const device = deviceTheme();
    try {
      if (next === device) localStorage.removeItem(THEME_CHOICE_KEY);
      else localStorage.setItem(THEME_CHOICE_KEY, `${next}@${device}`);
    } catch {
      // Saqlab bo'lmasa ham mavzu joriy sessiyada almashadi
    }
    // Animatsiyasiz: mavzu darhol almashadi
    applyTheme(next);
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
