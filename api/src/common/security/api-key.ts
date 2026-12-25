import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, timingSafeEqual } from 'crypto';
import { clientIp } from './client-ip';
import { identifyPartner, ipAllowed, loadPartners, partnerPathAllowed, type Partner } from './partners';

/**
 * Har bir ilova (klient) API'ga o'z kaliti bilan murojaat qiladi:
 *   X-API-Key: <kalit>
 *
 * Kalitlar faqat serverda saqlanadi (Next.js ilovalarning server qismi va bot),
 * brauzerga hech qachon chiqmaydi. Kaliti yo'q yoki noto'g'ri so'rov rad etiladi.
 */
export type ApiClient = 'frontend' | 'webapp' | 'admin' | 'bot' | 'mobile' | 'payments';

export const API_CLIENTS: ApiClient[] = ['frontend', 'webapp', 'admin', 'bot', 'mobile', 'payments'];

/**
 * Production'da albatta o'rnatilishi kerak bo'lgan kalitlar. Mobil ilova kaliti ixtiyoriy
 * (ilova chiqmaguncha bo'sh bo'lishi mumkin — u holda telefon + SMS kirish yopiq).
 * Eslatma: mobil ilova kaliti ilova ichida bo'ladi va to'liq sir emas — u faqat qaysi klient
 * ekanini ajratadi; asosiy himoya OTP limitlari va rate-limit.
 */
export const REQUIRED_API_CLIENTS: ApiClient[] = ['frontend', 'webapp', 'admin', 'bot'];

/** Telefon + SMS kod bilan kirish — faqat mobil ilova uchun. */
export const MOBILE_ONLY_PREFIXES = ['users/auth/phone/'];

/**
 * Mobil ilova (api.bees.uz va app.bees.uz) uchun OQ RO'YXAT — faqat ilova chaqiradigan bo'limlar
 * (bees_app/lib dagi chaqiruvlar). Ilovaga yangi API bo'limi qo'shilsa — shu yerga ham qo'shing.
 */
export const MOBILE_ALLOWED_PREFIXES = [
  'users/', // kirish (users/auth/phone), profil, navbatlar, hujjatlar, bolalar, sharhlar, support, bildirishnomalar
  'doctors/',
  'clinics/',
  'appointments/',
  'queue/',
  'doctor-subscriptions/',
  'click/card/',
  'bees-plus/pricing/',
  'clinic-insurance/', // Bee's Plus: ariza, naqd so'rovi, BeCoin to'lovi, mening obunalarim
  'media/doctor/',
  'uploads/clinic-medical/',
  'health/',
];

export const API_KEY_HEADER = 'x-api-key';

/** Klient kalitlari qaysi env o'zgaruvchidan o'qiladi. */
export const API_KEY_ENV: Record<ApiClient, string> = {
  frontend: 'API_KEY_FRONTEND',
  webapp: 'API_KEY_WEBAPP',
  admin: 'API_KEY_ADMIN',
  bot: 'API_KEY_BOT',
  mobile: 'API_KEY_MOBILE',
  payments: 'API_KEY_PAYMENTS',
};

export const MIN_API_KEY_LENGTH = 32;

export const SKIP_API_KEY = 'bees:skipApiKey';

/** Endpoint API kalitsiz ham ochiq (faqat health check uchun). */
export const SkipApiKey = () => SetMetadata(SKIP_API_KEY, true);

/**
 * Har bir klient qaysi yo'llarga kira oladi (`/api/` dan keyingi qism).
 * - allow: faqat shu prefikslar ruxsat etiladi
 * - deny:  shu prefikslardan boshqa hammasi ruxsat etiladi
 */
export const API_CLIENT_SCOPES: Record<ApiClient, { allow?: string[]; deny?: string[] }> = {
  // bees.uz ochiq sayti: lead-formalar va Click imzo bilan himoyalangan callbacklar.
  // tv.bees.uz ham shu ilovada: TV ekranlari (token bilan) va shifokor rasmlari.
  frontend: { allow: ['consultations/lead-forms/', 'click/prepare/', 'click/complete/', 'tv/', 'media/doctor/', 'media/tv/'] },
  // Telegram Mini App: bemor va shifokor endpointlari. Klinika/founder panellari yopiq.
  webapp: { deny: ['internal/', 'admin/', 'nurse-panel/', 'ai-agent/admin', ...MOBILE_ONLY_PREFIXES] },
  // Admin, shifokor, hamshira va AI panellari.
  admin: { deny: ['internal/', ...MOBILE_ONLY_PREFIXES] },
  // Telegram bot: faqat o'zining ichki endpointlari.
  bot: { allow: ['internal/bot/'] },
  // Mobil ilova (iOS/Android, app.bees.uz): faqat oq ro'yxatdagi bo'limlar.
  mobile: { allow: MOBILE_ALLOWED_PREFIXES },
  // To'lov servisi (payments/, api.bees.uz/click/* orqali): faqat Click imzoli callbacklari.
  payments: { allow: ['click/prepare/', 'click/complete/'] },
};

/** Tashqi hamkor (PARTNER_<NOM>_* — partners.ts). Faqat api.bees.uz orqali. */
export type RequestClient = ApiClient | 'partner';

/**
 * Tashqi darvoza: api.bees.uz va app.bees.uz da nginx shu sarlavhani "public" qilib qo'yadi
 * (mijoz yuborgan qiymatni almashtiradi). Bu darvozadan faqat mobil ilova va ro'yxatdagi
 * hamkorlar kiradi — saytlarning ichki kalitlari (frontend/webapp/admin/bot/payments) emas.
 */
export const GATEWAY_HEADER = 'x-bees-gateway';
export const PUBLIC_GATEWAY = 'public';
/** Tashqi darvozadan kirishi mumkin bo'lgan ichki klientlar. */
export const PUBLIC_GATEWAY_CLIENTS: ApiClient[] = ['mobile'];

/** Qaysi klient qaysi rolli tokenlarni ishlata oladi. */
export function isRoleAllowedForClient(client: RequestClient | undefined, role: string): boolean {
  if (!client) return true;
  if (client === 'partner') return false; // hamkor JWT ishlatmaydi — faqat ochiq endpointlar
  // Mini App: bemorlar va Telegram orqali kirgan shifokorlar (Profil -> Shifokor paneli).
  if (client === 'webapp' || client === 'mobile') return role === 'USER' || role === 'DOCTOR';
  if (client === 'admin') return role !== 'USER';
  if (client === 'bot' || client === 'payments') return false; // JWT ishlatmaydi
  return true; // frontend — faqat ochiq endpointlar
}

/**
 * `/api/admin/x?y=1` -> `admin/x`.
 * Express marshrutlari katta-kichik harfni farqlamaydi, shuning uchun tekshiruv ham kichik harfda.
 */
export function routePath(url: string): string {
  let path = (url || '').split('?')[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    path = '/__invalid__';
  }
  path = path.replace(/\/{2,}/g, '/').toLowerCase();
  return path.replace(/^\/?api(\/|$)/, '').replace(/^\//, '');
}

export function isPathAllowedForClient(client: ApiClient, path: string): boolean {
  const scope = API_CLIENT_SCOPES[client];
  const normalized = path.endsWith('/') ? path : `${path}/`;
  const matches = (prefix: string) => normalized.startsWith(prefix);
  if (scope.allow) return scope.allow.some(matches);
  if (scope.deny) return !scope.deny.some(matches);
  return false;
}

const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();

export function loadApiKeys(env: NodeJS.ProcessEnv = process.env): Map<ApiClient, Buffer> {
  const keys = new Map<ApiClient, Buffer>();
  for (const client of API_CLIENTS) {
    const value = (env[API_KEY_ENV[client]] || '').trim();
    if (value) keys.set(client, digest(value));
  }
  return keys;
}

/** Kalitni doimiy vaqtda solishtirib, egasini topadi. */
export function identifyClient(keys: Map<ApiClient, Buffer>, provided: string): ApiClient | null {
  if (!provided) return null;
  const candidate = digest(provided);
  let found: ApiClient | null = null;
  for (const [client, expected] of keys) {
    if (timingSafeEqual(candidate, expected)) found = client;
  }
  return found;
}

/** Production'da hamma kalitlar o'rnatilgan, yetarli uzun va har xil bo'lishi shart. */
export function apiKeyConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const client of API_CLIENTS) {
    const name = API_KEY_ENV[client];
    const value = (env[name] || '').trim();
    if (!value && !REQUIRED_API_CLIENTS.includes(client)) continue;
    if (value.length < MIN_API_KEY_LENGTH) problems.push(`${name} (kamida ${MIN_API_KEY_LENGTH} belgi)`);
    else if (seen.has(value)) problems.push(`${name} (boshqa kalit bilan bir xil bo'lmasligi kerak)`);
    seen.add(value);
  }
  return problems;
}

/**
 * Global guard (eng birinchi ishlaydi): X-API-Key ni tekshiradi, klientni aniqlaydi
 * va klient ruxsat etilmagan yo'lga kirmoqchi bo'lsa rad etadi.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(ApiKeyGuard.name);
  private readonly keys = loadApiKeys();
  private readonly partners: Partner[];
  private readonly enforce = process.env.NODE_ENV === 'production' || this.keys.size > 0;

  constructor(private readonly reflector: Reflector) {
    if (!this.enforce) {
      this.logger.warn('API kalitlari sozlanmagan — development rejimida kalit tekshiruvi o‘chiq');
    }
    const builtIn = API_CLIENTS.map((c) => (process.env[API_KEY_ENV[c]] || '').trim());
    const { partners, problems } = loadPartners(process.env, builtIn);
    this.partners = partners;
    problems.forEach((p) => this.logger.error(p));
    if (partners.length) this.logger.log(`Hamkorlar (whitelist): ${partners.map((p) => p.name).join(', ')}`);
  }

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_API_KEY, [context.getHandler(), context.getClass()]);
    if (skip || !this.enforce) return true;

    const req = context.switchToHttp().getRequest();
    const provided = String(req.headers?.[API_KEY_HEADER] || '').trim();
    const viaPublicGateway = String(req.headers?.[GATEWAY_HEADER] || '') === PUBLIC_GATEWAY;
    const client = identifyClient(this.keys, provided);
    if (!client) return this.checkPartner(req, provided, viaPublicGateway);
    // api.bees.uz: saytlarning ichki kalitlari bu yerdan ishlamaydi (ular faqat ichki tarmoqdan).
    if (viaPublicGateway && !PUBLIC_GATEWAY_CLIENTS.includes(client)) {
      throw new ForbiddenException('Bu kalit api.bees.uz orqali ishlamaydi');
    }

    if (!isPathAllowedForClient(client, routePath(req.originalUrl || req.url))) {
      throw new ForbiddenException('Bu ilova uchun ushbu endpoint yopiq');
    }

    req.apiClient = client;
    return true;
  }

  /** Hamkor: kalit + darvoza + IP + yo'l + metod — hammasi whitelist bo'yicha. */
  private checkPartner(req: any, provided: string, viaPublicGateway: boolean): boolean {
    const partner = identifyPartner(this.partners, provided);
    if (!partner) throw new UnauthorizedException('API kaliti yo‘q yoki noto‘g‘ri');
    const ip = clientIp(req);
    const path = routePath(req.originalUrl || req.url);
    const method = String(req.method || '').toUpperCase();
    const deny = (why: string) => {
      this.logger.warn(`Hamkor "${partner.name}" rad etildi: ${why} (ip=${ip}, ${method} /${path})`);
      throw new ForbiddenException('Bu so‘rov hamkor ruxsatlari ro‘yxatida yo‘q');
    };
    if (!viaPublicGateway) deny('api.bees.uz orqali kelmagan');
    if (!ipAllowed(partner.ips, ip)) deny('IP ro‘yxatda yo‘q');
    if (!partnerPathAllowed(partner, path)) deny('yo‘l ro‘yxatda yo‘q');
    if (!partner.methods.has(method)) deny('metod ruxsat etilmagan');
    req.apiClient = 'partner';
    req.partner = { name: partner.name, rpm: partner.rpm };
    return true;
  }
}
