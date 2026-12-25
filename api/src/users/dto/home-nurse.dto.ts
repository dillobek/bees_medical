import { IsOptional, IsString, MaxLength } from 'class-validator';

export class HomeNurseRequestDto {
  @IsString() @MaxLength(64) clinicId: string;
  @IsString() @MaxLength(300) service: string;
  @IsString() @MaxLength(500) address: string;
  @IsOptional() @IsString() @MaxLength(40) preferredAt?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
