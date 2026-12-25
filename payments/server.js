'use strict';
/**
 * Bee's Medical — to'lov tizimi uchun alohida servis (api.bees.uz/click/* shu yerga keladi).
 *
 * Click SHOP API callbacklari endi web.bees.uz (Telegram Mini App) orqali emas, shu alohida
 * servis orqali keladi:  Click -> api.bees.uz/click/{prepare,complete} -> shu servis -> API.
 *
 * - Faqat ikki yo'l ochiq; qolgan hammasi 404.
 * - API'ga o'z kaliti (API_KEY_PAYMENTS) bilan murojaat qiladi. API bu kalitga faqat
 *   click/prepare va click/complete yo'llarini ochadi — kalit sizsa ham boshqa hech narsaga kirib bo'lmaydi.
 * - So'rov tanasi o'zgartirilmay uzatiladi: Click imzosi (sign_string) API'da tekshiriladi.
 * - Tashqi kutubxonalarsiz: faqat Node.js.
 */
const http = require('http');

const ROUTES = new Map([
  ['/click/prepare', 'click/prepare'],
  ['/click/complete', 'click/complete'],
  // Eski manzil bilan bir xil yo'llar ham ishlasin (Click kabinetida /api/... yozilgan bo'lsa).
  ['/api/click/prepare', 'click/prepare'],
  ['/api/click/complete', 'click/complete'],
]);
const MAX_BODY = 64 * 1024;
const TIMEOUT_MS = 15_000;

function createServer({ apiUrl, apiKey, fetchImpl = fetch, log = console } = {}) {
  const base = String(apiUrl || 'http://localhost:4000').replace(/\/$/, '');

  const json = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(JSON.stringify(body));
  };

  return http.createServer((req, res) => {
    const path = (req.url || '/').split('?')[0].replace(/\/+$/, '') || '/';

    if (path === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
      return json(res, 200, { ok: true, configured: Boolean(apiKey) });
    }
    const target = ROUTES.get(path);
    if (!target) return json(res, 404, { error: 'Not found' });
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      return json(res, 405, { error: 'Method not allowed' });
    }
    if (!apiKey) {
      log.error('[payments] API_KEY_PAYMENTS o‘rnatilmagan — callback qabul qilinmadi');
      return json(res, 503, { error: -9, error_note: 'Payment service is not configured' });
    }

    const chunks = [];
    let size = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY && !aborted) {
        aborted = true;
        json(res, 413, { error: 'Payload too large' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', async () => {
      if (aborted) return;
      const headers = {
        'content-type': req.headers['content-type'] || 'application/x-www-form-urlencoded',
        'x-api-key': apiKey,
        accept: 'application/json',
      };
      const fwd = [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ');
      if (fwd) headers['x-forwarded-for'] = fwd;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const upstream = await fetchImpl(`${base}/api/${target}`, {
          method: 'POST',
          headers,
          body: Buffer.concat(chunks),
          signal: controller.signal,
        });
        const text = await upstream.text();
        res.writeHead(upstream.status, {
          'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        });
        res.end(text);
        log.log(`[payments] ${target} -> ${upstream.status}`);
      } catch (error) {
        log.error(`[payments] ${target}: API javob bermadi (${error && error.name})`);
        // Click xatoni ko'rib, callbackni keyinroq qayta yuboradi.
        json(res, 502, { error: -9, error_note: 'Payment backend unavailable' });
      } finally {
        clearTimeout(timer);
      }
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer({ apiUrl: process.env.API_URL, apiKey: (process.env.API_KEY || '').trim() })
    .listen(port, () => console.log(`[payments] ${port}-portda ishlayapti`));
}

module.exports = { createServer, ROUTES };
