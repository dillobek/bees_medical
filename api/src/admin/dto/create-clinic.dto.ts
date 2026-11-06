import { IsString, IsNotEmpty, IsOptional, MaxLength, Matches } from 'class-validator';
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

  @ApiPropertyOptional({ example: 'https://maps.app.goo.gl/...', description: 'Xaritadagi joylashuv havolasi (Google/Yandex)' })
  @IsString()
  @MaxLength(500)
  @Matches(/^https:\/\//, { message: 'Xarita havolasi https:// bilan boshlanishi kerak' })
  @IsOptional()
  mapUrl?: string;

  @ApiProperty({ description: 'Region ID' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  regionId: string;
}
