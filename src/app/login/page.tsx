"use client";

import { LANG_KEY, lang as activeLang, setLang as applyLang, tr, type Lang } from "@/lib/i18n";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2, Search } from "lucide-react";
import Navbar from "@/components/navbar";
import { useAuth } from "@/contexts/AuthContext";
import { isApiError, partnerService } from "@/lib/api";
import { enterDelay } from "@/components/auth/ui";
import { PartnerLogin } from "@/components/auth/partner-login";
import { PartnerSignup, type VenueKind } from "@/components/auth/partner-signup";

/*
 * Hamkor paneliga kirish:
 *  til → "Kirish" (telefon + parol) yoki "Restoran / To'yxona uchun akkaunt".
 * Kirgan va muassasasi bor foydalanuvchi — /admin. Muassasasi yo'q (masalan, mini ilova mijozi) —
 * shu yerda restoran yoki to'yxona ochadi; akkaunt bitta, mini ilova bilan umumiy.
 */

type View = "language" | "welcome" | "login" | VenueKind;

const LANGUAGES: { code: Lang; name: string; flag: string }[] = [
  { code: "uz", name: "O‘zbekcha", flag: "/icons/uzb.png" },
  { code: "ru", name: "Русский", flag: "/icons/ru.png" },
  { code: "en", name: "English", flag: "/icons/eng.png" },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>("language");
  const [checking, setChecking] = useState(false);
  /** Kirgan, lekin muassasasi yo'q */
  const [noVenue, setNoVenue] = useState(false);
  const [lang, setLang] = useState<Lang>(activeLang);
  const [query, setQuery] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved) {
        // localStorage faqat brauzerda — saqlangan til bo'lsa til ekrani o'tkaziladi
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setView("welcome");
      }
    } catch {
      // localStorage yo'q — til ekrani ko'rsatiladi
    }
  }, []);

  /** Kirgandan keyin: muassasa bo'lsa — panel, bo'lmasa — ochish tanlovi */
  const route = useCallback(async () => {
    setChecking(true);
    let hasVenue = true;
    try {
      const group = await partnerService.getMyGroup();
      hasVenue = Boolean(group?.id);
    } catch (err) {
      // 404 — tarmoq yo'q; boshqa xatolarda (masalan, hodim akkaunti) panel o'zi hal qiladi
      hasVenue = !(isApiError(err) && err.status === 404);
    }
    if (hasVenue) {
      router.replace("/admin");
      return;
    }
    setNoVenue(true);
    setView("welcome");
    setChecking(false);
  }, [router]);

  useEffect(() => {
    // Kirish/ochish oqimi ichida emas: ular tugagach o'zi yo'naltiradi (parol o'rnatish qadami uzilmasin)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!loading && user && (view === "language" || view === "welcome")) route();
    // faqat sessiya holati o'zgarganda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  if (loading || checking) {
    return (
      <div className="flex flex-1 items-center justify-center py-24" aria-label={tr("Yuklanmoqda")}>
        <Loader2 className="h-8 w-8 animate-spin text-[#FF6A00]" />
      </div>
    );
  }

  const languages = LANGUAGES.filter((l) => l.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="flex flex-col flex-1 bg-[var(--background)]">
      <Navbar />
      <main className="flex-1 flex items-start justify-center pt-2 pb-10 px-4 max-w-md mx-auto w-full text-zinc-900 dark:text-white">
        <div className="w-full flex flex-col p-2">
          {view === "language" && (
            <div className="flex-1 flex flex-col justify-between gap-6 min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-140px)]">
              <div className="space-y-4">
                <h2 className="text-xl font-bold enter-up">{tr("Tizim tilini tanlang")}</h2>
                <div className="relative enter-up" style={enterDelay(1)}>
                  <Search className="absolute inset-y-0 left-3.5 h-5 w-5 my-auto text-zinc-400" aria-hidden="true" />
                  <input
                    type="search"
                    placeholder={tr("Qidirish")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-[18px] border bg-transparent text-sm outline-none focus:border-[#FF5A00] border-zinc-200 dark:border-white/10"
                  />
                </div>
                <div role="radiogroup" aria-label={tr("Til")} className="space-y-2.5">
                  {languages.map((l, i) => {
                    const active = l.code === lang;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setLang(l.code)}
                        style={enterDelay(2 + i)}
                        className={`enter-up w-full flex items-center justify-between p-3.5 px-4 rounded-[18px] text-left cursor-pointer ${
                          active ? "bg-[#FF5A00]/5 dark:bg-[#FF5A00]/10" : "hover:bg-zinc-50 dark:hover:bg-white/5"
                        }`}
                      >
                        <span className="flex items-center gap-3.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={l.flag} alt="" className="w-10 h-10 rounded-full object-cover border border-zinc-100 dark:border-white/10" />
                          <span className={`text-[15px] font-semibold ${active ? "text-[#FF5A00] dark:text-white" : ""}`}>{l.name}</span>
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                            active ? "bg-[#FF5A00] border-[#FF5A00]" : "border-zinc-300 dark:border-white/25"
                          }`}
                        >
                          {active && <Check className="h-3 w-3 text-white stroke-[3.5px]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  // Til almashsa sahifa qayta yuklanadi va til saqlangani uchun "welcome" dan davom etadi
                  if (!applyLang(lang)) setView("welcome");
                }}
                style={enterDelay(5)}
                className="enter-up w-full flex items-center justify-center gap-2 rounded-[20px] bg-[#FF5A00] hover:bg-[#E04F00] py-4 text-sm font-bold text-white active:scale-[0.99] cursor-pointer"
              >
                {tr("Keyingisi")}{" "}<ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {view === "welcome" && (
            <div className="flex-1 flex flex-col justify-center gap-[30px] px-[15px] min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-140px)]">
              {noVenue && user ? (
                <div className="flex flex-col gap-3 text-center enter-up">
                  <p className="text-base font-semibold">
                    {user.first_name}{tr(", akkauntingizda hali muassasa yo‘q")}
                  </p>
                  <p className="text-sm text-[#667085] dark:text-white/60">{tr("Restoran yoki to‘yxona oching — u shu akkauntga qo‘shiladi.")}</p>
                  <button type="button" onClick={() => logout().then(() => setNoVenue(false))} className="text-sm font-semibold text-[#E85102] cursor-pointer">
                    {tr("Boshqa akkaunt bilan kirish")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-4 enter-up">
                    <p className="text-center text-base font-semibold">{tr("Akkauntingiz allaqachon mavjudmi?")}</p>
                    <button
                      type="button"
                      onClick={() => setView("login")}
                      className="w-full h-[55px] rounded-[20px] bg-[#FF6A00] text-white text-lg font-semibold active:scale-[0.99] cursor-pointer"
                    >
                      {tr("Kirish")}
                    </button>
                  </div>
                  <div className="enter-line border-b border-[#B6B6B6] dark:border-white/20" style={enterDelay(1)} />
                </>
              )}
              <div className="flex flex-col gap-5">
                {!noVenue && <p className="text-center text-base font-semibold enter-up" style={enterDelay(2)}>{tr("Akkaunt ochmoqchimisiz?")}</p>}
                {(
                  [
                    ["restoran", tr("Restoran uchun akkaunt"), tr("Restoran ochish")],
                    ["toyxona", tr("To‘yxona uchun akkaunt"), tr("To‘yxona ochish")],
                  ] as const
                ).map(([kind, label, openLabel], i) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setView(kind)}
                    style={enterDelay(3 + i)}
                    className="enter-up w-full h-[55px] rounded-[20px] border-2 border-[#FF6A00] text-[#FF6A00] text-lg font-semibold active:scale-[0.99] cursor-pointer bg-transparent"
                  >
                    {noVenue ? openLabel : label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {view === "login" && <PartnerLogin onBack={() => setView("welcome")} onDone={route} onSignup={() => setView("welcome")} />}

          {(view === "restoran" || view === "toyxona") && (
            <PartnerSignup key={view} kind={view} onBack={() => setView("welcome")} onDone={() => router.replace("/admin")} />
          )}
        </div>
      </main>
    </div>
  );
}
