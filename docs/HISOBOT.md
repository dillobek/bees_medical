# Bee's Medical — to'liq texnik hisobot

*Holat: 2026-yil 25-dekabr. Kod: `bees_medical` (server, panellar, WebApp) va `bees_app` (mobil ilova, Flutter).*

---

## 1. Tizim tuzilishi

| Domen | Servis | Port (serverda) | Vazifasi |
|---|---|---|---|
| bees.uz | `frontend` (Next.js) | 127.0.0.1:4602 | Landing, lead-formalar |
| web.bees.uz | `webapp` (Next.js) | 127.0.0.1:4601 | Telegram Mini App (bemor) |
| admin / sir / my / ham / ai **/ plus**.bees.uz | `admin` (Next.js) | 127.0.0.1:4603 | Panellar: founder, klinika egasi, CRM, shifokor, hamshira, AI, **Bee's Plus** |
| **api.bees.uz** | `api` + `payments` | 4600 / 4604 | **Yagona tashqi API**: mobil ilova, tashqi servislar (whitelist), Click callbacklari (`/click/*` → `payments`) |
| tv.bees.uz | `frontend` | 4602 | Navbat ekrani (TV) |
| — | `api` (NestJS + Prisma) | 127.0.0.1:4600 | Yagona backend. Tashqaridan faqat api.bees.uz orqali |
| — | `bot` (Telegram) | — | @BeesUz_bot |
| — | `db` (PostgreSQL 16), `redis` | — | Ma'lumotlar bazasi, kesh |

**Qanday ulanadi:** brauzer yoki ilova → nginx → Next.js ilovasi (`/api/*` proksi) → API. Har bir ilova API'ga **o'z kaliti** bilan kiradi (`X-API-Key`). Kalit qaysi yo'llar ochiqligini belgilaydi:

| Kalit | Kim ishlatadi | Ruxsat |
|---|---|---|
| `API_KEY_FRONTEND` | bees.uz | Lead-formalar, TV, Click callback (eski yo'l) |
| `API_KEY_WEBAPP` | web.bees.uz | Hammasi, `admin/`, `nurse-panel/` va `internal/` dan tashqari |
| `API_KEY_ADMIN` | Panellar | Panellar uchun kerakli hammasi |
| `API_KEY_BOT` | Telegram bot | Faqat `internal/bot/*` |
| `API_KEY_MOBILE` | Mobil ilova (api.bees.uz, app.bees.uz — kalitni nginx qo'shadi) | Faqat oq ro'yxat: users, doctors, clinics, appointments, queue, doctor-subscriptions, click/card, bees-plus/pricing, fayllar |
| `PARTNER_<NOM>_KEY` | Tashqi servislar (api.bees.uz) | Kalit + IP + yo'l + metod whitelist'i (`.env`) |
| **`API_KEY_PAYMENTS`** | **api.bees.uz** | **Faqat `click/prepare` va `click/complete`** |

Foydalanuvchi huquqi esa JWT orqali tekshiriladi. Rollar: `USER`, `DOCTOR`, `FOUNDER`, `CLINIC_OWNER`, CRM xodimlari, hamshira, `AI_ADMIN`.

---

## 2. Yagona sozlamalar fayli (.env)

Barcha sozlama va maxfiy kalitlar **bitta faylda** turadi:

* **Serverda:** `/opt/bees/.env`. Deploy (`scripts/deploy.sh`) faqat shu faylni o'qiydi va docker-compose orqali har bir servisga kerakli qiymatlarni beradi.
* **Lokalda:** `bees_medical/.env`. API va `scripts/phone-otp-test.js` shu yerdan o'qiydi. Eski `api/.env` dagi qiymatlar shu faylga ko'chirildi.
* **Namuna:** [`.env.example`](../.env.example). Har bir qator izohlangan.

`.env` git'ga tushmaydi (`.gitignore`). Uni hech qachon commit qilmang va hech kimga yubormang.

### To'lov ma'lumotlarini kiritish (Click)

1. my.click.uz kabinetidan quyidagilarni oling: **Service ID**, **Merchant ID**, **Secret key**, **Merchant user ID**.
2. Serverda tahrirlang:
   ```bash
   sudo nano /opt/bees/.env
   ```
   ```
   CLICK_SERVICE_ID=...
   CLICK_MERCHANT_ID=...
   CLICK_SECRET_KEY=...
   CLICK_MERCHANT_USER_ID=...
   PAYMENTS_PUBLIC_URL=https://api.bees.uz
   API_KEY_PAYMENTS=...        # openssl rand -hex 32
   ```
3. Qo'llang:
   ```bash
   cd /opt/bees/repository && docker compose --env-file /opt/bees/.env up -d
   ```

**Qoida:** `.env` dagi `CLICK_*` to'ldirilgan bo'lsa, faqat shular ishlatiladi. Bunda Founder paneldagi Click formasi «faqat o'qish» holatiga o'tadi va qiymatlar qayerda saqlanganini ko'rsatadi. `.env` bo'sh bo'lsa, eskicha Founder panelda kiritilgan qiymatlar ishlaydi. Ikki manba hech qachon aralashtirilmaydi. Maxfiy kalit panelda ham, API javoblarida ham to'liq ko'rsatilmaydi, faqat oxirgi 4 belgisi chiqadi.

### Barcha o'zgaruvchilar

| Guruh | O'zgaruvchilar | Majburiymi |
|---|---|---|
| To'lov | `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`, `CLICK_MERCHANT_USER_ID`, `PAYMENTS_PUBLIC_URL`, `API_KEY_PAYMENTS` | Yo'q (to'ldirilmasa Click ishlamaydi) |
| Baza va xavfsizlik | `DB_PASSWORD`, `JWT_SECRET` | **Ha** |
| API kalitlari | `API_KEY_FRONTEND`, `API_KEY_WEBAPP`, `API_KEY_ADMIN`, `API_KEY_BOT` | **Ha** |
| | `API_KEY_MOBILE` | Yo'q (bo'sh bo'lsa mobil kirish yopiq) |
| Telegram | `BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | Bot uchun ha |
| SMS (Eskiz) | `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `ESKIZ_FROM`, `SMS_OTP_TEMPLATE_LOGIN`, `SMS_OTP_TEMPLATE_REGISTER` | Mobil kirish uchun ha |
| TV ovozi | `UZBEKVOICE_API_KEY`, `UZBEKVOICE_MODEL` | Yo'q |

Yangi o'zgaruvchilarning hech biri majburiy emas. Shu sababli ular hali qo'yilmagan bo'lsa ham autodeploy buzilmaydi.

---

## 3. To'lov tizimi

```
Bemor ──► web.bees.uz / mobil ilova ──► API: click/appointment-payment  (to'lov havolasi yaratiladi)
                                              │
Click ──► api.bees.uz/click/prepare  ─► payments servisi ─► API (imzo tekshiruvi, buyurtma band qilinadi)
Click ──► api.bees.uz/click/complete ─► payments servisi ─► API (to'landi deb belgilanadi)
```

* **Click orqali to'lanadi:** navbat, BeCoin to'ldirish, Bee's Plus, shifokor obunasi. Saqlangan karta bilan to'lov (`click/card/*`) ham shu yerga kiradi.
* **Imzo (`sign_string`):** `CLICK_SECRET_KEY` bilan API'da tekshiriladi. `payments` servisi so'rov tanasini o'zgartirmasdan uzatadi.
* **`payments` servisining himoyasi:**
  * faqat ikki manzil ochiq, qolgani 404;
  * faqat POST qabul qilinadi;
  * so'rov hajmi 64 KB gacha;
  * javob kutish vaqti 15 soniya;
  * API ishlamasa 502 qaytaradi, Click esa callbackni keyinroq qayta yuboradi.
* **Eski manzil:** `web.bees.uz/api/click/*` ham ishlab turadi. Shuning uchun Click kabinetidagi manzillarni xohlagan paytda almashtirish mumkin, to'lovlar uzilmaydi.
* **Qaytarish:** Click orqali to'langan navbat bekor qilinsa yoki bemor kelmasa, pul **BeCoin** ko'rinishida qaytariladi (kartaga emas).

---

## 4. Bee's Plus paneli — plus.bees.uz

Faqat founder kiradi. Unda faqat Bee's Plus'ga oid ma'lumotlar bor:

| Bo'lim | Nima qilinadi |
|---|---|
| Umumiy holat | Faol obunachilar, himoyadagi kishilar, yangi arizalar, ochiq chatlar, kelgusi navbatlar, oylik va umumiy tushum, joriy narx |
| Obunalar | Qidiruv va filtr; faollashtirish yoki rad etish (sababi bemorga bildirishnoma bo'lib boradi); oila a'zolari, to'lovlar |
| Chatlar | Faqat Plus obunachilarining murojaatlari; javob yozish, holatini o'zgartirish |
| Navbatlar | Obunachilarning kelgusi va o'tgan navbatlari |
| To'lovlar | Plus oylik to'lovlari va to'langan jami summa |
| Narx va paketlar | **Narxni o'zgartirish**, paket nomi, tavsifi, muddati, kishi soni; paketni yoqish yoki o'chirish; yangi paket |

Narx o'zgarsa, mobil ilova va WebApp yangi narxni darhol `GET /api/bees-plus/pricing` orqali oladi. Eski obunalar o'z narxida qoladi.

---

## 5. Shu bosqichda qilingan ishlar

* **Mobil ilova:**
  * Plus kartasida «Har bir oila a'zosi — alohida himoyada» yozuvi;
  * narx serverdan olinadi;
  * navbar «Oq shisha» uslubida;
  * retsept QR kod bilan, nusxalash tugmasi bor;
  * hujjat fayli topilmasa, tushunarli xabar chiqadi;
  * shifokorni baholash;
  * bildirishnomalar va to'lovlar ekranlari.
* **API:**
  * Bee's Plus moduli: 11 ta panel endpointi va ochiq narx endpointi;
  * `uploads/clinic-medical/:file` (tahlil PDF fayllari);
  * `payments` kaliti;
  * Click sozlamalarining manbasi endi `.env`.
* **Yangi servis:** `payments/` (api.bees.uz), tashqi kutubxonalarsiz.
* **Infratuzilma:**
  * nginx: `api.bees.uz` (yagona tashqi API) va `plus.bees.uz`;
  * docker-compose: `payments` servisi, Click o'zgaruvchilari;
  * deploy tekshiruviga `payments` qo'shildi;
  * yagona `.env.example`.

**Tekshiruvlar:**

| Qism | Natija |
|---|---|
| API (tsc va testlar) | tsc toza, **98/98** test o'tdi |
| `payments` servisi | **6/6** test o'tdi |
| Admin | tsc toza, `next build` o'tdi |
| Flutter | analyze toza; API rejimidagi testlar 8/8; web build o'tdi |

---

## 6. Serverda qilinishi kerak bo'lgan ishlar

1. **DNS:** `plus.bees.uz` uchun server IP'siga A yozuv qo'shish (`api.bees.uz` allaqachon bor).
2. **`/opt/bees/.env`:** `CLICK_*`, `API_KEY_PAYMENTS` va `PAYMENTS_PUBLIC_URL=https://api.bees.uz` qiymatlarini kiritish (2-bo'limga qarang).
3. **nginx va SSL:**
   ```bash
   sudo cp /opt/bees/repository/deploy/nginx/bees.conf /etc/nginx/sites-available/bees.conf
   sudo certbot --nginx -d api.bees.uz -d plus.bees.uz
   sudo nginx -t && sudo systemctl reload nginx
   ```
4. **Click kabineti:** Prepare manzilini `https://api.bees.uz/click/prepare`, Complete manzilini `https://api.bees.uz/click/complete` qilib almashtirish.
5. **Tahlil PDF fayllari:** serverda fayllar borligini tekshirish:
   ```bash
   docker compose exec api ls /app/uploads/clinic-medical
   ```

---

## 7. Ma'lum kamchiliklar va keyingi ishlar

* **Adminkada mavjud bo'lmagan endpointlar chaqiriladi** (eski, yo'qolgan server kodi):
  * `nurse-panel/*`, `admin/founder/support`, `admin/founder/bees-plus`;
  * eski Founder paneldagi Plus bo'limi shulardan foydalanadi.
  * Yangi plus.bees.uz paneli ularning o'rnini bosadi. Hamshira paneli uchun backend alohida yozilishi kerak.
* **Fayl yuklash:** tahlil va hujjat fayllarini yuklaydigan panel endpointi yo'q (fayllarni ko'rish ishlaydi).
* **TV:** `GET /api/clinics/:id` javobida TV tokeni chiqib qolmoqda. TV alohida vazifa sifatida qilinadi.
* **Mobil ilovada Plus sotib olish** hozircha Telegram bot orqali. Ilova ichida Click orqali to'lashni qo'shish mumkin.

---

## 7a. Xavfsizlik: DoS/DDoS va tashqi servislar

**DoS himoyasi (3 qatlam):**

| Qatlam | Nima qiladi |
|---|---|
| nginx | Har bir IP: sekundiga 30 so'rov (150 tagacha qisqa portlash), 60 ta bir vaqtdagi ulanish, oshsa 429; sekin ulanishlarga (slowloris) qisqa kutish vaqtlari; so'rov hajmi cheklangan |
| API | Redis: har bir IP uchun daqiqasiga 300 so'rov; login, SMS, to'lov va boshqa 62 ta endpointda qattiqroq limit; ko'p xato logindan keyin bloklash; so'rov hajmi 1 MB |
| Tarmoq (DDoS) | **Hali yo'q.** Katta hajmli DDoS server kanalini to'ldiradi — uni faqat Cloudflare yoki provayder himoyasi to'xtata oladi |

**Tashqi servislar (hamkorlar) — whitelist:** `/opt/bees/.env` da `PARTNER_<NOM>_KEY`, `_IPS`, `_PATHS` (va ixtiyoriy `_METHODS`, `_RPM`). Ular faqat `https://api.bees.uz/api/...` orqali kiradi. To'rttasi mos kelmasa (kalit, IP, yo'l, metod) — rad etiladi. `admin/`, `internal/`, `nurse-panel/`, `users/auth/` hech qachon ochilmaydi; hamkor faqat ochiq ma'lumotni o'qiydi. Har bir rad etish logga yoziladi.

---

## 8. API endpointlari — to'liq ro'yxat (268 ta)

Barcha manzillar `/api` bilan boshlanadi. Kim kira olishini ikki narsa belgilaydi: ilova kaliti (1-bo'lim) va foydalanuvchi roli (JWT). Ochiq (kirishsiz) endpointlar: kirish/ro'yxatdan o'tish, katalog, sharhlarni o'qish, `bees-plus/pricing`, Click callbacklari, TV, media, `health`.

### Bemor: kirish va profil (users) — 24 ta

| Metod | Manzil |
|---|---|
| POST | `/api/users/auth/telegram` |
| POST | `/api/users/auth/phone/start` |
| POST | `/api/users/auth/phone/verify` |
| POST | `/api/users/auth/phone/register` |
| POST | `/api/users/register` |
| GET | `/api/users/me` |
| GET | `/api/users/by-phone/:phone` |
| GET | `/api/users/by-telegram/:telegramId` |
| GET | `/api/users/:id` |
| PATCH | `/api/users/:id/profile` |
| PATCH | `/api/users/:id/gender` |
| GET | `/api/users/:id/appointments` |
| GET | `/api/users/:id/diagnoses` |
| GET | `/api/users/:id/prescriptions` |
| GET | `/api/users/:id/medical-documents` |
| PATCH | `/api/users/:id/language` |
| GET | `/api/users/:id/notifications` |
| PATCH | `/api/users/:id/notifications/:notificationId/read` |
| GET | `/api/users/:id/bees-plus/status` |
| GET | `/api/users/:id/children-medical` |
| POST | `/api/users/:id/children` |
| PATCH | `/api/users/:id/children/:childId` |
| DELETE | `/api/users/:id/children/:childId` |
| PUT | `/api/users/:userId/appointments/:appointmentId/cancel` |

### Klinikalar va shifokorlar (katalog) — 16 ta

| Metod | Manzil |
|---|---|
| GET | `/api/clinics/regions/public` |
| GET | `/api/clinics/public/list` |
| GET | `/api/clinics/webapp/catalog` |
| GET | `/api/clinics/by-region/:regionId` |
| GET | `/api/clinics/:id` |
| GET | `/api/clinics/:id/specialties` |
| POST | `/api/clinics/:id/webapp/overview` |
| POST | `/api/clinics/:id/webapp/home-nurse` |
| GET | `/api/doctors` |
| GET | `/api/doctors/by-clinic/:clinicId` |
| GET | `/api/doctors/:id` |
| GET | `/api/doctors/:id/slots` |
| GET | `/api/doctors/:id/reviews` |
| GET | `/api/users/:id/reviews/:doctorId` |
| POST | `/api/users/:id/reviews` |
| DELETE | `/api/users/:id/reviews/:doctorId` |

### Navbatlar (appointments) va jonli navbat — 6 ta

| Metod | Manzil |
|---|---|
| POST | `/api/appointments` |
| GET | `/api/appointments/:id` |
| GET | `/api/appointments/by-doctor/:doctorId` |
| GET | `/api/appointments/policy/:userId` |
| GET | `/api/queue/live` |
| GET | `/api/queue/doctors/:doctorId` |

### To'lovlar: Click va BeCoin — 16 ta

| Metod | Manzil |
|---|---|
| GET | `/api/users/:id/becoin` |
| POST | `/api/users/:id/becoin/pay` |
| POST | `/api/click/becoin-payment` |
| POST | `/api/click/appointment-payment` |
| POST | `/api/click/prepare` |
| POST | `/api/click/complete` |
| GET | `/api/admin/settings/click` |
| PUT | `/api/admin/settings/click` |
| GET | `/api/click/card/status` |
| POST | `/api/click/card/request` |
| POST | `/api/click/card/verify` |
| POST | `/api/click/card/pay` |
| POST | `/api/clinic-insurance/purchases/:id/pay-becoin` |
| POST | `/api/click/insurance-payment` |
| POST | `/api/doctor-subscriptions/:id/pay-becoin` |
| POST | `/api/click/doctor-subscription-payment` |

### Bee's Plus va sug'urta paketlari — 17 ta

| Metod | Manzil |
|---|---|
| GET | `/api/admin/bees-plus/overview` |
| GET | `/api/admin/bees-plus/plans` |
| POST | `/api/admin/bees-plus/plans` |
| PATCH | `/api/admin/bees-plus/plans/:id` |
| GET | `/api/admin/bees-plus/purchases` |
| PATCH | `/api/admin/bees-plus/purchases/:id/status` |
| GET | `/api/admin/bees-plus/chats` |
| POST | `/api/admin/bees-plus/chats/:id/reply` |
| PATCH | `/api/admin/bees-plus/chats/:id/status` |
| GET | `/api/admin/bees-plus/appointments` |
| GET | `/api/admin/bees-plus/payments` |
| GET | `/api/bees-plus/pricing` |
| GET | `/api/clinic-insurance/plans` |
| POST | `/api/clinic-insurance/plans/:planId/purchase` |
| GET | `/api/clinic-insurance/purchases/my/:userId` |
| GET | `/api/clinic-insurance/payments/my/:userId` |
| PATCH | `/api/clinic-insurance/purchases/:id/status` |

### Shifokor obunalari va pullik chat (consultations) — 19 ta

| Metod | Manzil |
|---|---|
| GET | `/api/consultations/media/:messageId` |
| GET | `/api/consultations/users/:userId` |
| GET | `/api/consultations/users/:userId/offerings` |
| POST | `/api/consultations/users/:userId/purchase/:doctorId` |
| POST | `/api/consultations/users/:userId` |
| POST | `/api/consultations/users/:userId/:consultationId/messages` |
| POST | `/api/consultations/users/:userId/:consultationId/media` |
| GET | `/api/consultations/doctors/:doctorId` |
| POST | `/api/consultations/doctors/:doctorId/paid-chat-application` |
| POST | `/api/consultations/doctors/:doctorId/personal-subscription-application` |
| POST | `/api/consultations/doctors/:doctorId/:consultationId/messages` |
| POST | `/api/consultations/doctors/:doctorId/:consultationId/media` |
| GET | `/api/consultations/questions/doctors/:doctorId` |
| POST | `/api/consultations/questions/doctors/:doctorId/:questionId/messages` |
| GET | `/api/consultations/lead-forms/:slug` |
| POST | `/api/consultations/lead-forms/:slug/submit` |
| GET | `/api/doctor-subscriptions/offerings/:userId` |
| GET | `/api/doctor-subscriptions/my/:userId` |
| POST | `/api/doctor-subscriptions/subscribe/:doctorId` |

### Yordam (support) va uyga hamshira — 5 ta

| Metod | Manzil |
|---|---|
| GET | `/api/users/:id/support` |
| POST | `/api/users/:id/support` |
| POST | `/api/users/:id/support/:ticketId/messages` |
| POST | `/api/users/:id/home-nurse` |
| GET | `/api/users/:id/home-nurse` |

### Shifokor paneli (doctor-panel) — 47 ta

| Metod | Manzil |
|---|---|
| PATCH | `/api/doctor-panel/me/password` |
| GET | `/api/doctor-panel/:id/profile` |
| PATCH | `/api/doctor-panel/:id/profile` |
| GET | `/api/doctor-panel/:id/extra-services` |
| PUT | `/api/doctor-panel/:id/extra-services` |
| GET | `/api/doctor-panel/:id/paid-chat-revenue` |
| GET | `/api/doctor-panel/:id/patients/search` |
| GET | `/api/doctor-panel/:id/patients/:userId/history` |
| GET | `/api/doctor-panel/:id/medical-history/search` |
| PUT | `/api/doctor-panel/:id/appointments/:appointmentId/patient` |
| GET | `/api/doctor-panel/:id/prescription-patients` |
| GET | `/api/doctor-panel/:id/prescriptions` |
| POST | `/api/doctor-panel/:id/appointments/:appointmentId/resolve-patient` |
| POST | `/api/doctor-panel/:id/prescriptions` |
| GET | `/api/doctor-panel/:id/prescriptions/:prescriptionId/pdf` |
| GET | `/api/doctor-panel/:id/subscriptions` |
| GET | `/api/doctor-panel/:id/subscriptions/:subscriptionId` |
| GET | `/api/doctor-panel/:id/subscriptions/:subscriptionId/children` |
| POST | `/api/doctor-panel/login` |
| POST | `/api/doctor-panel/login/telegram` |
| GET | `/api/doctor-panel/by-telegram/:telegramId` |
| POST | `/api/doctor-panel/login/verify-otp` |
| POST | `/api/doctor-panel/password-reset/request` |
| POST | `/api/doctor-panel/password-reset/verify` |
| GET | `/api/doctor-panel/:doctorId/appointments` |
| PUT | `/api/doctor-panel/:doctorId/appointments/:appointmentId/status` |
| PUT | `/api/doctor-panel/:doctorId/appointments/:appointmentId/cancel` |
| POST | `/api/doctor-panel/:doctorId/appointments/:appointmentId/call` |
| POST | `/api/doctor-panel/:doctorId/queue/next` |
| GET | `/api/doctor-panel/:doctorId/queue/state` |
| POST | `/api/doctor-panel/:doctorId/queue/call` |
| GET | `/api/doctor-panel/:doctorId/queue/follow` |
| POST | `/api/doctor-panel/:doctorId/queue/reset` |
| GET | `/api/doctor-panel/:doctorId/queue-group` |
| POST | `/api/doctor-panel/:doctorId/queue-group/link` |
| POST | `/api/doctor-panel/:doctorId/queue-group/test` |
| DELETE | `/api/doctor-panel/:doctorId/queue-group` |
| POST | `/api/doctor-panel/:doctorId/appointments/manual` |
| GET | `/api/doctor-panel/:doctorId/schedule` |
| PUT | `/api/doctor-panel/:doctorId/schedule/:dayOfWeek` |
| DELETE | `/api/doctor-panel/:doctorId/schedule/:dayOfWeek` |
| GET | `/api/doctor-panel/:doctorId/timeoffs` |
| POST | `/api/doctor-panel/:doctorId/timeoffs` |
| DELETE | `/api/doctor-panel/:doctorId/timeoffs/:timeOffId` |
| GET | `/api/doctor-panel/:doctorId/settings` |
| PUT | `/api/doctor-panel/:doctorId/settings` |
| GET | `/api/doctor-panel/:doctorId/slots` |

### Admin: founder, klinika egasi, CRM (admin) — 73 ta

| Metod | Manzil |
|---|---|
| GET | `/api/admin/clinic/staff` |
| POST | `/api/admin/clinic/staff` |
| PATCH | `/api/admin/clinic/staff/:id` |
| DELETE | `/api/admin/clinic/staff/:id` |
| GET | `/api/admin/doctors/telegram-candidates/search` |
| GET | `/api/admin/clinic/staff/telegram-candidates` |
| POST | `/api/admin/doctors` |
| PATCH | `/api/admin/doctors/:id` |
| PUT | `/api/admin/doctors/:id` |
| PATCH | `/api/admin/doctors/:id/status` |
| PATCH | `/api/admin/founder/paid-chat/doctors/:id` |
| PATCH | `/api/admin/founder/personal-subscriptions/doctors/:id` |
| GET | `/api/admin/nurses` |
| POST | `/api/admin/nurses` |
| PATCH | `/api/admin/nurses/:id` |
| DELETE | `/api/admin/nurses/:id` |
| POST | `/api/admin/login/founder` |
| POST | `/api/admin/login/owner` |
| POST | `/api/admin/login/crm` |
| POST | `/api/admin/login/crm/verify-otp` |
| POST | `/api/admin/login/crm/verify-telegram-link` |
| POST | `/api/admin/password-reset/request` |
| POST | `/api/admin/password-reset/verify` |
| GET | `/api/admin/founder/dashboard` |
| GET | `/api/admin/platform-settings` |
| PUT | `/api/admin/platform-settings/:key` |
| GET | `/api/admin/founder/becoin/transactions` |
| GET | `/api/admin/founder/patients/search` |
| POST | `/api/admin/founder/becoin/adjust` |
| GET | `/api/admin/founder/crm-accounts` |
| POST | `/api/admin/founder/crm-accounts` |
| PATCH | `/api/admin/founder/crm-accounts/:id` |
| DELETE | `/api/admin/founder/crm-accounts/:id` |
| POST | `/api/admin/regions` |
| GET | `/api/admin/regions` |
| GET | `/api/admin/regions/:id` |
| PUT | `/api/admin/regions/:id` |
| DELETE | `/api/admin/regions/:id` |
| POST | `/api/admin/clinics` |
| GET | `/api/admin/clinics` |
| GET | `/api/admin/clinics/by-region/:regionId` |
| GET | `/api/admin/clinics/:id` |
| PUT | `/api/admin/clinics/:id` |
| DELETE | `/api/admin/clinics/:id` |
| POST | `/api/admin/owners` |
| GET | `/api/admin/owners` |
| GET | `/api/admin/owners/:id` |
| PUT | `/api/admin/owners/:id` |
| DELETE | `/api/admin/owners/:id` |
| POST | `/api/admin/specialties` |
| GET | `/api/admin/specialties` |
| GET | `/api/admin/specialties/:id` |
| PUT | `/api/admin/specialties/:id` |
| DELETE | `/api/admin/specialties/:id` |
| GET | `/api/admin/doctors/by-clinic/:clinicId` |
| GET | `/api/admin/doctors` |
| GET | `/api/admin/doctors/:id` |
| DELETE | `/api/admin/doctors/:id` |
| GET | `/api/admin/clinic-stats/:clinicId` |
| GET | `/api/admin/users` |
| GET | `/api/admin/clinic-patients/:clinicId` |
| GET | `/api/admin/crm/patients/search` |
| POST | `/api/admin/crm/patients` |
| GET | `/api/admin/crm/doctors` |
| GET | `/api/admin/crm/queue` |
| POST | `/api/admin/crm/queue` |
| PATCH | `/api/admin/crm/queue/:id/pay` |
| PATCH | `/api/admin/crm/queue/:id/check-in` |
| PATCH | `/api/admin/crm/me/password` |
| GET | `/api/admin/crm/notifications` |
| PATCH | `/api/admin/crm/notifications/:id/read` |
| GET | `/api/admin/founder/crm-notifications` |
| POST | `/api/admin/founder/crm-notifications` |

### TV (navbat ekrani) — 18 ta

| Metod | Manzil |
|---|---|
| GET | `/api/tv/d/:token/voice/:n` |
| GET | `/api/tv/c/:token/voice/:key/:n` |
| POST | `/api/tv/pair/start` |
| GET | `/api/tv/pair/status` |
| GET | `/api/tv/d/:token` |
| GET | `/api/tv/c/:token` |
| GET | `/api/tv/d/:token/stream` |
| GET | `/api/tv/c/:token/stream` |
| GET | `/api/admin/clinic-tv` |
| POST | `/api/admin/clinic-tv/pair` |
| GET | `/api/admin/clinic-tv/ads` |
| POST | `/api/admin/clinic-tv/ads` |
| PATCH | `/api/admin/clinic-tv/ads/:id` |
| DELETE | `/api/admin/clinic-tv/ads/:id` |
| POST | `/api/admin/clinic-tv/reset` |
| GET | `/api/doctor-panel/:doctorId/tv` |
| POST | `/api/doctor-panel/:doctorId/tv/pair` |
| POST | `/api/doctor-panel/:doctorId/tv/reset` |

### Telegram bot uchun ichki API (internal/bot) — 21 ta

| Metod | Manzil |
|---|---|
| GET | `/api/internal/bot/users/:telegramId` |
| POST | `/api/internal/bot/users` |
| PATCH | `/api/internal/bot/users/:telegramId/language` |
| PATCH | `/api/internal/bot/users/:telegramId/real-name` |
| GET | `/api/internal/bot/users/:telegramId/appointments` |
| GET | `/api/internal/bot/users/:telegramId/payment-options` |
| POST | `/api/internal/bot/users/:telegramId/appointments/:appointmentId/pay` |
| GET | `/api/internal/bot/users/:telegramId/appointments/:appointmentId/live` |
| POST | `/api/internal/bot/users/:telegramId/appointments/:appointmentId/cancel` |
| GET | `/api/internal/bot/users/:telegramId/diagnoses` |
| GET | `/api/internal/bot/regions` |
| GET | `/api/internal/bot/regions/:regionId/clinics` |
| GET | `/api/internal/bot/clinics/:clinicId/specialties` |
| GET | `/api/internal/bot/clinics/:clinicId/doctors` |
| GET | `/api/internal/bot/doctors/:doctorId` |
| GET | `/api/internal/bot/doctors/:doctorId/slots` |
| POST | `/api/internal/bot/appointments` |
| POST | `/api/internal/bot/crm-link` |
| POST | `/api/internal/bot/queue-group-link` |
| POST | `/api/internal/bot/queue-follow` |
| POST | `/api/internal/bot/queue-unfollow` |

### AI agent (Jarvis) — 3 ta

| Metod | Manzil |
|---|---|
| GET | `/api/ai-agent/doctor/:doctorId` |
| POST | `/api/ai-agent/doctor/:doctorId/apply` |
| PATCH | `/api/ai-agent/doctor/:doctorId/name` |

### Fayllar, media, lead-formalar, health — 3 ta

| Metod | Manzil |
|---|---|
| GET | `/api/health` |
| GET | `/api/media/:kind/:file` |
| GET | `/api/uploads/clinic-medical/:file` |
