import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min } from 'class-validator';

export class BeCoinPayDto {
  @ApiProperty() @IsString() @MaxLength(64) appointmentId: string;
  /** Eski klient yuboradi — summa serverda hisoblanadi. */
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
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(128) secretKey?: string;
}
