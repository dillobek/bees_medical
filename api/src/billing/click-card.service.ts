import { BadGatewayException, BadRequestException, ForbiddenException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'crypto';
import { RedisService } from '../common/redis.service';
import { SettingsService } from './settings.service';

/** To'lanadigan narsa: Click SHOP API dagi merchant_trans_id va summa (serverda hisoblanadi). */
export type ClickCharge = { merchantTransId: string; amount: number };

const API = 'https://api.click.uz/v2/merchant';
const TOKEN_TTL = 15 * 60;
const tokenKey = (token: string) => `bees:click-card:${token}`;

/**
 * Click Merchant API — ilova ichida karta bilan to'lov (Click saytiga o'tmasdan):
 *   1) card_token/request — karta raqami + amal muddati (bir martalik token, Click kartaga SMS yuboradi)
 *   2) card_token/verify  — SMS kod
 *   3) card_token/payment — summa va transaction_parameter (= merchant_trans_id)
 * To'lov natijasi mavjud SHOP API (prepare/complete) orqali bazaga yoziladi — shu sabab
 * bu yerda payment_status ga tayanmaymiz, ilova holatni serverdan qayta so'raydi.
 * Karta raqami saqlanmaydi va logga yozilmaydi; token Redis'da foydalanuvchiga bog'lanadi.
 */
@Injectable()
export class ClickCardService {
  private readonly logger = new Logger('ClickCard');

  constructor(
    private readonly settings: SettingsService,
    private readonly redis: RedisService,
  ) {}

  async enabled() {
    const c = await this.settings.click();
    return Boolean(c.serviceId && c.merchantUserId && c.secretKey);
  }

  async requestToken(userId: string, cardNumber: string, expireDate: string) {
    const card = cardNumber.replace(/\D/g, '');
    if (!/^\d{16}$/.test(card)) throw new BadRequestException('Karta raqami 16 ta raqamdan iborat bo‘lishi kerak');
    if (!/^(0[1-9]|1[0-2])\d{2}$/.test(expireDate)) throw new BadRequestException('Amal qilish muddati MMYY ko‘rinishida bo‘lishi kerak');
    const res = await this.call('POST', '/card_token/request', { card_number: card, expire_date: expireDate, temporary: 1 });
    const cardToken = String(res.card_token || '');
    if (!cardToken) throw new BadGatewayException('Click javobi noto‘g‘ri');
    await this.redis.set(tokenKey(cardToken), JSON.stringify({ userId, verified: false }), TOKEN_TTL);
    return { cardToken, phoneNumber: res.phone_number ?? null };
  }

  async verifyToken(userId: string, cardToken: string, smsCode: string) {
    const bound = await this.bound(userId, cardToken);
    if (!/^\d{4,6}$/.test(smsCode)) throw new BadRequestException('SMS kod noto‘g‘ri');
    const res = await this.call('POST', '/card_token/verify', { card_token: cardToken, sms_code: Number(smsCode) });
    await this.redis.set(tokenKey(cardToken), JSON.stringify({ ...bound, verified: true }), TOKEN_TTL);
    return { cardNumber: res.card_number ?? null };
  }

  /** Tasdiqlangan token bilan to'lash. Token bir martalik — to'lovdan keyin bog'lanish o'chiriladi. */
  async pay(userId: string, cardToken: string, charge: ClickCharge) {
    const bound = await this.bound(userId, cardToken);
    if (!bound.verified) throw new BadRequestException('Avval SMS kodni tasdiqlang');
    if (!Number.isInteger(charge.amount) || charge.amount <= 0) throw new BadRequestException('To‘lov summasi noto‘g‘ri');
    const res = await this.call('POST', '/card_token/payment', { card_token: cardToken, amount: charge.amount, transaction_parameter: charge.merchantTransId });
    await this.redis.del(tokenKey(cardToken));
    this.logger.log(`Karta orqali to'lov: ${charge.merchantTransId}, ${charge.amount} so'm, payment_id=${res.payment_id}`);
    return { paymentId: res.payment_id ?? null, paymentStatus: res.payment_status ?? null, merchantTransId: charge.merchantTransId, amount: charge.amount };
  }

  private async bound(userId: string, cardToken: string): Promise<{ userId: string; verified: boolean }> {
    if (!/^[A-Za-z0-9-]{8,64}$/.test(cardToken)) throw new BadRequestException('Karta tokeni noto‘g‘ri');
    const raw = await this.redis.get(tokenKey(cardToken));
    if (!raw) throw new BadRequestException('Karta tasdiqlash muddati tugagan. Kartani qayta kiriting');
    const data = JSON.parse(raw) as { userId: string; verified: boolean };
    if (data.userId !== userId) throw new ForbiddenException('Bu karta tokeni sizga tegishli emas');
    return data;
  }

  /** Merchant API so'rovi: Auth = merchant_user_id:sha1(timestamp + secret_key):timestamp */
  private async call(method: 'POST' | 'GET' | 'DELETE', path: string, body?: Record<string, unknown>) {
    const cfg = await this.settings.click();
    if (!cfg.serviceId || !cfg.merchantUserId || !cfg.secretKey) throw new ServiceUnavailableException('Click orqali karta bilan to‘lov hali sozlanmagan');
    const timestamp = Math.floor(Date.now() / 1000);
    const digest = createHash('sha1').update(`${timestamp}${cfg.secretKey}`).digest('hex');
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Auth: `${cfg.merchantUserId}:${digest}:${timestamp}` },
        body: body ? JSON.stringify({ service_id: Number(cfg.serviceId), ...body }) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      this.logger.warn(`Click ${path}: ${e instanceof Error ? e.message : 'network error'}`);
      throw new BadGatewayException('Click bilan aloqa yo‘q. Birozdan keyin urinib ko‘ring');
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || Number(data.error_code ?? -1) !== 0) {
      this.logger.warn(`Click ${path}: HTTP ${res.status}, error_code=${data.error_code}, ${data.error_note ?? ''}`);
      throw new BadRequestException(data.error_note ? `Click: ${data.error_note}` : 'Click to‘lovni rad etdi');
    }
    return data;
  }
}
