import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateChildDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) firstName: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) lastName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) fatherName?: string;
  @ApiPropertyOptional({ example: '12345678901234' }) @IsOptional() @Matches(/^\d{14}$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' }) pnfl?: string;
  @ApiPropertyOptional({ example: '2020-03-01' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tug‘ilgan sana YYYY-MM-DD' }) birthDate?: string;
}
