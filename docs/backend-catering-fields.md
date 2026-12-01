# Dasturxon paketlari — hamkor panel ↔ mijoz ilovasi

Hamkor panel ("Menyu" → paket → "Dasturxon tuzash") paketni `PUT /api/v1/venue/hall/settings` → `catering[]`
bilan saqlaydi. Mijoz ilovasi (Bazmly-miniapp) uni `GET /api/v1/venues/{venue_id}/catering` dan oladi va band
qilishning 3-qadamida "Tayyor dasturxon" bosilganda "Menyu paketlari" ekranida ko'rsatadi
(Bazmly-miniapp: `docs/backend-catering.md`).

## `HallCateringSchema` maydonlari

| Maydon | Turi | Panelda | Mijoz ilovasida |
|---|---|---|---|
| `key` | str (≤40) | nomdan avtomatik | paket identifikatori |
| `name` | str (≤120) | "Dasturxon paketi" | sarlavha |
| `price_per_guest` | decimal | bir kishilik narx | "1 kishi — 350 000 so'm", jami = narx × mehmon |
| `items` | str (≤1000) | bo'limlar: "Mevalar: Uzum, Anor" qatorlari | "Ichidagi taomlar", "To'liq menyu" bo'limlari |
| `description` | str \| null (≤160) | "Qisqa tavsif" | nom ostidagi jumla |
| `min_guests` | int \| null | "Kamida mehmon" | "Kamida 200 mehmon"; kam bo'lsa tanlab bo'lmaydi |
| `table_size` | int \| null (≤30) | "Stol, kishi" | rasm ustida "10 kishilik stol" |
| `is_popular` | bool | "Ommabop" belgisi | "Ommabop" belgisi |
| `photos` | `[{ url, caption \| null, spots \| null }]` (≤8) | "Dasturxon rasmlari" | karta karuseli va galereya; birinchisi — muqova |

Rasmlar `POST /api/v1/media/images` (multipart `file`, JPG/PNG/WEBP, 5 MB gacha) bilan yuklanadi, qaytgan `url`
`photos[].url` ga yoziladi.

Backend so'rovi: yuqoridagi maydonlar `HallCateringSchema` da saqlansin va `GET hall/settings` hamda ochiq
`GET venues/{id}/catering` javoblarida o'zgarmasdan qaytsin (`photos` tartibi saqlansin).
