import { IsDateString, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, Language } from '@prisma/client';

export const PHONE_AUTH_MODES = ['login', 'register'] as const;
export type PhoneAuthMode = (typeof PHONE_AUTH_MODES)[number];

export class PhoneAuthStartDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @Matches(/^\+998\d{9}$/, { message: 'Telefon raqam +998XXXXXXXXX formatida bo‘lishi kerak' })
  phone: string;

  @ApiProperty({
    enum: PHONE_AUTH_MODES,
    description: 'register: raqam bazada bo‘lsa 409 PHONE_EXISTS (→ login). login: raqam yo‘q bo‘lsa 404 PHONE_NOT_REGISTERED (→ register).',
  })
  @IsIn(PHONE_AUTH_MODES as unknown as string[])
  mode: PhoneAuthMode;
}

export class PhoneAuthRegisterDto {
  @ApiProperty({ description: 'phone/verify qaytargan registrationToken' })
  @IsString()
  @Matches(/^[0-9a-f-]{36}$/i, { message: 'registrationToken noto‘g‘ri' })
  registrationToken: string;

  @ApiProperty({ example: 'Ali' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @ApiPropertyOptional({ example: 'Valiyev' })
  @IsString()
  @IsOptional()
  @MaxLength(100)
  lastName?: string;

  @ApiPropertyOptional({ example: '1995-04-21' })
  @IsDateString()
  @IsOptional()
  birthDate?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsEnum(Gender)
  @IsOptional()
  gender?: Gender;

  @ApiPropertyOptional({ enum: Language, default: Language.UZ })
  @IsEnum(Language)
  @IsOptional()
  language?: Language;
}
