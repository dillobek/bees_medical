import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY, ROLES_KEY } from './decorators';
import { ActorRole, TokenService } from './token.service';
import { RedisService } from '../redis.service';
import { isRoleAllowedForClient } from './api-key';

/**
 * Global guard: har bir endpoint default holatda token talab qiladi.
 * @Public() bilan belgilanganlari ochiq. @Roles() bo‘lsa — rol tekshiriladi.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    const req = context.switchToHttp().getRequest();

    const header = String(req.headers?.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

    if (isPublic) {
      // Ochiq endpointda ham token bo‘lsa — actor aniqlanadi (lekin majburiy emas).
      if (token) {
        try {
          const actor = this.tokens.verify(token);
          if (isRoleAllowedForClient(req.apiClient, actor.role) && !(await this.isRevoked(actor.jti))) req.actor = actor;
        } catch {
          /* ignore on public routes */
        }
      }
      return true;
    }

    if (!token) throw new UnauthorizedException('Avval tizimga kiring');
    const actor = this.tokens.verify(token);
    if (await this.isRevoked(actor.jti)) throw new UnauthorizedException('Sessiya yakunlangan, qayta kiring');
    // Token faqat o'z ilovasida ishlaydi: bemor tokeni admin panelda, xodim tokeni Mini App'da o'tmaydi.
    if (!isRoleAllowedForClient(req.apiClient, actor.role)) {
      throw new ForbiddenException('Bu token ushbu ilova uchun emas');
    }
    req.actor = actor;

    const roles = this.reflector.getAllAndOverride<ActorRole[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if ((actor.role === 'PLUS_ADMIN' && !roles?.includes('PLUS_ADMIN')) || (roles?.length && !roles.includes(actor.role))) {
      throw new ForbiddenException('Bu amal uchun ruxsat yo‘q');
    }
    return true;
  }

  private async isRevoked(jti: string): Promise<boolean> {
    if (!jti) return false;
    try {
      return Boolean(await this.redis.get(`bees:jwt:revoked:${jti}`));
    } catch {
      // Redis ishlamasa — bloklamaymiz, imzo baribir tekshirilgan.
      return false;
    }
  }
}
