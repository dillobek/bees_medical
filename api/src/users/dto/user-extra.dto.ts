import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateLanguageDto {
  @ApiProperty({ enum: ['UZ', 'RU'] }) @IsIn(['UZ', 'RU']) language: 'UZ' | 'RU';
}

export class CreateChildDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) firstName: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) lastName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) fatherName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{14}$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' }) pnfl?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tug‘ilgan sana YYYY-MM-DD' }) birthDate?: string;
}
