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
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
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

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ─── Auth ───────────────────────────────────────────

  @Post('login/founder')
  @ApiOperation({ summary: 'Founder login' })
  loginFounder(@Body() body: { phone?: string; username?: string; password: string }) {
    return this.adminService.loginFounder(body.phone ?? body.username ?? '', body.password);
  }

  @Post('login/owner')
  @ApiOperation({ summary: 'Clinic Owner login' })
  loginOwner(@Body() body: { phone?: string; username?: string; password: string }) {
    return this.adminService.loginOwner(body.phone ?? body.username ?? '', body.password);
  }

  @Post('login/crm')
  @ApiOperation({ summary: 'Clinic CRM login with Telegram OTP' })
  loginCrm(@Body() body: { username: string; password: string }) {
    return this.adminService.loginCrm(body.username, body.password);
  }

  @Post('login/crm/verify-otp')
  @ApiOperation({ summary: 'Verify clinic CRM Telegram OTP' })
  verifyCrmOtp(@Body() body: { challengeId: string; code: string }) {
    return this.adminService.verifyCrmOtp(body.challengeId, body.code);
  }

  @Post('login/crm/verify-telegram-link')
  @ApiOperation({ summary: 'Continue CRM login after Telegram account is linked' })
  verifyCrmTelegramLink(@Body() body: { linkId: string }) {
    return this.adminService.verifyCrmTelegramLink(body.linkId);
  }

  @Post('password-reset/request')
  @ApiOperation({ summary: 'Request clinic password reset code' })
  requestClinicPasswordReset(@Body() body: { username?: string; phone?: string }) {
    return this.adminService.requestClinicPasswordReset(body.username ?? body.phone ?? '');
  }

  @Post('password-reset/verify')
  @ApiOperation({ summary: 'Reset clinic password with Telegram OTP' })
  resetClinicPassword(@Body() body: { challengeId: string; code: string; newPassword: string }) {
    return this.adminService.resetClinicPassword(body.challengeId, body.code, body.newPassword);
  }

  // ─── Founder dashboard ─────────────────────────────

  @Get('founder/dashboard')
  @ApiOperation({ summary: 'Get founder dashboard analytics' })
  getFounderDashboard(@Query('days') days?: string) {
    return this.adminService.getFounderDashboard(Number(days) || 7);
  }

  @Get('platform-settings')
  @ApiOperation({ summary: 'List platform settings' })
  getPlatformSettings() {
    return this.adminService.getPlatformSettings();
  }

  @Put('platform-settings/:key')
  @ApiOperation({ summary: 'Create or update a platform setting' })
  updatePlatformSetting(@Param('key') key: string, @Body() body: { value: number; description?: string }) {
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
    return this.adminService.searchFounderPatients(query ?? '');
  }

  @Post('founder/becoin/adjust')
  @ApiOperation({ summary: 'Issue a manual BeCoin credit' })
  adjustBeCoin(@Body() body: { userId: string; amount: number; description: string }) {
    return this.adminService.adjustBeCoin(body.userId, Number(body.amount), body.description);
  }

  // Compatibility API used by the new Founder panel. A CRM account is backed
  // by the existing ClinicOwner record, so no database migration is required.
  @Get('founder/crm-accounts')
  @ApiOperation({ summary: 'List CRM accounts (Founder)' })
  findAllCrmAccounts(@Query('clinicId') clinicId?: string) {
    return this.adminService.findAllCrmAccounts(clinicId);
  }

  @Post('founder/crm-accounts')
  @ApiOperation({ summary: 'Create CRM account (Founder)' })
  createCrmAccount(@Body() body: { clinicId: string; username: string; password: string; firstName?: string; lastName?: string; phone?: string; role?: string; permissions?: string[]; isActive?: boolean }) {
    return this.adminService.createCrmAccount(body);
  }

  @Patch('founder/crm-accounts/:id')
  @ApiOperation({ summary: 'Update CRM account (Founder)' })
  updateCrmAccount(@Param('id') id: string, @Body() body: { clinicId?: string; username?: string; password?: string; firstName?: string; lastName?: string; phone?: string; role?: string; permissions?: string[]; isActive?: boolean }) {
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

  @Get('regions')
  @ApiOperation({ summary: 'List all regions' })
  findAllRegions() {
    return this.adminService.findAllRegions();
  }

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
  @ApiOperation({ summary: 'List all clinics' })
  findAllClinics() {
    return this.adminService.findAllClinics();
  }

  @Get('clinics/by-region/:regionId')
  @ApiOperation({ summary: 'List clinics by region' })
  findClinicsByRegion(@Param('regionId') regionId: string) {
    return this.adminService.findClinicsByRegion(regionId);
  }

  @Get('clinics/:id')
  @ApiOperation({ summary: 'Get clinic by ID' })
  findClinicById(@Param('id') id: string) {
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

  // ─── Owners ─────────────────────────────────────────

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

  // ─── Specialties (Founder) ──────────────────────────

  @Post('specialties')
  @ApiOperation({ summary: 'Create specialty (Founder)' })
  createSpecialty(@Body() dto: CreateSpecialtyDto) {
    return this.adminService.createSpecialty(dto);
  }

  @Get('specialties')
  @ApiOperation({ summary: 'List all specialties' })
  findAllSpecialties() {
    return this.adminService.findAllSpecialties();
  }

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

  // ─── Doctors (Clinic Owner manages) ─────────────────

  @Post('doctors')
  @ApiOperation({ summary: 'Create doctor (Owner/Founder)' })
  createDoctor(@Body() dto: CreateDoctorDto) {
    return this.adminService.createDoctor(dto);
  }

  @Get('doctors/by-clinic/:clinicId')
  @ApiOperation({ summary: 'List doctors by clinic' })
  findDoctorsByClinic(@Param('clinicId') clinicId: string) {
    return this.adminService.findDoctorsByClinic(clinicId);
  }

  @Get('doctors')
  @ApiOperation({ summary: 'List all doctors' })
  findAllDoctors() {
    return this.adminService.findAllDoctors();
  }

  @Get('doctors/:id')
  @ApiOperation({ summary: 'Get doctor by ID' })
  findDoctorById(@Param('id') id: string) {
    return this.adminService.findDoctorById(id);
  }

  @Put('doctors/:id')
  @ApiOperation({ summary: 'Update doctor' })
  updateDoctor(@Param('id') id: string, @Body() dto: UpdateDoctorDto) {
    return this.adminService.updateDoctor(id, dto);
  }

  @Delete('doctors/:id')
  @ApiOperation({ summary: 'Delete doctor' })
  deleteDoctor(@Param('id') id: string) {
    return this.adminService.deleteDoctor(id);
  }

  // ─── Clinic Stats (Owner Dashboard) ─────────────────

  @Get('clinic-stats/:clinicId')
  @ApiOperation({ summary: 'Get clinic stats for owner dashboard' })
  getClinicStats(@Param('clinicId') clinicId: string) {
    return this.adminService.getClinicStats(clinicId);
  }

  // ─── Users (Founder) ───────────────────────────────

  @Get('users')
  @ApiOperation({ summary: 'List all users (Founder)' })
  findAllUsers() {
    return this.adminService.findAllUsers();
  }

  // ─── Clinic Patients (Owner) ────────────────────────

  @Get('clinic-patients/:clinicId')
  @ApiOperation({ summary: 'Get clinic patients with appointments & diagnoses' })
  getClinicPatients(@Param('clinicId') clinicId: string) {
    return this.adminService.getClinicPatients(clinicId);
  }
}
