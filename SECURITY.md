# Bee's Medical — xavfsizlik

## Nima qo'shilgan

**API (NestJS)**
- **Token autentifikatsiya (JWT, HS256).** Har bir endpoint default holatda token talab qiladi. Ochiq endpointlar `@Public()` bilan belgilangan (login, health, klinika/shifokor katalogi).
- **Rollar va egalik tekshiruvi (IDOR himoyasi).** Founder — hammasi; klinika xodimi — faqat o'z klinikasi; shifokor — faqat o'z kabineti; bemor — faqat o'z ma'lumotlari.
- **Telegram Mini App imzosi.** Bemor `initData` orqali kiradi, server uni `BOT_TOKEN` bilan tekshiradi. Begona `telegramId` ni yuborib birovning profiliga kirib bo'lmaydi.
- **Botda kontakt himoyasi.** Faqat o'z raqamini ulashish mumkin (boshqa odamning kontakti bilan hisobni egallash yopildi).
- **Brute-force himoyasi.** 5 marta xato paroldan keyin login 15 daqiqaga bloklanadi; login/OTP/parol tiklash uchun IP bo'yicha rate-limit (Redis).
- **Global rate-limit:** har bir IP uchun 300 so'rov/daqiqa (`RATE_LIMIT_GLOBAL`).
- **Parol hashlari hech qachon javobda chiqmaydi** (global interceptor).
- **Validatsiya:** barcha body'lar DTO orqali tekshiriladi, uzunlik/format cheklovlari, sana/vaqt formati.
- **HTTP headerlar:** CSP, X-Frame-Options, HSTS, nosniff, `Cache-Control: no-store` (tibbiy ma'lumot keshlanmaydi), `X-Powered-By` o'chirilgan.
- **CORS** faqat ruxsat etilgan domenlar ro'yxati bilan.
- **Swagger** production'da o'chiq (`SWAGGER_ENABLED=true` bilan yoqiladi).
- **Body limit** 1 MB, API konteyneri root'siz (`USER node`) ishlaydi.
- **Login xabarlari bir xil** — login mavjud yoki yo'qligini oshkor qilmaydi.

**Frontend (Next.js)**
- Xodim panellari (`/admin`, `/doctor`, `/nurse`, `/ai`) iframe ichida ochilmaydi (clickjacking).
- Bemor Mini App faqat Telegram iframe'iga ruxsat beradi.
- `X-Powered-By` o'chirilgan, HSTS, nosniff, referrer policy.
- Bemor `initData` orqali kiradi va token oladi; eskirgan sessiya avtomatik tozalanadi.

## Deploy'dan oldin (majburiy)

Serverda `/opt/bees/.env` ga `JWT_SECRET` qo'shing — usiz API ishga tushmaydi:

```bash
echo "JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')" | sudo tee -a /opt/bees/.env
```

## Muhim eslatmalar
- Yangilanishdan keyin barcha foydalanuvchilar (founder, klinika, shifokor) **bir marta qayta login** qiladi.
- Frontend `lib/api.ts` da bu repodagi API'da yo'q endpointlar bor (`nurse-panel`, `clinic-insurance`, `consultations`, `ai-agent` ...). Ular boshqa servisda bo'lsa, o'sha servisga ham shu token tekshiruvini qo'shish kerak.
- Testlar: `cd api-source/apps/api && npx jest`
