import { createHash, timingSafeEqual } from 'crypto';
import { isIP } from 'net';

/**
 * Tashqi servislar (hamkorlar) uchun whitelist.
 *
 * Hamkorlar faqat https://api.bees.uz/api/... orqali, o'z kaliti bilan (X-API-Key) kiradi.
 * Har bir hamkor yagona .env da shunday qo'shiladi (NOM — lotin harflari/raqam/_):
 *   PARTNER_<NOM>_KEY=<kamida 32 belgi, openssl rand -hex 32>
 *   PARTNER_<NOM>_IPS=203.0.113.10,198.51.100.0/24      (majburiy — faqat shu manzillardan)
 *   PARTNER_<NOM>_PATHS=doctors/,clinics/regions/public/ (majburiy — faqat shu yo'llar, /api/ dan keyin)
 *   PARTNER_<NOM>_METHODS=GET                            (ixtiyoriy, default faqat GET)
 *   PARTNER_<NOM>_RPM=60                                 (ixtiyoriy, daqiqasiga so'rovlar, default 60)
 *
 * Qoidalar:
 *  - kalit + IP + yo'l + metod — to'rttasi ham mos kelmasa so'rov rad etiladi;
 *  - admin/, internal/, nurse-panel/, users/auth/ hech qachon hamkorga ochilmaydi (sozlamada yozilsa ham);
 *  - hamkor JWT ishlatmaydi, ya'ni faqat ochiq (@Public) endpointlarni o'qiy oladi;
 *  - sozlamasi chala hamkor o'chirilgan hisoblanadi (API ishlashda davom etadi, logga yoziladi).
 */
export interface Partner {
  name: string;
  keyDigest: Buffer;
  ips: IpRule[];
  paths: string[];
  methods: Set<string>;
  rpm: number;
}

type IpRule = { kind: 4; net: number; mask: number } | { kind: 6; addr: string };

export const PARTNER_FORBIDDEN_PREFIXES = ['admin/', 'internal/', 'nurse-panel/', 'users/auth/', 'ai-agent/admin'];
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);

const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => ((acc << 8) | Number(part)) >>> 0, 0);
}

function parseIpRule(raw: string): IpRule | null {
  const [addr, bitsRaw] = raw.trim().split('/');
  const kind = isIP(addr);
  if (kind === 4) {
    const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
    if (!Number.isInteger(bits) || bits < 8 || bits > 32) return null; // /0../7 — butun internet, ruxsat yo'q
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return { kind: 4, net: (ipv4ToInt(addr) & mask) >>> 0, mask };
  }
  if (kind === 6 && bitsRaw === undefined) return { kind: 6, addr: addr.toLowerCase() };
  return null;
}

export function ipAllowed(rules: IpRule[], ipRaw: string): boolean {
  const ip = ipRaw.replace(/^::ffff:/, '');
  const kind = isIP(ip);
  return rules.some((r) => {
    if (r.kind === 4 && kind === 4) return ((ipv4ToInt(ip) & r.mask) >>> 0) === r.net;
    if (r.kind === 6 && kind === 6) return r.addr === ip.toLowerCase();
    return false;
  });
}

const normPath = (p: string) => {
  const clean = p.trim().replace(/^\/+/, '').replace(/^api\//, '').toLowerCase();
  return clean.endsWith('/') ? clean : `${clean}/`;
};

export function loadPartners(env: NodeJS.ProcessEnv = process.env, builtInKeys: string[] = []): { partners: Partner[]; problems: string[] } {
  const partners: Partner[] = [];
  const problems: string[] = [];
  const builtIn = new Set(builtInKeys.filter(Boolean));
  const seenKeys = new Set<string>();
  const names = Object.keys(env)
    .map((k) => k.match(/^PARTNER_([A-Z0-9_]+?)_KEY$/)?.[1])
    .filter((n): n is string => Boolean(n));

  for (const name of names) {
    const get = (field: string) => (env[`PARTNER_${name}_${field}`] || '').trim();
    const key = get('KEY');
    const label = `PARTNER_${name}`;
    if (!key) continue; // bo'sh qator — hamkor hali qo'shilmagan
    if (key.length < 32) { problems.push(`${label}_KEY kamida 32 belgi bo'lishi kerak — hamkor o'chirildi`); continue; }
    if (builtIn.has(key) || seenKeys.has(key)) { problems.push(`${label}_KEY boshqa kalit bilan bir xil — hamkor o'chirildi`); continue; }

    const ipRaw = get('IPS').split(',').map((s) => s.trim()).filter(Boolean);
    const ips = ipRaw.map(parseIpRule);
    if (!ipRaw.length || ips.some((r) => !r)) { problems.push(`${label}_IPS bo'sh yoki noto'g'ri (masalan 203.0.113.10 yoki 198.51.100.0/24) — hamkor o'chirildi`); continue; }

    const paths = get('PATHS').split(',').map((s) => s.trim()).filter(Boolean).map(normPath);
    if (!paths.length || paths.some((p) => p === '/' || PARTNER_FORBIDDEN_PREFIXES.some((f) => p.startsWith(f) || f.startsWith(p)))) {
      problems.push(`${label}_PATHS bo'sh yoki yopiq bo'limni o'z ichiga oladi (${PARTNER_FORBIDDEN_PREFIXES.join(', ')}) — hamkor o'chirildi`);
      continue;
    }

    const methods = new Set((get('METHODS') || 'GET').toUpperCase().split(',').map((s) => s.trim()).filter(Boolean));
    if ([...methods].some((m) => !ALLOWED_METHODS.has(m))) { problems.push(`${label}_METHODS noto'g'ri — hamkor o'chirildi`); continue; }
    if (methods.has('GET')) methods.add('HEAD');

    const rpmRaw = Number(get('RPM') || 60);
    const rpm = Number.isInteger(rpmRaw) && rpmRaw > 0 ? Math.min(rpmRaw, 6000) : 60;

    seenKeys.add(key);
    partners.push({ name: name.toLowerCase(), keyDigest: digest(key), ips: ips as IpRule[], paths, methods, rpm });
  }
  return { partners, problems };
}

/** Kalit bo'yicha hamkorni doimiy vaqtda topadi. */
export function identifyPartner(partners: Partner[], provided: string): Partner | null {
  if (!provided) return null;
  const candidate = digest(provided);
  let found: Partner | null = null;
  for (const p of partners) if (timingSafeEqual(candidate, p.keyDigest)) found = p;
  return found;
}

export function partnerPathAllowed(partner: Partner, path: string): boolean {
  const normalized = path.endsWith('/') ? path : `${path}/`;
  if (PARTNER_FORBIDDEN_PREFIXES.some((f) => normalized.startsWith(f))) return false;
  return partner.paths.some((p) => normalized.startsWith(p));
}
