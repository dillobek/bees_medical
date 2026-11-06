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

export type OtpPurpose = 'login' | 'password-reset';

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

  constructor(private readonly redis: RedisService) {}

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

    const challengeId = randomUUID();
    const code = String(randomInt(100000, 1000000));
    const payload: OtpPayload = {
      actorType: params.actorType,
      actorId: params.actorId,
      purpose: params.purpose,
      codeHash: await bcrypt.hash(code, 12),
      attempts: 0,
    };

    await this.redis.set(`bees:otp:challenge:${challengeId}`, JSON.stringify(payload), this.ttlSeconds);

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
