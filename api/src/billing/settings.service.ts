import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

export interface ClickConfig {
  serviceId: string;
  merchantId: string;
  secretKey: string;
  merchantUserId: string;
}

const KEYS = {
  serviceId: 'click.serviceId',
  merchantId: 'click.merchantId',
  secretKey: 'click.secretKey',
  merchantUserId: 'click.merchantUserId',
} as const;

const ENV: Record<keyof ClickConfig, string> = {
  serviceId: 'CLICK_SERVICE_ID',
  merchantId: 'CLICK_MERCHANT_ID',
  secretKey: 'CLICK_SECRET_KEY',
  merchantUserId: 'CLICK_MERCHANT_USER_ID',
};

/**
 * Click kalitlari Founder paneldan kiritiladi va bazada saqlanadi.
 * Bazada bo'lmasa — .env dagi CLICK_* qiymatlari ishlatiladi.
 */
@Injectable()
export class SettingsService {
  private cache: { at: number; value: ClickConfig } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async click(): Promise<ClickConfig> {
    if (this.cache && Date.now() - this.cache.at < 30_000) return this.cache.value;
    const rows = await this.prisma.appSetting.findMany({ where: { key: { in: Object.values(KEYS) } } });
    const db = new Map(rows.map((r) => [r.key, r.value]));
    const value = Object.fromEntries(
      (Object.keys(KEYS) as (keyof ClickConfig)[]).map((k) => [k, (db.get(KEYS[k]) || process.env[ENV[k]] || '').trim()]),
    ) as unknown as ClickConfig;
    this.cache = { at: Date.now(), value };
    return value;
  }

  async clickConfigured() {
    const c = await this.click();
    return Boolean(c.serviceId && c.merchantId && c.secretKey);
  }

  /** Founder uchun: maxfiy kalit to'liq qaytarilmaydi. */
  async clickPublicView() {
    const c = await this.click();
    return {
      serviceId: c.serviceId,
      merchantId: c.merchantId,
      merchantUserId: c.merchantUserId,
      secretKeySet: Boolean(c.secretKey),
      secretKeyHint: c.secretKey ? `••••${c.secretKey.slice(-4)}` : '',
      configured: Boolean(c.serviceId && c.merchantId && c.secretKey),
      prepareUrl: 'https://web.bees.uz/api/click/prepare',
      completeUrl: 'https://web.bees.uz/api/click/complete',
    };
  }

  async updateClick(input: Partial<ClickConfig>) {
    const ops = (Object.keys(KEYS) as (keyof ClickConfig)[])
      .filter((k) => input[k] !== undefined)
      // Bo'sh maxfiy kalit yuborilsa — eski kalit saqlanib qoladi (formada qayta kiritish shart emas).
      .filter((k) => !(k === 'secretKey' && !input[k]))
      .map((k) => this.prisma.appSetting.upsert({
        where: { key: KEYS[k] },
        create: { key: KEYS[k], value: String(input[k]).trim() },
        update: { value: String(input[k]).trim() },
      }));
    await this.prisma.$transaction(ops);
    this.cache = null;
    return this.clickPublicView();
  }
}
