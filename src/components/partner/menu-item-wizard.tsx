"use client";

// Figma (hamkor, telefon) — "Taom qo'shish" 4 bosqich:
// 1) Taom ma'lumotlari 3197:9352 / 3218:9183, 2) Narx va variantlar 3197:9417,
// 3) Filiallarga belgilash 3199:10996, 4) tasdiqlash; yakun — 3199:11112.
import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { partnerService, venueService, type MenuCategoryRead } from "@/lib/api";
import { shrink } from "@/lib/image";
import { AddIcon, BackIosIcon, CheckIcon } from "./icons";

export type WizardBranch = { id: number; name: string };
/** Rasm hajmi chegarasi (POST /media/images) */
const PHOTO_MAX = 5 * 1024 * 1024;
export type WizardResult = {
  categoryId: number;
  name: string;
  description: string;
  photoUrl: string | null;
  /** false — taom qo'shiladi, lekin mijozlarga ko'rinmaydi */
  available: boolean;
  hasVariants: boolean;
  basePrice: number;
  variants: { name: string; price: number }[];
  discount: number;
  branchIds: number[];
  overrides: Record<string, number>;
};

const STEPS = [tr("Taom\nma‘lumotlari"), tr("Narx va\nvariantlar"), tr("Filiallarga\nbelgilash"), tr("Ma‘lumotlarni\ntasdiqlash")];
const digits = (v: string) => v.replace(/\D/g, "");
const money = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-[#FF6A00]" : "bg-[#C7C7C7] dark:bg-[#616161]"}`}
    >
      <span className={`absolute top-[4.5px] size-[15px] rounded-full bg-white transition-all ${on ? "left-[28px]" : "left-[5px]"}`} />
    </button>
  );
}

const field = "w-full rounded-[12px] border border-[#E5E7EB] bg-white px-4 py-3 text-[16px] font-medium text-black outline-none placeholder:font-normal placeholder:text-[#9CA3AF] focus:border-[#FF6A00] dark:border-[#474747] dark:bg-transparent dark:text-white dark:placeholder:text-[#858585]";
const small = "h-[42px] w-full rounded-[12px] border border-[#C6C6C6] bg-white px-3 text-[14px] font-medium text-black outline-none focus:border-[#FF6A00] dark:border-[#474747] dark:bg-transparent dark:text-white dark:placeholder:text-[#858585]";

export function MenuItemWizard({
  categories,
  branches,
  activeVenueId,
  submitting,
  onAddCategory,
  onSubmit,
  onClose,
}: {
  categories: MenuCategoryRead[];
  branches: WizardBranch[];
  activeVenueId: number | null;
  submitting: boolean;
  onAddCategory: () => void;
  /** Muvaffaqiyatli bo'lsa true */
  onSubmit: (r: WizardResult) => Promise<boolean>;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(categories[0]?.id ?? null);
  const [hasVariants, setHasVariants] = useState(false);
  const [price, setPrice] = useState("");
  const [variants, setVariants] = useState<{ name: string; price: string }[]>([{ name: "", price: "" }]);
  const [discount, setDiscount] = useState("");
  const [picked, setPicked] = useState<number[]>(activeVenueId ? [activeVenueId] : branches.slice(0, 1).map((b) => b.id));
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<{ preview: string; url: string | null } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [available, setAvailable] = useState(true);
  /** Filial hozir ochiqmi (3-bosqich); yuklanmagan bo'lsa belgi chiqmaydi */
  const [openNow, setOpenNow] = useState<Record<number, boolean>>({});
  const branchKey = branches.map((b) => b.id).join();

  useEffect(() => {
    if (step !== 2) return;
    let alive = true;
    branchKey
      .split(",")
      .filter(Boolean)
      .forEach((id) =>
        venueService
          .getVenueDetail(id)
          .then((d) => alive && setOpenNow((p) => ({ ...p, [id]: d.is_open_now })))
          .catch(() => undefined)
      );
    return () => {
      alive = false;
    };
  }, [step, branchKey]);

  // Vaqtinchalik ko'rinish xotirada qolib ketmasin
  useEffect(() => {
    const url = photo?.preview;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo?.preview]);

  const pickPhoto = async (file: File | undefined) => {
    if (!file || uploading) return;
    setError("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError(tr("JPG, PNG yoki WEBP rasm tanlang"));
    const preview = URL.createObjectURL(file);
    setPhoto({ preview, url: null });
    setUploading(true);
    try {
      const { blob, name: fileName } = await shrink(file);
      if (blob.size > PHOTO_MAX) throw new Error(tr("Rasm 5 MB dan katta. Kichikroq rasm tanlang."));
      const { url } = await partnerService.uploadImage(blob, fileName);
      setPhoto({ preview, url });
    } catch (err) {
      setPhoto(null);
      setError(err instanceof Error && err.message ? err.message : tr("Rasmni yuklab bo‘lmadi"));
    } finally {
      setUploading(false);
    }
  };

  const cleanVariants = variants.filter((v) => v.name.trim() && Number(digits(v.price)) > 0).map((v) => ({ name: v.name.trim(), price: Number(digits(v.price)) }));
  const base = hasVariants ? Math.min(...cleanVariants.map((v) => v.price), Infinity) : Number(digits(price));
  const category = categories.find((c) => c.id === categoryId);

  const validate = (): string => {
    if (step === 0) {
      if (!name.trim()) return tr("Taom nomini kiriting");
      if (!categoryId) return tr("Toifani tanlang");
    }
    if (step === 1) {
      if (hasVariants && cleanVariants.length === 0) return tr("Kamida bitta variant nomi va narxini kiriting");
      if (!hasVariants && !(Number(digits(price)) > 0)) return tr("Narxni kiriting");
      if (Number(discount || 0) > 100) return tr("Chegirma 100% dan oshmasin");
    }
    if (step === 2 && picked.length === 0) return tr("Kamida bitta filialni tanlang");
    return "";
  };

  const next = async () => {
    if (uploading) return setError(tr("Rasmlar yuklanmoqda, biroz kuting"));
    const e = validate();
    setError(e);
    if (e) return;
    if (step < 3) return setStep(step + 1);
    const ov: Record<string, number> = {};
    for (const id of picked) {
      const n = Number(digits(overrides[id] ?? ""));
      if (n > 0) ov[String(id)] = n;
    }
    const ok = await onSubmit({
      categoryId: categoryId!,
      name: name.trim(),
      description: desc.trim(),
      photoUrl: photo?.url ?? null,
      available,
      hasVariants,
      basePrice: Number.isFinite(base) ? base : 0,
      variants: hasVariants ? cleanVariants : [],
      discount: Number(discount || 0),
      branchIds: picked,
      overrides: ov,
    });
    if (ok) setDone(true);
  };

  const reset = () => {
    setStep(0);
    setDone(false);
    setName("");
    setDesc("");
    setPhoto(null);
    setAvailable(true);
    setHasVariants(false);
    setPrice("");
    setVariants([{ name: "", price: "" }]);
    setDiscount("");
    setOverrides({});
    setError("");
  };

  // ---- Yakun (3199:11112) ----
  if (done) {
    return createPortal(
      <div className="fixed inset-0 z-[70] mx-auto flex max-w-md flex-col overflow-hidden bg-white text-left dark:bg-[#2C2C2C]">
        <span className="pointer-events-none absolute left-1/2 top-24 size-64 -translate-x-1/2 rounded-full bg-[#FFF8F2] blur-2xl dark:hidden" aria-hidden="true" />
        <span className="pointer-events-none absolute -right-20 -top-24 hidden size-64 rounded-full bg-[#3A322B] dark:block" aria-hidden="true" />
        <div className="relative flex flex-1 flex-col items-center gap-10 overflow-y-auto px-6 pt-[max(96px,calc(var(--tg-safe-top)+48px))] text-center">
          <span className="grid size-36 place-items-center rounded-full bg-[#DCFCE7] dark:bg-transparent">
            <span className="grid size-24 place-items-center rounded-full bg-[#22C55E] text-white">
              <CheckIcon className="size-12" />
            </span>
          </span>
          <div className="flex flex-col items-center gap-3">
            <h1 className="text-[30px] leading-[38px] font-bold text-[#0F172A] dark:text-white">{tr("Muvaffaqiyatli yakunlandi")}</h1>
            <p className="text-[18px] text-[#64748B] dark:text-white">{tr("Taom muvaffaqiyatli qo‘shildi")}</p>
          </div>
          <div className="flex w-full items-center gap-4 rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC] p-4 text-left dark:border-[#474747] dark:bg-[#474747]">
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.preview} alt="" className="size-16 shrink-0 rounded-[12px] object-cover" />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[14px] text-[#FF6A00]">{tr("Yangi")}</span>
              <span className="truncate text-[16px] text-[#0F172A] dark:text-white">{name}</span>
              <span className="text-[14px] text-[#64748B] dark:text-white">
                {category?.name ?? tr("Menyu")} • {money(Number.isFinite(base) ? base : 0)}{" "}{tr("so‘m")}
              </span>
            </div>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#DCFCE7] text-[#2DCD47] dark:bg-[#2DCD47] dark:text-white">
              <CheckIcon className="size-6" />
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-3 px-6 pt-6 pb-[max(30px,var(--tg-safe-bottom))]">
          <button type="button" onClick={reset} className="h-14 rounded-[64px] bg-[#FF6A00] text-[20px] font-bold text-white active:scale-[0.99]">
            {tr("Yangi taom qo‘shish")}
          </button>
          <button type="button" onClick={onClose} className="h-14 rounded-[64px] bg-[#E5E5E5] text-[20px] font-medium text-[#030303] dark:bg-[#474747] dark:text-white active:scale-[0.99]">
            {tr("Menyuga qaytish")}
          </button>
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] mx-auto flex max-w-md flex-col bg-white text-left dark:bg-[#2C2C2C]">
      {/* Sarlavha: chapda orqaga strelka, o'ngda "Menyu" */}
      <div className="flex h-8 items-center justify-between px-5 pt-[max(12px,var(--tg-safe-top))] box-content">
        <button type="button" aria-label={tr("Orqaga")} onClick={() => (step === 0 ? onClose() : (setError(""), setStep(step - 1)))} className="grid size-8 place-items-center text-[#1F1F1F] dark:text-white">
          <BackIosIcon className="size-6" />
        </button>
        <span className="text-[16px] font-medium text-black dark:text-white">{tr("Menyu")}</span>
      </div>

      {/* Bosqichlar */}
      <ol className="relative mx-auto mt-5 grid w-[345px] max-w-full grid-cols-4">
        <span className="absolute left-[12.5%] right-[12.5%] top-[11px] h-0.5 bg-[#DADADA] dark:bg-[#858585]" aria-hidden="true" />
        <span className="absolute left-[12.5%] top-[11px] h-0.5 bg-[#E85102] transition-all" style={{ width: `${(step / 3) * 75}%` }} aria-hidden="true" />
        {STEPS.map((s, i) => (
          <li key={s} className="relative flex flex-col items-center gap-4">
            <span className={`grid size-6 place-items-center rounded-full text-[12px] font-bold text-white ${i <= step ? "bg-[#E85102]" : "bg-[#DADADA] dark:bg-[#858585]"}`}>
              {i < step ? <CheckIcon className="size-3.5" /> : i + 1}
            </span>
            <span className={`whitespace-pre-line text-center text-[12px] leading-[13px] font-semibold ${i <= step ? "text-[#1E1E1E] dark:text-white" : "text-[#DADADA] dark:text-[#858585]"}`}>{s}</span>
          </li>
        ))}
      </ol>

      <div className="mt-6 flex-1 overflow-y-auto px-5 pb-32">
        {step === 0 && (
          <div className="flex flex-col gap-[30px]">
            <label className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#181410] dark:text-white">{tr("Taom nomi")}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Masalan: Tovuqli shaurma")} className={`${field} h-[50px]`} />
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#181410] dark:text-white">{tr("Qisqa tavsif")}</span>
              <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={4} placeholder={tr("Taom tarkibi va o‘ziga xosligi haqida qisqacha...")} className={`${field} h-[122px] resize-none`} />
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#181410] dark:text-white">{tr("Toifa")}</span>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryId(c.id)}
                    className={`h-[38px] rounded-full border px-4 text-[14px] font-medium ${categoryId === c.id ? "border-[#FFE1CC] bg-[#FFF0E5] text-[#FF6A00] dark:border-[#FF6A00] dark:bg-[#FF6A00] dark:text-white" : "border-[#E2E8F0] bg-white text-black dark:border-[#474747] dark:bg-transparent dark:text-white"}`}
                  >
                    {c.name}
                  </button>
                ))}
                <button type="button" onClick={onAddCategory} className="flex h-[38px] items-center gap-1 rounded-full border border-dashed border-[#E2E8F0] px-4 text-[14px] font-medium text-[#475569] dark:border-[#5C5C5C] dark:text-white">
                  {tr("Toifa qo‘shish")}{" "}<AddIcon className="size-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#181410] dark:text-white">{tr("Taom rasmi")}</span>
              <label className="relative flex h-40 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-[12px] border-2 border-dashed border-[#E5E7EB] text-center focus-within:border-[#FF6A00] dark:border-solid dark:border-[#474747]">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label={tr("Taom rasmi")}
                  className="sr-only"
                  onChange={(e) => {
                    pickPhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo.preview} alt="" className={`absolute inset-0 size-full object-cover ${uploading ? "opacity-40" : ""}`} />
                ) : (
                  <>
                    <span className="mb-2 grid size-10 place-items-center rounded-full bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#474747] dark:text-white">
                      <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z" /></svg>
                    </span>
                    <span className="text-[14px] font-medium text-black dark:text-white">{tr("Rasm yuklash")}</span>
                    <span className="text-[12px] text-[#9CA3AF] dark:text-[#858585]">{tr("JPG, PNG yoki WEBP (5 MB gacha)")}</span>
                  </>
                )}
                {uploading && <span className="relative rounded-lg bg-black/60 px-3 py-1.5 text-[14px] font-medium text-white">{tr("Rasm yuklanmoqda...")}</span>}
              </label>
              {photo && !uploading && (
                <button type="button" onClick={() => setPhoto(null)} className="self-end py-1 text-[14px] font-medium text-[#EF4444]">
                  {tr("Rasmni olib tashlash")}
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#F1ECE9] bg-white p-4 dark:border-[#474747] dark:bg-transparent">
              <div className="flex flex-col gap-0.5">
                <span className="text-[16px] font-semibold text-[#181410] dark:text-white">{tr("Status")}</span>
                <span className="text-[14px] text-black dark:text-white">{available ? tr("Taom mijozlarga ko‘rinadi") : tr("Taom mijozlarga ko‘rinmaydi")}</span>
              </div>
              <Toggle on={available} onChange={setAvailable} label={tr("Status")} />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-[30px]">
            <h2 className="text-[24px] font-bold text-[#181410] dark:text-white">{tr("Narx va variantlar")}</h2>
            <div className="flex items-center justify-between rounded-2xl border border-[#F1ECE9] bg-white p-4 dark:border-[#474747] dark:bg-transparent">
              <div className="flex flex-col gap-0.5">
                <span className="text-[16px] font-semibold text-[#181410] dark:text-white">{tr("Variant mavjudmi?")}</span>
                <span className="text-[14px] text-black dark:text-white">{tr("Portsiya o‘lchamlari bormi?")}</span>
              </div>
              <Toggle on={hasVariants} onChange={setHasVariants} label={tr("Variant mavjudmi?")} />
            </div>

            {hasVariants ? (
              <div className="flex flex-col gap-4">
                <span className="text-[14px] font-semibold text-black dark:text-white">{tr("Variantlar ro‘yxati")}</span>
                {variants.map((v, i) => (
                  <div key={i} className="flex gap-3 rounded-2xl border border-[#F1ECE9] bg-white p-4 dark:border-[#474747] dark:bg-transparent">
                    <div className="flex flex-1 flex-col gap-3">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12px] font-medium text-black dark:text-white">{tr("Nomi")}</span>
                        <input value={v.name} onChange={(e) => setVariants((p) => p.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} placeholder={tr("Masalan: Kichik")} className={small} />
                      </label>
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12px] font-medium text-black dark:text-white">{tr("Narxi (so‘m)")}</span>
                        <input inputMode="numeric" value={v.price ? money(Number(digits(v.price))) : ""} onChange={(e) => setVariants((p) => p.map((x, k) => (k === i ? { ...x, price: digits(e.target.value) } : x)))} placeholder="25 000" className={small} />
                      </label>
                    </div>
                    <button type="button" aria-label={tr("Variantni o‘chirish")} disabled={variants.length === 1} onClick={() => setVariants((p) => p.filter((_, k) => k !== i))} className="grid h-[43px] w-[35px] place-items-center self-start text-[#E27979] disabled:opacity-30">
                      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => setVariants((p) => [...p, { name: "", price: "" }])} className="flex h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-[#FFC399] text-[16px] text-[#FF6A00] dark:border dark:border-white dark:text-white">
                  {tr("Yangi variant qo‘shish")}{" "}<AddIcon className="size-5" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col gap-2">
                <span className="text-[14px] font-medium text-[#181410] dark:text-white">{tr("Narxi (so‘m)")}</span>
                <input inputMode="numeric" value={price ? money(Number(digits(price))) : ""} onChange={(e) => setPrice(digits(e.target.value))} placeholder="45 000" className={`${field} h-[50px]`} />
              </label>
            )}

            <div className="flex flex-col gap-3 rounded-2xl border border-[#F1ECE9] bg-white p-4 dark:border-[#474747] dark:bg-transparent">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[16px] font-medium text-[#181410] dark:text-white">
                  <span className="grid size-6 place-items-center text-[18px] font-bold text-[#FF6A00] dark:text-white">%</span>{tr("Chegirma")}
                </span>
                <span className="rounded-md bg-[#F5F5F5] px-2 py-1 text-[12px] font-medium text-[#737373] dark:bg-[#474747] dark:text-white">{tr("Ixtiyoriy")}</span>
              </div>
              <span className="relative">
                <input inputMode="numeric" value={discount} onChange={(e) => setDiscount(digits(e.target.value).slice(0, 3))} placeholder="0" className={`${small} h-[46px] pr-10`} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[16px] font-medium text-[#A3A3A3]">%</span>
              </span>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h2 className="text-[24px] font-bold text-[#111827] dark:text-white">{tr("Filiallarni tanlash")}</h2>
              <p className="text-[14px] text-[#6B7280] dark:text-white">{tr("Qaysi filiallarda bu taom mavjud bo‘ladi?")}</p>
            </div>
            <div className="flex flex-col gap-4">
              {branches.map((b) => {
                const on = picked.includes(b.id);
                const ov = overrides[b.id] ?? "";
                return (
                  <div key={b.id} className={`flex flex-col gap-3 rounded-[12px] border bg-white p-4 dark:bg-transparent ${on ? "border-[#F3F4F6]" : "border-[#F5F6F8]"} dark:border-[#474747]`}>
                    <label className="flex cursor-pointer items-center gap-3">
                      <input type="checkbox" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== b.id) : [...p, b.id]))} className="peer sr-only" />
                      <span className={`grid size-6 place-items-center rounded border-2 ${on ? "border-[#FF6A00] bg-[#FF6A00] text-white" : "border-black dark:border-[#D1D5DB]"}`}>
                        {on && <CheckIcon className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[16px] text-[#111827] dark:text-white">{b.name}</span>
                      {openNow[b.id] !== undefined && (
                        <span className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-medium ${openNow[b.id] ? "bg-[#DCFCE7] text-[#2DCD47] dark:bg-[#2DCD47] dark:text-white" : "bg-[#FEE2E2] text-[#EF4444] dark:bg-[#FF3C3C] dark:text-white"}`}>
                          {openNow[b.id] ? tr("Ochiq") : tr("Yopiq")}
                        </span>
                      )}
                    </label>
                    <div className="flex flex-col gap-1.5 pl-9">
                      <span className={`text-[12px] font-medium ${!on ? "text-[#9CA3AF] dark:text-white" : ov ? "text-[#FF6A00]" : "text-[#6B7280] dark:text-white"}`}>{ov && on ? tr("Maxsus narx o‘rnatildi") : tr("Maxsus narx (ixtiyoriy)")}</span>
                      <span className="relative">
                        <input
                          inputMode="numeric"
                          disabled={!on}
                          value={ov ? money(Number(ov)) : ""}
                          onChange={(e) => setOverrides((p) => ({ ...p, [b.id]: digits(e.target.value) }))}
                          placeholder={tr("Asosiy narx: {0}", money(Number.isFinite(base) ? base : 0))}
                          className={`h-[42px] w-full rounded-lg border px-3 pr-12 text-[14px] outline-none dark:bg-transparent dark:text-white ${!on ? "border-[#F3F4F6] bg-[#F9FAFB] placeholder:text-[#CDD1D7] dark:border-[#474747] dark:placeholder:text-[#858585]" : ov ? "border-[#FF6A00] bg-white text-[#111827]" : "border-[#C6C6C6] bg-white text-[#111827] placeholder:text-black dark:border-[#474747] dark:placeholder:text-white"}`}
                        />
                        <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-[14px] font-medium ${ov && on ? "text-[#111827] dark:text-white" : "text-[#9CA3AF]"}`}>{tr("so‘m")}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-6">
            <h2 className="text-[24px] font-bold text-[#111827] dark:text-white">{tr("Ma‘lumotlarni tasdiqlash")}</h2>
            <dl className="flex flex-col divide-y divide-[#F1F5F9] rounded-2xl border border-[#F1F5F9] bg-[#F8FAFC] px-4 dark:divide-[#474747] dark:border-[#474747] dark:bg-transparent">
              {[
                [tr("Taom nomi"), name.trim()],
                [tr("Toifa"), category?.name ?? "—"],
                ...(desc.trim() ? [[tr("Tavsif"), desc.trim()]] : []),
                ...(hasVariants ? cleanVariants.map((v) => [v.name, tr("{0} so‘m", money(v.price))]) : [[tr("Narxi"), tr("{0} so‘m", money(Number(digits(price))))]]),
                ...(Number(discount) > 0 ? [[tr("Chegirma"), `${Number(discount)}%`]] : []),
                [tr("Status"), available ? tr("Taom mijozlarga ko‘rinadi") : tr("Taom mijozlarga ko‘rinmaydi")],
                [tr("Filiallar"), branches.filter((b) => picked.includes(b.id)).map((b) => (overrides[b.id] ? tr("{0} ({1} so‘m)", b.name, money(Number(overrides[b.id]))) : b.name)).join(", ")],
              ].map(([k, v], i) => (
                <div key={i} className="flex justify-between gap-4 py-3 text-[14px]">
                  <dt className="shrink-0 text-[#64748B] dark:text-white/80">{k}</dt>
                  <dd className="text-right font-medium text-[#0F172A] dark:text-white">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {error && <p role="alert" className="mt-4 text-center text-[14px] text-[#EF4444]">{error}</p>}
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-white via-white to-white/0 px-6 pt-6 pb-[max(24px,var(--tg-safe-bottom))] dark:from-[#2C2C2C] dark:via-[#2C2C2C] dark:to-transparent">
        <button type="button" onClick={next} disabled={submitting} className="flex h-14 w-full items-center justify-center gap-2 rounded-[64px] bg-[#FF6A00] text-[20px] font-bold text-white disabled:opacity-60 active:scale-[0.99]">
          {step < 3 ? tr("Keyingisi") : tr("Saqlash")}
        </button>
      </div>
    </div>,
    document.body
  );
}
