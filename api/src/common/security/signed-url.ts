import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

/**
 * Qisqa muddatli imzolangan fayl havolalari.
 *
 * Tibbiy fayllar (tahlil PDF, pullik chat rasm/ovozlari) <a href> / <img src> orqali ochiladi —
 * u yerda Authorization sarlavhasini yuborib bo'lmaydi. Shuning uchun API faylni faqat egasiga
 * ro'yxat qaytarayotganda (u allaqachon tekshirilgan) havolaga `exp` + `sig` qo'shadi.
 * Havola muddati o'tgach ishlamaydi; boshqa faylga yoki boshqa muddatga ko'chirib bo'lmaydi.
 */

export const FILE_URL_TTL_SECONDS = 2 * 60 * 60;

// JWT_SECRET dan alohida kalit hosil qilinadi (bir xil kalit ikki maqsadda ishlatilmasin).
// Development'da JWT_SECRET bo'lmasa — jarayon davomida amal qiladigan tasodifiy kalit.
let cachedKey: Buffer | null = null;
let cachedFrom: string | undefined;
function key(): Buffer {
  const secret = process.env.JWT_SECRET || '';
  if (!cachedKey || cachedFrom !== secret) {
    cachedFrom = secret;
    cachedKey = secret
      ? createHmac('sha256', secret).update('bees:file-url:v1').digest()
      : randomBytes(32);
  }
  return cachedKey;
}

const mac = (resource: string, exp: number) =>
  createHmac('sha256', key()).update(`${resource}\n${exp}`).digest('base64url');

/** `resource` — fayl kaliti (masalan `clinic-medical/<uuid>.pdf` yoki `chat-msg/<id>`). */
export function signResource(resource: string, ttlSeconds = FILE_URL_TTL_SECONDS, now = Date.now()) {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  return { exp, sig: mac(resource, exp) };
}

export function verifyResource(resource: string, exp: unknown, sig: unknown, now = Date.now()): boolean {
  const e = Number(exp);
  if (!Number.isInteger(e) || e < Math.floor(now / 1000)) return false;
  if (typeof sig !== 'string' || !sig) return false;
  const expected = Buffer.from(mac(resource, e));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** URL yo'liga imzo qo'shadi: `/api/x/y` → `/api/x/y?exp=…&sig=…` */
export function signedPath(path: string, resource: string, ttlSeconds?: number) {
  const { exp, sig } = signResource(resource, ttlSeconds);
  return `${path}${path.includes('?') ? '&' : '?'}exp=${exp}&sig=${sig}`;
}

const CLINIC_MEDICAL = /^\/api\/uploads\/clinic-medical\/([0-9a-f-]{36}\.[a-z0-9]{2,5})$/i;

/** Bazadagi tibbiy hujjat havolasini (fileUrl) imzolangan, muddatli havolaga aylantiradi. */
export function signClinicMedicalUrl(fileUrl: string | null | undefined): string | null | undefined {
  if (!fileUrl) return fileUrl;
  const clean = fileUrl.split('?')[0];
  const m = clean.match(CLINIC_MEDICAL);
  if (!m) return fileUrl;
  return signedPath(clean, `clinic-medical/${m[1].toLowerCase()}`);
}
