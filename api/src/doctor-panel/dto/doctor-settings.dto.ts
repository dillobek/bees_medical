import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class DoctorScheduleDto {
  @ApiProperty({ example: '09:00' }) @IsString() @Matches(TIME, { message: 'startTime formati noto‘g‘ri' })
  startTime: string;

  @ApiProperty({ example: '18:00' }) @IsString() @Matches(TIME, { message: 'endTime formati noto‘g‘ri' })
  endTime: string;
}

export class DoctorSettingsDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  price?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(480)
  avgServiceMin?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  firstVisitPrice?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  followUpPrice?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100)
  familyDiscountPercent?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  subscriptionPrice?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  paidChatPrice?: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  paidChatEnabled?: boolean;
}
