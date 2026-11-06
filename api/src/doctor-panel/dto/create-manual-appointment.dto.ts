import { IsString, IsNotEmpty, IsOptional, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateManualAppointmentDto {
  @ApiProperty({ example: 'Ali Valiyev' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  patientName: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  patientPhone: string;

  @ApiProperty({ example: '2026-02-10', description: 'Date (YYYY-MM-DD)' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  date: string;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  startTime: string;

  @ApiProperty({ example: '09:30' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  endTime: string;
}
