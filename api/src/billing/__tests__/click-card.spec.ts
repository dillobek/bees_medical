import { createHash } from 'crypto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ClickCardService } from '../click-card.service';

function makeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    get: jest.fn(async (k: string) => store.get(k) ?? null),
    set: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    del: jest.fn(async (k: string) => void store.delete(k)),
  };
}

const cfg = { serviceId: '123', merchantId: '9', merchantUserId: '777', secretKey: 'S3CRET' };

function setup(responses: Record<string, unknown>[]) {
  const redis = makeRedis();
  const settings = { click: jest.fn(async () => cfg) };
  const calls: { url: string; init: RequestInit }[] = [];
  const queue = [...responses];
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => queue.shift() } as unknown as Response;
  }) as unknown as typeof fetch;
  const svc = new ClickCardService(settings as never, redis as never);
  return { svc, redis, calls };
}

describe('ClickCardService', () => {
  it('to‘liq oqim: token → SMS → to‘lov; Auth sarlavhasi va service_id to‘g‘ri', async () => {
    const { svc, redis, calls } = setup([
      { error_code: 0, card_token: 'AAAA-BBBB-CCCC', phone_number: '+998*******97', temporary: true },
      { error_code: 0, card_number: '8600 55** **** 3244' },
      { error_code: 0, payment_id: 555, payment_status: 1 },
    ]);
    const t = await svc.requestToken('u1', '8600 1234 1234 1234', '0528');
    expect(t).toEqual({ cardToken: 'AAAA-BBBB-CCCC', phoneNumber: '+998*******97' });
    expect(calls[0].url).toBe('https://api.click.uz/v2/merchant/card_token/request');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ service_id: 123, card_number: '8600123412341234', expire_date: '0528', temporary: 1 });
    const [user, digest, ts] = String((calls[0].init.headers as Record<string, string>).Auth).split(':');
    expect(user).toBe('777');
    expect(digest).toBe(createHash('sha1').update(`${ts}S3CRET`).digest('hex'));

    // SMS tasdiqlanmaguncha to'lab bo'lmaydi.
    await expect(svc.pay('u1', 'AAAA-BBBB-CCCC', { merchantTransId: 'appt:1', amount: 1000 })).rejects.toBeInstanceOf(BadRequestException);

    expect(await svc.verifyToken('u1', 'AAAA-BBBB-CCCC', '123456')).toEqual({ cardNumber: '8600 55** **** 3244' });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ service_id: 123, card_token: 'AAAA-BBBB-CCCC', sms_code: 123456 });

    const paid = await svc.pay('u1', 'AAAA-BBBB-CCCC', { merchantTransId: 'appt:1', amount: 250000 });
    expect(paid.paymentId).toBe(555);
    expect(JSON.parse(String(calls[2].init.body))).toEqual({ service_id: 123, card_token: 'AAAA-BBBB-CCCC', amount: 250000, transaction_parameter: 'appt:1' });
    // Token bir martalik: to'lovdan keyin bog'lanish o'chiriladi.
    expect(redis.store.size).toBe(0);
  });

  it('boshqa foydalanuvchi tokenidan foydalana olmaydi', async () => {
    const { svc } = setup([{ error_code: 0, card_token: 'TOKEN-1234-XYZ' }]);
    await svc.requestToken('u1', '8600123412341234', '0528');
    await expect(svc.verifyToken('u2', 'TOKEN-1234-XYZ', '111111')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('Click xatosini tushunarli qaytaradi va karta ma’lumotini tekshiradi', async () => {
    const { svc } = setup([{ error_code: -5017, error_note: 'Card not found' }]);
    await expect(svc.requestToken('u1', '1234', '0528')).rejects.toThrow('16 ta raqam');
    await expect(svc.requestToken('u1', '8600123412341234', '1328')).rejects.toThrow('MMYY');
    await expect(svc.requestToken('u1', '8600123412341234', '0528')).rejects.toThrow('Click: Card not found');
  });
});
