import { apiFetch } from "../config";

// To'yxona sozlamalari (OpenAPI: HallSettingsRead / HallSettingsWrite), bronlar (hall/events)
// va yopiq joylar (hall/blocks). PUT /hall/settings butun hujjatni qayta yozadi, shuning uchun
// GET javobidagi boshqa maydonlar (zallar, seanslar, narxlar, to'lov qoidalari) o'zgarmasdan qaytariladi.

/** Dasturxon rasmi. `spots` — rasmdagi raqamli taomlar (x, y — foiz), panelda o'zgartirilmaydi, saqlanadi. */
export interface CateringPhoto {
  url: string;
  caption?: string | null;
  spots?: { label: string; x: number; y: number }[] | null;
  [extra: string]: unknown;
}

/** Dasturxon paketi (HallCateringSchema). `norms` va noma'lum maydonlar saqlanadi. */
export interface HallCatering {
  key: string;
  name: string;
  /** GET — matn ("350000"); PUT — son yoki matn */
  price_per_guest: string;
  /** Har qatorda bitta taom (maks. 1000 belgi) */
  items?: string;
  norms?: unknown[];
  /** Mijoz ilovasida paket kartasi va galereyada ko'rinadi; birinchisi — muqova */
  photos?: CateringPhoto[] | null;
  /** Mijoz ilovasida paket nomi ostidagi qisqa jumla */
  description?: string | null;
  /** "Kamida N mehmon": mehmonlar kam bo'lsa mijoz bu paketni tanlay olmaydi */
  min_guests?: number | null;
  /** Bitta stol necha kishilik ("10 kishilik stol" — rasm ustida) */
  table_size?: number | null;
  /** "Ommabop" belgisi */
  is_popular?: boolean | null;
  [extra: string]: unknown;
}

/** Zal: nomi va sig'imi (HallSchema) */
export interface HallRoom {
  key: string;
  name: string;
  capacity: number;
}

/** Seans: kunduzi yoki kechqurun (HallSessionSchema) */
export interface HallSession {
  key: string;
  label: string;
  starts_at: string;
  ends_at: string;
}

/** Ertalabki Nahor osh seansi (Figma: 06:00–10:00). Yangi to'yxonada va "Sanalar"da qo'shiladi */
export const NAHOR_SESSION: HallSession = { key: "nahor", label: "Nahor osh", starts_at: "06:00", ends_at: "10:00" };
/** Ertalabki (11:00 gacha boshlanadigan) seans bormi */
export const hasMorningSession = (sessions: HallSession[]) => sessions.some((x) => x.starts_at < "11:00");

export interface HallSettingsRead {
  halls: HallRoom[];
  sessions: HallSession[];
  tiers: unknown[];
  catering?: HallCatering[];
  service_fee: string;
  deposit_percent: number;
  weekend_percent: number;
  due_days_before: number;
  table_size: number;
  tables_per_waiter: number;
  venue_id: number;
  /** true — egasi hali saqlamagan, qiymatlar filial ma'lumotidan olingan */
  is_default: boolean;
  [extra: string]: unknown;
}

export type HallEventStage = "new" | "contacted" | "viewed" | "deposit" | "held" | "completed" | "cancelled";
export type HallEventType = "wedding" | "nahor" | "fotiha" | "birthday" | "corporate" | "other";

/** To'yxona broni / CRM kartasi (HallEventRead) — faqat panelda ishlatiladigan maydonlar */
export interface HallEventRead {
  uid: string;
  booking_id: number | null;
  stage: HallEventStage;
  source: string;
  contact_name: string;
  contact_phone: string;
  event_type: HallEventType;
  event_date: string;
  session_key: string;
  hall_key: string;
  guests: number;
  catering_key: string | null;
  [extra: string]: unknown;
}

/** Qo'lda yopilgan kun / zal / seans (HallBlockRead) */
export interface HallBlockRead {
  uid: string;
  block_date: string;
  hall_key: string;
  session_key: string;
  reason: string;
}

/** Yopiq joyda `all` — barcha zallar yoki barcha seanslar (HallBlockWrite izohi) */
export const HALL_ALL = "all";

/** Yopiq joy shu zal va seansga tegishlimi (`all` ham hisobga olinadi) */
export function blockCovers(b: HallBlockRead, date: string, hallKey: string, sessionKey: string): boolean {
  return b.block_date === date && (b.hall_key === hallKey || b.hall_key === HALL_ALL) && (b.session_key === sessionKey || b.session_key === HALL_ALL);
}

/**
 * Zal va seansni egallaydigan bosqichlar. Backend ikkinchi bronni faqat depozitdan boshlab rad etadi;
 * undan oldingilari (yangi, bog'lanildi, ko'rib ketdi) — so'rov, joy hali bo'sh.
 */
export function holdsSlot(stage: HallEventStage): boolean {
  return stage === "deposit" || stage === "held" || stage === "completed";
}

export type HallBlockWrite = Omit<HallBlockRead, "uid">;

/** PUT /venue/hall/events/{uid}: panel to'ldiradigan maydonlar (qolganlari backend standarti) */
export interface HallEventWrite {
  stage: HallEventStage;
  source: "phone" | "walk_in" | "instagram" | "referral" | "bazmly";
  contact_name: string;
  contact_phone: string;
  event_type: HallEventType;
  event_date: string;
  session_key: string;
  hall_key: string;
  guests: number;
}

/** Yangi yozuv kaliti (backend: [A-Za-z0-9_-], 64 gacha). randomUUID eski WebView'larda yo'q */
export function newHallUid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const CATERING_LIMITS = {
  maxPackages: 20,
  keyMax: 40,
  nameMax: 120,
  itemsMax: 1000,
  /** Bitta paketga rasm soni */
  photosMax: 8,
  captionMax: 80,
  /** Yuklashdan oldin siqilgan rasm hajmi chegarasi */
  photoBytesMax: 5 * 1024 * 1024,
  descriptionMax: 160,
  minGuestsMax: 5000,
  tableSizeMax: 30,
} as const;

/** GET javobidan PUT tanasi: faqat o'qiladigan maydonlar olib tashlanadi, qolgani o'zgarmaydi */
function toWrite(current: HallSettingsRead) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { venue_id, is_default, ...rest } = current;
  return rest;
}

export const hallService = {
  async getSettings(venueId: number): Promise<HallSettingsRead> {
    return apiFetch<HallSettingsRead>("/api/v1/venue/hall/settings", { params: { venue_id: venueId } });
  },

  /** `patch` dagi maydonlar almashtiriladi; qolganlari `current` dagi holicha yuboriladi. */
  async saveSettings(venueId: number, current: HallSettingsRead, patch: Partial<HallSettingsRead>): Promise<HallSettingsRead> {
    return apiFetch<HallSettingsRead>("/api/v1/venue/hall/settings", {
      method: "PUT",
      params: { venue_id: venueId },
      body: JSON.stringify({ ...toWrite(current), ...patch }),
    });
  },

  /** Faqat `catering` almashtiriladi. */
  async saveCatering(venueId: number, current: HallSettingsRead, catering: HallCatering[]): Promise<HallSettingsRead> {
    return hallService.saveSettings(venueId, current, { catering });
  },


  async getEvents(venueId: number, dateFrom: string, dateTo: string): Promise<HallEventRead[]> {
    return apiFetch<HallEventRead[]>("/api/v1/venue/hall/events", { params: { venue_id: venueId, date_from: dateFrom, date_to: dateTo } });
  },

  async getBlocks(venueId: number, dateFrom: string, dateTo: string): Promise<HallBlockRead[]> {
    return apiFetch<HallBlockRead[]>("/api/v1/venue/hall/blocks", { params: { venue_id: venueId, date_from: dateFrom, date_to: dateTo } });
  },

  /** Zal/seansni shu kunga yopish. `uid` — yangi yozuv uchun newHallUid() */
  async saveBlock(venueId: number, uid: string, block: HallBlockWrite): Promise<HallBlockRead> {
    return apiFetch<HallBlockRead>(`/api/v1/venue/hall/blocks/${uid}`, { method: "PUT", params: { venue_id: venueId }, body: JSON.stringify(block) });
  },

  async deleteBlock(venueId: number, uid: string): Promise<void> {
    return apiFetch<void>(`/api/v1/venue/hall/blocks/${uid}`, { method: "DELETE", params: { venue_id: venueId } });
  },

  /** Panelda kiritilgan bron (telefon orqali yoki kelib band qilganlar) */
  async saveEvent(venueId: number, uid: string, event: HallEventWrite): Promise<HallEventRead> {
    return apiFetch<HallEventRead>(`/api/v1/venue/hall/events/${uid}`, { method: "PUT", params: { venue_id: venueId }, body: JSON.stringify(event) });
  },

  /** Bronni bekor qilish: yozuv o'chmaydi, qolgan maydonlari o'zgarmaydi */
  async cancelEvent(venueId: number, ev: HallEventRead): Promise<HallEventRead> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { uid, booking_id, created_at, updated_at, ...rest } = ev;
    return apiFetch<HallEventRead>(`/api/v1/venue/hall/events/${uid}`, {
      method: "PUT",
      params: { venue_id: venueId },
      body: JSON.stringify({ ...rest, stage: "cancelled" }),
    });
  },
};
