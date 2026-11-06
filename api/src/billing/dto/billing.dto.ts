import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class BeCoinPayDto {
  @ApiProperty() @IsString() @MaxLength(64) appointmentId: string;
  /** Eski klient yuboradi — e'tiborga olinmaydi, summa serverda hisoblanadi. */
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() amount?: number;
}

export class ClickTopupDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1000) @Max(10_000_000) amount: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'] }) @MaxLength(500) returnUrl?: string;
}

export class ClickAppointmentDto {
  @ApiProperty() @IsString() @MaxLength(64) appointmentId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'] }) @MaxLength(500) returnUrl?: string;
}

export class UpdateClickSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @Matches(/^\d*$/, { message: 'Service ID faqat raqam' }) serviceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @Matches(/^\d*$/, { message: 'Merchant ID faqat raqam' }) merchantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @Matches(/^\d*$/, { message: 'Merchant user ID faqat raqam' }) merchantUserId?: string;
  @ApiPropertyOptional({ description: "Bo'sh qoldirilsa eski kalit saqlanadi" }) @IsOptional() @IsString() @MaxLength(128) secretKey?: string;
}
