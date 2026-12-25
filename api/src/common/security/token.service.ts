import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';

/**
 * Roles understood by the API. CRM roles come from clinic_crm_accounts.role.
 */
export type ActorRole =
  | 'FOUNDER'
  | 'PLUS_ADMIN'
  | 'CLINIC_OWNER'
  | 'CLINIC_ADMIN'
  | 'DIRECTOR'
  | 'ACCOUNTANT'
  | 'CASHIER'
  | 'RECEPTIONIST'
  | 'NURSE'
  | 'DOCTOR'
  | 'USER';

export interface Actor {
  /** Subject id: admin / owner / CRM account / doctor / user id */
  sub: string;
  role: ActorRole;
  /** Clinic the actor belongs to (owner, CRM staff, doctor). */
  clinicId?: string | null;
  /** Telegram id for patients (string, BigInt-safe). */
  tg?: string | null;
}

interface TokenPayload extends Actor {
  iat: number;
  exp: number;
  jti: string;
  iss: string;
  aud: string;
}

const ISSUER = 'bees-api';
const AUDIENCE = 'bees-web';

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString('base64').replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');

const fromB64url = (input: string) =>
  Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/**
 * Minimal, dependency-free HS256 JWT implementation.
 * Secret comes from JWT_SECRET (min 32 chars). In production the API refuses
 * to start without it, so tokens cannot be forged with a default key.
 */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);
  private readonly secret: Buffer;
  private readonly staffTtl = Number(process.env.JWT_STAFF_TTL_SECONDS) || 12 * 60 * 60; // 12 soat
  private readonly userTtl = Number(process.env.JWT_USER_TTL_SECONDS) || 7 * 24 * 60 * 60; // 7 kun

  constructor() {
    const raw = process.env.JWT_SECRET || '';
    if (raw.length >= 32) {
      this.secret = Buffer.from(raw, 'utf8');
    } else if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET kamida 32 belgidan iborat bo‘lishi shart (production)');
    } else {
      this.secret = randomBytes(48);
      this.logger.warn('JWT_SECRET o‘rnatilmagan — vaqtinchalik kalit ishlatilmoqda (faqat development)');
    }
  }

  sign(actor: Actor, ttlSeconds?: number): string {
    const now = Math.floor(Date.now() / 1000);
    const ttl = ttlSeconds ?? (actor.role === 'USER' ? this.userTtl : this.staffTtl);
    const payload: TokenPayload = {
      sub: actor.sub,
      role: actor.role,
      clinicId: actor.clinicId ?? null,
      tg: actor.tg ?? null,
      iat: now,
      exp: now + ttl,
      jti: randomUUID(),
      iss: ISSUER,
      aud: AUDIENCE,
    };
    const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = b64url(JSON.stringify(payload));
    const signature = b64url(createHmac('sha256', this.secret).update(`${header}.${body}`).digest());
    return `${header}.${body}.${signature}`;
  }

  /** Builds the auth part of a login response. */
  issue(actor: Actor) {
    const accessToken = this.sign(actor);
    const expiresIn = actor.role === 'USER' ? this.userTtl : this.staffTtl;
    return { accessToken, tokenType: 'Bearer', expiresIn };
  }

  verify(token: string): Actor & { jti: string; exp: number } {
    const parts = token.split('.');
    if (parts.length !== 3 || token.length > 4096) throw new UnauthorizedException('Token noto‘g‘ri');
    const [header, body, signature] = parts;

    let parsedHeader: any;
    try {
      parsedHeader = JSON.parse(fromB64url(header).toString('utf8'));
    } catch {
      throw new UnauthorizedException('Token noto‘g‘ri');
    }
    // Only HS256 is accepted — blocks "alg: none" and algorithm confusion.
    if (parsedHeader?.alg !== 'HS256') throw new UnauthorizedException('Token noto‘g‘ri');

    const expected = createHmac('sha256', this.secret).update(`${header}.${body}`).digest();
    const given = fromB64url(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new UnauthorizedException('Token noto‘g‘ri');
    }

    let payload: TokenPayload;
    try {
      payload = JSON.parse(fromB64url(body).toString('utf8'));
    } catch {
      throw new UnauthorizedException('Token noto‘g‘ri');
    }
    const now = Math.floor(Date.now() / 1000);
    if (payload.iss !== ISSUER || payload.aud !== AUDIENCE) throw new UnauthorizedException('Token noto‘g‘ri');
    if (typeof payload.exp !== 'number' || payload.exp <= now) throw new UnauthorizedException('Sessiya muddati tugagan, qayta kiring');
    if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') throw new UnauthorizedException('Token noto‘g‘ri');

    return {
      sub: payload.sub,
      role: payload.role,
      clinicId: payload.clinicId ?? null,
      tg: payload.tg ?? null,
      jti: payload.jti,
      exp: payload.exp,
    };
  }
}
