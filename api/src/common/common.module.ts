import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';
import { LoginOtpService } from './login-otp.service';
import { SmsService } from './sms.service';
import { TokenService } from './security/token.service';
import { LoginAttemptsService } from './security/login-attempts.service';
import { RateLimitGuard } from './security/rate-limit.guard';
import { AuthGuard } from './security/auth.guard';
import { ApiKeyGuard } from './security/api-key';
import { SanitizeResponseInterceptor } from './security/sanitize.interceptor';

@Global()
@Module({
  providers: [
    PrismaService,
    RedisService,
    LoginOtpService,
    SmsService,
    TokenService,
    LoginAttemptsService,
    // Tartib muhim: avval ilova kaliti, keyin rate-limit, keyin autentifikatsiya.
    { provide: APP_GUARD, useClass: ApiKeyGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: SanitizeResponseInterceptor },
  ],
  exports: [PrismaService, RedisService, LoginOtpService, SmsService, TokenService, LoginAttemptsService],
})
export class CommonModule {}
