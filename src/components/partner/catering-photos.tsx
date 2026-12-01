"use client";

// "Dasturxon tuzash" → Dasturxon rasmlari. Mijoz ilovasida paket kartasi karuselida va galereyada ko'rinadi.
// Rasm tanlanganda brauzerning o'zida kichraytiriladi (eng uzun tomoni 1600px, WebP/JPEG), keyin
// POST /api/v1/venue/hall/catering/photos ga yuklanadi; qaytgan URL paketning `photos` maydoniga yoziladi
// va "Saqlash" bosilganda sozlamalar bilan birga saqlanadi.
import { tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Star, X } from "lucide-react";
import { CATERING_LIMITS, hallService, isApiError, type CateringPhoto } from "@/lib/api";
import { shrink } from "@/lib/image";

function uploadError(e: unknown): string {
  if (isApiError(e) && (e.status === 404 || e.status === 405)) return tr("Rasm yuklash serverda hali yoqilmagan. Backend jamoasiga xabar bering.");
  if (isApiError(e) && e.status === 413) return tr("Rasm juda katta. Kichikroq rasm tanlang.");
  return (e as Error)?.message || tr("Rasmni yuklab bo‘lmadi");
}

type Pending = { id: number; preview: string };

interface CateringPhotosProps {
  venueId: number;
  photos: CateringPhoto[];
  /** Funksional yangilash: yuklash tugaganda ro'yxat eskirgan bo'lmasin */
  onChange: (update: (prev: CateringPhoto[]) => CateringPhoto[]) => void;
  /** Yuklash davom etyaptimi — "Saqlash" shu paytda o'chiriladi */
  onBusyChange: (busy: boolean) => void;
}

export function CateringPhotos({ venueId, photos, onChange, onBusyChange }: CateringPhotosProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState("");

  useEffect(() => onBusyChange(pending.length > 0), [pending.length, onBusyChange]);

  const room = CATERING_LIMITS.photosMax - photos.length - pending.length;

  const addFiles = async (list: FileList | null) => {
    setError("");
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    if (files.length > room) setError(tr("Ko‘pi bilan {0} ta rasm. Ortiqchasi qo‘shilmadi.", CATERING_LIMITS.photosMax));
    for (const file of files.slice(0, Math.max(0, room))) {
      const item: Pending = { id: Date.now() + Math.random(), preview: URL.createObjectURL(file) };
      setPending((p) => [...p, item]);
      try {
        const { blob, name } = await shrink(file);
        if (blob.size > CATERING_LIMITS.photoBytesMax) throw new Error(tr("Rasm 5 MB dan katta. Kichikroq rasm tanlang."));
        const { url } = await hallService.uploadCateringPhoto(venueId, blob, name);
        if (!url) throw new Error(tr("Server rasm manzilini qaytarmadi"));
        onChange((prev) => [...prev, { url, caption: "" }]);
      } catch (e) {
        setError(uploadError(e));
      } finally {
        URL.revokeObjectURL(item.preview);
        setPending((p) => p.filter((x) => x.id !== item.id));
      }
    }
  };

  const update = (i: number, patch: Partial<CateringPhoto>) => onChange((prev) => prev.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const remove = (i: number) => onChange((prev) => prev.filter((_, k) => k !== i));
  const makeCover = (i: number) => onChange((prev) => [prev[i], ...prev.filter((_, k) => k !== i)]);

  return (
    <section className="flex flex-col gap-[12px]">
      <div className="flex items-center justify-between">
        <span className="text-[16px] font-semibold text-black dark:text-white">
          {tr("Dasturxon rasmlari")}
          {photos.length > 0 && <span className="ml-1.5 text-[14px] font-medium text-[#FF6A00]">{photos.length}</span>}
        </span>
        <span className="text-[13px] text-[#8D8D8D]">
          {photos.length + pending.length}/{CATERING_LIMITS.photosMax}
        </span>
      </div>
      <p className="-mt-1.5 text-[13px] text-[#8D8D8D]">{tr("Haqiqiy stol va taom rasmlari. Birinchi rasm — muqova, mijozlar paketni shu rasm bilan ko‘radi.")}</p>

      <div className="grid grid-cols-2 gap-3">
        {photos.map((p, i) => (
          <div key={`${p.url}-${i}`} className="flex flex-col gap-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-[#F3F3F3] dark:bg-[#3B3B3B]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.caption || tr("{0}-rasm", i + 1)} className="size-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-2 top-2 rounded-md bg-[#E85102] px-2 py-0.5 text-[11px] font-semibold text-white">{tr("Muqova")}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeCover(i)}
                  aria-label={tr("{0}-rasmni muqova qilish", i + 1)}
                  className="absolute left-1 top-1 grid size-9 place-items-center rounded-full text-white"
                >
                  <span className="grid size-7 place-items-center rounded-full bg-black/55">
                    <Star className="size-4" />
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => remove(i)}
                aria-label={tr("{0}-rasmni o‘chirish", i + 1)}
                className="absolute right-1 top-1 grid size-9 place-items-center rounded-full text-white"
              >
                <span className="grid size-7 place-items-center rounded-full bg-black/55">
                  <X className="size-4" />
                </span>
              </button>
            </div>
            <input
              value={p.caption ?? ""}
              maxLength={CATERING_LIMITS.captionMax}
              onChange={(e) => update(i, { caption: e.target.value })}
              placeholder={tr("Izoh: masalan, To‘liq stol")}
              aria-label={tr("{0}-rasm izohi", i + 1)}
              className="h-10 w-full rounded-[10px] border border-[#D0D5DD] bg-white px-3 text-[14px] text-black outline-none placeholder:text-[#98A2B3] focus:border-[#E85102] dark:border-white/20 dark:bg-[#3B3B3B] dark:text-white"
            />
          </div>
        ))}

        {pending.map((p) => (
          <div key={p.id} className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-[#F3F3F3] dark:bg-[#3B3B3B]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt="" className="size-full object-cover opacity-50" />
            <span className="absolute inset-0 grid place-items-center">
              <Loader2 className="size-7 animate-spin text-[#E85102]" aria-label={tr("Yuklanmoqda")} />
            </span>
          </div>
        ))}

        {room > 0 && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-dashed border-[#E85102]/60 bg-[#FFF8F2] text-[14px] font-medium text-[#C24400] active:scale-[0.99] dark:bg-[#E85102]/10 dark:text-[#FF8A4C]"
          >
            <ImagePlus className="size-7" />
            {tr("Rasm qo‘shish")}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
    </section>
  );
}
