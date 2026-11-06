import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRegionDto {
  @ApiProperty({ example: 'Toshkent' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  nameUz: string;

  @ApiProperty({ example: 'Ташкент' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  nameRu: string;
}
