import { UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

/**
 * Telegram WebApp initData imzosini tekshiradi.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Bu bo‘lmasa, istalgan odam boshqa birovning telegramId sini yuborib
 * uning profiliga kira oladi.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken = process.env.BOT_TOKEN || '',
  maxAgeSeconds = Number(process.env.TELEGRAM_INITDATA_MAX_AGE) || 24 * 60 * 60,
): { user: TelegramWebAppUser; authDate: number } {
  if (!botToken) throw new UnauthorizedException('Telegram tekshiruvi sozlanmagan');
  if (typeof initData !== 'string' || !initData || initData.length > 8192) {
    throw new UnauthorizedException('Telegram ma’lumoti noto‘g‘ri');
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash') || '';
  if (!/^[0-9a-f]{64}$/i.test(hash)) throw new UnauthorizedException('Telegram ma’lumoti noto‘g‘ri');
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new UnauthorizedException('Telegram imzosi noto‘g‘ri');
  }

  const authDate = Number(params.get('auth_date'));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > maxAgeSeconds) {
    throw new UnauthorizedException('Telegram sessiyasi eskirgan. Mini ilovani qayta oching');
  }

  let user: TelegramWebAppUser;
  try {
    user = JSON.parse(params.get('user') || '');
  } catch {
    throw new UnauthorizedException('Telegram foydalanuvchisi topilmadi');
  }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
    throw new UnauthorizedException('Telegram foydalanuvchisi topilmadi');
  }
  return { user, authDate };
}
