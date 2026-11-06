import { IsString, IsNotEmpty, IsOptional, Matches, MaxLength, IsIn, IsArray } from 'class-validator';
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

  @ApiPropertyOptional({ enum: ['PAY_AT_CLINIC', 'BECOIN', 'CLICK'] })
  @IsIn(['PAY_AT_CLINIC', 'BECOIN', 'CLICK'])
  @IsOptional()
  paymentMethod?: 'PAY_AT_CLINIC' | 'BECOIN' | 'CLICK';

  @ApiPropertyOptional({ enum: ['SELF', 'CHILD', 'FAMILY', 'OTHER'] })
  @IsIn(['SELF', 'CHILD', 'FAMILY', 'OTHER'])
  @IsOptional()
  patientRelation?: 'SELF' | 'CHILD' | 'FAMILY' | 'OTHER';

  @ApiPropertyOptional({ description: 'Farzand ID (user_children)' })
  @IsString()
  @MaxLength(64)
  @IsOptional()
  childId?: string;

  @ApiPropertyOptional({ example: '12345678901234' })
  @Matches(/^\d{14}$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' })
  @IsOptional()
  patientPnfl?: string;

  @ApiPropertyOptional({ enum: ['FIRST', 'FOLLOW_UP'] })
  @IsIn(['FIRST', 'FOLLOW_UP'])
  @IsOptional()
  visitType?: 'FIRST' | 'FOLLOW_UP';

  /** Eski klientlar yuboradi — hozircha e'tiborga olinmaydi. */
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  extraServiceIds?: string[];
}
