import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  ApiKeyGuard,
  apiKeyConfigProblems,
  identifyClient,
  isPathAllowedForClient,
  loadApiKeys,
  routePath,
} from '../api-key';
import { AuthGuard } from '../auth.guard';
import { RateLimitGuard } from '../rate-limit.guard';
import { TokenService } from '../token.service';
import { RedisService } from '../../redis.service';
import { AdminController } from '../../../admin/admin.controller';
import { AdminService } from '../../../admin/admin.service';
import { HealthController } from '../../../health/health.controller';
import { UsersController } from '../../../users/users.controller';
import { UsersService } from '../../../users/users.service';
import { ClinicsService } from '../../../clinics/clinics.service';
import { BotClientGuard, InternalBotController } from '../../../internal-bot/internal-bot.controller';
import { InternalBotService } from '../../../internal-bot/internal-bot.service';

process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';

const KEYS = {
  API_KEY_FRONTEND: 'f'.repeat(40),
  API_KEY_WEBAPP: 'w'.repeat(40),
  API_KEY_ADMIN: 'a'.repeat(40),
  API_KEY_BOT: 'b'.repeat(40),
};

class FakeRedis {
  getClient() {
    return {
      multi() {
        const chain: any = { incr: () => chain, expire: () => chain, ttl: () => chain, exec: async () => [[null, 1], [null, 1], [null, 60]] };
        return chain;
      },
    };
  }
  async get() { return null; }
  async set() {}
  async del() {}
}

describe('api-key helpers', () => {
  it('normalizes route paths', () => {
    expect(routePath('/api/admin/users?x=1')).toBe('admin/users');
    expect(routePath('/api//ADMIN/users')).toBe('admin/users');
    expect(routePath('/api/%61dmin/users')).toBe('admin/users');
  });

  it('applies client scopes', () => {
    expect(isPathAllowedForClient('bot', 'internal/bot/regions')).toBe(true);
    expect(isPathAllowedForClient('bot', 'admin/users')).toBe(false);
    expect(isPathAllowedForClient('bot', 'internal/botx')).toBe(false);
    expect(isPathAllowedForClient('webapp', 'users/me')).toBe(true);
    expect(isPathAllowedForClient('webapp', 'admin/users')).toBe(false);
    expect(isPathAllowedForClient('webapp', 'internal/bot/regions')).toBe(false);
    expect(isPathAllowedForClient('admin', 'admin/users')).toBe(true);
    expect(isPathAllowedForClient('admin', 'internal/bot/regions')).toBe(false);
    expect(isPathAllowedForClient('frontend', 'consultations/lead-forms/abc')).toBe(true);
    // To'lov servisi: faqat Click callbacklari
    expect(isPathAllowedForClient('payments', 'click/prepare')).toBe(true);
    expect(isPathAllowedForClient('payments', 'click/complete/')).toBe(true);
    expect(isPathAllowedForClient('payments', 'click/appointment-payment')).toBe(false);
    expect(isPathAllowedForClient('payments', 'users/me')).toBe(false);
    expect(isPathAllowedForClient('payments', 'admin/bees-plus/plans')).toBe(false);
    expect(isPathAllowedForClient('frontend', 'click/prepare')).toBe(true);
    expect(isPathAllowedForClient('frontend', 'click/complete')).toBe(true);
    expect(isPathAllowedForClient('frontend', 'click/appointment-payment')).toBe(false);
    expect(isPathAllowedForClient('frontend', 'users/me')).toBe(false);
    expect(isPathAllowedForClient('frontend', 'tv/d/abc/stream')).toBe(true);
    expect(isPathAllowedForClient('frontend', 'media/chat/x.jpg')).toBe(false);
    expect(isPathAllowedForClient('frontend', 'doctor-panel/x/tv')).toBe(false);
  });

  it('phone + SMS auth is open to the mobile app only', () => {
    for (const path of ['users/auth/phone/start', 'users/auth/phone/verify', 'users/auth/phone/register']) {
      expect(isPathAllowedForClient('mobile', path)).toBe(true);
      expect(isPathAllowedForClient('webapp', path)).toBe(false);
      expect(isPathAllowedForClient('admin', path)).toBe(false);
      expect(isPathAllowedForClient('frontend', path)).toBe(false);
      expect(isPathAllowedForClient('bot', path)).toBe(false);
    }
    expect(isPathAllowedForClient('mobile', 'users/me')).toBe(true);
    expect(isPathAllowedForClient('mobile', 'admin/users')).toBe(false);
    expect(isPathAllowedForClient('mobile', 'internal/bot/regions')).toBe(false);
    // Mobil — oq ro'yxat: ilova ishlatmaydigan bo'limlar yopiq.
    expect(isPathAllowedForClient('mobile', 'doctors/abc/slots')).toBe(true);
    // Bee's Plus: ilova ichida ariza va naqd / BeCoin / Click to'lov
    for (const path of ['clinic-insurance/plans/p1/purchase', 'clinic-insurance/purchases/x/pay-cash', 'clinic-insurance/purchases/x/pay-becoin', 'click/card/pay']) {
      expect(isPathAllowedForClient('mobile', path)).toBe(true);
    }
    expect(isPathAllowedForClient('mobile', 'admin/bees-plus/purchases/x/cash-paid')).toBe(false);
    expect(isPathAllowedForClient('mobile', 'click/card/pay')).toBe(true);
    expect(isPathAllowedForClient('mobile', 'tv/d/abc')).toBe(false);
    expect(isPathAllowedForClient('mobile', 'nurse-panel/x')).toBe(false);
    expect(isPathAllowedForClient('mobile', 'click/prepare')).toBe(false);
    expect(isPathAllowedForClient('mobile', 'consultations/media/x')).toBe(false);
    expect(isPathAllowedForClient('webapp', 'users/auth/telegram')).toBe(true);
  });

  it('identifies clients only by exact key', () => {
    const keys = loadApiKeys(KEYS as any);
    expect(identifyClient(keys, 'a'.repeat(40))).toBe('admin');
    expect(identifyClient(keys, 'a'.repeat(39))).toBeNull();
    expect(identifyClient(keys, '')).toBeNull();
  });

  it('requires strong, distinct keys in production', () => {
    expect(apiKeyConfigProblems(KEYS as any)).toEqual([]);
    expect(apiKeyConfigProblems({ ...KEYS, API_KEY_BOT: 'short' } as any)).toHaveLength(1);
    expect(apiKeyConfigProblems({ ...KEYS, API_KEY_BOT: KEYS.API_KEY_ADMIN } as any)).toHaveLength(1);
    expect(apiKeyConfigProblems({} as any)).toHaveLength(4);
    // Mobil kalit ixtiyoriy, lekin berilsa — kuchli va boshqalardan farqli bo'lishi shart.
    expect(apiKeyConfigProblems({ ...KEYS, API_KEY_MOBILE: 'm'.repeat(40) } as any)).toEqual([]);
    expect(apiKeyConfigProblems({ ...KEYS, API_KEY_MOBILE: 'short' } as any)).toHaveLength(1);
    expect(apiKeyConfigProblems({ ...KEYS, API_KEY_MOBILE: KEYS.API_KEY_WEBAPP } as any)).toHaveLength(1);
  });
});

describe('HTTP: API key enforcement', () => {
  let app: INestApplication;
  let tokens: TokenService;
  let baseUrl: string;
  const saved = { ...process.env };

  const adminService = { findAllUsers: jest.fn(async () => [{ id: 'u1' }]) };
  const usersService = { findById: jest.fn(async (id: string) => ({ id })) };
  const botService = { regions: jest.fn(async () => [{ id: 'r1' }]) };

  beforeAll(async () => {
    Object.assign(process.env, KEYS);
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminController, HealthController, UsersController, InternalBotController],
      providers: [
        TokenService,
        BotClientGuard,
        { provide: RedisService, useClass: FakeRedis },
        { provide: AdminService, useValue: adminService },
        { provide: UsersService, useValue: usersService },
        { provide: ClinicsService, useValue: {} },
        { provide: InternalBotService, useValue: botService },
        { provide: APP_GUARD, useClass: ApiKeyGuard },
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    tokens = moduleRef.get(TokenService);
  });

  afterAll(async () => {
    await app.close();
    process.env = saved;
  });

  const call = async (path: string, key?: string, auth?: string) => {
    const headers: Record<string, string> = {};
    if (key) headers['x-api-key'] = key;
    if (auth) headers.authorization = auth;
    const res = await fetch(`${baseUrl}${path}`, { headers });
    return res.status;
  };
  const bearer = (role: any) => `Bearer ${tokens.sign({ sub: 'x', role })}`;

  it('health works without a key', async () => expect(await call('/api/health')).toBe(200));

  it('rejects requests without or with a wrong key', async () => {
    expect(await call('/api/admin/users', undefined, bearer('FOUNDER'))).toBe(401);
    expect(await call('/api/admin/users', 'nope', bearer('FOUNDER'))).toBe(401);
  });

  it('admin key + staff token works', async () =>
    expect(await call('/api/admin/users', KEYS.API_KEY_ADMIN, bearer('FOUNDER'))).toBe(200));

  it('webapp key cannot reach admin routes even with a founder token', async () =>
    expect(await call('/api/admin/users', KEYS.API_KEY_WEBAPP, bearer('FOUNDER'))).toBe(403));

  it('patient token only works through the webapp key', async () => {
    expect(await call('/api/users/x', KEYS.API_KEY_WEBAPP, bearer('USER'))).toBe(200);
    expect(await call('/api/users/x', KEYS.API_KEY_ADMIN, bearer('USER'))).toBe(403);
  });

  it('clinic staff tokens do not work through the webapp key', async () =>
    expect(await call('/api/users/x', KEYS.API_KEY_WEBAPP, bearer('CLINIC_OWNER'))).toBe(403));

  it('bot endpoints only accept the bot key', async () => {
    expect(await call('/api/internal/bot/regions', KEYS.API_KEY_BOT)).toBe(200);
    expect(await call('/api/internal/bot/regions', KEYS.API_KEY_ADMIN, bearer('FOUNDER'))).toBe(403);
    expect(await call('/api/internal/bot/regions')).toBe(401);
  });

  it('bot key cannot reach anything else', async () =>
    expect(await call('/api/admin/users', KEYS.API_KEY_BOT, bearer('FOUNDER'))).toBe(403));

  it('frontend key cannot reach user endpoints', async () =>
    expect(await call('/api/users/x', KEYS.API_KEY_FRONTEND, bearer('USER'))).toBe(403));
});
