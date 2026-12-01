"use client";

// Sozlamalar → Tahrirlash → Manzil: viloyat, tuman, ko'cha, uy va joylashuv nuqtasi (akkaunt ochishdagi "Manzil" bilan bir xil).
import React, { useEffect, useState } from "react";
import { Check, Loader2, MapPinned } from "lucide-react";
import { geoService, type DistrictRead, type RegionRead } from "@/lib/api";
import { Dropdown } from "@/components/auth/signup-ui";
import { Field, inputCls } from "@/components/auth/ui";
import { ArrowLeftIcon } from "./settings-icons";

export type VenueAddress = {
  districtId: number;
  street: string;
  house: string;
  lat: number;
  lng: number;
};

type Geo = { regions: RegionRead[]; byRegion: Record<number, DistrictRead[]> };

/** API'da tuman → viloyat qidiruvi yo'q: barcha viloyat tumanlari olinadi va joriy tuman shundan topiladi */
async function loadGeo(): Promise<Geo> {
  const regions = await geoService.getRegions();
  const lists = await Promise.all(regions.map((r) => geoService.getDistricts(r.id)));
  return { regions, byRegion: Object.fromEntries(regions.map((r, i) => [r.id, lists[i]])) };
}

export function AddressScreen({ value, onBack, onConfirm }: { value: VenueAddress; onBack: () => void; onConfirm: (v: VenueAddress) => void }) {
  const [geo, setGeo] = useState<Geo | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [regionId, setRegionId] = useState<number | null>(null);
  const [districtId, setDistrictId] = useState<number | null>(value.districtId);
  const [street, setStreet] = useState(value.street);
  const [house, setHouse] = useState(value.house);
  const [point, setPoint] = useState({ lat: value.lat, lng: value.lng });
  /** Nuqta qayerdan: saqlangan, GPS yoki (tuman almashganda) tuman markazi */
  const [source, setSource] = useState<"saved" | "gps" | "center">("saved");
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadGeo()
      .then((g) => {
        if (!alive) return;
        setGeo(g);
        const own = g.regions.find((r) => g.byRegion[r.id].some((d) => d.id === value.districtId));
        setRegionId((prev) => prev ?? own?.id ?? null);
      })
      .catch(() => {
        if (alive) setLoadFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt, value.districtId]);

  const districts = (geo && regionId && geo.byRegion[regionId]) || [];

  const pickDistrict = (id: number) => {
    if (id === districtId) return;
    setDistrictId(id);
    setError(null);
    // Avvalgi tumandagi nuqta yangi manzilga to'g'ri kelmaydi. GPS bilan belgilangan nuqta saqlanadi.
    if (source === "gps") return;
    if (id === value.districtId) {
      setPoint({ lat: value.lat, lng: value.lng });
      setSource("saved");
      return;
    }
    const d = districts.find((x) => x.id === id);
    if (d) {
      setPoint({ lat: Number(d.latitude), lng: Number(d.longitude) });
      setSource("center");
    }
  };

  const detect = () => {
    if (!navigator.geolocation) return setError("Qurilma joylashuvni aniqlay olmaydi");
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPoint({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setSource("gps");
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError("Joylashuvga ruxsat berilmadi");
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const confirm = () => {
    if (!regionId || !districtId) return setError("Viloyat va tumanni tanlang");
    if (!street.trim() || !house.trim()) return setError("Ko‘cha va uy raqamini kiriting");
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return setError("Joylashuvni belgilang");
    onConfirm({ districtId, street: street.trim(), house: house.trim(), lat: point.lat, lng: point.lng });
  };

  return (
    <div className="flex min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top)-110px)] flex-col px-[18px] pt-[38px] pb-[calc(110px+var(--tg-safe-bottom))] text-left animate-fade-in">
      <button type="button" onClick={onBack} className="flex items-center gap-2.5 text-black dark:text-white">
        <ArrowLeftIcon className="size-8" />
        <span className="text-[24px] font-bold">Manzil</span>
      </button>

      {loadFailed ? (
        <div role="alert" className="mt-10 flex flex-col items-center gap-3 text-center text-black dark:text-white">
          <p>Viloyat va tumanlarni yuklab bo‘lmadi</p>
          <button
            type="button"
            onClick={() => {
              setLoadFailed(false);
              setAttempt((n) => n + 1);
            }}
            className="font-semibold text-[#E85102]"
          >
            Qayta urinish
          </button>
        </div>
      ) : !geo ? (
        <div className="mt-16 flex justify-center" aria-label="Yuklanmoqda">
          <Loader2 className="size-8 animate-spin text-[#E85102]" />
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-5">
          <Dropdown
            label="Viloyat"
            value={regionId}
            options={geo.regions.map((r) => ({ value: r.id, label: r.name }))}
            onChange={(id) => {
              if (id === regionId) return;
              setRegionId(id);
              setDistrictId(null);
            }}
          />
          <Dropdown label="Tuman (shahar)" value={districtId} options={districts.map((d) => ({ value: d.id, label: d.name }))} onChange={pickDistrict} disabled={!regionId} />
          <Field label="Ko‘cha">
            <input value={street} maxLength={255} onChange={(e) => setStreet(e.target.value)} placeholder="Ko‘cha nomini yozing" className={inputCls} />
          </Field>
          <Field label="Uy">
            <input value={house} maxLength={50} onChange={(e) => setHouse(e.target.value)} placeholder="Uy raqamini yozing" className={inputCls} />
          </Field>
          <div className="flex flex-col items-center gap-1.5">
            <button type="button" onClick={detect} disabled={locating} className="flex min-h-11 items-center gap-3 px-2 text-[18px] font-semibold text-black dark:text-white">
              Joriy joylashuvni belgilash
              {locating ? <Loader2 className="size-6 animate-spin" /> : source === "gps" ? <Check className="size-6 text-[#E85102]" /> : <MapPinned className="size-6 stroke-[1.5]" />}
            </button>
            <span className="text-center text-[13px] text-[#667085] dark:text-white/55">
              {source === "center" ? "Tuman markazi olindi. Aniq joy uchun muassasada turib bosing" : source === "gps" ? "Joylashuv belgilandi" : "Saqlangan joylashuv. O‘zgartirish uchun muassasada turib bosing"}
              <br />
              {point.lat}, {point.lng}
            </span>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-4 text-center text-[14px] text-[#EF4444]">{error}</p>}
      <div className="mt-auto pt-8">
        <button type="button" onClick={confirm} disabled={!geo} className="h-14 w-full rounded-[20px] bg-[#E85102] text-[24px] font-semibold text-[#FCFCFD] disabled:bg-[#FADCCC] active:scale-[0.99]">
          Tasdiqlash
        </button>
      </div>
    </div>
  );
}
