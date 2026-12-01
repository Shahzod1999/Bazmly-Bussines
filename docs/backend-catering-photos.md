# Dasturxon paketi rasmlari — backend kontrakti

Hamkor panel ("Menyu" → paket → "Dasturxon tuzash") paketga rasm yuklaydi. Mijoz ilovasi (Bazmly-miniapp)
rasmlarni `GET /api/v1/venues/{venue_id}/catering` javobidagi `photos` dan ko'rsatadi
(Bazmly-miniapp: `docs/backend-catering.md`).

## 1. Rasm yuklash (yangi endpoint)

`POST /api/v1/venue/hall/catering/photos?venue_id={venue_id}` — hamkor tokeni bilan.

- Tana: `multipart/form-data`, maydon `file`.
- Panel rasmni oldindan kichraytiradi: eng uzun tomoni 1600px, WebP (bo'lmasa JPEG), 5 MB gacha.
- Qabul qilinadigan turlar: `image/webp`, `image/jpeg`, `image/png` (HEIC — ixtiyoriy).
- Tekshiruv: foydalanuvchi shu `venue_id` filialining egasi yoki xodimi bo'lsin.

Javob `201`:

```json
{ "url": "https://cdn.../venues/20/catering/3f9c.webp" }
```

| Holat | Kod | Panel nima ko'rsatadi |
|---|---|---|
| Endpoint hali yo'q | 404 / 405 | "Rasm yuklash serverda hali yoqilmagan" |
| Fayl katta | 413 | "Rasm juda katta" |
| Boshqa xato | 4xx/5xx | `message` matni |

## 2. Paketda saqlash

URL alohida saqlanmaydi: panel uni paketning `photos` massiviga qo'shib, odatdagidek
`PUT /api/v1/venue/hall/settings` bilan yuboradi.

```json
"catering": [
  {
    "key": "premium",
    "name": "Premium",
    "price_per_guest": "350000",
    "items": "Mevalar: Uzum, Anor\nSalatlar: Sezar",
    "photos": [
      { "url": "https://cdn.../stol.webp", "caption": "To'liq stol · 10 kishilik", "spots": null },
      { "url": "https://cdn.../rulet.webp", "caption": null }
    ]
  }
]
```

`HallCateringSchema` ga kerak:

- `photos: list[{ url: str, caption: str | None (≤80), spots: list[{label, x, y}] | None }]`, ko'pi bilan 8 ta.
- Birinchi rasm — muqova (tartib saqlansin).
- GET `hall/settings` va ochiq `venues/{id}/catering` `photos` ni o'zgarmasdan qaytarsin.
- Paketdan olib tashlangan rasmlar faylini keyinroq tozalash mumkin (majburiy emas).
