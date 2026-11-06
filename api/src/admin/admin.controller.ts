import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { CreateRegionDto } from './dto/create-region.dto';
import { UpdateRegionDto } from './dto/update-region.dto';
import { CreateClinicDto } from './dto/create-clinic.dto';
import { UpdateClinicDto } from './dto/update-clinic.dto';
import { CreateOwnerDto } from './dto/create-owner.dto';
import { UpdateOwnerDto } from './dto/update-owner.dto';
import { CreateDoctorDto } from './dto/create-doctor.dto';
import { UpdateDoctorDto } from './dto/update-doctor.dto';
import { CreateSpecialtyDto } from './dto/create-specialty.dto';
import { UpdateSpecialtyDto } from './dto/update-specialty.dto';
import { AdjustBeCoinDto, CreateCrmAccountDto, PlatformSettingDto, UpdateCrmAccountDto } from './dto/founder-ops.dto';
import {
  Actor,
  CLINIC_MANAGER_ROLES,
  CLINIC_STAFF_ROLES,
  CurrentActor,
  LoginDto,
  PasswordResetRequestDto,
  PasswordResetVerifyDto,
  Public,
  RateLimit,
  Roles,
  TelegramLinkDto,
  VerifyOtpDto,
  assertClinicAccess,
  isFounder,
} from '../common/security';

const STAFF = ['FOUNDER', ...CLINIC_STAFF_ROLES] as const;
const MANAGERS = ['FOUNDER', ...CLINIC_MANAGER_ROLES] as const;

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
// Default: faqat Founder. Klinika xodimlari ruxsat etilgan joylar alohida belgilangan.
@Roles('FOUNDER')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ─── Auth (ochiq, lekin qattiq rate-limit) ──────────

  @Public()
  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'login' })
  @Post('login/founder')
  @ApiOperation({ summary: 'Founder login' })
  loginFounder(@Body() body: LoginDto) {
    return this.adminService.loginFounder(body.phone ?? body.username ?? '', body.password);
  }

  @Public()
  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'login' })
  @Post('login/owner')
  @ApiOperation({ summary: 'Clinic Owner login' })
  loginOwner(@Body() body: LoginDto) {
    return this.adminService.loginOwner(body.phone ?? body.username ?? '', body.password);
  }

  @Public()
  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'login' })
  @Post('login/crm')
  @ApiOperation({ summary: 'Clinic CRM login with Telegram OTP' })
  loginCrm(@Body() body: LoginDto) {
    return this.adminService.loginCrm(body.username ?? body.phone ?? '', body.password);
  }

  @Public()
  @RateLimit({ limit: 15, windowSec: 15 * 60, bucket: 'otp-verify' })
  @Post('login/crm/verify-otp')
  @ApiOperation({ summary: 'Verify clinic CRM Telegram OTP' })
  verifyCrmOtp(@Body() body: VerifyOtpDto) {
    return this.adminService.verifyCrmOtp(body.challengeId, body.code);
  }

  @Public()
  @RateLimit({ limit: 30, windowSec: 10 * 60, bucket: 'crm-link' })
  @Post('login/crm/verify-telegram-link')
  @ApiOperation({ summary: 'Continue CRM login after Telegram account is linked' })
  verifyCrmTelegramLink(@Body() body: TelegramLinkDto) {
    return this.adminService.verifyCrmTelegramLink(body.linkId);
  }

  @Public()
  @RateLimit({ limit: 5, windowSec: 15 * 60, bucket: 'password-reset' })
  @Post('password-reset/request')
  @ApiOperation({ summary: 'Request clinic password reset code' })
  requestClinicPasswordReset(@Body() body: PasswordResetRequestDto) {
    return this.adminService.requestClinicPasswordReset(body.username ?? body.phone ?? '');
  }

  @Public()
  @RateLimit({ limit: 15, windowSec: 15 * 60, bucket: 'otp-verify' })
  @Post('password-reset/verify')
  @ApiOperation({ summary: 'Reset clinic password with Telegram OTP' })
  resetClinicPassword(@Body() body: PasswordResetVerifyDto) {
    return this.adminService.resetClinicPassword(body.challengeId, body.code, body.newPassword);
  }

  // ─── Founder dashboard ─────────────────────────────

  @Get('founder/dashboard')
  @ApiOperation({ summary: 'Get founder dashboard analytics' })
  getFounderDashboard(@Query('days') days?: string) {
    const n = Math.min(Math.max(Number(days) || 7, 1), 366);
    return this.adminService.getFounderDashboard(n);
  }

  @Get('platform-settings')
  @ApiOperation({ summary: 'List platform settings' })
  getPlatformSettings() {
    return this.adminService.getPlatformSettings();
  }

  @Put('platform-settings/:key')
  @ApiOperation({ summary: 'Create or update a platform setting' })
  updatePlatformSetting(@Param('key') key: string, @Body() body: PlatformSettingDto) {
    return this.adminService.updatePlatformSetting(key, Number(body.value), body.description);
  }

  @Get('founder/becoin/transactions')
  @ApiOperation({ summary: 'List BeCoin transactions' })
  getBeCoinTransactions() {
    return this.adminService.getBeCoinTransactions();
  }

  @Get('founder/patients/search')
  @ApiOperation({ summary: 'Search patients for founder operations' })
  searchFounderPatients(@Query('q') query?: string) {
    return this.adminService.searchFounderPatients(String(query ?? '').slice(0, 100));
  }

  @RateLimit({ limit: 30, windowSec: 60 * 60, bucket: 'becoin-adjust' })
  @Post('founder/becoin/adjust')
  @ApiOperation({ summary: 'Issue a manual BeCoin credit' })
  adjustBeCoin(@Body() body: AdjustBeCoinDto) {
    return this.adminService.adjustBeCoin(body.userId, Number(body.amount), body.description);
  }

  @Get('founder/crm-accounts')
  @ApiOperation({ summary: 'List CRM accounts (Founder)' })
  findAllCrmAccounts(@Query('clinicId') clinicId?: string) {
    return this.adminService.findAllCrmAccounts(clinicId);
  }

  @Post('founder/crm-accounts')
  @ApiOperation({ summary: 'Create CRM account (Founder)' })
  createCrmAccount(@Body() body: CreateCrmAccountDto) {
    return this.adminService.createCrmAccount(body);
  }

  @Patch('founder/crm-accounts/:id')
  @ApiOperation({ summary: 'Update CRM account (Founder)' })
  updateCrmAccount(@Param('id') id: string, @Body() body: UpdateCrmAccountDto) {
    return this.adminService.updateCrmAccount(id, body);
  }

  @Delete('founder/crm-accounts/:id')
  @ApiOperation({ summary: 'Delete CRM account (Founder)' })
  deleteCrmAccount(@Param('id') id: string) {
    return this.adminService.deleteCrmAccount(id);
  }

  // ─── Regions ────────────────────────────────────────

  @Post('regions')
  @ApiOperation({ summary: 'Create region (Founder)' })
  createRegion(@Body() dto: CreateRegionDto) {
    return this.adminService.createRegion(dto);
  }

  @Roles(...STAFF)
  @Get('regions')
  @ApiOperation({ summary: 'List all regions' })
  findAllRegions() {
    return this.adminService.findAllRegions();
  }

  @Roles(...STAFF)
  @Get('regions/:id')
  @ApiOperation({ summary: 'Get region by ID' })
  findRegionById(@Param('id') id: string) {
    return this.adminService.findRegionById(id);
  }

  @Put('regions/:id')
  @ApiOperation({ summary: 'Update region (Founder)' })
  updateRegion(@Param('id') id: string, @Body() dto: UpdateRegionDto) {
    return this.adminService.updateRegion(id, dto);
  }

  @Delete('regions/:id')
  @ApiOperation({ summary: 'Delete region (Founder)' })
  deleteRegion(@Param('id') id: string) {
    return this.adminService.deleteRegion(id);
  }

  // ─── Clinics ────────────────────────────────────────

  @Post('clinics')
  @ApiOperation({ summary: 'Create clinic (Founder)' })
  createClinic(@Body() dto: CreateClinicDto) {
    return this.adminService.createClinic(dto);
  }

  @Get('clinics')
  @ApiOperation({ summary: 'List all clinics (Founder)' })
  findAllClinics() {
    return this.adminService.findAllClinics();
  }

  @Get('clinics/by-region/:regionId')
  @ApiOperation({ summary: 'List clinics by region' })
  findClinicsByRegion(@Param('regionId') regionId: string) {
    return this.adminService.findClinicsByRegion(regionId);
  }

  @Roles(...STAFF)
  @Get('clinics/:id')
  @ApiOperation({ summary: 'Get clinic by ID' })
  findClinicById(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertClinicAccess(actor, id);
    return this.adminService.findClinicById(id);
  }

  @Put('clinics/:id')
  @ApiOperation({ summary: 'Update clinic (Founder)' })
  updateClinic(@Param('id') id: string, @Body() dto: UpdateClinicDto) {
    return this.adminService.updateClinic(id, dto);
  }

  @Delete('clinics/:id')
  @ApiOperation({ summary: 'Delete clinic (Founder)' })
  deleteClinic(@Param('id') id: string) {
    return this.adminService.deleteClinic(id);
  }

  // ─── Owners (Founder) ───────────────────────────────

  @Post('owners')
  @ApiOperation({ summary: 'Create clinic owner (Founder)' })
  createOwner(@Body() dto: CreateOwnerDto) {
    return this.adminService.createOwner(dto);
  }

  @Get('owners')
  @ApiOperation({ summary: 'List all clinic owners' })
  findAllOwners() {
    return this.adminService.findAllOwners();
  }

  @Get('owners/:id')
  @ApiOperation({ summary: 'Get clinic owner by ID' })
  findOwnerById(@Param('id') id: string) {
    return this.adminService.findOwnerById(id);
  }

  @Put('owners/:id')
  @ApiOperation({ summary: 'Update clinic owner (Founder)' })
  updateOwner(@Param('id') id: string, @Body() dto: UpdateOwnerDto) {
    return this.adminService.updateOwner(id, dto);
  }

  @Delete('owners/:id')
  @ApiOperation({ summary: 'Delete clinic owner (Founder)' })
  deleteOwner(@Param('id') id: string) {
    return this.adminService.deleteOwner(id);
  }

  // ─── Specialties ────────────────────────────────────

  @Post('specialties')
  @ApiOperation({ summary: 'Create specialty (Founder)' })
  createSpecialty(@Body() dto: CreateSpecialtyDto) {
    return this.adminService.createSpecialty(dto);
  }

  @Roles(...STAFF)
  @Get('specialties')
  @ApiOperation({ summary: 'List all specialties' })
  findAllSpecialties() {
    return this.adminService.findAllSpecialties();
  }

  @Roles(...STAFF)
  @Get('specialties/:id')
  @ApiOperation({ summary: 'Get specialty by ID' })
  findSpecialtyById(@Param('id') id: string) {
    return this.adminService.findSpecialtyById(id);
  }

  @Put('specialties/:id')
  @ApiOperation({ summary: 'Update specialty (Founder)' })
  updateSpecialty(@Param('id') id: string, @Body() dto: UpdateSpecialtyDto) {
    return this.adminService.updateSpecialty(id, dto);
  }

  @Delete('specialties/:id')
  @ApiOperation({ summary: 'Delete specialty (Founder)' })
  deleteSpecialty(@Param('id') id: string) {
    return this.adminService.deleteSpecialty(id);
  }

  // ─── Doctors (Founder yoki o‘z klinikasi menejeri) ──

  @Roles(...MANAGERS)
  @Post('doctors')
  @ApiOperation({ summary: 'Create doctor (Owner/Founder)' })
  createDoctor(@Body() dto: CreateDoctorDto, @CurrentActor() actor: Actor) {
    assertClinicAccess(actor, dto.clinicId);
    return this.adminService.createDoctor(dto);
  }

  @Roles(...STAFF)
  @Get('doctors/by-clinic/:clinicId')
  @ApiOperation({ summary: 'List doctors by clinic' })
  findDoctorsByClinic(@Param('clinicId') clinicId: string, @CurrentActor() actor: Actor) {
    assertClinicAccess(actor, clinicId);
    return this.adminService.findDoctorsByClinic(clinicId);
  }

  @Get('doctors')
  @ApiOperation({ summary: 'List all doctors (Founder)' })
  findAllDoctors() {
    return this.adminService.findAllDoctors();
  }

  @Roles(...STAFF)
  @Get('doctors/:id')
  @ApiOperation({ summary: 'Get doctor by ID' })
  async findDoctorById(@Param('id') id: string, @CurrentActor() actor: Actor) {
    const doctor = await this.adminService.findDoctorById(id);
    assertClinicAccess(actor, doctor.clinicId);
    return doctor;
  }

  @Roles(...MANAGERS)
  @Put('doctors/:id')
  @ApiOperation({ summary: 'Update doctor' })
  async updateDoctor(@Param('id') id: string, @Body() dto: UpdateDoctorDto, @CurrentActor() actor: Actor) {
    const doctor = await this.adminService.findDoctorById(id);
    assertClinicAccess(actor, doctor.clinicId);
    // Klinika menejeri shifokorni boshqa klinikaga ko‘chira olmaydi.
    if (!isFounder(actor) && (dto as any).clinicId && (dto as any).clinicId !== doctor.clinicId) {
      throw new ForbiddenException('Shifokorni boshqa klinikaga o‘tkazish mumkin emas');
    }
    return this.adminService.updateDoctor(id, dto);
  }

  @Roles(...MANAGERS)
  @Delete('doctors/:id')
  @ApiOperation({ summary: 'Delete doctor' })
  async deleteDoctor(@Param('id') id: string, @CurrentActor() actor: Actor) {
    const doctor = await this.adminService.findDoctorById(id);
    assertClinicAccess(actor, doctor.clinicId);
    return this.adminService.deleteDoctor(id);
  }

  // ─── Clinic Stats (Owner Dashboard) ─────────────────

  @Roles(...STAFF)
  @Get('clinic-stats/:clinicId')
  @ApiOperation({ summary: 'Get clinic stats for owner dashboard' })
  getClinicStats(@Param('clinicId') clinicId: string, @CurrentActor() actor: Actor) {
    assertClinicAccess(actor, clinicId);
    return this.adminService.getClinicStats(clinicId);
  }

  // ─── Users (Founder) ───────────────────────────────

  @Get('users')
  @ApiOperation({ summary: 'List all users (Founder)' })
  findAllUsers() {
    return this.adminService.findAllUsers();
  }

  // ─── Clinic Patients ───────────────────────────────

  @Roles(...STAFF)
  @Get('clinic-patients/:clinicId')
  @ApiOperation({ summary: 'Get clinic patients with appointments & diagnoses' })
  getClinicPatients(@Param('clinicId') clinicId: string, @CurrentActor() actor: Actor) {
    assertClinicAccess(actor, clinicId);
    return this.adminService.getClinicPatients(clinicId);
  }
}
