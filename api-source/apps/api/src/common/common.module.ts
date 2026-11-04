import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';
import { LoginOtpService } from './login-otp.service';

@Global()
@Module({
  providers: [PrismaService, RedisService, LoginOtpService],
  exports: [PrismaService, RedisService, LoginOtpService],
})
export class CommonModule {}
