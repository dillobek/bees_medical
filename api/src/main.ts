import * as dotenv from 'dotenv';
import * as path from 'path';
// Yagona sozlamalar fayli: bees_medical/.env (lokal). Serverda qiymatlarni docker-compose beradi
// (/opt/bees/.env), bu fayllar konteynerda yo'q — o'tkazib yuboriladi. Eski api/.env ham o'qiladi.
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { securityHeaders } from './common/security/security-headers.middleware';
import { apiKeyConfigProblems } from './common/security/api-key';

// Fix BigInt JSON serialization (Prisma BigInt fields like telegramId)
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

const isProduction = process.env.NODE_ENV === 'production';

function assertProductionConfig() {
  if (!isProduction) return;
  const problems: string[] = [];
  if ((process.env.JWT_SECRET || '').length < 32) problems.push('JWT_SECRET (kamida 32 belgi)');
  if (!process.env.CORS_ORIGIN) problems.push('CORS_ORIGIN');
  problems.push(...apiKeyConfigProblems());
  if (problems.length) {
    throw new Error(`Production uchun quyidagi env o‘zgaruvchilar kerak: ${problems.join(', ')}`);
  }
}

function corsOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN || 'http://localhost:3000';
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

async function bootstrap() {
  assertProductionConfig();
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: isProduction ? ['error', 'warn', 'log'] : undefined,
  });

  // Nginx / Docker proxy ortida haqiqiy IP ni olish (rate-limit uchun).
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
  app.disable('x-powered-by');
  app.use(securityHeaders);

  // Katta body bilan DoS qilishning oldini olish.
  const bodyLimit = process.env.BODY_LIMIT || '1mb';
  app.use(json({ limit: bodyLimit }));
  app.use(urlencoded({ extended: false, limit: bodyLimit }));

  const allowed = corsOrigins();
  app.enableCors({
    origin: (origin, callback) => {
      // Server-to-server / curl (origin yo‘q) so‘rovlarga CORS kerak emas.
      if (!origin) return callback(null, true);
      if (allowed.includes(origin.replace(/\/$/, ''))) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      stopAtFirstError: true,
    }),
  );

  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  // Swagger production'da HECH QACHON yoqilmaydi: /api/docs API kaliti tekshiruvidan o'tmaydi
  // va butun API xaritasini internetga ochib qo'yardi. Hujjatlar uchun lokal ishga tushiring.
  if (isProduction && process.env.SWAGGER_ENABLED === 'true') {
    new Logger('Bootstrap').warn('SWAGGER_ENABLED=true production’da e’tiborga olinmaydi');
  }
  if (!isProduction) {
    const config = new DocumentBuilder()
      .setTitle("Bee's Medical API")
      .setDescription("Bee's Medical — tibbiy navbat olish tizimi API")
      .setVersion('1.0')
      .addBearerAuth()
      .addApiKey({ type: 'apiKey', name: 'X-API-Key', in: 'header' }, 'api-key')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`🚀 Bee's Medical API running on port ${port}`);
}
bootstrap();
