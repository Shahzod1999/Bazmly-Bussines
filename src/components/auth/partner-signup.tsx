"use client";

import React, { useEffect, useState } from "react";
import { Check, LocateFixed, Loader2 } from "lucide-react";
import { authService, geoService, getAccessToken, isApiError, partnerService, type DistrictRead, type RegionRead, type VenueCreate } from "@/lib/api";
import { getTelegramUser } from "@/lib/telegram";
import { useAuth } from "@/contexts/AuthContext";
import { CodeStep } from "./code-step";
import { PasswordInput } from "./partner-login";
import { Field, MIN_PASSWORD, PhoneInput, PrimaryButton, Screen, UserFacingError, authError, formatPhone, inputCls, timeInputCls, toE164, twoCols } from "./ui";

/*
 * Hamkor akkaunti va birinchi muassasa (restoran yoki to'yxona).
 *  1) Muassasa: nomi, manzili, joylashuvi
 *  2) Turiga xos: restoran — o'rindiqlar soni; to'yxona — zal sig'imi (min–maks). Ikkalasida ish vaqti
 *  3) Egasi: telefon raqami va parol (akkaunt bo'lmasa). Ism-familiya Telegram profilidan olinadi;
 *     Telegram bermagan qismigina alohida so'raladi (backend register'da ism va familiya majburiy)
 *  4) Raqam ro'yxatda bo'lsa — shu parol bilan kirish; bo'lmasa — akkaunt ochiladi.
 *     Telegram kodi faqat backend talab qilsa (phone-check: verification_required) so'raladi
 *  5) Tarmoq + birinchi filial bitta so'rovda (POST /venue/groups), keyin ish vaqti
 * Kirib turgan foydalanuvchi (masalan, mini ilova mijozi) uchun 3–4 qadamlar o'tkazib yuboriladi.
 * To'yxona narxlari, zallar va dasturxon paketlari keyin Sozlamalar → To'yxona sozlamalarida kiritiladi.
 */

export type VenueKind = "restoran" | "toyxona";

type Step = "venue" | "details" | "owner" | "names" | "code" | "password" | "submit";

const KIND_TEXT: Record<VenueKind, { title: string; name: string; namePh: string }> = {
  restoran: { title: "Restoraningizni kiriting", name: "Restoran nomi", namePh: "Masalan, Rayhon" },
  toyxona: { title: "To‘yxonangizni kiriting", name: "To‘yxona nomi", namePh: "Masalan, Navro‘z to‘yxonasi" },
};

const positiveInt = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export function PartnerSignup({ kind, onBack, onDone }: { kind: VenueKind; onBack: () => void; onDone: () => void }) {
  const { user, refreshUser } = useAuth();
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
  const [capMin, setCapMin] = useState("");
  const [capMax, setCapMax] = useState("");
  const [opens, setOpens] = useState(kind === "toyxona" ? "10:00" : "09:00");
  const [closes, setCloses] = useState("23:00");

  // 3–4) Egasi va akkaunt (ism-familiya — Telegram profilidan)
  const [tgUser] = useState(() => getTelegramUser());
  const [firstName, setFirstName] = useState(() => tgUser?.first_name?.trim() ?? "");
  const [lastName, setLastName] = useState(() => tgUser?.last_name?.trim() ?? "");
  /** Telegram bermagan ism qismlari — faqat shular so'raladi */
  const [askFirst] = useState(() => !tgUser?.first_name?.trim());
  const [askLast] = useState(() => !tgUser?.last_name?.trim());
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [registered, setRegistered] = useState(false);
  /** Backend raqamni Telegram kodi bilan tasdiqlashni talab qiladimi (phone-check javobi) */
  const [verificationRequired, setVerificationRequired] = useState(false);
  /** Akkaunt tayyor (kirilgan) — qayta urinishda qayta ro'yxatdan o'tkazilmaydi */
  const [accountCreated, setAccountCreated] = useState(false);
  const accountReady = accountCreated || Boolean(user);
  /** Kirib turgan akkauntda parol bormi (bo'lmasa — o'rnatiladi) */
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);

  useEffect(() => {
    geoService.getRegions().then(setRegions).catch(() => setError("Viloyatlarni yuklab bo‘lmadi. Sahifani yangilang."));
  }, []);

  useEffect(() => {
    if (!regionId) return;
    geoService
      .getDistricts(regionId)
      .then(setDistricts)
      .catch(() => setError("Tumanlarni yuklab bo‘lmadi"));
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
      setError("Qurilma joylashuvni aniqlay olmaydi");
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
        setError("Joylashuvga ruxsat berilmadi. Ruxsat bering yoki davom eting — muassasa tuman markazida belgilanadi.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  // --- 5) Muassasani yaratish ---
  const createVenue = async () => {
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
      ...(kind === "restoran"
        ? { total_seats: positiveInt(seats) }
        : { capacity_min: positiveInt(capMin), capacity_max: positiveInt(capMax) }),
    };
    let venueId: number;
    try {
      const res = await partnerService.createGroupWithBranch({ group: { name: name.trim(), primary_venue_type: kind }, branch });
      venueId = res.branches[0].id;
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        // Bir egaga bitta tarmoq: mavjud tarmoqqa yangi filial sifatida
        const group = await partnerService.getMyGroup();
        venueId = (await partnerService.createVenue(branch, group.id)).id;
      } else {
        throw err;
      }
    }
    await partnerService.updateWorkingHours(venueId, {
      days: Array.from({ length: 7 }, (_, weekday) => ({ weekday, opens_at: `${opens}:00`, closes_at: `${closes}:00`, is_closed: false })),
    });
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
        setError(authError(err, "Akkauntni ochib bo‘lmadi"));
        setStep(accountFailStep);
        setBusy(false);
        return;
      }
    }
    if (!getAccessToken()) {
      setError("Sessiya topilmadi. Telefon raqami va parol bilan qayta kiring.");
      setAccountCreated(false);
      setStep("owner");
      setBusy(false);
      return;
    }
    try {
      await createVenue();
      await refreshUser();
      onDone();
    } catch (err) {
      setError(authError(err, `${kind === "toyxona" ? "To‘yxona" : "Restoran"}ni yaratib bo‘lmadi`));
      setStep("submit");
    } finally {
      setBusy(false);
    }
  };

  // ---------- 1) Muassasa ----------
  if (step === "venue") {
    const valid = name.trim() && districtId && street.trim() && house.trim();
    return (
      <Screen
        title={text.title}
        subtitle="Ma’lumotlarni to‘g‘ri kiritilishiga e’tiborli bo‘ling!"
        onBack={onBack}
        error={error}
        footer={
          <PrimaryButton onClick={() => go("details")} disabled={!valid}>
            Keyingisi
          </PrimaryButton>
        }
      >
        <Field label={text.name}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={text.namePh} maxLength={255} className={inputCls} />
        </Field>
        <Field label="Viloyat">
          <select
            value={regionId ?? ""}
            onChange={(e) => {
              setRegionId(Number(e.target.value) || null);
              setDistrictId(null);
              setDistricts([]);
            }}
            className={inputCls}
          >
            <option value="">Tanlang</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tuman">
          <select value={districtId ?? ""} onChange={(e) => setDistrictId(Number(e.target.value) || null)} disabled={!regionId} className={`${inputCls} disabled:opacity-50`}>
            <option value="">Tanlang</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
          <Field label="Ko‘cha">
            <input value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Amir Temur ko‘chasi" className={inputCls} />
          </Field>
          <Field label="Uy">
            <input value={house} onChange={(e) => setHouse(e.target.value)} placeholder="12A" className={inputCls} />
          </Field>
        </div>
        <Field
          label="Joylashuv"
          hint={coords ? undefined : "Muassasada turib aniqlang, shunda mijozlar xaritada aniq joyni ko‘radi. Aniqlanmasa, tuman markazi belgilanadi"}
        >
          <button
            type="button"
            onClick={detectLocation}
            className={`${inputCls} flex items-center justify-between cursor-pointer text-left`}
          >
            <span className={coords ? "" : "text-[#98A2B3]"}>{coords ? `${coords.lat}, ${coords.lng}` : "Joriy joylashuvni aniqlash"}</span>
            {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : coords ? <Check className="h-5 w-5 text-[#E85102]" /> : <LocateFixed className="h-5 w-5" />}
          </button>
        </Field>
      </Screen>
    );
  }

  // ---------- 2) Turiga xos ma'lumot ----------
  if (step === "details") {
    const hoursValid = /^\d{2}:\d{2}$/.test(opens) && /^\d{2}:\d{2}$/.test(closes) && opens !== closes;
    const min = positiveInt(capMin);
    const max = positiveInt(capMax);
    const capError = kind === "toyxona" && min && max && min > max ? "Eng kam sig‘im eng ko‘pidan katta bo‘lmasin" : null;
    const valid = hoursValid && (kind === "restoran" ? positiveInt(seats) !== null : min !== null && max !== null && !capError);
    const next = () => {
      if (accountReady) go(user && hasPassword === false ? "password" : "submit");
      else go("owner");
    };
    return (
      <Screen
        title={kind === "toyxona" ? "Zal sig‘imi va ish vaqti" : "O‘rindiqlar va ish vaqti"}
        subtitle={
          kind === "toyxona"
            ? "Mijozlar ilovada mehmonlar sonini shu oraliqda tanlaydi. Zallar, narxlar va dasturxon paketlari keyin Sozlamalarda kiritiladi."
            : "Stollar va menyu keyin hamkor panelida qo‘shiladi."
        }
        onBack={() => go("venue")}
        error={error || capError}
        footer={
          <PrimaryButton onClick={next} disabled={!valid}>
            Keyingisi
          </PrimaryButton>
        }
      >
        {kind === "restoran" ? (
          <Field label="O‘rindiqlar soni">
            <input inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value.replace(/\D/g, ""))} placeholder="Masalan, 80" className={inputCls} />
          </Field>
        ) : (
          <div className={twoCols}>
            <Field label="Eng kam mehmon">
              <input inputMode="numeric" value={capMin} onChange={(e) => setCapMin(e.target.value.replace(/\D/g, ""))} placeholder="100" className={inputCls} />
            </Field>
            <Field label="Eng ko‘p mehmon">
              <input inputMode="numeric" value={capMax} onChange={(e) => setCapMax(e.target.value.replace(/\D/g, ""))} placeholder="500" className={inputCls} />
            </Field>
          </div>
        )}
        <div className={twoCols}>
          <Field label="Ochiladi">
            <input type="time" value={opens} onChange={(e) => setOpens(e.target.value)} className={timeInputCls} />
          </Field>
          <Field label="Yopiladi">
            <input type="time" value={closes} onChange={(e) => setCloses(e.target.value)} className={timeInputCls} />
          </Field>
        </div>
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
          first_name: firstName.trim(),
          last_name: lastName.trim(),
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
        setError(authError(err, "Raqamni tekshirib bo‘lmadi"));
        setBusy(false);
        return;
      }
      setBusy(false);
      setRegistered(res.registered);
      setVerificationRequired(res.verification_required === true);
      if (res.registered && res.password_required) {
        // Mavjud akkaunt: shu parol bilan kiriladi, muassasa unga qo'shiladi
        await finish(async () => {
          try {
            await authService.login({ phone: toE164(phone), password });
          } catch (err) {
            if (isApiError(err) && (err.status === 401 || err.status === 400)) {
              throw new UserFacingError(
                `+998 ${formatPhone(phone)} raqami allaqachon ro‘yxatdan o‘tgan va unga boshqa parol o‘rnatilgan. Shu raqamga avval qo‘ygan parolingizni kiriting yoki boshqa raqam bilan oching.`,
              );
            }
            throw err;
          }
        });
        return;
      }
      // Yangi akkaunt yoki parolsiz akkaunt: parol shu yerda o'rnatiladi
      if (password.length < MIN_PASSWORD) {
        setError(`Parol kamida ${MIN_PASSWORD} ta belgidan iborat bo‘lsin`);
        return;
      }
      if (!res.registered && (!firstName || !lastName)) return go("names");
      if (res.verification_required) return go("code");
      await createAccount(null, res.registered);
    };
    return (
      <Screen
        title="Muassasa egasi"
        subtitle="Hamkor paneliga shu telefon raqami va parol bilan kirasiz"
        onBack={() => go("details")}
        error={error}
        footer={
          <PrimaryButton onClick={submit} disabled={!valid} loading={busy}>
            Davom etish
          </PrimaryButton>
        }
      >
        <Field label="Telefon raqami">
          <PhoneInput value={phone} onChange={setPhone} autoFocus />
        </Field>
        <Field label="Parol" hint={`Yangi akkaunt uchun kamida ${MIN_PASSWORD} ta belgi. Akkauntingiz bo‘lsa — joriy parolingiz`}>
          <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" onEnter={() => valid && !busy && submit()} />
        </Field>
      </Screen>
    );
  }

  // ---------- 3b) Telegram profilida yo'q ism qismi (faqat yangi akkaunt, faqat yetishmagani) ----------
  if (step === "names") {
    const valid = firstName.trim() && lastName.trim();
    return (
      <Screen
        title="Ismingiz"
        subtitle={tgUser ? "Telegram profilingizda to‘liq ism yo‘q — yetishmaganini kiriting" : "Akkaunt egasining ismi"}
        onBack={() => go("owner")}
        error={error}
        footer={
          <PrimaryButton onClick={() => (verificationRequired ? go("code") : createAccount(null))} disabled={!valid} loading={busy}>
            {verificationRequired ? "Kod olish" : kind === "toyxona" ? "To‘yxonani yaratish" : "Restoranni yaratish"}
          </PrimaryButton>
        }
      >
        {askFirst && (
          <Field label="Ism">
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" maxLength={100} className={inputCls} />
          </Field>
        )}
        {askLast && (
          <Field label="Familiya">
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" maxLength={100} className={inputCls} />
          </Field>
        )}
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
        title="Parol o‘rnating"
        subtitle="Hamkor paneliga telefon raqami va shu parol bilan kirasiz"
        onBack={() => go("details")}
        error={error}
        footer={
          <PrimaryButton onClick={submit} disabled={!valid} loading={busy}>
            {kind === "toyxona" ? "To‘yxonani yaratish" : "Restoranni yaratish"}
          </PrimaryButton>
        }
      >
        <Field label="Parol" hint={`Kamida ${MIN_PASSWORD} ta belgi`}>
          <PasswordInput value={password} onChange={setPassword} autoFocus autoComplete="new-password" />
        </Field>
        <Field label="Parolni takrorlang">
          <PasswordInput value={password2} onChange={setPassword2} autoComplete="new-password" onEnter={() => valid && submit()} />
        </Field>
        {password2 && password !== password2 && <p className="text-sm text-red-500 font-medium">Parollar bir xil emas</p>}
      </Screen>
    );
  }

  // ---------- 5) Yaratish (kirgan akkaunt yoki xatodan keyin qayta urinish) ----------
  return (
    <Screen
      title={kind === "toyxona" ? "To‘yxonani yaratish" : "Restoranni yaratish"}
      subtitle={`${name.trim()} · ${[street.trim(), house.trim()].filter(Boolean).join(", ")}`}
      onBack={() => go("details")}
      error={error}
      footer={
        <PrimaryButton onClick={() => finish()} loading={busy}>
          {error ? "Qayta urinish" : "Yaratish"}
        </PrimaryButton>
      }
    >
      <p className="text-base text-[#667085] dark:text-white/70">
        {user
          ? `${kind === "toyxona" ? "To‘yxona" : "Restoran"} ${user.first_name} ${user.last_name} akkauntiga qo‘shiladi.`
          : `Akkaunt ochildi (+998 ${formatPhone(phone)}).`}
        {" "}Moderatsiyadan so‘ng mijozlar ilovasida ko‘rinadi.
      </p>
    </Screen>
  );
}
