import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { createHmac } from 'crypto';
import { TokenService } from '../token.service';
import { verifyTelegramInitData } from '../telegram-init-data';
import { AuthGuard } from '../auth.guard';
import { RateLimitGuard } from '../rate-limit.guard';
import { SanitizeResponseInterceptor } from '../sanitize.interceptor';
import { RedisService } from '../../redis.service';
import { AdminController } from '../../../admin/admin.controller';
import { AdminService } from '../../../admin/admin.service';
import { HealthController } from '../../../health/health.controller';
import { UsersController } from '../../../users/users.controller';
import { UsersService } from '../../../users/users.service';
import { ClinicsService } from '../../../clinics/clinics.service';

process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';

class FakeRedis {
  store = new Map<string, number>();
  getClient() {
    const self = this;
    return {
      multi() {
        const ops: Array<() => any> = [];
        const chain: any = {
          incr(k: string) { ops.push(() => { const v = (self.store.get(k) || 0) + 1; self.store.set(k, v); return v; }); return chain; },
          expire() { ops.push(() => 1); return chain; },
          ttl() { ops.push(() => 60); return chain; },
          exec: async () => ops.map((op) => [null, op()]),
        };
        return chain;
      },
    };
  }
  async get() { return null; }
  async set() {}
  async del() {}
}

describe('TokenService', () => {
  const svc = new TokenService();

  it('signs and verifies', () => {
    const t = svc.sign({ sub: 'u1', role: 'FOUNDER' });
    expect(svc.verify(t)).toMatchObject({ sub: 'u1', role: 'FOUNDER' });
  });

  it('rejects tampered payload', () => {
    const [h, , s] = svc.sign({ sub: 'u1', role: 'USER' }).split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'u1', role: 'FOUNDER', exp: 9e9, iss: 'bees-api', aud: 'bees-web' })).toString('base64url');
    expect(() => svc.verify(`${h}.${forged}.${s}`)).toThrow();
  });

  it('rejects alg=none', () => {
    const h = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const b = Buffer.from(JSON.stringify({ sub: 'x', role: 'FOUNDER', exp: 9e9, iss: 'bees-api', aud: 'bees-web' })).toString('base64url');
    expect(() => svc.verify(`${h}.${b}.`)).toThrow();
  });

  it('rejects expired token', () => {
    const t = svc.sign({ sub: 'u1', role: 'USER' }, -10);
    expect(() => svc.verify(t)).toThrow();
  });
});

function buildInitData(botToken: string, user: object, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams({ auth_date: String(authDate), query_id: 'AAH', user: JSON.stringify(user) });
  const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', createHmac('sha256', secret).update(dcs).digest('hex'));
  return params.toString();
}

describe('verifyTelegramInitData', () => {
  const bot = '123:ABC';
  it('accepts valid data', () => {
    const r = verifyTelegramInitData(buildInitData(bot, { id: 42, first_name: 'Ali' }), bot);
    expect(r.user.id).toBe(42);
  });
  it('rejects forged user id', () => {
    const data = buildInitData(bot, { id: 42 }).replace('%22id%22%3A42', '%22id%22%3A43');
    expect(() => verifyTelegramInitData(data, bot)).toThrow();
  });
  it('rejects wrong bot token', () => {
    expect(() => verifyTelegramInitData(buildInitData('other', { id: 42 }), bot)).toThrow();
  });
  it('rejects stale data', () => {
    expect(() => verifyTelegramInitData(buildInitData(bot, { id: 42 }, 1000), bot)).toThrow();
  });
});

describe('HTTP access control', () => {
  let app: INestApplication;
  let tokens: TokenService;
  let baseUrl: string;
  const adminService = {
    findAllUsers: jest.fn(async () => [{ id: 'u1', phone: '+998', password: 'HASH' }]),
    getClinicStats: jest.fn(async (id: string) => ({ clinicId: id })),
    loginFounder: jest.fn(async () => ({ ok: true })),
  };
  const usersService = { findById: jest.fn(async (id: string) => ({ id })) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminController, HealthController, UsersController],
      providers: [
        TokenService,
        { provide: RedisService, useClass: FakeRedis },
        { provide: AdminService, useValue: adminService },
        { provide: UsersService, useValue: usersService },
        { provide: ClinicsService, useValue: {} },
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_INTERCEPTOR, useClass: SanitizeResponseInterceptor },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    tokens = moduleRef.get(TokenService);
  });
  afterAll(() => app.close());

  const call = async (method: string, path: string, opts: { auth?: string; body?: any } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(opts.auth ? { authorization: opts.auth } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };

  const bearer = (role: any, extra: any = {}) => `Bearer ${tokens.sign({ sub: 'x', role, ...extra })}`;

  it('health is public', async () => expect((await call('GET', '/api/health')).status).toBe(200));

  it('admin route needs token', async () => expect((await call('GET', '/api/admin/users')).status).toBe(401));

  it('patient token cannot read admin data', async () =>
    expect((await call('GET', '/api/admin/users', { auth: bearer('USER') })).status).toBe(403));

  it('Plus administrator cannot read general admin data', async () =>
    expect((await call('GET', '/api/admin/users', { auth: bearer('PLUS_ADMIN') })).status).toBe(403));

  it('founder can, and password hash is stripped', async () => {
    const res = await call('GET', '/api/admin/users', { auth: bearer('FOUNDER') });
    expect(res.status).toBe(200);
    expect(res.body[0].password).toBeUndefined();
  });

  it('owner only sees own clinic', async () => {
    const owner = bearer('CLINIC_OWNER', { clinicId: 'c1' });
    expect((await call('GET', '/api/admin/clinic-stats/c1', { auth: owner })).status).toBe(200);
    expect((await call('GET', '/api/admin/clinic-stats/c2', { auth: owner })).status).toBe(403);
  });

  it('user cannot read another user', async () => {
    expect((await call('GET', '/api/users/x', { auth: bearer('USER') })).status).toBe(200);
    expect((await call('GET', '/api/users/other', { auth: bearer('USER') })).status).toBe(403);
  });

  it('login body is validated', async () =>
    expect((await call('POST', '/api/admin/login/founder', { body: { phone: '1', password: { $gt: '' } } })).status).toBe(400));

  it('login is rate limited', async () => {
    let last = 0;
    for (let i = 0; i < 12; i++) {
      last = (await call('POST', '/api/admin/login/founder', { body: { phone: '1', password: 'x' } })).status;
    }
    expect(last).toBe(429);
  });
});
