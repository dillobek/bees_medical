import { Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Actor, CLINIC_STAFF_ROLES, CurrentActor, RateLimit, Roles } from '../common/security';
import { MAX_UPLOAD_BYTES } from '../media/media.service';
import { CrmService } from './crm.service';

export class CrmPayDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) amount?: number;
  @IsOptional() @IsIn(['CASH', 'CARD']) method?: string;
}

export class CrmPasswordDto {
  @IsString() @MaxLength(128) currentPassword: string;
  @IsString() @MinLength(8) @MaxLength(128) newPassword: string;
}

/**
 * Klinika CRM (qabulxona / kassa). Formalar ko'p maydonli bo'lgani uchun
 * bemor va navbat ma'lumotlari serverda qo'lda tekshiriladi.
 */
@ApiTags('Admin · CRM')
@ApiBearerAuth()
@Controller('admin')
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @Roles(...CLINIC_STAFF_ROLES)
  @Get('crm/patients/search')
  search(@Query('q') q: string, @CurrentActor() actor: Actor) {
    return this.crm.searchPatients(actor, q);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @RateLimit({ limit: 120, windowSec: 60 * 60, bucket: 'crm-patient-create' })
  @Post('crm/patients')
  createPatient(@Body() body: Record<string, unknown>, @CurrentActor() actor: Actor) {
    return this.crm.createPatient(actor, body || {});
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Get('crm/doctors')
  doctors(@CurrentActor() actor: Actor) {
    return this.crm.doctors(actor);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Get('crm/queue')
  queue(@CurrentActor() actor: Actor) {
    return this.crm.queue(actor);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Post('crm/queue')
  createQueue(@Body() body: Record<string, unknown>, @CurrentActor() actor: Actor) {
    return this.crm.createQueue(actor, body || {});
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Patch('crm/queue/:id/pay')
  pay(@Param('id') id: string, @Body() dto: CrmPayDto, @CurrentActor() actor: Actor) {
    return this.crm.pay(actor, id, dto);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Patch('crm/queue/:id/check-in')
  checkIn(@Param('id') id: string, @CurrentActor() actor: Actor) {
    return this.crm.checkIn(actor, id);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'crm-password' })
  @Patch('crm/me/password')
  password(@Body() dto: CrmPasswordDto, @CurrentActor() actor: Actor) {
    return this.crm.changePassword(actor, dto.currentPassword, dto.newPassword);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Get('crm/notifications')
  notifications(@CurrentActor() actor: Actor) {
    return this.crm.notifications(actor);
  }

  @Roles(...CLINIC_STAFF_ROLES)
  @Patch('crm/notifications/:id/read')
  read(@Param('id') id: string, @CurrentActor() actor: Actor) {
    return this.crm.markRead(actor, id);
  }

  @Roles('FOUNDER')
  @Get('founder/crm-notifications')
  founderList() {
    return this.crm.founderNotifications();
  }

  @Roles('FOUNDER')
  @Post('founder/crm-notifications')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  founderCreate(@Body() body: Record<string, unknown>, @UploadedFile() image: any) {
    return this.crm.createNotification(body || {}, image);
  }
}
