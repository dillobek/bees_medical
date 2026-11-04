import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Actor, ActorRole } from './token.service';

export const IS_PUBLIC_KEY = 'bees:isPublic';
export const ROLES_KEY = 'bees:roles';
export const RATE_LIMIT_KEY = 'bees:rateLimit';

/** Endpoint token talab qilmaydi (login, public katalog, health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Faqat ko‘rsatilgan rollarga ruxsat. */
export const Roles = (...roles: ActorRole[]) => SetMetadata(ROLES_KEY, roles);

export interface RateLimitOptions {
  /** Oynadagi maksimal so‘rovlar soni */
  limit: number;
  /** Oyna uzunligi, soniyada */
  windowSec: number;
  /** Kalit nomi (bir nechta endpoint bitta limitni bo‘lishishi uchun) */
  bucket?: string;
}

/** Endpoint uchun alohida (qattiqroq) rate-limit. */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

/** Joriy foydalanuvchi (token egasi). */
export const CurrentActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): Actor | undefined => {
  const req = ctx.switchToHttp().getRequest();
  return req.actor;
});

/** Staff roles that belong to a single clinic. */
export const CLINIC_STAFF_ROLES: ActorRole[] = [
  'CLINIC_OWNER',
  'CLINIC_ADMIN',
  'DIRECTOR',
  'ACCOUNTANT',
  'CASHIER',
  'RECEPTIONIST',
  'NURSE',
];

/** Clinic roles that may manage doctors / staff. */
export const CLINIC_MANAGER_ROLES: ActorRole[] = ['CLINIC_OWNER', 'CLINIC_ADMIN', 'DIRECTOR'];
