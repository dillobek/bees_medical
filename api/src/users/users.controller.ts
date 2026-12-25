import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { ClinicsService } from '../clinics/clinics.service';
import { HomeNurseRequestDto } from './dto/home-nurse.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateGenderDto } from './dto/update-gender.dto';
import { CreateChildDto, UpdateChildDto, UpdateLanguageDto, UpdateProfileDto } from './dto/user-extra.dto';
import {
  Actor,
  CurrentActor,
  Public,
  RateLimit,
  Roles,
  TelegramInitDataDto,
  VerifyOtpDto,
  assertSelfUser,
} from '../common/security';
import { PhoneAuthRegisterDto, PhoneAuthStartDto } from './dto/phone-auth.dto';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@Roles('USER', 'FOUNDER')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly clinicsService: ClinicsService,
  ) {}

  @RateLimit({ limit: 5, windowSec: 60 * 60, bucket: 'user-home-nurse' })
  @Post(':id/home-nurse')
  @ApiOperation({ summary: 'Mobil ilova: uyga hamshira chaqirish so‘rovi' })
  homeNurse(@Param('id') id: string, @Body() dto: HomeNurseRequestDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.clinicsService.requestHomeNurseForUser(dto.clinicId, id, dto);
  }

  @Get(':id/home-nurse')
  @ApiOperation({ summary: 'Mobil ilova: uyga hamshira so‘rovlarim' })
  homeNurseList(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.clinicsService.homeVisitsOf(id);
  }

  @Public()
  @RateLimit({ limit: 30, windowSec: 10 * 60, bucket: 'user-auth' })
  @Post('auth/telegram')
  @ApiOperation({ summary: 'Login via signed Telegram WebApp initData' })
  authTelegram(@Body() dto: TelegramInitDataDto) {
    return this.usersService.authByTelegram(dto.initData);
  }

  // ─── Telefon + SMS kod (Telegram'dagidek: kirish va ro'yxatdan o'tish bitta oqim) ───

  @Public()
  @RateLimit({ limit: 5, windowSec: 10 * 60, bucket: 'user-phone-start' })
  @Post('auth/phone/start')
  @ApiOperation({ summary: 'Mobil ilova: telefon raqamga SMS kod yuborish (login yoki register)' })
  phoneAuthStart(@Body() dto: PhoneAuthStartDto) {
    return this.usersService.startPhoneAuth(dto.phone, dto.mode);
  }

  @Public()
  @RateLimit({ limit: 15, windowSec: 15 * 60, bucket: 'otp-verify' })
  @Post('auth/phone/verify')
  @ApiOperation({ summary: 'SMS kodni tekshirish: mavjud raqam — token, yangi raqam — registrationToken' })
  phoneAuthVerify(@Body() dto: VerifyOtpDto) {
    return this.usersService.verifyPhoneAuth(dto.challengeId, dto.code);
  }

  @Public()
  @RateLimit({ limit: 10, windowSec: 10 * 60, bucket: 'user-register' })
  @Post('auth/phone/register')
  @ApiOperation({ summary: 'Yangi raqam uchun profil yaratish (registrationToken bilan)' })
  phoneAuthRegister(@Body() dto: PhoneAuthRegisterDto) {
    return this.usersService.registerByPhone(dto);
  }

  @Public()
  @RateLimit({ limit: 10, windowSec: 10 * 60, bucket: 'user-register' })
  @Post('register')
  @ApiOperation({ summary: 'Register or update user (requires Telegram initData)' })
  register(@Body() dto: CreateUserDto) {
    return this.usersService.createOrUpdate(dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'Current user profile' })
  me(@CurrentActor() actor: Actor) {
    return this.usersService.findById(actor.sub);
  }

  // Telefon / Telegram ID bo‘yicha qidiruv — faqat Founder (boshqalarning ma’lumotini ko‘rishning oldini olish).
  @Roles('FOUNDER')
  @Get('by-phone/:phone')
  @ApiOperation({ summary: 'Get user by phone (Founder)' })
  findByPhone(@Param('phone') phone: string) {
    return this.usersService.findByPhone(phone);
  }

  @Roles('FOUNDER')
  @Get('by-telegram/:telegramId')
  @ApiOperation({ summary: 'Get user by Telegram ID (Founder)' })
  findByTelegramId(@Param('telegramId') telegramId: string) {
    return this.usersService.findByTelegramId(telegramId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID' })
  findById(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.findById(id);
  }

  @RateLimit({ limit: 20, windowSec: 3600, bucket: 'profile-write' })
  @Patch(':id/profile')
  @ApiOperation({ summary: 'Profilni tahrirlash (ism, familiya, tug‘ilgan sana, jins)' })
  updateProfile(@Param('id') id: string, @Body() dto: UpdateProfileDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.updateProfile(id, dto);
  }

  @Patch(':id/gender')
  @ApiOperation({ summary: 'Update user gender' })
  updateGender(@Param('id') id: string, @Body() dto: UpdateGenderDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.updateGender(id, dto.gender);
  }

  @Get(':id/appointments')
  @ApiOperation({ summary: 'Get user appointments' })
  getMyAppointments(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.getMyAppointments(id);
  }

  @Get(':id/diagnoses')
  @ApiOperation({ summary: 'Get user diagnoses' })
  getMyDiagnoses(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.getMyDiagnoses(id);
  }

  @Get(':id/prescriptions')
  @ApiOperation({ summary: 'Retseptlarim' })
  getMyPrescriptions(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.getMyPrescriptions(id);
  }

  @Get(':id/medical-documents')
  @ApiOperation({ summary: 'Analiz va hujjatlarim' })
  getMyDocuments(@Param('id') id: string, @Query('clinicId') clinicId: string | undefined, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.getMyDocuments(id, clinicId);
  }

  @Patch(':id/language')
  @ApiOperation({ summary: 'Tilni o‘zgartirish' })
  updateLanguage(@Param('id') id: string, @Body() dto: UpdateLanguageDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.updateLanguage(id, dto.language);
  }

  @Get(':id/notifications')
  @ApiOperation({ summary: 'Bildirishnomalar' })
  notifications(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.notifications(id);
  }

  @Patch(':id/notifications/:notificationId/read')
  @ApiOperation({ summary: 'Bildirishnomani o‘qilgan deb belgilash' })
  readNotification(@Param('id') id: string, @Param('notificationId') notificationId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.readNotification(id, notificationId);
  }

  @Get(':id/bees-plus/status')
  @ApiOperation({ summary: 'Bee’s Plus obunasi holati' })
  beesPlusStatus(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.beesPlusStatus(id);
  }

  @Get(':id/children-medical')
  @ApiOperation({ summary: 'Farzandlar ro‘yxati' })
  listChildren(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.listChildren(id);
  }

  @RateLimit({ limit: 30, windowSec: 3600, bucket: 'children-write' })
  @Post(':id/children')
  @ApiOperation({ summary: 'Farzand qo‘shish' })
  addChild(@Param('id') id: string, @Body() dto: CreateChildDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.addChild(id, dto);
  }

  @RateLimit({ limit: 30, windowSec: 3600, bucket: 'children-write' })
  @Patch(':id/children/:childId')
  @ApiOperation({ summary: 'Farzand ma’lumotini tahrirlash' })
  updateChild(@Param('id') id: string, @Param('childId') childId: string, @Body() dto: UpdateChildDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.updateChild(id, childId, dto);
  }

  @Delete(':id/children/:childId')
  @ApiOperation({ summary: 'Farzandni o‘chirish' })
  removeChild(@Param('id') id: string, @Param('childId') childId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.removeChild(id, childId);
  }

  @Put(':userId/appointments/:appointmentId/cancel')
  @ApiOperation({ summary: 'Cancel user appointment' })
  cancelAppointment(
    @Param('userId') userId: string,
    @Param('appointmentId') appointmentId: string,
    @CurrentActor() actor: Actor,
  ) {
    assertSelfUser(actor, userId);
    return this.usersService.cancelAppointment(userId, appointmentId);
  }
}
