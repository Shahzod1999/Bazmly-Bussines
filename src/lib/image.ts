// Rasmni yuklashdan oldin brauzerda kichraytirish (tez yuklanadi, internet kam sarflanadi)

const MAX_SIDE = 1600;

/** Rasmni kichraytirish: WebP (qo'llamasa — JPEG). Kichik rasm o'zgarmaydi. */
export async function shrink(file: File, maxSide = MAX_SIDE): Promise<{ blob: Blob; name: string }> {
  const base = file.name.replace(/\.[^.]+$/, "") || "rasm";
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { blob: file, name: file.name };
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.82));
  const webp = await encode("image/webp");
  if (webp && webp.type === "image/webp") return { blob: webp, name: `${base}.webp` };
  const jpeg = await encode("image/jpeg");
  return jpeg ? { blob: jpeg, name: `${base}.jpg` } : { blob: file, name: file.name };
}
