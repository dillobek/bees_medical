import { IsEnum, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Language } from '@prisma/client';

const TELEGRAM_ID = /^-?\d{1,20}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class BotRegisterUserDto {
  @ApiProperty({ example: '123456789' })
  @Matches(TELEGRAM_ID)
  telegramId: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @Matches(/^\+\d{7,15}$/, { message: 'Telefon raqam noto‘g‘ri' })
  phone: string;

  @ApiPropertyOptional({ enum: Language })
  @IsEnum(Language)
  @IsOptional()
  language?: Language;
}

export class BotLanguageDto {
  @ApiProperty({ enum: Language })
  @IsEnum(Language)
  language: Language;
}

export class BotRealNameDto {
  @ApiProperty({ example: 'Ali' })
  @IsString()
  @Matches(/^\S.{0,98}\S$/u, { message: 'Ism kamida 2 ta belgidan iborat bo‘lsin' })
  firstName: string;

  @ApiProperty({ example: 'Valiyev' })
  @IsString()
  @Matches(/^\S.{0,98}\S$/u, { message: 'Familiya kamida 2 ta belgidan iborat bo‘lsin' })
  lastName: string;
}

export class BotCreateAppointmentDto {
  @ApiProperty({ example: '123456789' })
  @Matches(TELEGRAM_ID)
  telegramId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  doctorId: string;

  @ApiProperty({ example: '2026-11-10' })
  @Matches(DATE)
  date: string;

  @ApiProperty({ example: '09:00' })
  @Matches(TIME)
  startTime: string;

  @ApiProperty({ example: '09:30' })
  @Matches(TIME)
  endTime: string;

  @ApiPropertyOptional({ enum: ['PAY_AT_CLINIC', 'BECOIN', 'CLICK'] })
  @IsOptional()
  @IsIn(['PAY_AT_CLINIC', 'BECOIN', 'CLICK'])
  paymentMethod?: 'PAY_AT_CLINIC' | 'BECOIN' | 'CLICK';

  @ApiProperty({ example: 'Ali Valiyev' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Matches(/^\S+\s+\S+/, { message: 'Ism va familiyani kiriting' })
  patientName: string;
}

export class BotPayDto {
  @ApiProperty({ enum: ['BECOIN', 'CLICK'] })
  @IsIn(['BECOIN', 'CLICK'])
  method: 'BECOIN' | 'CLICK';
}

export class BotCrmLinkDto {
  @ApiProperty()
  @Matches(/^[0-9a-f-]{36}$/i)
  linkId: string;

  @ApiProperty({ description: 'Telegram chat id' })
  @Matches(TELEGRAM_ID)
  chatId: string;

  @ApiProperty({ description: 'Telegram user id' })
  @Matches(TELEGRAM_ID)
  telegramUserId: string;
}

export class BotQueueGroupLinkDto {
  @ApiProperty({ description: 'Bir martalik kod (dq_ dan keyingi qism)' })
  @Matches(/^[0-9a-f]{24}$/)
  code: string;

  @ApiProperty({ description: 'Guruh chat id (manfiy son)' })
  @Matches(/^-\d{1,20}$/, { message: 'Faqat guruh ulanadi' })
  chatId: string;

  @ApiPropertyOptional({ description: 'Guruh nomi' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;
}

export class BotQueueFollowDto {
  @ApiProperty()
  @Matches(/^[0-9a-f-]{36}$/i)
  doctorId: string;

  @ApiProperty({ description: 'Shaxsiy chat id' })
  @Matches(/^\d{1,20}$/)
  chatId: string;

  @ApiPropertyOptional({ description: 'Qo‘lidagi navbat raqami (1–100)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  ticket?: number;
}

export const isTelegramId = (value: string) => TELEGRAM_ID.test(value);
export const isDate = (value: string) => DATE.test(value);
