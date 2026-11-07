import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Actor, CLINIC_MANAGER_ROLES, CurrentActor, Roles } from '../common/security';
import { MAX_UPLOAD_BYTES } from '../media/media.service';
import { AdminStaffService } from './admin-staff.service';
import { AdminService } from './admin.service';
import { BadRequestException, ForbiddenException } from '@nestjs/common';

export class DoctorStatusDto {
  @IsBoolean() isActive: boolean;
}

export class DoctorPermissionDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsBoolean() reject?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) price?: number;
}

const MANAGERS = ['FOUNDER', ...CLINIC_MANAGER_ROLES] as const;
const photo = FileInterceptor('photo', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });

/**
 * Xodimlarni boshqarish. Shifokor formasi FormData (rasm bilan) yoki JSON bo'lib keladi —
 * maydonlar serverda qo'lda tekshiriladi.
 */
@ApiTags('Admin · Xodimlar')
@ApiBearerAuth()
@Controller('admin')
@Roles(...MANAGERS)
export class AdminStaffController {
  constructor(
    private readonly staff: AdminStaffService,
    private readonly admin: AdminService,
  ) {}

  // ─── Klinika xodimlari (o'z klinikasi) ─────────────────

  private staffInput(body: Record<string, unknown>) {
    const pick = (k: string) => (body[k] === undefined || body[k] === null || body[k] === '' ? undefined : String(body[k]).trim());
    const role = pick('role');
    if (role && ['CLINIC_OWNER', 'FOUNDER'].includes(role.toUpperCase())) throw new ForbiddenException('Bu rolni berib bo‘lmaydi');
    return {
      username: pick('username'),
      password: pick('password'),
      firstName: pick('firstName'),
      lastName: body.lastName === undefined ? undefined : String(body.lastName ?? '').trim(),
      phone: pick('phone'),
      role,
      permissions: Array.isArray(body.permissions) ? (body.permissions as unknown[]).map(String).slice(0, 50) : undefined,
      isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
    };
  }

  private clinicOf(actor: Actor, body: Record<string, unknown>) {
    const clinicId = actor.clinicId || (typeof body.clinicId === 'string' ? body.clinicId : '');
    if (!clinicId) throw new BadRequestException('Klinika tanlanmagan');
    return clinicId;
  }

  @Get('clinic/staff')
  async clinicStaff(@CurrentActor() actor: Actor) {
    return this.admin.findAllCrmAccounts(actor.clinicId || undefined);
  }

  @Post('clinic/staff')
  async createClinicStaff(@Body() body: Record<string, unknown>, @CurrentActor() actor: Actor) {
    const input = this.staffInput(body || {});
    const created = await this.admin.createCrmAccount({ ...input, clinicId: this.clinicOf(actor, body || {}) } as any);
    await this.staff.linkStaffTelegram(created.id, typeof body?.telegramUserId === 'string' ? body.telegramUserId : undefined);
    return created;
  }

  @Patch('clinic/staff/:id')
  async updateClinicStaff(@Param('id') id: string, @Body() body: Record<string, unknown>, @CurrentActor() actor: Actor) {
    await this.staff.assertStaffInClinic(actor, id);
    const updated = await this.admin.updateCrmAccount(id, this.staffInput(body || {}) as any);
    await this.staff.linkStaffTelegram(id, typeof body?.telegramUserId === 'string' && body.telegramUserId ? body.telegramUserId : undefined);
    return updated;
  }

  @Delete('clinic/staff/:id')
  async deleteClinicStaff(@Param('id') id: string, @CurrentActor() actor: Actor) {
    await this.staff.assertStaffInClinic(actor, id);
    return this.admin.deleteCrmAccount(id);
  }

  @Get('doctors/telegram-candidates/search')
  doctorCandidates(@Query('q') q: string) {
    return this.staff.telegramCandidates(q);
  }

  @Get('clinic/staff/telegram-candidates')
  staffCandidates(@Query('q') q: string) {
    return this.staff.telegramCandidates(q);
  }

  @Post('doctors')
  @ApiOperation({ summary: 'Shifokor qo‘shish (rasm bilan)' })
  @UseInterceptors(photo)
  createDoctor(@Body() body: Record<string, unknown>, @UploadedFile() file: any, @CurrentActor() actor: Actor) {
    return this.staff.createDoctor(actor, body || {}, file);
  }

  @Patch('doctors/:id')
  @ApiOperation({ summary: 'Shifokorni tahrirlash (rasm bilan)' })
  @UseInterceptors(photo)
  updateDoctor(@Param('id') id: string, @Body() body: Record<string, unknown>, @UploadedFile() file: any, @CurrentActor() actor: Actor) {
    return this.staff.updateDoctor(actor, id, body || {}, file);
  }

  @Put('doctors/:id')
  @UseInterceptors(photo)
  updateDoctorPut(@Param('id') id: string, @Body() body: Record<string, unknown>, @UploadedFile() file: any, @CurrentActor() actor: Actor) {
    return this.staff.updateDoctor(actor, id, body || {}, file);
  }

  @Patch('doctors/:id/status')
  setStatus(@Param('id') id: string, @Body() dto: DoctorStatusDto, @CurrentActor() actor: Actor) {
    return this.staff.setDoctorActive(actor, id, dto.isActive);
  }

  @Roles('FOUNDER')
  @Patch('founder/paid-chat/doctors/:id')
  paidChat(@Param('id') id: string, @Body() dto: DoctorPermissionDto) {
    return this.staff.setPaidChat(id, dto);
  }

  @Roles('FOUNDER')
  @Patch('founder/personal-subscriptions/doctors/:id')
  personalSubscription(@Param('id') id: string, @Body() dto: DoctorPermissionDto) {
    return this.staff.setPersonalSubscription(id, dto);
  }

  // ─── Hamshiralar ──────────────────────────────────────

  @Get('nurses')
  nurses(@CurrentActor() actor: Actor) {
    return this.staff.listNurses(actor);
  }

  @Post('nurses')
  createNurse(@Body() body: Record<string, unknown>, @CurrentActor() actor: Actor) {
    return this.staff.createNurse(actor, body || {});
  }

  @Patch('nurses/:id')
  updateNurse(@Param('id') id: string, @Body() body: Record<string, unknown>, @CurrentActor() actor: Actor) {
    return this.staff.updateNurse(actor, id, body || {});
  }

  @Delete('nurses/:id')
  deleteNurse(@Param('id') id: string, @CurrentActor() actor: Actor) {
    return this.staff.deleteNurse(actor, id);
  }
}
