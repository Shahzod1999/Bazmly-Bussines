"use client";

import { useEffect, useRef } from "react";

// Telegram Mini App SDK (telegram-web-app.js) ulangan bo'lsa ishlaydi.
// Oddiy brauzerda yoki SDK ulanmagan bo'lsa, hech narsa qilmaydi.

type HapticImpactStyle = "light" | "medium" | "heavy" | "rigid" | "soft";

interface TelegramBackButton {
  show: () => void;
  hide: () => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
}

interface TelegramHapticFeedback {
  impactOccurred: (style: HapticImpactStyle) => void;
  selectionChanged: () => void;
}

interface SafeAreaInset {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

type TelegramEvent = "themeChanged" | "viewportChanged" | "safeAreaChanged" | "contentSafeAreaChanged" | "fullscreenChanged";

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramWebApp {
  /** Imzolangan xom satr; Telegram'dan tashqarida bo'sh */
  initData?: string;
  initDataUnsafe?: { user?: TelegramUser };
  colorScheme?: "light" | "dark";
  viewportHeight?: number;
  viewportStableHeight?: number;
  /** Qurilmaning xavfsiz zonasi (status bar, home indicator) — Bot API 8.0+ */
  safeAreaInset?: SafeAreaInset;
  /** Telegram'ning o'z tugmalari ("Yopish", "...") egallagan zona — Bot API 8.0+ */
  contentSafeAreaInset?: SafeAreaInset;
  BackButton?: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
  ready?: () => void;
  expand?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  onEvent?: (event: TelegramEvent, handler: () => void) => void;
  offEvent?: (event: TelegramEvent, handler: () => void) => void;
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  const tg = (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram;
  return tg?.WebApp ?? null;
}

/** Ilova Telegram ichida ochilgan bo'lsa — Telegram profilidagi foydalanuvchi (aks holda null) */
export function getTelegramUser(): TelegramUser | null {
  const webApp = getTelegramWebApp();
  if (!webApp?.initData) return null;
  return webApp.initDataUnsafe?.user ?? null;
}

export function hapticSelection() {
  getTelegramWebApp()?.HapticFeedback?.selectionChanged();
}

export function hapticImpact(style: HapticImpactStyle = "light") {
  getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
}

/** Telegram'ning tizim "Orqaga" tugmasini ko'rsatadi va bosilganda handler'ni chaqiradi. */
export function useTelegramBackButton(handler: () => void) {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    const backButton = getTelegramWebApp()?.BackButton;
    if (!backButton) return;
    const onClick = () => handlerRef.current();
    backButton.onClick(onClick);
    backButton.show();
    return () => {
      backButton.offClick(onClick);
      backButton.hide();
    };
  }, []);
}
