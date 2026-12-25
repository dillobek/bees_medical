import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Ism/familiya: harf bilan boshlanadi, 2–60 belgi (o‘zbekcha tutuq belgilari va chiziqcha mumkin). */
export const PERSON_NAME = /^[\p{L}][\p{L}'‘’ʻʼ`\- ]{1,59}$/u;

export class UpdateLanguageDto {
  @ApiProperty({ enum: ['UZ', 'RU'] }) @IsIn(['UZ', 'RU']) language: 'UZ' | 'RU';
}

/** Bemor o'z profilini ilovada tahrirlaydi. */
export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(PERSON_NAME, { message: 'Ism noto‘g‘ri' }) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(PERSON_NAME, { message: 'Familiya noto‘g‘ri' }) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tug‘ilgan sana YYYY-MM-DD' }) birthDate?: string;
  @ApiPropertyOptional({ enum: ['MALE', 'FEMALE'] }) @IsOptional() @IsIn(['MALE', 'FEMALE']) gender?: 'MALE' | 'FEMALE';
}

/** Farzand ma'lumotini tahrirlash (barcha maydonlar ixtiyoriy). */
export class UpdateChildDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(PERSON_NAME, { message: 'Ism noto‘g‘ri' }) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(PERSON_NAME, { message: 'Familiya noto‘g‘ri' }) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) fatherName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^(\d{14})?$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' }) pnfl?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^(\d{4}-\d{2}-\d{2})?$/, { message: 'Tug‘ilgan sana YYYY-MM-DD' }) birthDate?: string;
}

export class CreateChildDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) firstName: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) lastName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) fatherName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{14}$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' }) pnfl?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tug‘ilgan sana YYYY-MM-DD' }) birthDate?: string;
}
