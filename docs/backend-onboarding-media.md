# Akkaunt ochish: "Media va vizual" — backend kontrakti

Akkaunt ochishning "Media va vizual" qadamida hamkor logo va muassasa rasmlarini tanlaydi.
Fayllar muassasa yaratilgach (`POST /api/v1/venue/groups`) yuklanadi. Yuklash xato bersa muassasa baribir
yaratiladi, panel "N ta rasm yuklanmadi" deb ogohlantiradi.

Panel rasmni oldindan kichraytiradi (rasmlar — eng uzun tomoni 1600px, logo — 600px; WebP, bo'lmasa JPEG).

## 1. Muassasa rasmi

`POST /api/v1/venue/venues/{venue_id}/photos?venue_id={venue_id}` — hamkor tokeni bilan.

- Tana: `multipart/form-data`: `file` (rasm), `is_cover` (`"true"` / `"false"`; birinchi rasm — muqova).
- Javob `201`: `VenuePhotoRead` — `{ "id", "url", "sort_order", "is_cover" }`.
- `GET /api/v1/venues/{id}` javobidagi `photos` ga qo'shiladi (mini ilova shundan ko'rsatadi).
- Ko'pi bilan 10 ta rasm.

## 2. Tarmoq logotipi

`POST /api/v1/venue/groups/{group_id}/logo` — hamkor tokeni bilan.

- Tana: `multipart/form-data`: `file`.
- Javob `200`: yangilangan `VenueGroupRead` (`logo_url` to'lgan).

## Akkaunt ochishda yuboriladigan boshqa maydonlar

- `branch.min_advance_booking_days` — "Minimal oldindan band qilish vaqti" (restoran: 0/1/2, to'yxona: 1/2/3 kun).
- Ish kunlari: `PUT /venue/venues/{id}/working-hours`; tanlanmagan kunlar `is_closed: true`.
- To'yxona zallari: `PUT /venue/hall/settings` → `halls: [{ key: "kichik", name: "Kichik zal", capacity }, { key: "katta", name: "Katta zal", capacity }]`.
