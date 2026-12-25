import { Test } from '@nestjs/testing';
import { Controller, Get, INestApplication, Post } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiKeyGuard } from '../api-key';
import { AuthGuard } from '../auth.guard';
import { RateLimitGuard } from '../rate-limit.guard';
import { TokenService } from '../token.service';
import { Public } from '../decorators';
import { RedisService } from '../../redis.service';
import { identifyPartner, ipAllowed, loadPartners, partnerPathAllowed } from '../partners';

process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';

const LAB_KEY = 'l'.repeat(40);
const BASE = {
  API_KEY_FRONTEND: 'f'.repeat(40),
  API_KEY_WEBAPP: 'w'.repeat(40),
  API_KEY_ADMIN: 'a'.repeat(40),
  API_KEY_BOT: 'b'.repeat(40),
  API_KEY_MOBILE: 'm'.repeat(40),
};
const LAB = {
  PARTNER_LAB_KEY: LAB_KEY,
  PARTNER_LAB_IPS: '203.0.113.10,198.51.100.0/24',
  PARTNER_LAB_PATHS: 'doctors/,/api/clinics/regions/public',
  PARTNER_LAB_RPM: '3',
};

describe('Hamkorlar whitelist sozlamasi (partners.ts)', () => {
  it('to‘g‘ri sozlama o‘qiladi, yo‘llar normallashadi, GET bilan HEAD ham ochiladi', () => {
    const { partners, problems } = loadPartners({ ...LAB } as any);
    expect(problems).toEqual([]);
    expect(partners).toHaveLength(1);
    expect(partners[0]).toMatchObject({ name: 'lab', paths: ['doctors/', 'clinics/regions/public/'], rpm: 3 });
    expect([...partners[0].methods].sort()).toEqual(['GET', 'HEAD']);
    expect(identifyPartner(partners, LAB_KEY)?.name).toBe('lab');
    expect(identifyPartner(partners, 'x'.repeat(40))).toBeNull();
  });

  it('IP: aniq manzil va CIDR; boshqa manzil yoki IPv4-mapped soxtasi o‘tmaydi', () => {
    const [p] = loadPartners({ ...LAB } as any).partners;
    expect(ipAllowed(p.ips, '203.0.113.10')).toBe(true);
    expect(ipAllowed(p.ips, '::ffff:203.0.113.10')).toBe(true);
    expect(ipAllowed(p.ips, '198.51.100.77')).toBe(true);
    expect(ipAllowed(p.ips, '203.0.113.11')).toBe(false);
    expect(ipAllowed(p.ips, '198.51.101.1')).toBe(false);
    expect(ipAllowed(p.ips, 'unknown')).toBe(false);
  });

  it('chala yoki xavfli sozlama — hamkor o‘chiriladi, API yiqilmaydi', () => {
    const bad = (extra: Record<string, string>) => loadPartners({ ...LAB, ...extra } as any);
    expect(bad({ PARTNER_LAB_KEY: 'short' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_IPS: '' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_IPS: '0.0.0.0/0' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_IPS: 'abc' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_PATHS: '' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_PATHS: 'admin/users' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_PATHS: 'users/' }).partners).toHaveLength(0); // users/auth/ ni ham qamrab olardi
    expect(bad({ PARTNER_LAB_PATHS: '/' }).partners).toHaveLength(0);
    expect(bad({ PARTNER_LAB_METHODS: 'GET,TRACE' }).partners).toHaveLength(0);
    expect(loadPartners({ ...LAB } as any, [LAB_KEY]).partners).toHaveLength(0); // ichki kalit bilan bir xil
    expect(bad({ PARTNER_LAB_KEY: 'short' }).problems[0]).toMatch(/PARTNER_LAB_KEY/);
  });

  it('yo‘l tekshiruvi: faqat ro‘yxatdagilar, yopiq bo‘limlar hech qachon', () => {
    const [p] = loadPartners({ ...LAB } as any).partners;
    expect(partnerPathAllowed(p, 'doctors')).toBe(true);
    expect(partnerPathAllowed(p, 'doctors/abc/slots')).toBe(true);
    expect(partnerPathAllowed(p, 'doctorsx')).toBe(false);
    expect(partnerPathAllowed(p, 'users/me')).toBe(false);
    expect(partnerPathAllowed(p, 'admin/users')).toBe(false);
  });
});

@Controller()
class DemoController {
  @Public() @Get('doctors') doctors() { return { ok: 'doctors' }; }
  @Public() @Get('clinics/public/list') clinics() { return { ok: 'clinics' }; }
  @Public() @Post('doctors') create() { return { ok: 'created' }; }
  @Get('users/me') me() { return { ok: 'me' }; }
}

/** Haqiqiy hisoblaydigan Redis o'rinbosari — RPM limitini tekshirish uchun. */
class CountingRedis {
  counts = new Map<string, number>();
  getClient() {
    const self = this;
    return {
      multi() {
        let key = '';
        const chain: any = {
          incr: (k: string) => { key = k; return chain; },
          expire: () => chain,
          ttl: () => chain,
          exec: async () => {
            const n = (self.counts.get(key) || 0) + 1;
            self.counts.set(key, n);
            return [[null, n], [null, 1], [null, 60]];
          },
        };
        return chain;
      },
    };
  }
}

describe('Hamkor so‘rovlari (ApiKeyGuard + RateLimitGuard)', () => {
  let app: INestApplication;
  let url: string;
  const redis = new CountingRedis();
  const saved = { ...process.env };

  beforeAll(async () => {
    Object.assign(process.env, BASE, LAB, { RATE_LIMIT_GLOBAL: '1000' });
    const moduleRef = await Test.createTestingModule({
      controllers: [DemoController],
      providers: [
        TokenService,
        { provide: RedisService, useValue: redis },
        { provide: APP_GUARD, useClass: ApiKeyGuard },
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
    await app.listen(0, '127.0.0.1');
    url = `${await app.getUrl()}/api`.replace('[::1]', '127.0.0.1');
  });
  afterAll(async () => {
    await app.close();
    process.env = saved;
  });
  beforeEach(() => redis.counts.clear());

  const call = (path: string, opts: { key?: string; ip?: string; gateway?: boolean; method?: string } = {}) =>
    fetch(`${url}/${path}`, {
      method: opts.method || 'GET',
      headers: {
        ...(opts.key !== undefined ? { 'x-api-key': opts.key } : {}),
        ...(opts.ip ? { 'x-forwarded-for': opts.ip } : {}),
        ...(opts.gateway === false ? {} : { 'x-bees-gateway': 'public' }),
      },
    });

  it('whitelist bo‘yicha hamma narsa mos — ma’lumot beriladi', async () => {
    const res = await call('doctors', { key: LAB_KEY, ip: '203.0.113.10' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: 'doctors' });
  });

  it('ro‘yxatda yo‘q IP, yo‘l yoki metod — 403', async () => {
    expect((await call('doctors', { key: LAB_KEY, ip: '8.8.8.8' })).status).toBe(403);
    expect((await call('clinics/public/list', { key: LAB_KEY, ip: '203.0.113.10' })).status).toBe(403);
    expect((await call('doctors', { key: LAB_KEY, ip: '203.0.113.10', method: 'POST' })).status).toBe(403);
  });

  it('hamkor kaliti api.bees.uz darvozasidan tashqarida ishlamaydi', async () => {
    expect((await call('doctors', { key: LAB_KEY, ip: '203.0.113.10', gateway: false })).status).toBe(403);
  });

  it('api.bees.uz: mobil ilova kiradi, saytlarning ichki kalitlari kirmaydi; kalitsiz yoki noto‘g‘ri kalit — 401', async () => {
    expect((await call('doctors', { key: BASE.API_KEY_MOBILE, ip: '8.8.8.8' })).status).toBe(200);
    for (const k of [BASE.API_KEY_WEBAPP, BASE.API_KEY_ADMIN, BASE.API_KEY_FRONTEND, BASE.API_KEY_BOT]) {
      expect((await call('doctors', { key: k, ip: '203.0.113.10' })).status).toBe(403);
    }
    expect((await call('doctors', { ip: '203.0.113.10' })).status).toBe(401);
    expect((await call('doctors', { key: 'z'.repeat(40), ip: '203.0.113.10' })).status).toBe(401);
  });

  it('hamkor JWT talab qiladigan (shaxsiy) endpointga kira olmaydi', async () => {
    const res = await call('users/me', { key: LAB_KEY, ip: '203.0.113.10' });
    expect(res.status).toBe(403); // users/ ro'yxatda yo'q
  });

  it('daqiqalik limit (PARTNER_LAB_RPM=3) hamkor nomi bo‘yicha, IP almashtirsa ham', async () => {
    const codes: number[] = [];
    for (const ip of ['203.0.113.10', '198.51.100.1', '198.51.100.2', '198.51.100.3']) {
      codes.push((await call('doctors', { key: LAB_KEY, ip })).status);
    }
    expect(codes).toEqual([200, 200, 200, 429]);
    expect(redis.counts.get('bees:rl:partner:lab')).toBe(4);
  });

  it('oddiy ilova kaliti (darvozasiz) avvalgidek ishlaydi', async () => {
    expect((await call('doctors', { key: BASE.API_KEY_WEBAPP, gateway: false })).status).toBe(200);
  });
});
