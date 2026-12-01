import { partnerService } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { shrink } from "@/lib/image";

/** POST /media/images chegarasi */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
/** PUT /venue/venues/{id}/photos: bitta muassasada ko'pi bilan shuncha rasm */
export const VENUE_PHOTOS_MAX = 5;

/** Rasmni kichraytirib yuklaydi va manzilini qaytaradi */
export async function uploadShrunk(file: File, maxSide?: number): Promise<string> {
  const { blob, name } = await shrink(file, maxSide);
  if (blob.size > IMAGE_MAX_BYTES) throw new Error(tr("Rasm 5 MB dan katta. Kichikroq rasm tanlang."));
  const { url } = await partnerService.uploadImage(blob, name);
  if (!url) throw new Error(tr("Server rasm manzilini qaytarmadi"));
  return url;
}
