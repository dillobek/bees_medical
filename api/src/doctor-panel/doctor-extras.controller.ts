import { Body, Controller, Get, Param, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import type { Response } from 'express';
import { Actor, CurrentActor, RateLimit, Roles, assertSelfDoctor } from '../common/security';
import { MAX_UPLOAD_BYTES } from '../media/media.service';
import { DoctorExtrasService } from './doctor-extras.service';

class ExtraServiceDto {
  @IsOptional() @IsString() @MaxLength(64) id?: string;
  @IsString() @MaxLength(200) nameUz: string;
  @IsOptional() @IsString() @MaxLength(200) nameRu?: string;
  @Type(() => Number) @IsInt() @Min(0) price: number;
  // UI dan keladigan qo'shimcha maydonlar
  @IsOptional() isActive?: boolean;
  @IsOptional() sortOrder?: number;
  @IsOptional() doctorId?: string;
  @IsOptional() createdAt?: string;
  @IsOptional() updatedAt?: string;
}

export class SaveExtraServicesDto {
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ExtraServiceDto) services: ExtraServiceDto[];
}

export class ChangePasswordDto {
  @IsString() @MaxLength(128) currentPassword: string;
  @IsString() @MinLength(8) @MaxLength(128) newPassword: string;
}

export class AttachPatientDto {
  @IsString() @MaxLength(64) userId: string;
}

class MedicationDto {
  @IsString() @MaxLength(200) name: string;
  @IsOptional() @IsString() @MaxLength(200) dosage?: string;
  @IsOptional() @IsString() @MaxLength(200) frequency?: string;
  @IsOptional() @IsString() @MaxLength(200) duration?: string;
  @IsOptional() id?: string;
}

export class CreatePrescriptionDto {
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @IsOptional() @IsString() @MaxLength(64) appointmentId?: string;
  @IsString() @MinLength(2) @MaxLength(2000) diagnosis: string;
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => MedicationDto) medications: MedicationDto[];
  @IsOptional() @IsString() @MaxLength(4000) instructions?: string;
}

@ApiTags('Doctor Panel')
@ApiBearerAuth()
@Controller('doctor-panel')
@Roles('DOCTOR', 'FOUNDER')
export class DoctorExtrasController {
  constructor(private readonly extras: DoctorExtrasService) {}

  @Roles('DOCTOR')
  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'doctor-password' })
  @Patch('me/password')
  changePassword(@Body() dto: ChangePasswordDto, @CurrentActor() actor: Actor) {
    return this.extras.changePassword(actor.sub, dto.currentPassword, dto.newPassword);
  }

  @Get(':id/profile')
  profile(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.profile(id);
  }

  @Patch(':id/profile')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  updateProfile(@Param('id') id: string, @Body() body: Record<string, unknown>, @UploadedFile() photo: any, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.updateProfile(id, body || {}, photo);
  }

  @Get(':id/extra-services')
  extraServices(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.extraServices(id);
  }

  @Put(':id/extra-services')
  saveExtraServices(@Param('id') id: string, @Body() dto: SaveExtraServicesDto, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.saveExtraServices(id, dto.services);
  }

  @Get(':id/paid-chat-revenue')
  revenue(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.paidChatRevenue(id);
  }

  @Get(':id/patients/search')
  searchPatients(@Param('id') id: string, @Query('q') q: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.searchPatients(String(q || ''));
  }

  @Get(':id/patients/:userId/history')
  patientHistory(@Param('id') id: string, @Param('userId') userId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.patientHistory(userId);
  }

  @Get(':id/medical-history/search')
  medicalHistory(@Param('id') id: string, @Query('q') q: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.medicalHistorySearch(String(q || ''));
  }

  @Put(':id/appointments/:appointmentId/patient')
  attachPatient(@Param('id') id: string, @Param('appointmentId') appointmentId: string, @Body() dto: AttachPatientDto, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.attachPatient(id, appointmentId, dto.userId);
  }

  @Get(':id/prescription-patients')
  prescriptionPatients(@Param('id') id: string, @Query('q') q: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.prescriptionPatients(id, String(q || ''));
  }

  @Get(':id/prescriptions')
  prescriptions(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.prescriptions(id);
  }

  @Post(':id/appointments/:appointmentId/resolve-patient')
  resolvePatient(@Param('id') id: string, @Param('appointmentId') appointmentId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.resolveAppointmentPatient(id, appointmentId, { create: true });
  }

  @Post(':id/prescriptions')
  createPrescription(@Param('id') id: string, @Body() dto: CreatePrescriptionDto, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.createPrescription(id, dto);
  }

  @Get(':id/prescriptions/:prescriptionId/pdf')
  async printable(@Param('id') id: string, @Param('prescriptionId') rxId: string, @CurrentActor() actor: Actor, @Res() res: Response) {
    assertSelfDoctor(actor, id);
    const html = await this.extras.prescriptionPrintable(id, rxId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(html);
  }

  @Get(':id/subscriptions')
  subscriptions(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.subscriptions(id);
  }

  @Get(':id/subscriptions/:subscriptionId')
  subscription(@Param('id') id: string, @Param('subscriptionId') sid: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.subscription(id, sid);
  }

  @Get(':id/subscriptions/:subscriptionId/children')
  subscriptionChildren(@Param('id') id: string, @Param('subscriptionId') sid: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, id);
    return this.extras.subscriptionChildren(id, sid);
  }
}
