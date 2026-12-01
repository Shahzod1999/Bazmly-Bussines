# Hodim sessiyasi: backend kontrakti (taklif)

Holat (2026-12-02): hodim `POST /auth/staff-login` bilan kiradi, lekin API'da uning tarmog'i, filiali va lavozimini beradigan so'rov yo'q. `GET /venue/groups/me` tavsifi "Kirgan akkauntga tegishli tarmoq", hodimga nima qaytishi yozilmagan.

## 1. `GET /api/v1/venue/staff/me`

Faqat kirgan hodimning o'zi haqida. Egasiga: 404 (u `groups/me` dan foydalanadi).

```json
{
  "staff_id": 12,
  "group_id": 1,
  "group_name": "Oqshom",
  "primary_venue_type": "restoran",
  "is_active": true,
  "role": { "id": 4, "slug": "waiter", "scope": "venue", "name": "Ofitsant" },
  "venues": [{ "id": 21, "name": "Oqshom Chilonzor", "status": "active" }],
  "permissions": ["orders.read", "orders.write", "menu.read"]
}
```

- `venues`: lavozim `scope=venue` bo'lsa bitta filial, `scope=group` bo'lsa tarmoqning hammasi.
- Hodim noaktiv: 403, `code: "staff_inactive"`.
- `permissions` server haqiqatda tekshiradigan ruxsatlar bo'lsin: panel bo'limlarni shunga qarab yashiradi, himoya baribir serverda.

Panelga kerak ruxsatlar: `orders.read`, `orders.write`, `orders.pay`, `orders.cancel`, `bookings.read`, `bookings.write`, `menu.read`, `menu.write`, `staff.read`, `staff.write`, `analytics.read`, `venue.write`.

## 2. Ofitsiant buyurtma berishi uchun o'qiy olishi kerak

| So'rov | Nima uchun |
|---|---|
| `GET /venue/menu/items`, `/venue/menu/items/{id}`, `/venue/menu/categories` | taom va porsiya tanlash |
| `GET /venue/orders/table-board`, `/venue/venues/{id}/zones` | stol tanlash |
| `POST /venue/orders`, `/venue/orders/{id}/items` | buyurtma |
| `GET /venue/orders/{id}`, `POST .../payments`, `.../close`, `.../cancel` | chek (qaysi lavozimga ruxsat berilishi backend qarori) |

`GET /venue/menu/categories` `group_id` talab qiladi: shuning uchun `staff/me` da `group_id` kerak.

## 3. Savollar

1. `groups/me` va `groups/{id}/branches` hodimga hozir nima qaytaradi: 403, 404 yoki tarmoq?
2. `must_change_password=true` bo'lganda qaysi so'rovlar ishlaydi? Panel `POST /auth/password` ga `current_password` (vaqtinchalik) va `new_password` yuboradi. Joriy sessiya saqlanadimi?
3. Taklifnoma qabul qilinmaguncha (`invitations/accept`) `staff-login` vaqtinchalik parol bilan ishlaydimi?
4. Naqd to'lovda `amount` qaytimsiz summami? Panel `amount` = qoplangan qism, `change_amount` = qaytim yuboradi.
5. Taomlar `served` bo'lmasa chekni yopish mumkinmi? Taom holatini o'zgartiradigan so'rov yo'q.
