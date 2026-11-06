import { IsNotEmpty, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Login body: username yoki phone + parol. */
export class LoginDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64)
  username?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128)
  password: string;
}

export class VerifyOtpDto {
  @ApiProperty() @IsString() @Matches(/^[0-9a-f-]{36}$/i, { message: 'challengeId noto‘g‘ri' })
  challengeId: string;

  @ApiProperty() @IsString() @Matches(/^[0-9]{6}$/, { message: 'Kod 6 ta raqamdan iborat bo‘lishi kerak' })
  code: string;
}

export class TelegramLinkDto {
  @ApiProperty() @IsString() @Matches(/^[0-9a-f-]{36}$/i, { message: 'linkId noto‘g‘ri' })
  linkId: string;
}

export class PasswordResetRequestDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64)
  username?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20)
  phone?: string;
}

export class PasswordResetVerifyDto extends VerifyOtpDto {
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(128)
  newPassword: string;
}

export class TelegramInitDataDto {
  @ApiProperty({ description: 'window.Telegram.WebApp.initData' })
  @IsString() @Length(10, 8192)
  initData: string;
}
