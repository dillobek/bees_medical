import { IsString, IsNotEmpty, IsOptional, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTimeoffDto {
  @ApiProperty({ example: '2026-02-15', description: 'Date (YYYY-MM-DD)' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  date: string;

  @ApiPropertyOptional({ example: '09:00', description: 'Start time (null = full day)' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime formati noto‘g‘ri' })
  @MaxLength(255)
  @IsOptional()
  startTime?: string;

  @ApiPropertyOptional({ example: '12:00', description: 'End time (null = full day)' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime formati noto‘g‘ri' })
  @MaxLength(255)
  @IsOptional()
  endTime?: string;

  @ApiPropertyOptional({ example: 'Dam olish' })
  @IsString()
  @MaxLength(500)
  @IsOptional()
  reason?: string;
}
