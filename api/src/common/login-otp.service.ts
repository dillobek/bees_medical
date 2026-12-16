import {
  BadRequestException,
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomInt, randomUUID } from 'crypto';
import { RedisService } from './redis.service';
import { SmsService } from './sms.service';

export type OtpPurpose = 'login' | 'password-reset' | 'phone-login';

/** Qaysi SMS matni yuboriladi: kirish yoki ro'yxatdan o'tish. */
export type SmsOtpKind = 'login' | 'register';

/**
 * Eskiz'da tasdiqlangan matnlar (my.eskiz.uz → SMS → "Mening matnlarim").
 * Eskiz faqat tasdiqlangan matnni harfma-harf mos kelganda yuboradi — o'zgartirsangiz,
 * avval Eskiz'da yangi matnni tasdiqlating. {code} — 6 xonali kod (shablondagi 000000).
 * Env orqali almashtirish mumkin: SMS_OTP_TEMPLATE_LOGIN / SMS_OTP_TEMPLATE_REGISTER.
 */
export const SMS_OTP_TEMPLATES: Record<SmsOtpKind, string> = {
  login: 'Bees ilovasiga kirish uchun bir martalik kod: {code} KODNI HECH KIMGA BERMANG.',
  register: "Bees ilovasidan ro'yhatdan o'tish uchun bir martalik kod: {code} KODNI HECH KIMGA BERMANG.",
};

export function smsOtpText(kind: SmsOtpKind, code: string): string {
  const fromEnv = kind === 'login' ? process.env.SMS_OTP_TEMPLATE_LOGIN : process.env.SMS_OTP_TEMPLATE_REGISTER;
  return (fromEnv || SMS_OTP_TEMPLATES[kind]).replace('{code}', code);
}

export interface OtpPayload {
  actorType: string;
  actorId: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
}

/**
 * Short-lived Telegram codes. Redis is intentional here: no credential-reset
 * secret is persisted in PostgreSQL and expiry is enforced by the store.
 */
@Injectable()
export class LoginOtpService {
  private readonly logger = new Logger(LoginOtpService.name);
  private readonly ttlSeconds = 5 * 60;
  private readonly maxAttempts = 5;

  private readonly smsDailyLimit = 10;

  constructor(
    private readonly redis: RedisService,
    private readonly sms: SmsService,
  ) {}

  /**
   * Telefon raqamga SMS kod (bemor kirishi / ro'yxatdan o'tishi).
   * actorId = telefon raqam; raqam bazada borligi bu yerda tekshirilmaydi (oshkor qilinmaydi).
   */
  async issueSms(params: { phone: string; purpose: OtpPurpose; kind: SmsOtpKind }): Promise<{ challengeId: string; expiresIn: number; resendIn: number }> {
    const client = this.redis.getClient();
    const rateKey = `bees:otp:rate:${params.purpose}:PHONE:${params.phone}`;
    const allowed = await client.set(rateKey, '1', 'EX', 60, 'NX');
    if (!allowed) {
      throw new HttpException('Yangi kodni 1 daqiqadan keyin so‘rashingiz mumkin', HttpStatus.TOO_MANY_REQUESTS);
    }
    // SMS-pumping himoyasi: bir raqamga sutkasiga ko'pi bilan smsDailyLimit ta SMS.
    const dailyKey = `bees:otp:sms-daily:${params.phone}`;
    const [[, count]] = (await client.multi().incr(dailyKey).expire(dailyKey, 24 * 60 * 60, 'NX').exec()) as [[unknown, number]];
    if (Number(count) > this.smsDailyLimit) {
      throw new HttpException('Bu raqamga bugun juda ko‘p kod so‘raldi. Ertaga qayta urinib ko‘ring', HttpStatus.TOO_MANY_REQUESTS);
    }

    const { challengeId, code } = await this.createChallenge('PHONE', params.phone, params.purpose);
    try {
      await this.sms.send(params.phone, smsOtpText(params.kind, code));
    } catch (error) {
      await this.redis.del(`bees:otp:challenge:${challengeId}`);
      await this.redis.del(rateKey);
      throw error;
    }
    return { challengeId, expiresIn: this.ttlSeconds, resendIn: 60 };
  }

  private async createChallenge(actorType: string, actorId: string, purpose: OtpPurpose) {
    const challengeId = randomUUID();
    const code = String(randomInt(100000, 1000000));
    const payload: OtpPayload = { actorType, actorId, purpose, codeHash: await bcrypt.hash(code, 12), attempts: 0 };
    await this.redis.set(`bees:otp:challenge:${challengeId}`, JSON.stringify(payload), this.ttlSeconds);
    return { challengeId, code };
  }

  async issue(params: {
    actorType: string;
    actorId: string;
    telegramId: string;
    purpose: OtpPurpose;
  }): Promise<{ challengeId: string }> {
    const rateKey = `bees:otp:rate:${params.purpose}:${params.actorType}:${params.actorId}`;
    const allowed = await this.redis.getClient().set(rateKey, '1', 'EX', 60, 'NX');
    if (!allowed) {
      throw new HttpException('Yangi kodni 1 daqiqadan keyin so‘rashingiz mumkin', HttpStatus.TOO_MANY_REQUESTS);
    }

    const token = process.env.BOT_TOKEN;
    if (!token) {
      throw new ServiceUnavailableException('Telegram tasdiqlash xizmati hozir sozlanmagan');
    }

    const { challengeId, code } = await this.createChallenge(params.actorType, params.actorId, params.purpose);

    const action = params.purpose === 'password-reset' ? 'Parolni tiklash' : 'Kirish';
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: params.telegramId,
          text: `Bee's Medical\n\n${action} kodi: ${code}\n\nKod 5 daqiqa amal qiladi. Uni hech kimga bermang.`,
        }),
      });
      if (!response.ok) throw new Error(`Telegram status ${response.status}`);
    } catch (error) {
      await this.redis.del(`bees:otp:challenge:${challengeId}`);
      this.logger.warn(`Telegram OTP delivery failed for ${params.actorType}`);
      throw new ServiceUnavailableException('Telegramga kod yuborib bo‘lmadi. Botni ochib, qayta urinib ko‘ring');
    }

    return { challengeId };
  }

  async consume(challengeId: string, code: string, purpose: OtpPurpose): Promise<Pick<OtpPayload, 'actorType' | 'actorId'>> {
    if (!/^[0-9]{6}$/.test(code)) throw new BadRequestException('Kod 6 ta raqamdan iborat bo‘lishi kerak');

    const key = `bees:otp:challenge:${challengeId}`;
    const lockKey = `bees:otp:lock:${challengeId}`;
    const lock = await this.redis.getClient().set(lockKey, '1', 'EX', 10, 'NX');
    if (!lock) throw new UnauthorizedException('Kod noto‘g‘ri yoki allaqachon ishlatilgan');

    try {
      const raw = await this.redis.get(key);
      if (!raw) throw new UnauthorizedException('Kodning amal qilish muddati tugagan yoki u ishlatilgan');

      const payload = JSON.parse(raw) as OtpPayload;
      if (payload.purpose !== purpose || payload.attempts >= this.maxAttempts) {
        await this.redis.del(key);
        throw new UnauthorizedException('Kod noto‘g‘ri yoki uning amal qilish muddati tugagan');
      }

      const valid = await bcrypt.compare(code, payload.codeHash);
      if (!valid) {
        payload.attempts += 1;
        const ttl = await this.redis.getClient().ttl(key);
        if (payload.attempts >= this.maxAttempts || ttl <= 0) await this.redis.del(key);
        else await this.redis.set(key, JSON.stringify(payload), ttl);
        throw new UnauthorizedException('Kod noto‘g‘ri');
      }

      await this.redis.del(key);
      return { actorType: payload.actorType, actorId: payload.actorId };
    } finally {
      await this.redis.del(lockKey);
    }
  }
}
