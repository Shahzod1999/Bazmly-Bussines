"use client";

import { useEffect } from "react";
import { getTelegramWebApp } from "@/lib/telegram";
import { keepFullscreen } from "@/lib/telegram-fullscreen";

/**
 * Telegram Mini App (to'liq ekran rejimi ham): ready/expand, vertikal surishni o'chirish,
 * xavfsiz zonalarni CSS o'zgaruvchilariga yozish:
 *  --tg-safe-top    = qurilma status bari + Telegram tugmalari ("Yopish", "...") zonasi
 *  --tg-safe-bottom = home indicator zonasi
 * Oddiy brauzerda hech narsa qilmaydi (globals.css'dagi env() qiymatlari qoladi).
 */
export function TelegramProvider() {
  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp?.initData) return;

    const root = document.documentElement;
    root.dataset.telegram = "true";
    webApp.ready?.();
    webApp.expand?.();
    if (webApp.isVersionAtLeast?.("7.7")) webApp.disableVerticalSwipes?.();

    const releaseFullscreen = keepFullscreen(webApp);

    const syncViewport = () => {
      const height = webApp.viewportStableHeight || webApp.viewportHeight;
      if (height) root.style.setProperty("--tg-viewport-height", `${height}px`);
      const safe = webApp.safeAreaInset;
      const content = webApp.contentSafeAreaInset;
      root.style.setProperty("--tg-safe-top", `${(safe?.top ?? 0) + (content?.top ?? 0)}px`);
      root.style.setProperty("--tg-safe-bottom", `${(safe?.bottom ?? 0) + (content?.bottom ?? 0)}px`);
    };

    const syncColors = () => {
      const background = getComputedStyle(root).getPropertyValue("--background").trim();
      if (!background || !webApp.isVersionAtLeast?.("6.1")) return;
      webApp.setHeaderColor?.(background);
      webApp.setBackgroundColor?.(background);
      if (webApp.isVersionAtLeast?.("7.10")) webApp.setBottomBarColor?.(background);
    };

    syncViewport();
    // Mavzu klassi ThemeProvider'da o'zgaradi — ranglar keyingi kadrda o'qiladi
    const onTheme = () => requestAnimationFrame(syncColors);
    onTheme();
    const observer = new MutationObserver(onTheme);
    observer.observe(root, { attributes: true, attributeFilter: ["class", "data-theme"] });

    const events = ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged", "fullscreenChanged"] as const;
    events.forEach((e) => webApp.onEvent?.(e, syncViewport));
    webApp.onEvent?.("themeChanged", onTheme);
    return () => {
      releaseFullscreen();
      events.forEach((e) => webApp.offEvent?.(e, syncViewport));
      webApp.offEvent?.("themeChanged", onTheme);
      observer.disconnect();
    };
  }, []);

  return null;
}
