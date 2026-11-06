# Bee's Medical — xavfsizlik

## Nima qo'shilgan

**Ilovalar o'rtasida API kalitlari**
- Har bir ilova (`frontend`, `webapp`, `admin`, `bot`) API'ga o'z `X-API-Key` kaliti bilan murojaat qiladi. Kaliti yo'q so'rov — `401`.
- Kalitlar faqat serverda: Next.js ilovalar `/api/*` so'rovlarini server tomonda (`app/api/[...path]/route.ts`) kalit qo'shib uzatadi. Brauzer yuborgan `X-API-Key` olib tashlanadi.
- Har bir kalitning doirasi cheklangan (`api/src/common/security/api-key.ts` → `API_CLIENT_SCOPES`): `frontend` — faqat lead-formalar, `webapp` — klinika/founder panellari yopiq, `admin` — `internal/` yopiq, `bot` — faqat `internal/bot/*`.
- Token ham ilovaga bog'langan: `webapp` orqali faqat bemor va shifokor tokenlari, `admin` orqali bemor tokeni o'tmaydi.
- Bot bazaga ulanmaydi — faqat `/api/internal/bot/*` orqali ishlaydi. Bot orqali navbatni faqat uning egasi bekor qila oladi.
- Production'da 4 ta kalitning hammasi kamida 32 belgi va har xil bo'lmasa, API ishga tushmaydi. Kalitlar doimiy vaqtda (timing-safe) solishtiriladi.
- `/api/health` — kalitsiz (deploy tekshiruvi uchun).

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

**Ilovalar (Next.js)**
- `admin` ilovasi (barcha xodim panellari) iframe ichida ochilmaydi (clickjacking) va keshlanmaydi.
- Bemor Mini App faqat Telegram iframe'iga ruxsat beradi.
- `X-Powered-By` o'chirilgan, HSTS, nosniff, referrer policy.
- Bemor `initData` orqali kiradi va token oladi; eskirgan sessiya avtomatik tozalanadi.

## Deploy'dan oldin (majburiy)

Serverda `/opt/bees/.env` ga `JWT_SECRET` va 4 ta API kalitini qo'shing — usiz API ishga tushmaydi.
Har birini **bir marta** qo'shing (allaqachon bor bo'lsa, qayta qo'shmang):

```bash
grep -q '^JWT_SECRET=' /opt/bees/.env || echo "JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')" | sudo tee -a /opt/bees/.env
for k in API_KEY_FRONTEND API_KEY_WEBAPP API_KEY_ADMIN API_KEY_BOT; do
  grep -q "^$k=" /opt/bees/.env || echo "$k=$(openssl rand -hex 32)" | sudo tee -a /opt/bees/.env >/dev/null
done
```

nginx'ni `deploy/nginx/bees.conf` bo'yicha yangilang: har bir domen o'z ilovasiga boradi, `/api/` uchun API'ga (4600) to'g'ridan-to'g'ri yo'l bo'lmasligi kerak.

## Muhim eslatmalar
- Yangilanishdan keyin barcha foydalanuvchilar (founder, klinika, shifokor) **bir marta qayta login** qiladi.
- Ilovalarning `lib/api.ts` larida bu repodagi API'da yo'q endpointlar bor (`nurse-panel`, `clinic-insurance`, `consultations`, `ai-agent` ...). Ular boshqa servisda bo'lsa, o'sha servisga ham shu token va API kalit tekshiruvini qo'shish kerak.
- Kalit almashtirilsa (`/opt/bees/.env`), `docker compose up -d` bilan barcha konteynerlarni qayta ishga tushiring.
- Testlar: `cd api && npx jest`
