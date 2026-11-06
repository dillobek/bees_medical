import type { Request } from 'express';

/**
 * Real client IP. `trust proxy` is configured in main.ts (TRUST_PROXY hops),
 * so req.ip already reflects X-Forwarded-For only from trusted proxies.
 */
export function clientIp(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}
