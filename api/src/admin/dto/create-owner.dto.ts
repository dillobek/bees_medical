import { IsString, IsNotEmpty, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateOwnerDto {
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

  @ApiProperty({ description: 'Clinic ID to assign owner to' })
  @IsString()
  @MaxLength(255)
  @IsNotEmpty()
  clinicId: string;
}
