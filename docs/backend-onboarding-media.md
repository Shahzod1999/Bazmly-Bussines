# Akkaunt ochish: "Media va vizual"

Panel amaldagi endpointlardan foydalanadi (2026-12-02 dan), yangi endpoint kerak emas:

1. `POST /api/v1/media/images` (multipart, `file`) → `url`. Panel oldindan kichraytiradi: rasmlar 1600px, logo 600px.
2. Rasmlar: `PUT /api/v1/venue/venues/{id}/photos` → `{ "urls": [...] }`, 5 tagacha, birinchisi muqova. Ro'yxatda yo'q rasm o'chadi.
3. Logo: `PATCH /api/v1/venue/groups/{id}?venue_id=...` → `{ "logo_url": "..." }`.

Yuklash xato bersa muassasa baribir yaratiladi, panel ogohlantiradi. Rasmlar keyin: Sozlamalar → Tahrirlash → Rasmlar.

Akkaunt ochishda yuboriladigan boshqa maydonlar:

- `branch.min_advance_booking_days`: restoran 0/1/2, to'yxona 1/2/3 kun.
- Ish kunlari: `PUT /venue/venues/{id}/working-hours`; tanlanmagan kunlar `is_closed: true`.
- To'yxona zallari: `PUT /venue/hall/settings` → `halls`.
