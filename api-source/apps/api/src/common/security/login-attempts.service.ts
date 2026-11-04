import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { RedisService } from '../redis.service';

/**
 * Parolni taxmin qilish (brute-force) himoyasi: bitta login uchun
 * MAX_FAILS marta xato kiritilsa, LOCK_SECONDS davomida bloklanadi.
 */
@Injectable()
export class LoginAttemptsService {
  private readonly maxFails = Number(process.env.LOGIN_MAX_FAILS) || 5;
  private readonly lockSeconds = Number(process.env.LOGIN_LOCK_SECONDS) || 15 * 60;
  /** Hisob topilmaganda ham bir xil vaqt sarflash uchun (user enumeration himoyasi). */
  private readonly dummyHash = bcrypt.hashSync('bees-dummy-password-for-timing', 10);

  constructor(private readonly redis: RedisService) {}

  private key(scope: string, identifier: string) {
    return `bees:login-fail:${scope}:${identifier.trim().toLowerCase().slice(0, 128)}`;
  }

  async assertNotLocked(scope: string, identifier: string) {
    const raw = await this.safeGet(this.key(scope, identifier));
    if (Number(raw) >= this.maxFails) {
      throw new HttpException(
        `Juda ko‘p noto‘g‘ri urinish. ${Math.ceil(this.lockSeconds / 60)} daqiqadan keyin qayta urinib ko‘ring`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async registerFailure(scope: string, identifier: string) {
    try {
      const client = this.redis.getClient();
      const key = this.key(scope, identifier);
      await client.multi().incr(key).expire(key, this.lockSeconds).exec();
    } catch {
      /* best effort */
    }
  }

  async reset(scope: string, identifier: string) {
    try {
      await this.redis.del(this.key(scope, identifier));
    } catch {
      /* best effort */
    }
  }

  /** bcrypt.compare that also burns time when there is no hash (unknown account). */
  async verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
    if (typeof password !== 'string' || !password) return false;
    if (!hash) {
      await bcrypt.compare(password, this.dummyHash);
      return false;
    }
    return bcrypt.compare(password, hash);
  }

  private async safeGet(key: string) {
    try {
      return await this.redis.get(key);
    } catch {
      return null;
    }
  }
}
