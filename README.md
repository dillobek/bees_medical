# 🐝 Bee's Medical

Tibbiy navbat olish platformasi: `bees.uz`, `web.bees.uz`, `admin.bees.uz`, `sir.bees.uz`, `my.bees.uz`, `ham.bees.uz`.

## Tuzilishi

Har bir qism alohida papka, alohida `package.json` va alohida Docker konteyner:

| Papka | Nima | Domen | Port (serverda) | API kaliti |
|-------|------|-------|-----------------|------------|
| `api/` | NestJS REST API + Prisma (PostgreSQL, Redis) | — | `127.0.0.1:4600` | — |
| `backend/` | Telegram bot (@BeesUz_bot) | — | — | `API_KEY_BOT` |
| `frontend/` | Ochiq sayt: landing + lead-formalar | `bees.uz` | `127.0.0.1:4602` | `API_KEY_FRONTEND` |
| `webapp/` | Telegram Mini App (bemor + shifokor kabineti) | `web.bees.uz` | `127.0.0.1:4601` | `API_KEY_WEBAPP` |
| `admin/` | Founder, klinika, shifokor, hamshira, AI panellari | `admin.` `sir.` `my.` `ham.` `ai.bees.uz` | `127.0.0.1:4603` | `API_KEY_ADMIN` |

```
bees_medical/
├── api/          NestJS API (src/, prisma/, Dockerfile)
├── backend/      Telegram bot (src/bot.ts, src/api.ts — API klienti)
├── frontend/     Next.js — bees.uz
├── webapp/       Next.js — web.bees.uz/user
├── admin/        Next.js — xodimlar panellari
├── deploy/       systemd timer + nginx namuna konfiguratsiyasi
├── scripts/      deploy.sh
└── docker-compose.yml
```

## Qismlar qanday bog'langan (API kalitlari)

```
Brauzer ──> frontend / webapp / admin (Next.js) ──X-API-Key──> api ──> PostgreSQL, Redis
Telegram ──> backend (bot) ─────────────────────X-API-Key──> api
```

- Brauzer faqat o'z ilovasining `/api/...` manziliga murojaat qiladi. Ilova (`app/api/[...path]/route.ts`)
  so'rovni server tomonda **o'z API kaliti** bilan API'ga uzatadi. Kalit brauzerga hech qachon chiqmaydi.
- API kaliti yo'q yoki noto'g'ri so'rovni API rad etadi (`401`). Har bir kalitning ruxsatlari cheklangan:
  - `frontend` — faqat lead-formalar;
  - `webapp` — bemor va shifokor endpointlari (klinika/founder panellari yopiq), faqat bemor va shifokor tokenlari;
  - `admin` — barcha panellar (bemor tokeni ishlamaydi);
  - `bot` — faqat `/api/internal/bot/*`. Bot bazaga to'g'ridan-to'g'ri ulanmaydi.
- Foydalanuvchi logini (JWT) avvalgidek ishlaydi — API kaliti uning ustiga qo'shimcha himoya.

## Lokal ishga tushirish

```bash
# 1. API
cd api
cp .env.example .env        # DATABASE_URL, JWT_SECRET, API_KEY_* ni to'ldiring
npm install
npx prisma migrate dev
npm run dev                 # http://localhost:4000/api, Swagger: /api/docs

# 2. Ilovalar (har biri alohida terminalda)
cd frontend && cp .env.example .env && npm install && npm run dev   # http://localhost:8001
cd webapp   && cp .env.example .env && npm install && npm run dev   # http://localhost:8000/user
cd admin    && cp .env.example .env && npm install && npm run dev   # http://localhost:8002

# 3. Bot
cd backend && cp .env.example .env && npm install && npm run dev
```

Development'da `api/.env` dagi `API_KEY_*` bo'sh bo'lsa, kalit tekshiruvi o'chiq (bot endpointlari baribir yopiq).
Kalit qo'ysangiz, har bir ilovaning `.env` idagi `API_KEY` mos kalit bilan bir xil bo'lishi kerak.

Testlar: `cd api && npx jest`

## Deploy

Serverda maxfiy ma'lumotlar `/opt/bees/.env` da, baza Docker volume'larda — repoda emas.

`bees-autodeploy` systemd timer har daqiqada `main` branchni tekshiradi. Yangi commit bo'lsa, `/opt/bees/repository`
ni yangilaydi, o'zgargan image'larni qayta build qiladi, Prisma migratsiyalarini o'tkazadi va API hamda uchala
ilova javob berayotganini tekshiradi.

`/opt/bees/.env` da bo'lishi shart: `DB_PASSWORD`, `JWT_SECRET`, `BOT_TOKEN`,
`API_KEY_FRONTEND`, `API_KEY_WEBAPP`, `API_KEY_ADMIN`, `API_KEY_BOT` (batafsil — `SECURITY.md`).

nginx: `deploy/nginx/bees.conf` — har bir domen o'z ilovasiga yo'naltiriladi.

```bash
systemctl status bees-autodeploy.timer
journalctl -u bees-autodeploy.service -n 100 --no-pager
docker compose --env-file /opt/bees/.env ps
```
