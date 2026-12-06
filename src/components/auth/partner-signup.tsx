"use client";

import { tr } from "@/lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ImagePlus, Loader2, MapPinned, Plus, Rows2, Store, Users, X } from "lucide-react";
import { authService, geoService, getAccessToken, hallService, hasMorningSession, isApiError, NAHOR_SESSION, partnerService, type DistrictRead, type RegionRead, type VenueCreate } from "@/lib/api";
import { getTelegramUser } from "@/lib/telegram";
import { useAuth } from "@/contexts/AuthContext";
import { VENUE_PHOTOS_MAX, uploadShrunk } from "@/lib/image-upload";
import { setPanelNotice } from "@/lib/panel-notice";
import { CodeStep } from "./code-step";
import { ChoiceChip, Dropdown, NumberField, RowButton, WEEKDAYS, daysLabel } from "./signup-ui";
import { PasswordInput } from "./partner-login";
import { Field, MIN_PASSWORD, PhoneInput, PrimaryButton, Screen, UserFacingError, authError, formatPhone, inputCls, timeInputCls, toE164 } from "./ui";

/*
 * Hamkor akkaunti va birinchi muassasa (restoran yoki to'yxona). Figma oqimi:
 *  1) "Restoraningizni kiriting": nomi, faoliyat turi (Restoran / To'yxona), manzil (alohida "Manzil" ekrani)
 *  2) "Vaqt & Zal sozlamalari": joylar (to'yxona — kichik va katta zal, /venue/hall/settings ga yoziladi,
 *     filialning capacity_min/max — shu sig'imlar; restoran — o'rindiqlar), ish vaqti, ish kunlari,
 *     minimal oldindan band qilish vaqti
 *  2b) "Media va vizual": logo va rasmlar (muassasa yaratilgach yuklanadi; o'tkazib yuborsa ham bo'ladi)
 *  3) Egasi: telefon raqami va parol (akkaunt bo'lmasa). Ism so'ralmaydi: backend register'da ism va
 *     familiya majburiy — Telegram profilidagi ism, bo'lmasa (yoki familiya bo'lmasa) muassasa nomi yuboriladi
 *  4) Raqam ro'yxatda bo'lsa — shu parol bilan kirish; bo'lmasa — akkaunt ochiladi.
 *     Telegram kodi faqat backend talab qilsa (phone-check: verification_required) so'raladi
 *  5) Tarmoq + birinchi filial bitta so'rovda (POST /venue/groups), keyin ish vaqti
 * Kirib turgan foydalanuvchi (masalan, mini ilova mijozi) uchun 3–4 qadamlar o'tkazib yuboriladi.
 * To'yxona narxlari, zallar va dasturxon paketlari keyin Sozlamalar → To'yxona sozlamalarida kiritiladi.
 */

export type VenueKind = "restoran" | "toyxona";

type Step = "venue" | "address" | "details" | "capacity" | "hours" | "days" | "media" | "owner" | "code" | "password" | "submit";

const KIND_TEXT: Record<VenueKind, { title: string; label: string; photos: string; advance: { value: number; label: string }[] }> = {
  restoran: {
    title: tr("Restoraningizni kiriting"),
    label: tr("Restoran"),
    photos: tr("Restoran rasmlari"),
    advance: [
      { value: 0, label: tr("Shu kun") },
      { value: 1, label: tr("{0} kun", 1) },
      { value: 2, label: tr("{0} kun", 2) },
    ],
  },
  toyxona: {
    title: tr("To‘yxonangizni kiriting"),
    label: tr("To‘yxona"),
    photos: tr("To‘yxona rasmlari"),
    advance: [
      { value: 1, label: tr("{0} kun", 1) },
      { value: 2, label: tr("{0} kun", 2) },
      { value: 3, label: tr("{0} kun", 3) },
    ],
  },
};

const MAX_PHOTOS = VENUE_PHOTOS_MAX;
const SUBTITLE = tr("Ma’lumotlarni to‘g‘ri kiritilishiga e’tiborli bo‘ling!");

type LocalImage = { file: File; preview: string };

const positiveInt = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export function PartnerSignup({ kind: initialKind, onBack, onDone }: { kind: VenueKind; onBack: () => void; onDone: () => void }) {
  const { user } = useAuth();
  /** Faoliyat turi birinchi ekranda almashtiriladi */
  const [kind, setKind] = useState<VenueKind>(initialKind);
  const text = KIND_TEXT[kind];
  const [step, setStep] = useState<Step>("venue");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 1) Muassasa
  const [name, setName] = useState("");
  const [regions, setRegions] = useState<RegionRead[]>([]);
  const [districts, setDistricts] = useState<DistrictRead[]>([]);
  const [regionId, setRegionId] = useState<number | null>(null);
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [street, setStreet] = useState("");
  const [house, setHouse] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  // 2) Turiga xos
  const [seats, setSeats] = useState("");
  const [smallHall, setSmallHall] = useState("");
  const [bigHall, setBigHall] = useState("");
  /** Yaratilgan filial — qayta urinishda ikkinchi filial ochilmaydi */
  const [createdVenueId, setCreatedVenueId] = useState<number | null>(null);
  const [createdGroupId, setCreatedGroupId] = useState<number | null>(null);
  /** Ish vaqti: "Vaqt sozlamalari" da tasdiqlangach to'ladi */
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");
  const [hoursDraft, setHoursDraft] = useState({ opens: "10:00", closes: "23:00" });
  /** Ish kunlari: 0 = Dushanba … 6 = Yakshanba */
  const [days, setDays] = useState<number[]>([]);
  const [daysDraft, setDaysDraft] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [minAdvance, setMinAdvance] = useState<number>(initialKind === "toyxona" ? 3 : 0);
  /** Zal / o'rindiq qiymatlari alohida ekranda tahrirlanadi, "Keyingisi" bosilganda saqlanadi */
  const [capDraft, setCapDraft] = useState({ seats: "", small: "", big: "" });

  // 2b) Media
  const [logo, setLogo] = useState<LocalImage | null>(null);
  const [photos, setPhotos] = useState<LocalImage[]>([]);
  const [mediaDone, setMediaDone] = useState(false);
  /** Muassasa yaratildi, lekin rasmlar yuklanmadi — foydalanuvchiga aytiladi */
  const logoInput = useRef<HTMLInputElement>(null);
  const photosInput = useRef<HTMLInputElement>(null);

  // 3–4) Egasi va akkaunt (ism-familiya — Telegram profilidan)
  const [tgUser] = useState(() => getTelegramUser());
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [registered, setRegistered] = useState(false);
  /** Akkaunt tayyor (kirilgan) — qayta urinishda qayta ro'yxatdan o'tkazilmaydi */
  const [accountCreated, setAccountCreated] = useState(false);
  const accountReady = accountCreated || Boolean(user);
  /** Kirib turgan akkauntda parol bormi (bo'lmasa — o'rnatiladi) */
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);

  useEffect(() => {
    geoService.getRegions().then(setRegions).catch(() => setError(tr("Viloyatlarni yuklab bo‘lmadi. Sahifani yangilang.")));
  }, []);

  useEffect(() => {
    if (!regionId) return;
    geoService
      .getDistricts(regionId)
      .then(setDistricts)
      .catch(() => setError(tr("Tumanlarni yuklab bo‘lmadi")));
  }, [regionId]);

  // Kirib turgan foydalanuvchi: parol o'rnatilganmi?
  useEffect(() => {
    if (!user?.phone) return;
    authService
      .checkPhone(user.phone)
      .then((r) => setHasPassword(r.password_required))
      .catch(() => setHasPassword(true));
  }, [user?.phone]);

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };

  const district = districts.find((d) => d.id === districtId) ?? null;

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError(tr("Qurilma joylashuvni aniqlay olmaydi"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError(tr("Joylashuvga ruxsat berilmadi. Ruxsat bering yoki davom eting — muassasa tuman markazida belgilanadi."));
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  // --- 5) Muassasani yaratish ---
  const halls = [
    { key: "kichik", name: "Kichik zal", capacity: positiveInt(smallHall) },
    { key: "katta", name: "Katta zal", capacity: positiveInt(bigHall) },
  ].filter((h): h is { key: string; name: string; capacity: number } => h.capacity !== null);
  const capacities = halls.map((h) => h.capacity);

  const createVenue = async () => {
    let venueId = createdVenueId;
    if (venueId === null) {
      const venuePhone = user?.phone || toE164(phone);
      const lat = coords?.lat ?? Number(district?.latitude);
      const lng = coords?.lng ?? Number(district?.longitude);
      const branch: VenueCreate = {
        name: name.trim(),
        venue_type: kind,
        district_id: districtId as number,
        street: street.trim(),
        house_number: house.trim(),
        latitude: lat,
        longitude: lng,
        phone: venuePhone,
        min_advance_booking_days: minAdvance,
        ...(kind === "restoran"
          ? { total_seats: positiveInt(seats) }
          : { capacity_min: capacities.length > 1 ? Math.min(...capacities) : null, capacity_max: Math.max(...capacities) }),
      };
      try {
        const res = await partnerService.createGroupWithBranch({ group: { name: name.trim(), primary_venue_type: kind }, branch });
        venueId = res.branches[0].id;
        setCreatedGroupId(res.group.id);
      } catch (err) {
        if (isApiError(err) && err.status === 409) {
          // Bir egaga bitta tarmoq: mavjud tarmoqqa yangi filial sifatida
          const group = await partnerService.getMyGroup();
          venueId = (await partnerService.createVenue(branch, group.id)).id;
          setCreatedGroupId(group.id);
        } else {
          throw err;
        }
      }
      setCreatedVenueId(venueId);
    }
    await partnerService.updateWorkingHours(venueId, {
      days: Array.from({ length: 7 }, (_, weekday) =>
        days.includes(weekday)
          ? { weekday, opens_at: `${opens}:00`, closes_at: `${closes}:00`, is_closed: false }
          : { weekday, opens_at: null, closes_at: null, is_closed: true },
      ),
    });
    if (kind === "toyxona") {
      // Zallar va seanslar: ertalabki Nahor osh + backend standartidagi kunduzgi va kechki seans; narxlar standartdan
      const current = await hallService.getSettings(venueId);
      const sessions = hasMorningSession(current.sessions) ? current.sessions : [{ ...NAHOR_SESSION, label: tr(NAHOR_SESSION.label) }, ...current.sessions];
      await hallService.saveSettings(venueId, current, { halls, sessions });
      // Zallar mijoz ilovasida ko'rinsin (sig'im va zallar ro'yxati venue'ga)
      await hallService.syncVenueHalls(venueId, halls).catch(() => {});
    }
    // Yangi muassasa `draft`: nashrni panelning o'zi yuboradi (admin/page.tsx) — bu yerda kutilmaydi
    return venueId;
  };

  /** Logo va rasmlarni yuklash (muassasa yaratilgach). Xato muassasani to'xtatmaydi — ogohlantirish qaytadi */
  const uploadMedia = async (venueId: number): Promise<string | null> => {
    if (mediaDone || (!logo && photos.length === 0)) return null;
    const groupId = createdGroupId ?? (await partnerService.getMyGroup().then((g) => g.id).catch(() => null));
    const failed = { logo: false, photos: 0 };
    const saveLogo = async () => {
      if (!logo) return;
      try {
        if (groupId === null) throw new Error(tr("Tarmoq topilmadi"));
        await partnerService.updateGroup(groupId, { logo_url: await uploadShrunk(logo.file, 600) }, venueId);
      } catch {
        failed.logo = true;
      }
    };
    const savePhotos = async () => {
      if (photos.length === 0) return;
      // Parallel yuklanadi, tartibi saqlanadi (birinchisi muqova); yuklanganlari bitta so'rovda yoziladi
      const results = await Promise.allSettled(photos.map((p) => uploadShrunk(p.file)));
      const urls = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      failed.photos = photos.length - urls.length;
      if (urls.length === 0) return;
      try {
        await partnerService.replaceVenuePhotos(venueId, urls);
      } catch {
        failed.photos = photos.length;
      }
    };
    await Promise.all([saveLogo(), savePhotos()]);
    setMediaDone(true);
    const warnings = [
      failed.logo && tr("Logo yuklanmadi."),
      failed.photos > 0 && tr("{0} ta rasm yuklanmadi. Sozlamalar → Tahrirlash → Rasmlar bo‘limida qo‘shing.", failed.photos),
    ].filter(Boolean);
    return warnings.length ? warnings.join(" ") : null;
  };

  /**
   * Akkaunt (kerak bo'lsa) → muassasa. Akkaunt qadami muvaffaqiyatsiz bo'lsa — xato o'sha qadamda
   * ko'rsatiladi (`accountFailStep`), muassasa yaratilmaydi. Muassasa xatosida — "Qayta urinish".
   * Avval bu yerda akkaunt ochilmasa ham "Qayta urinish" tokensiz POST /venue/groups yuborardi
   * va backend "Avtorizatsiya talab qilinadi" qaytarardi.
   */
  const finish = async (afterAccount?: () => Promise<void>, accountFailStep: Step = "owner") => {
    setBusy(true);
    setError(null);
    if (afterAccount) {
      try {
        await afterAccount();
        setAccountCreated(true);
      } catch (err) {
        setError(authError(err, tr("Akkauntni ochib bo‘lmadi")));
        setStep(accountFailStep);
        setBusy(false);
        return;
      }
    }
    if (!getAccessToken()) {
      setError(tr("Sessiya topilmadi. Telefon raqami va parol bilan qayta kiring."));
      setAccountCreated(false);
      setStep("owner");
      setBusy(false);
      return;
    }
    try {
      const venueId = await createVenue();
      const warning = await uploadMedia(venueId);
      // Profilni panel o'zi yuklaydi. Yuklanmagan rasmlar haqida panel xabar beradi
      if (warning) setPanelNotice(warning);
      onDone();
    } catch (err) {
      setError(authError(err, kind === "toyxona" ? tr("To‘yxonani yaratib bo‘lmadi") : tr("Restoranni yaratib bo‘lmadi")));
      setStep("submit");
    } finally {
      setBusy(false);
    }
  };

  const region = regions.find((r) => r.id === regionId) ?? null;
  const addressDone = Boolean(districtId && street.trim() && house.trim());
  const addressLabel = addressDone
    ? [region?.name, district?.name, `${street.trim()} ${house.trim()}`].filter(Boolean).join(", ")
    : null;

  // ---------- 1) Muassasa: nomi, faoliyat turi, manzil ----------
  if (step === "venue") {
    const valid = name.trim() && addressDone;
    return (
      <Screen
        title={text.title}
        stepKey="venue"
        subtitle={SUBTITLE}
        onBack={onBack}
        error={error}
        footer={
          <PrimaryButton onClick={() => go("details")} disabled={!valid}>
            {tr("Tasdiqlash")}
          </PrimaryButton>
        }
      >
        <Field label={tr("Joyingiz nomini kiriting")}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Yozish")} maxLength={255} className={inputCls} />
        </Field>
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">{tr("Faoliyat turini tanlang")}</span>
          <div role="radiogroup" aria-label={tr("Faoliyat turi")} className="flex flex-wrap gap-3">
            {(["restoran", "toyxona"] as const).map((k) => (
              <ChoiceChip
                key={k}
                label={KIND_TEXT[k].label}
                selected={kind === k}
                onClick={() => {
                  setKind(k);
                  setMinAdvance(KIND_TEXT[k].advance.some((a) => a.value === minAdvance) ? minAdvance : KIND_TEXT[k].advance[0].value);
                }}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">{tr("Manzilni kiritish")}</span>
          <RowButton value={addressLabel} placeholder={tr("Manzilni kiriting")} onClick={() => go("address")} />
        </div>
      </Screen>
    );
  }

  // ---------- 1b) Manzil: viloyat, tuman (shahar), ko'cha, uy, xaritada joy ----------
  if (step === "address") {
    const picked = Boolean(regionId && districtId);
    const valid = picked && street.trim() && house.trim();
    return (
      <Screen
        title={tr("Manzil")}
        onBack={() => go("venue")}
        error={error}
        footer={
          picked ? (
            <PrimaryButton onClick={() => go("venue")} disabled={!valid}>
              {tr("Tasdiqlash")}
            </PrimaryButton>
          ) : (
            <PrimaryButton onClick={() => go("venue")}>{tr("Ortga")}</PrimaryButton>
          )
        }
      >
        <Dropdown
          label={picked ? tr("Viloyat") : tr("Qaysi viloyat")}
          value={regionId}
          options={regions.map((r) => ({ value: r.id, label: r.name }))}
          onChange={(id) => {
            if (id === regionId) return;
            setRegionId(id);
            setDistrictId(null);
            setDistricts([]);
          }}
        />
        <Dropdown
          label={picked ? tr("Shahar") : tr("Tumanni kiriting")}
          value={districtId}
          options={districts.map((d) => ({ value: d.id, label: d.name }))}
          onChange={setDistrictId}
          disabled={!regionId}
        />
        {picked && (
          <>
            <Field label={tr("Ko‘cha")}>
              <input value={street} onChange={(e) => setStreet(e.target.value)} placeholder={tr("Ko‘cha nomini yozing")} className={inputCls} />
            </Field>
            <Field label={tr("Uy")}>
              <input value={house} onChange={(e) => setHouse(e.target.value)} placeholder={tr("Uy raqamini yozing")} className={inputCls} />
            </Field>
          </>
        )}
        <div className="flex flex-col items-center gap-1.5 pt-2">
          <button
            type="button"
            onClick={detectLocation}
            className="flex min-h-11 items-center gap-4 px-2 text-[20px] font-semibold tracking-[-0.01em] text-black cursor-pointer dark:text-white"
          >
            {coords ? tr("Joylashuv belgilandi") : tr("Xarita orqali belgilash")}
            {locating ? (
              <Loader2 className="size-7 animate-spin" />
            ) : coords ? (
              <Check className="size-7 text-[#E85102]" />
            ) : (
              <MapPinned className="size-7 stroke-[1.5]" />
            )}
          </button>
          <span className="text-center text-[13px] text-[#667085] dark:text-white/55">
            {coords
              ? `${coords.lat}, ${coords.lng}`
              : tr("Muassasada turib bosing — joriy joylashuv belgilanadi. Belgilanmasa, tuman markazi olinadi")}
          </span>
        </div>
      </Screen>
    );
  }

  const small = positiveInt(smallHall);
  const big = positiveInt(bigHall);
  const capacityLabel =
    kind === "toyxona"
      ? [small && tr("Kichik zal {0}", small), big && tr("Katta zal {0}", big)].filter(Boolean).join(" · ") || null
      : positiveInt(seats)
        ? tr("{0} o‘rindiq", positiveInt(seats))
        : null;

  // ---------- 2) Vaqt & Zal sozlamalari ----------
  if (step === "details") {
    const valid = capacityLabel !== null && Boolean(opens && closes) && days.length > 0;
    return (
      <Screen
        title={kind === "toyxona" ? tr("Vaqt & Zal sozlamalari") : tr("Vaqt & Stol sozlamalari")}
        subtitle={SUBTITLE}
        onBack={() => go("venue")}
        error={error}
        footer={
          <PrimaryButton onClick={() => go("media")} disabled={!valid}>
            {tr("Keyingisi")}
          </PrimaryButton>
        }
      >
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">
            {kind === "toyxona" ? tr("To‘yxonadagi zallar sig‘imini belgilang") : tr("Restorandagi o‘rindiqlar sonini belgilang")}
          </span>
          <RowButton
            value={capacityLabel}
            placeholder="00"
            onClick={() => {
              setCapDraft({ seats, small: smallHall, big: bigHall });
              go("capacity");
            }}
          />
        </div>
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">{tr("Ish vaqtini belgilang")}</span>
          <RowButton
            value={opens && closes ? `${opens} – ${closes}` : null}
            placeholder="00 : 00"
            onClick={() => {
              if (opens && closes) setHoursDraft({ opens, closes });
              go("hours");
            }}
          />
        </div>
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">{tr("Ish kunlarini belgilang")}</span>
          <RowButton
            value={daysLabel(days) || null}
            placeholder={tr("Dush / Yak")}
            onClick={() => {
              if (days.length) setDaysDraft(days);
              go("days");
            }}
          />
        </div>
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">{tr("Minimal oldindan band qilish vaqti")}</span>
          <div role="radiogroup" aria-label={tr("Minimal oldindan band qilish vaqti")} className="flex flex-wrap gap-2.5">
            {text.advance.map((a) => (
              <ChoiceChip key={a.value} size="sm" label={a.label} selected={minAdvance === a.value} onClick={() => setMinAdvance(a.value)} />
            ))}
          </div>
        </div>
      </Screen>
    );
  }

  // ---------- 2a) Joylar: to'yxona — kichik va katta zal; restoran — o'rindiqlar ----------
  if (step === "capacity") {
    const dSmall = positiveInt(capDraft.small);
    const dBig = positiveInt(capDraft.big);
    const capError = kind === "toyxona" && dSmall && dBig && dSmall > dBig ? tr("Kichik zal sig‘imi kattasidan oshmasin") : null;
    const valid = kind === "restoran" ? positiveInt(capDraft.seats) !== null : (dSmall !== null || dBig !== null) && !capError;
    const save = () => {
      setSeats(capDraft.seats);
      setSmallHall(capDraft.small);
      setBigHall(capDraft.big);
      go("details");
    };
    return (
      <Screen
        title={kind === "toyxona" ? tr("Zallar") : tr("Stollar")}
        subtitle={SUBTITLE}
        onBack={() => go("details")}
        error={error || capError}
        footer={
          <PrimaryButton onClick={save} disabled={!valid}>
            {tr("Keyingisi")}
          </PrimaryButton>
        }
      >
        {kind === "toyxona" ? (
          <>
            <NumberField
              label="Kichik zal"
              value={capDraft.small}
              onChange={(v) => setCapDraft({ ...capDraft, small: v })}
              icon={<Rows2 className="size-6" />}
              hint={tr("Necha kishi sig‘adi. Kichik zal bo‘lmasa — bo‘sh qoldiring")} 
            />
            <NumberField
              label="Katta zal"
              value={capDraft.big}
              onChange={(v) => setCapDraft({ ...capDraft, big: v })}
              icon={<Users className="size-6" />}
              hint={tr("Necha kishi sig‘adi. Narxlar va dasturxon paketlari keyin panelda kiritiladi")}
            />
          </>
        ) : (
          <NumberField
            label={tr("O‘rindiqlar soni")}
            value={capDraft.seats}
            onChange={(v) => setCapDraft({ ...capDraft, seats: v })}
            icon={<Users className="size-6" />}
            hint={tr("Stollar va menyu keyin hamkor panelida qo‘shiladi")} 
          />
        )}
      </Screen>
    );
  }

  // ---------- 2b) Vaqt sozlamalari: ish boshlash va tugash vaqti ----------
  if (step === "hours") {
    const valid = /^\d{2}:\d{2}$/.test(hoursDraft.opens) && /^\d{2}:\d{2}$/.test(hoursDraft.closes) && hoursDraft.opens !== hoursDraft.closes;
    return (
      <Screen
        title={tr("Vaqt sozlamalari")}
        subtitle={SUBTITLE}
        onBack={() => go("details")}
        error={error}
        footer={
          <PrimaryButton
            onClick={() => {
              setOpens(hoursDraft.opens);
              setCloses(hoursDraft.closes);
              go("details");
            }}
            disabled={!valid}
          >
            {tr("Tasdiqlash")}
          </PrimaryButton>
        }
      >
        {(
          [
            ["opens", tr("Ish boshlash vaqti")],
            ["closes", tr("Ish tugash vaqti")],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} label={label}>
            <input type="time" value={hoursDraft[key]} onChange={(e) => setHoursDraft({ ...hoursDraft, [key]: e.target.value })} className={timeInputCls} />
          </Field>
        ))}
        {hoursDraft.closes && hoursDraft.closes < hoursDraft.opens && (
          <p className="text-[13px] text-[#667085] dark:text-white/55">{tr("Yopilish vaqti ertasi kunga o‘tadi (tungi ish vaqti).")}</p>
        )}
      </Screen>
    );
  }

  // ---------- 2c) Ish kunlari ----------
  if (step === "days") {
    const toggle = (d: number) => setDaysDraft((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
    const confirm = () => {
      setDays(daysDraft);
      go("details");
    };
    return (
      <Screen
        title={tr("Vaqt sozlamalari")}
        subtitle={SUBTITLE}
        onBack={() => go("details")}
        error={error}
        footer={
          <PrimaryButton onClick={confirm} disabled={daysDraft.length === 0}>
            {tr("Tasdiqlash")}
          </PrimaryButton>
        }
      >
        <div className="flex flex-col gap-2.5">
          <span className="text-base font-semibold text-black dark:text-white">{tr("Hafta davomidagi ish kunlarini kiriting")}</span>
          <div className="flex h-[55px] items-center justify-between rounded-[20px] border-2 border-[#E85102] bg-white px-4 text-lg font-medium text-black dark:bg-white/5 dark:text-white">
            <span className={daysDraft.length ? "" : "text-[#98A2B3]"}>{daysLabel(daysDraft) || tr("Kunlarni tanlang")}</span>
            <CalendarDays className="size-6 stroke-[1.5]" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-3 rounded-[16px] border border-[#D0D5DD] p-3 dark:border-white/10">
            <div role="group" aria-label={tr("Ish kunlari")} className="grid grid-cols-5 gap-2.5">
              {WEEKDAYS.map((label, d) => {
                const on = daysDraft.includes(d);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(d)}
                    className={`h-11 rounded-[10px] border text-[15px] font-semibold transition-colors cursor-pointer ${
                      on
                        ? "border-[#E85102] bg-[#E85102] text-white"
                        : "border-black/70 bg-white text-black dark:border-white/40 dark:bg-transparent dark:text-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2 text-[13px] font-semibold">
              <button type="button" onClick={() => setDaysDraft([0, 1, 2, 3, 4, 5, 6])} className="h-9 rounded-full px-3 text-[#E85102] cursor-pointer">
                {tr("Har kuni")}
              </button>
              <button type="button" onClick={() => setDaysDraft([0, 1, 2, 3, 4])} className="h-9 rounded-full px-3 text-[#E85102] cursor-pointer">
                {tr("Dush–Jum")}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={confirm}
            disabled={daysDraft.length === 0}
            className="self-end h-11 rounded-[14px] bg-[#E85102] px-4 text-[16px] font-semibold text-white cursor-pointer disabled:opacity-40"
          >
            {tr("Belgilash")}
          </button>
        </div>
      </Screen>
    );
  }

  // ---------- 2d) Media va vizual: logo va rasmlar (ixtiyoriy) ----------
  if (step === "media") {
    const pickLogo = (file?: File) => {
      if (!file || !file.type.startsWith("image/")) return;
      if (logo) URL.revokeObjectURL(logo.preview);
      setLogo({ file, preview: URL.createObjectURL(file) });
    };
    const addPhotos = (list: FileList | null) => {
      const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
      setPhotos((prev) => [...prev, ...files.slice(0, MAX_PHOTOS - prev.length).map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
    };
    const removePhoto = (i: number) =>
      setPhotos((prev) => {
        URL.revokeObjectURL(prev[i].preview);
        return prev.filter((_, k) => k !== i);
      });
    const next = () => {
      if (accountReady) go(user && hasPassword === false ? "password" : "submit");
      else go("owner");
    };
    return (
      <Screen
        title={tr("Media va vizual")}
        onBack={() => go("details")}
        error={error}
        footer={
          <PrimaryButton onClick={next}>{logo || photos.length ? tr("Keyingisi") : tr("O‘tkazib yuborish")}</PrimaryButton>
        }
      >
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => logoInput.current?.click()}
            aria-label={tr("Logo tanlash")}
            className="grid size-[116px] shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#D0D5DD] bg-white text-[#98A2B3] cursor-pointer dark:border-white/15 dark:bg-white/5"
          >
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo.preview} alt="" className="size-full object-cover" />
            ) : (
              <Store className="size-8 stroke-[1.5]" />
            )}
          </button>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[20px] font-semibold text-black dark:text-white">{tr("Logo")}</span>
            <span className="text-[13px] leading-[18px] text-[#667085] dark:text-white/60">{tr("Tavsiya: 500×500px. Xaritada va profil rasmida ko‘rinadi.")}</span>
            <button type="button" onClick={() => logoInput.current?.click()} className="self-start py-1 text-[15px] font-semibold text-[#E85102] cursor-pointer">
              {logo ? tr("Boshqa fayl tanlash") : tr("Fayl tanlash")}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[18px] font-semibold text-black dark:text-white">{text.photos}</span>
            <span className="rounded-md bg-[#F2F4F7] px-2 py-0.5 text-[13px] font-medium text-[#475467] dark:bg-white/10 dark:text-white/70">
              {photos.length}/{MAX_PHOTOS}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => photosInput.current?.click()}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[12px] border-2 border-[#D0D5DD] bg-white text-[13px] font-medium text-[#475467] cursor-pointer active:scale-[0.98] dark:border-white/15 dark:bg-white/5 dark:text-white/70"
              >
                {photos.length ? <ImagePlus className="size-6 stroke-[1.5]" /> : <Plus className="size-6 stroke-[1.5]" />}
                {tr("Qo‘shish")}
              </button>
            )}
            {photos.map((p, i) => (
              <div key={p.preview} className="relative aspect-square overflow-hidden rounded-[12px] bg-[#F2F4F7] dark:bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt={tr("{0}-rasm", i + 1)} className="size-full object-cover" />
                {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-[#E85102] px-1.5 py-0.5 text-[10px] font-semibold text-white">{tr("Muqova")}</span>}
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  aria-label={tr("{0}-rasmni olib tashlash", i + 1)}
                  className="absolute right-0.5 top-0.5 grid size-9 place-items-center text-white cursor-pointer"
                >
                  <span className="grid size-6 place-items-center rounded-full bg-black/55">
                    <X className="size-3.5" />
                  </span>
                </button>
              </div>
            ))}
          </div>
          <span className="text-[13px] text-[#667085] dark:text-white/55">{tr("Birinchi rasm — muqova. Rasmlarni keyin Sozlamalarda ham o‘zgartirish mumkin.")}</span>
        </div>

        <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => (pickLogo(e.target.files?.[0]), (e.target.value = ""))} />
        <input ref={photosInput} type="file" accept="image/*" multiple hidden onChange={(e) => (addPhotos(e.target.files), (e.target.value = ""))} />
      </Screen>
    );
  }

  /** Akkaunt ochish (yoki parolsiz akkauntga kirib parol o'rnatish), keyin muassasa. `token` — Telegram kodi tasdig'i (talab qilinsa) */
  const createAccount = (token: string | null, existing = registered) =>
    finish(async () => {
      if (existing) {
        await authService.login({ phone: toE164(phone), verification_token: token });
        await authService.setPassword({ new_password: password });
      } else {
        await authService.register({
          phone: toE164(phone),
          first_name: tgUser?.first_name?.trim() || name.trim(),
          last_name: tgUser?.last_name?.trim() || name.trim(),
          password,
          district_id: districtId,
          verification_token: token,
        });
      }
    });

  // ---------- 3) Egasi: telefon raqami va parol ----------
  if (step === "owner") {
    const valid = phone.length === 9 && password.length > 0;
    const submit = async () => {
      setBusy(true);
      setError(null);
      let res;
      try {
        res = await authService.checkPhone(toE164(phone));
      } catch (err) {
        setError(authError(err, tr("Raqamni tekshirib bo‘lmadi")));
        setBusy(false);
        return;
      }
      setBusy(false);
      setRegistered(res.registered);
      if (res.registered && res.password_required) {
        // Mavjud akkaunt: shu parol bilan kiriladi, muassasa unga qo'shiladi
        await finish(async () => {
          try {
            await authService.login({ phone: toE164(phone), password });
          } catch (err) {
            if (isApiError(err) && (err.status === 401 || err.status === 400)) {
              throw new UserFacingError(
                tr("+998 {0} raqami allaqachon ro‘yxatdan o‘tgan va unga boshqa parol o‘rnatilgan. Shu raqamga avval qo‘ygan parolingizni kiriting yoki boshqa raqam bilan oching.", formatPhone(phone)),
              );
            }
            throw err;
          }
        });
        return;
      }
      // Yangi akkaunt yoki parolsiz akkaunt: parol shu yerda o'rnatiladi
      if (password.length < MIN_PASSWORD) {
        setError(tr("Parol kamida {0} ta belgidan iborat bo‘lsin", MIN_PASSWORD));
        return;
      }
      if (res.verification_required) return go("code");
      await createAccount(null, res.registered);
    };
    return (
      <Screen
        title={tr("Muassasa egasi")}
        subtitle={tr("Hamkor paneliga shu telefon raqami va parol bilan kirasiz")}
        onBack={() => go("media")}
        error={error}
        footer={
          <PrimaryButton onClick={submit} disabled={!valid} loading={busy}>
            {tr("Davom etish")}
          </PrimaryButton>
        }
      >
        <Field label={tr("Telefon raqami")}>
          <PhoneInput value={phone} onChange={setPhone}  />
        </Field>
        <Field label={tr("Parol")} hint={tr("Yangi akkaunt uchun kamida {0} ta belgi. Akkauntingiz bo‘lsa — joriy parolingiz", MIN_PASSWORD)}>
          <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" onEnter={() => valid && !busy && submit()} />
        </Field>
      </Screen>
    );
  }

  // ---------- 4) Telegram kodi (faqat backend talab qilsa) → akkaunt → muassasa ----------
  if (step === "code") {
    return (
      <CodeStep
        phone={phone}
        purpose={registered ? "login" : "register"}
        onBack={() => go("owner")}
        onVerified={(token) => createAccount(token)}
      />
    );
  }

  // ---------- 4b) Kirib turgan, lekin parolsiz akkaunt: parol o'rnatish ----------
  if (step === "password") {
    const valid = password.length >= MIN_PASSWORD && password === password2;
    const submit = () => finish(() => authService.setPassword({ new_password: password }), "password");
    return (
      <Screen
        title={tr("Parol o‘rnating")}
        subtitle={tr("Hamkor paneliga telefon raqami va shu parol bilan kirasiz")}
        onBack={() => go("media")}
        error={error}
        footer={
          <PrimaryButton onClick={submit} disabled={!valid} loading={busy}>
            {kind === "toyxona" ? tr("To‘yxonani yaratish") : tr("Restoranni yaratish")}
          </PrimaryButton>
        }
      >
        <Field label={tr("Parol")} hint={tr("Kamida {0} ta belgi", MIN_PASSWORD)}>
          <PasswordInput value={password} onChange={setPassword}  autoComplete="new-password" />
        </Field>
        <Field label={tr("Parolni takrorlang")}>
          <PasswordInput value={password2} onChange={setPassword2} autoComplete="new-password" onEnter={() => valid && submit()} />
        </Field>
        {password2 && password !== password2 && <p className="text-sm text-red-500 font-medium">{tr("Parollar bir xil emas")}</p>}
      </Screen>
    );
  }

  // ---------- 5) Yaratish (kirgan akkaunt yoki xatodan keyin qayta urinish) ----------
  return (
    <Screen
      title={kind === "toyxona" ? tr("To‘yxonani yaratish") : tr("Restoranni yaratish")}
      subtitle={`${name.trim()} · ${[street.trim(), house.trim()].filter(Boolean).join(", ")}`}
      onBack={() => go("media")}
      error={error}
      footer={
        <PrimaryButton onClick={() => finish()} loading={busy}>
          {error ? tr("Qayta urinish") : tr("Yaratish")}
        </PrimaryButton>
      }
    >
      <p className="text-base text-[#667085] dark:text-white/70">
        {user
          ? kind === "toyxona"
            ? tr("To‘yxona {0} {1} akkauntiga qo‘shiladi.", user.first_name, user.last_name)
            : tr("Restoran {0} {1} akkauntiga qo‘shiladi.", user.first_name, user.last_name)
          : tr("Akkaunt ochildi (+998 {0}).", formatPhone(phone))}
        {" "}{tr("Yaratilgach, mijozlar ilovasida ko‘rinadi.")}
      </p>
    </Screen>
  );
}
