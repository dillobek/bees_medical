import { IsString, IsOptional, IsEnum, Length, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, Language } from '@prisma/client';

export class CreateUserDto {
  @ApiProperty({ description: 'window.Telegram.WebApp.initData (imzolangan)' })
  @IsString()
  @Length(10, 8192)
  initData: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @Matches(/^\+998\d{9}$/, { message: 'Telefon raqam +998XXXXXXXXX formatida bo‘lishi kerak' })
  phone: string;

  @ApiPropertyOptional({ example: 'Ali' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Valiyev' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional({ enum: Language, default: Language.UZ })
  @IsEnum(Language)
  @IsOptional()
  language?: Language;

  @ApiPropertyOptional({ enum: Gender })
  @IsEnum(Gender)
  @IsOptional()
  gender?: Gender;

  @ApiPropertyOptional({ description: 'Region ID' })
  @IsString()
  @IsOptional()
  @MaxLength(64)
  regionId?: string;

  /** Eski frontend yuboradi — e’tiborga olinmaydi, telegramId faqat initData'dan olinadi. */
  @ApiPropertyOptional({ deprecated: true })
  @IsString()
  @IsOptional()
  @MaxLength(32)
  telegramId?: string;
}
