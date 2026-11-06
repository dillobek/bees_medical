import { IsString, IsNotEmpty, IsOptional, IsInt, Min, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDoctorDto {
  @ApiProperty({ example: 'Alisher' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: 'Karimov' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: 'password123' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @IsNotEmpty()
  password: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(2048)
  @IsOptional()
  photo?: string;

  @ApiPropertyOptional({ example: '101', description: 'Room number' })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  room?: string;

  @ApiPropertyOptional({ description: 'Ish joyi / xarita havolasi' })
  @IsString()
  @MaxLength(1024)
  @IsOptional()
  workLocation?: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(4000)
  @IsOptional()
  biouz?: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(4000)
  @IsOptional()
  bioru?: string;

  @ApiProperty({ description: 'Specialty ID' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  specialtyId: string;

  @ApiPropertyOptional({ example: 5 })
  @IsInt()
  @Min(0)
  @IsOptional()
  experienceYears?: number;

  @ApiPropertyOptional({ example: 100000 })
  @IsInt()
  @Min(0)
  @IsOptional()
  price?: number;

  @ApiPropertyOptional({ example: 30, description: 'Average service time in minutes' })
  @IsInt()
  @Min(10)
  @IsOptional()
  avgServiceMin?: number;

  @ApiProperty({ description: 'Clinic ID' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  clinicId: string;
}
