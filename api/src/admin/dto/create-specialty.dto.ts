import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateSpecialtyDto {
  @ApiProperty({ example: 'Stomatolog' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  nameUz: string;

  @ApiProperty({ example: 'Стоматолог' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  nameRu: string;
}
