import { ServiceUnavailableException } from '@nestjs/common';
import { SmsService } from './sms.service';

describe('SmsService (Eskiz)', () => {
  const env = { ...process.env };
  const realFetch = global.fetch;

  beforeEach(() => {
    process.env.ESKIZ_EMAIL = 'test@example.com';
    process.env.ESKIZ_PASSWORD = 'test-password';
    process.env.ESKIZ_TIMEOUT_MS = '50';
  });
  afterEach(() => {
    process.env = { ...env };
    global.fetch = realFetch;
  });

  it('Eskiz javob bermasa osilib qolmaydi — 503', async () => {
    global.fetch = jest.fn((_url: any, init: any) =>
      new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason))),
    ) as any;
    await expect(new SmsService().send('+998901234567', 'x')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('login, keyin SMS yuboradi', async () => {
    const calls: string[] = [];
    global.fetch = jest.fn(async (url: any) => {
      calls.push(String(url));
      if (String(url).endsWith('/auth/login')) return new Response(JSON.stringify({ data: { token: 't' } }), { status: 200 });
      return new Response(JSON.stringify({ id: '1', status: 'waiting' }), { status: 200 });
    }) as any;
    await new SmsService().send('+998901234567', 'kod');
    expect(calls).toEqual(['https://notify.eskiz.uz/api/auth/login', 'https://notify.eskiz.uz/api/message/sms/send']);
  });

  it('Eskiz rad etsa 503', async () => {
    global.fetch = jest.fn(async (url: any) =>
      String(url).endsWith('/auth/login')
        ? new Response(JSON.stringify({ data: { token: 't' } }), { status: 200 })
        : new Response(JSON.stringify({ message: 'text not moderated' }), { status: 400 }),
    ) as any;
    await expect(new SmsService().send('+998901234567', 'kod')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
