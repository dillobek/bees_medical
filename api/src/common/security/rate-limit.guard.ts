import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMIT_KEY, RateLimitOptions } from './decorators';
import { RedisService } from '../redis.service';
import { clientIp } from './client-ip';

/**
 * Redis asosidagi rate limiter (bir nechta konteynerda ham ishlaydi).
 * - Global: har bir IP uchun RATE_LIMIT_GLOBAL so‘rov / daqiqa (default 300).
 * - @RateLimit() bilan belgilangan endpointlar uchun qo‘shimcha qattiq limit.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);
  private readonly globalLimit = Number(process.env.RATE_LIMIT_GLOBAL) || 300;

  constructor(private readonly reflector: Reflector, private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const ip = clientIp(req);

    // Hamkor: IP emas, hamkor nomi bo'yicha o'z daqiqalik limiti (PARTNER_<NOM>_RPM).
    if (req.apiClient === 'partner' && req.partner) {
      await this.hit(`bees:rl:partner:${req.partner.name}`, req.partner.rpm, 60, res);
    } else if (req.apiClient !== 'bot') {
      // Bot barcha Telegram foydalanuvchilari nomidan bitta IP'dan keladi — global IP limiti unga qo'llanmaydi.
      await this.hit(`bees:rl:global:${ip}`, this.globalLimit, 60, res);
    }

    const opts = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]);
    if (opts) {
      const bucket = opts.bucket || `${context.getClass().name}.${context.getHandler().name}`;
      await this.hit(`bees:rl:${bucket}:${ip}`, opts.limit, opts.windowSec, res);
    }
    return true;
  }

  private async hit(key: string, limit: number, windowSec: number, res: any) {
    let count: number;
    let ttl: number;
    try {
      const client = this.redis.getClient();
      const results = await client.multi().incr(key).expire(key, windowSec, 'NX').ttl(key).exec();
      count = Number(results?.[0]?.[1] ?? 0);
      ttl = Number(results?.[2]?.[1] ?? windowSec);
    } catch (error) {
      // Redis vaqtincha ishlamasa API to‘xtab qolmasin.
      this.logger.warn('Rate limit Redis xatosi — so‘rov o‘tkazildi');
      return;
    }
    if (count > limit) {
      if (res?.setHeader) res.setHeader('Retry-After', String(Math.max(ttl, 1)));
      throw new HttpException('Juda ko‘p so‘rov. Birozdan keyin qayta urinib ko‘ring', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
