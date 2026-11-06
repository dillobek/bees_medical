import { IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateClinicDto {
  @ApiProperty({ example: 'MedLine Clinic' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  nameUz: string;

  @ApiProperty({ example: 'Клиника МедЛайн' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  nameRu: string;

  @ApiPropertyOptional({ example: 'Toshkent sh., Chilonzor t.' })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: '+998901234567' })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  phone?: string;

  @ApiProperty({ description: 'Region ID' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  regionId: string;
}
