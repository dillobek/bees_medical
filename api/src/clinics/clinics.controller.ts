import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public, RateLimit } from '../common/security';

export class ClinicWebappDto {
  @IsString() @MaxLength(8192) initData: string;
  @IsOptional() @IsString() @MaxLength(300) service?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsString() @MaxLength(40) preferredAt?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
import { ClinicsService } from './clinics.service';

@ApiTags('Clinics')
@Controller('clinics')
@Public()
export class ClinicsController {
  constructor(private readonly clinicsService: ClinicsService) {}

  @Get('regions/public')
  @ApiOperation({ summary: 'List regions for the public WebApp filters' })
  findPublicRegions() {
    return this.clinicsService.findPublicRegions();
  }

  @Get('public/list')
  @ApiOperation({ summary: 'Mobil ilova: faol klinikalar ro‘yxati (manzil, telefon, mutaxassisliklar, shifokorlar soni)' })
  publicList() {
    return this.clinicsService.publicList();
  }

  @Get('webapp/catalog')
  @ApiOperation({ summary: 'Mobil ilova: klinikalar tibbiy xizmatlari va uyga hamshira chaqirish mumkin bo‘lgan klinikalar' })
  webappCatalog() {
    return this.clinicsService.webappCatalog();
  }

  @Get('by-region/:regionId')
  @ApiOperation({ summary: 'List clinics by region (for user/bot)' })
  findByRegion(@Param('regionId') regionId: string) {
    return this.clinicsService.findByRegion(regionId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get clinic details' })
  findById(@Param('id') id: string) {
    return this.clinicsService.findById(id);
  }

  @Get(':id/specialties')
  @ApiOperation({ summary: 'Get specialties available in a clinic' })
  getSpecialties(@Param('id') id: string) {
    return this.clinicsService.getSpecialties(id);
  }

  @RateLimit({ limit: 60, windowSec: 10 * 60, bucket: 'clinic-webapp' })
  @Post(':id/webapp/overview')
  @ApiOperation({ summary: 'Klinika boti webappi: shifokorlar, xizmatlar va bemorning shu klinikadagi ma’lumotlari' })
  webappOverview(@Param('id') id: string, @Body() dto: ClinicWebappDto) {
    return this.clinicsService.webappOverview(id, dto.initData);
  }

  @RateLimit({ limit: 5, windowSec: 60 * 60, bucket: 'clinic-home-nurse' })
  @Post(':id/webapp/home-nurse')
  @ApiOperation({ summary: 'Uyga hamshira chaqirish so‘rovi' })
  homeNurse(@Param('id') id: string, @Body() dto: ClinicWebappDto) {
    return this.clinicsService.requestHomeNurse(id, dto.initData, dto);
  }
}
