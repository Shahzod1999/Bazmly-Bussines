"use client";

// Sozlamalar → Tahrirlash → Rasmlar: muassasa rasmlari (5 tagacha, birinchisi muqova). Mijoz ilovasida shular ko'rinadi.
import { tr } from "@/lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { Plus, Star, X } from "lucide-react";
import { partnerService, venueService } from "@/lib/api";
import { VENUE_PHOTOS_MAX, uploadShrunk } from "@/lib/image-upload";
import { ArrowLeftIcon } from "./settings-icons";

export function PhotosScreen({ venueId, onBack, onSaved }: { venueId: number; onBack: () => void; onSaved: (urls: string[]) => void }) {
  /** null — hali yuklanmagan: bo'sh ro'yxat saqlanib, mavjud rasmlar o'chib ketmasin */
  const [urls, setUrls] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    venueService
      .getVenueDetail(venueId)
      .then((d) => alive && setUrls([...d.photos].sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order).map((p) => p.url)))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [venueId, attempt]);

  const save = async (next: string[]) => {
    await partnerService.replaceVenuePhotos(venueId, next);
    setUrls(next);
    onSaved(next);
  };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : tr("Saqlab bo'lmadi"));
    } finally {
      setBusy(false);
    }
  };
  const add = (list: FileList | null) => {
    if (!urls) return;
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;
    const room = VENUE_PHOTOS_MAX - urls.length;
    run(async () => {
      const results = await Promise.allSettled(files.slice(0, room).map((f) => uploadShrunk(f)));
      const uploaded = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      if (uploaded.length) await save([...urls, ...uploaded]);
      const rejected = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (rejected) throw rejected.reason;
      if (files.length > room) setError(tr("Ko‘pi bilan {0} ta rasm. Ortiqchasi qo‘shilmadi.", VENUE_PHOTOS_MAX));
    });
  };

  return (
    <div className="flex min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-110px)] flex-col px-[18px] pt-[38px] pb-[calc(110px+var(--tg-safe-bottom))] text-left">
      <button type="button" onClick={onBack} className="flex items-center gap-2.5 text-black dark:text-white">
        <ArrowLeftIcon className="size-8" />
        <span className="text-[24px] font-bold">{tr("Rasmlar")}</span>
      </button>
      <p className="mt-4 text-[16px] text-black dark:text-white">{tr("Birinchi rasm — muqova. Mijozlar muassasani shu rasm bilan ko‘radi.")}</p>

      {loadError ? (
        <div role="alert" className="mt-10 flex flex-col items-center gap-3 text-center text-black dark:text-white">
          <p>{tr("Rasmlarni yuklab bo‘lmadi")}</p>
          <button
            type="button"
            onClick={() => {
              setLoadError(false);
              setAttempt((n) => n + 1);
            }}
            className="font-semibold text-[#E85102]"
          >
            {tr("Qayta urinish")}
          </button>
        </div>
      ) : (
        urls && (
          <>
            <div aria-busy={busy} className={`mt-6 grid grid-cols-2 gap-3 ${busy ? "pointer-events-none opacity-60" : ""}`}>
              {urls.map((u, i) => (
                <div key={u} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#F2F2F2] dark:bg-[#3B3B3B]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt={tr("{0}-rasm", i + 1)} className="size-full object-cover" />
                  {i === 0 ? (
                    <span className="absolute left-2 top-2 rounded-lg bg-[#E85102] px-2 py-1 text-[12px] font-semibold text-white">{tr("Muqova")}</span>
                  ) : (
                    <button type="button" onClick={() => run(() => save([u, ...urls.filter((x) => x !== u)]))} aria-label={tr("{0}-rasmni muqova qilish", i + 1)} className="absolute left-0 top-0 grid size-11 place-items-center">
                      <span className="grid size-8 place-items-center rounded-full bg-black/55 text-white"><Star className="size-4" /></span>
                    </button>
                  )}
                  <button type="button" onClick={() => run(() => save(urls.filter((x) => x !== u)))} aria-label={tr("{0}-rasmni olib tashlash", i + 1)} className="absolute right-0 top-0 grid size-11 place-items-center">
                    <span className="grid size-8 place-items-center rounded-full bg-black/55 text-white"><X className="size-4" /></span>
                  </button>
                </div>
              ))}
              {urls.length < VENUE_PHOTOS_MAX && (
                <button type="button" onClick={() => input.current?.click()} className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[#D0D5DD] text-[14px] font-medium text-[#475467] dark:border-[#5C5C5C] dark:text-white">
                  <Plus className="size-6" />
                  {tr("Rasm qo‘shish")}
                </button>
              )}
            </div>
            <p className="mt-3 text-[13px] text-[#667085] dark:text-white/70">
              {urls.length}/{VENUE_PHOTOS_MAX}
              {busy ? ` · ${tr("Saqlanmoqda...")}` : ""}
            </p>
            {error && <p role="alert" className="mt-3 text-[14px] text-[#EF4444]">{error}</p>}
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )
      )}
    </div>
  );
}
