import { BadRequestException } from '@nestjs/common';
import { SettingsService, clickFromEnv } from '../settings.service';

const VARS = ['CLICK_SERVICE_ID', 'CLICK_MERCHANT_ID', 'CLICK_SECRET_KEY', 'CLICK_MERCHANT_USER_ID'];

describe('Click sozlamalari: yagona .env asosiy manba', () => {
  const saved: Record<string, string | undefined> = {};
  const prisma = {
    appSetting: {
      findMany: jest.fn().mockResolvedValue([
        { key: 'click.serviceId', value: '111' },
        { key: 'click.merchantId', value: '222' },
        { key: 'click.secretKey', value: 'db-secret-key' },
      ]),
      upsert: jest.fn(),
    },
    $transaction: jest.fn().mockResolvedValue([]),
  };

  beforeEach(() => {
    VARS.forEach((k) => { saved[k] = process.env[k]; delete process.env[k]; });
    jest.clearAllMocks();
  });
  afterEach(() => VARS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }));

  it('.env bo‘sh bo‘lsa — paneldagi (bazadagi) qiymatlar, tahrirlash mumkin', async () => {
    const s = new SettingsService(prisma as any);
    expect(clickFromEnv()).toBe(false);
    expect(await s.click()).toEqual({ serviceId: '111', merchantId: '222', secretKey: 'db-secret-key', merchantUserId: '' });
    const view = await s.clickPublicView();
    expect(view.source).toBe('panel');
    expect(view.secretKeyHint).toBe('••••-key');
    await s.updateClick({ serviceId: '333' });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('.env to‘ldirilgan bo‘lsa — faqat .env, bazaga qaralmaydi va panel yopiq', async () => {
    process.env.CLICK_SERVICE_ID = '9001';
    process.env.CLICK_MERCHANT_ID = '9002';
    process.env.CLICK_SECRET_KEY = 'env-secret-abcd';
    const s = new SettingsService(prisma as any);
    expect(await s.click()).toEqual({ serviceId: '9001', merchantId: '9002', secretKey: 'env-secret-abcd', merchantUserId: '' });
    expect(prisma.appSetting.findMany).not.toHaveBeenCalled();
    const view = await s.clickPublicView();
    expect(view).toMatchObject({ source: 'env', configured: true, secretKeyHint: '••••abcd' });
    expect(JSON.stringify(view)).not.toContain('env-secret-abcd');
    await expect(new SettingsService(prisma as any).updateClick({ serviceId: '1' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('manbalar aralashmaydi: .env da faqat kalit bo‘lsa ham, Service ID bazadan olinmaydi', async () => {
    process.env.CLICK_SECRET_KEY = 'only-secret';
    const c = await new SettingsService(prisma as any).click();
    expect(c.serviceId).toBe('');
    expect(c.secretKey).toBe('only-secret');
  });
});
