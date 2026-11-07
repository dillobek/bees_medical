import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';

/** Javobdan hech qachon chiqmasligi kerak bo‘lgan maydonlar. */
const SECRET_KEYS = new Set([
  'password',
  'passwordHash',
  'codeHash',
  'refreshTokenHash',
  'resetToken',
  'otp',
  'otpCode',
  // Klinika Telegram boti tokeni — hech qachon javobga chiqmaydi.
  'telegramBotToken',
]);

function strip(value: any, depth = 0, seen = new WeakSet<object>()): any {
  if (value === null || typeof value !== 'object' || depth > 12) return value;
  if (value instanceof Date || Buffer.isBuffer(value)) return value;
  if (seen.has(value)) return value;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = strip(value[i], depth + 1, seen);
    return value;
  }
  for (const key of Object.keys(value)) {
    if (SECRET_KEYS.has(key)) {
      delete value[key];
    } else {
      value[key] = strip(value[key], depth + 1, seen);
    }
  }
  return value;
}

/**
 * Xavfsizlik to‘ri: Prisma `include` bilan qaytgan parol hashlari va boshqa
 * maxfiy maydonlarni javobdan avtomatik olib tashlaydi.
 */
@Injectable()
export class SanitizeResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(map((data) => strip(data)));
  }
}
