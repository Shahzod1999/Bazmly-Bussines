"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { lang } from "@/lib/i18n";

const noop = () => () => {};

/** Kontent faqat brauzerda chiziladi: serverdagi HTML tilni bilmaydi (aks holda hydration mos kelmaydi). Bu paytda splash turadi. */
export function LangGate({ children }: { children: React.ReactNode }) {
  const ready = useSyncExternalStore(noop, () => true, () => false);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, []);
  return ready ? <>{children}</> : null;
}
