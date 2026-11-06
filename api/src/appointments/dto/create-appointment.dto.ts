import { IsString, IsNotEmpty, IsOptional, Matches, MaxLength, IsEnum, IsIn } from 'class-validator';
import { PaymentMethod } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAppointmentDto {
  @ApiProperty({ description: 'Doctor ID' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  doctorId: string;

  @ApiProperty({ example: '2026-02-10', description: 'Appointment date (YYYY-MM-DD)' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  date: string;

  @ApiProperty({ example: '09:00', description: 'Start time (HH:mm)' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  startTime: string;

  @ApiProperty({ example: '09:30', description: 'End time (HH:mm)' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime formati noto‘g‘ri' })
  @MaxLength(255)
  @IsNotEmpty()
  endTime: string;

  @ApiPropertyOptional({ description: 'User ID (for bot users)' })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  userId?: string;

  @ApiPropertyOptional({ example: 'Ali Valiyev', description: 'Patient name (for manual)' })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  patientName?: string;

  @ApiPropertyOptional({ example: '+998901234567', description: 'Patient phone (for manual)' })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  patientPhone?: string;

  @ApiPropertyOptional({ enum: PaymentMethod, description: "To'lov usuli (standart: PAY_AT_CLINIC)" })
  @IsEnum(PaymentMethod)
  @IsOptional()
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ enum: ['SELF', 'CHILD', 'OTHER'] })
  @IsIn(['SELF', 'CHILD', 'OTHER'])
  @IsOptional()
  patientRelation?: 'SELF' | 'CHILD' | 'OTHER';

  @ApiPropertyOptional({ description: 'Farzand ID (patientRelation=CHILD bo‘lsa)' })
  @IsString()
  @MaxLength(64)
  @IsOptional()
  childId?: string;
}
