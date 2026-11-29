import { apiFetch } from "../config";

// To'yxona sozlamalari (OpenAPI: HallSettingsRead / HallSettingsWrite).
// PUT butun hujjatni qayta yozadi, shuning uchun GET javobidagi boshqa maydonlar
// (zallar, seanslar, narxlar, to'lov qoidalari) o'zgarmasdan qaytariladi.

/** Dasturxon paketi (HallCateringSchema). `norms` va noma'lum maydonlar saqlanadi. */
export interface HallCatering {
  key: string;
  name: string;
  /** GET — matn ("350000"); PUT — son yoki matn */
  price_per_guest: string;
  /** Har qatorda bitta taom (maks. 1000 belgi) */
  items?: string;
  norms?: unknown[];
  [extra: string]: unknown;
}

export interface HallSettingsRead {
  halls: unknown[];
  sessions: unknown[];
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

export const CATERING_LIMITS = { maxPackages: 20, keyMax: 40, nameMax: 120, itemsMax: 1000 } as const;

export const hallService = {
  async getSettings(venueId: number): Promise<HallSettingsRead> {
    return apiFetch<HallSettingsRead>("/api/v1/venue/hall/settings", { params: { venue_id: venueId } });
  },

  /** Faqat `catering` almashtiriladi; qolgan maydonlar `current` dagi holicha yuboriladi. */
  async saveCatering(venueId: number, current: HallSettingsRead, catering: HallCatering[]): Promise<HallSettingsRead> {
    // venue_id va is_default — faqat o'qiladigan maydonlar (HallSettingsWrite da yo'q)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { venue_id, is_default, ...rest } = current;
    return apiFetch<HallSettingsRead>("/api/v1/venue/hall/settings", {
      method: "PUT",
      params: { venue_id: venueId },
      body: JSON.stringify({ ...rest, catering }),
    });
  },
};
