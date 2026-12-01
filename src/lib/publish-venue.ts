import { tr } from "@/lib/i18n";
import { isApiError, partnerService, venueService, type VenueRead } from "@/lib/api";

const message = (err: unknown) => (err instanceof Error ? err.message : tr("Noma'lum xatolik"));

/**
 * Qoralama (`draft`) muassasani mijozlar katalogiga chiqaradi.
 *
 * Backend `onboarding/finish` ni faqat boshlang'ich sozlash bosqichlari ketma-ket yakunlangach qabul qiladi
 * ("Avval oldingi sozlash bosqichlarini yakunlang"): manzil → stollar → xizmatlar → media → nashr.
 * Panelda bular alohida ekran emas: manzil ro'yxatdan o'tishda kiritiladi, stol, xizmat va rasm keyin
 * qo'shiladi — shuning uchun bosqichlar shu yerda ketma-ket yakunlanadi. Allaqachon o'tilgan bosqich
 * rad etilsa, davom etiladi: yakuniy javobni `finish` beradi.
 */
export async function publishVenue(venueId: number): Promise<VenueRead["status"]> {
  const { venue, working_hours } = await venueService.getVenueDetail(venueId);
  if (venue.status !== "draft") return venue.status;
  if (!working_hours.some((h) => !h.is_closed && h.opens_at)) {
    throw new Error(tr("Ish vaqti kiritilmagan. Sozlamalarda kiriting va panelni qayta oching."));
  }

  const steps: [string, () => Promise<unknown>][] = [
    [
      tr("manzil"),
      () =>
        partnerService.onboardingAddress(venueId, {
          district_id: venue.district_id,
          street: venue.street,
          house_number: venue.house_number,
          latitude: venue.latitude,
          longitude: venue.longitude,
          phone: venue.phone,
        }),
    ],
    [tr("stollar"), () => partnerService.onboardingTablesDone(venueId)],
    [tr("xizmatlar"), () => partnerService.onboardingServicesDone(venueId)],
    [tr("media"), () => partnerService.onboardingMediaDone(venueId)],
  ];
  const failed: string[] = [];
  for (const [name, run] of steps) {
    try {
      await run();
    } catch (err) {
      // Ruxsat yoki aloqa xatosida keyingi bosqichlarni yuborishdan foyda yo'q
      if (!isApiError(err) || err.status === 0 || err.status === 401 || err.status === 403 || err.status >= 500) throw err;
      failed.push(`${name}: ${message(err)}`);
    }
  }

  let published: VenueRead;
  try {
    published = await partnerService.onboardingFinish(venueId);
  } catch (err) {
    throw new Error([message(err), ...failed].join(" · "));
  }
  if (published.status === "draft") throw new Error([tr("Server muassasani nashr qilmadi."), ...failed].join(" · "));
  return published.status;
}
