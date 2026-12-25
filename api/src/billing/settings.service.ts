import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

export interface ClickConfig {
  serviceId: string;
  merchantId: string;
  secretKey: string;
  merchantUserId: string;
}

/** Click kabinetiga yoziladigan callback manzillari asosi: https://api.bees.uz (nginx → alohida to'lov servisi). */
export const paymentsBase = () => (process.env.PAYMENTS_PUBLIC_URL || 'https://web.bees.uz/api').trim().replace(/\/$/, '');

const KEYS: Record<keyof ClickConfig, string> = {
  serviceId: 'click.serviceId',
  merchantId: 'click.merchantId',
  secretKey: 'click.secretKey',
  merchantUserId: 'click.merchantUserId',
};

const ENV: Record<keyof ClickConfig, string> = {
  serviceId: 'CLICK_SERVICE_ID',
  merchantId: 'CLICK_MERCHANT_ID',
  secretKey: 'CLICK_SECRET_KEY',
  merchantUserId: 'CLICK_MERCHANT_USER_ID',
};

/** .env da Click kalitlari bormi (CLICK_SERVICE_ID yoki CLICK_SECRET_KEY to'ldirilgan). */
export const clickFromEnv = (env: NodeJS.ProcessEnv = process.env) =>
  Boolean((env.CLICK_SERVICE_ID || '').trim() || (env.CLICK_SECRET_KEY || '').trim());

/**
 * Click kalitlari manbasi:
 *  1) yagona .env (CLICK_*) — to'ldirilgan bo'lsa, hamma qiymat shu yerdan olinadi va panelda o'zgarmaydi;
 *  2) aks holda Founder panelda kiritilgan qiymatlar (app_settings).
 * Ikki manba aralashtirilmaydi: Service ID bir joydan, kalit boshqa joydan olinib qolmasin.
 */
@Injectable()
export class SettingsService {
  private cache: { at: number; value: ClickConfig } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async click(): Promise<ClickConfig> {
    if (this.cache && Date.now() - this.cache.at < 30_000) return this.cache.value;
    const value = {} as ClickConfig;
    if (clickFromEnv()) {
      (Object.keys(ENV) as (keyof ClickConfig)[]).forEach((k) => { value[k] = (process.env[ENV[k]] || '').trim(); });
    } else {
      const rows = await this.prisma.appSetting.findMany({ where: { key: { in: Object.values(KEYS) } } });
      const db = new Map(rows.map((r) => [r.key, r.value]));
      (Object.keys(KEYS) as (keyof ClickConfig)[]).forEach((k) => { value[k] = (db.get(KEYS[k]) || '').trim(); });
    }
    this.cache = { at: Date.now(), value };
    return value;
  }

  async clickConfigured() {
    const c = await this.click();
    return Boolean(c.serviceId && c.merchantId && c.secretKey);
  }

  async clickPublicView() {
    const c = await this.click();
    return {
      serviceId: c.serviceId,
      merchantId: c.merchantId,
      merchantUserId: c.merchantUserId,
      secretKeySet: Boolean(c.secretKey),
      secretKeyHint: c.secretKey ? `••••${c.secretKey.slice(-4)}` : '',
      configured: Boolean(c.serviceId && c.merchantId && c.secretKey),
      // 'env' — qiymatlar /opt/bees/.env da, paneldan o'zgartirib bo'lmaydi.
      source: clickFromEnv() ? 'env' : 'panel',
      // To'lov callbacklari: api.bees.uz/click/* → alohida to'lov servisi. PAYMENTS_PUBLIC_URL o'rnatilmaguncha eski manzil.
      prepareUrl: `${paymentsBase()}/click/prepare`,
      completeUrl: `${paymentsBase()}/click/complete`,
    };
  }

  async updateClick(input: Partial<ClickConfig>) {
    if (clickFromEnv()) {
      throw new BadRequestException('Click sozlamalari serverdagi .env faylida (CLICK_*). O‘sha yerda o‘zgartiring.');
    }
    const ops = (Object.keys(KEYS) as (keyof ClickConfig)[])
      .filter((k) => input[k] !== undefined && !(k === 'secretKey' && !input[k]))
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
