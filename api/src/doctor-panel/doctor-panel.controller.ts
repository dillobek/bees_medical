import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  Actor,
  CurrentActor,
  LoginDto,
  PasswordResetRequestDto,
  PasswordResetVerifyDto,
  Public,
  RateLimit,
  Roles,
  VerifyOtpDto,
  TelegramInitDataDto,
  assertSelfDoctor,
} from '../common/security';
import { DoctorScheduleDto, DoctorSettingsDto } from './dto/doctor-settings.dto';
import { DoctorPanelService } from './doctor-panel.service';
import { QueueCallService } from './queue-call.service';
import { QueueCallNumberDto } from './dto/queue-call.dto';
import { CreateManualAppointmentDto } from './dto/create-manual-appointment.dto';
import { CreateTimeoffDto } from './dto/create-timeoff.dto';
import { UpdateAppointmentStatusDto } from './dto/update-appointment-status.dto';

function parseDay(value: string): number {
  const day = Number(value);
  if (!Number.isInteger(day) || day < 0 || day > 6) throw new BadRequestException('Hafta kuni 0–6 oralig‘ida bo‘lishi kerak');
  return day;
}

@ApiTags('Doctor Panel')
@ApiBearerAuth()
@Controller('doctor-panel')
@Roles('DOCTOR', 'FOUNDER')
export class DoctorPanelController {
  constructor(
    private readonly doctorPanelService: DoctorPanelService,
    private readonly queueCall: QueueCallService,
  ) {}

  // ─── Auth ───────────────────────────────────────────

  @Public()
  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'login' })
  @Post('login')
  @ApiOperation({ summary: 'Doctor login' })
  login(@Body() body: LoginDto) {
    return this.doctorPanelService.login(body.username ?? body.phone ?? '', body.password);
  }

  @Public()
  @RateLimit({ limit: 20, windowSec: 15 * 60, bucket: 'doctor-tg-login' })
  @Post('login/telegram')
  @ApiOperation({ summary: 'Doctor login inside Telegram Mini App (signed initData)' })
  loginWithTelegram(@Body() body: TelegramInitDataDto) {
    return this.doctorPanelService.loginWithTelegram(body.initData);
  }

  @Roles('USER', 'DOCTOR', 'FOUNDER')
  @Get('by-telegram/:telegramId')
  @ApiOperation({ summary: 'Is this Telegram account linked to an active doctor?' })
  byTelegram(@Param('telegramId') telegramId: string, @CurrentActor() actor: Actor) {
    // Bemor faqat o'z Telegram ID sini tekshira oladi.
    if (actor.role === 'USER' && actor.tg !== telegramId) return { doctor: null };
    return this.doctorPanelService.findActiveByTelegram(telegramId);
  }

  @Public()
  @RateLimit({ limit: 15, windowSec: 15 * 60, bucket: 'otp-verify' })
  @Post('login/verify-otp')
  @ApiOperation({ summary: 'Verify doctor Telegram login code' })
  verifyLoginOtp(@Body() body: VerifyOtpDto) {
    return this.doctorPanelService.verifyLoginOtp(body.challengeId, body.code);
  }

  @Public()
  @RateLimit({ limit: 5, windowSec: 15 * 60, bucket: 'password-reset' })
  @Post('password-reset/request')
  @ApiOperation({ summary: 'Request a doctor password reset code' })
  requestPasswordReset(@Body() body: PasswordResetRequestDto) {
    return this.doctorPanelService.requestPasswordReset(body.username ?? body.phone ?? '');
  }

  @Public()
  @RateLimit({ limit: 15, windowSec: 15 * 60, bucket: 'otp-verify' })
  @Post('password-reset/verify')
  @ApiOperation({ summary: 'Reset a doctor password with Telegram OTP' })
  resetPassword(@Body() body: PasswordResetVerifyDto) {
    return this.doctorPanelService.resetPassword(body.challengeId, body.code, body.newPassword);
  }

  // ─── Appointments ───────────────────────────────────

  @Get(':doctorId/appointments')
  @ApiOperation({ summary: 'Get doctor appointments' })
  getMyAppointments(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Query('date') date?: string,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.getMyAppointments(doctorId, date);
  }

  @Put(':doctorId/appointments/:appointmentId/status')
  @ApiOperation({ summary: 'Update appointment status (accept/complete/cancel)' })
  updateAppointmentStatus(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Param('appointmentId') appointmentId: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.updateAppointmentStatus(
      doctorId,
      appointmentId,
      dto,
    );
  }

  @Put(':doctorId/appointments/:appointmentId/cancel')
  @ApiOperation({ summary: 'Cancel appointment' })
  cancelAppointment(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Param('appointmentId') appointmentId: string,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.cancelAppointment(doctorId, appointmentId);
  }

  // ─── Navbatni chaqirish (Telegram guruh + bemorga) ──

  @RateLimit({ limit: 60, windowSec: 60, bucket: 'queue-call' })
  @Post(':doctorId/appointments/:appointmentId/call')
  @ApiOperation({ summary: 'Navbatni chaqirish: guruhga va bemorga Telegram xabar' })
  callAppointment(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Param('appointmentId') appointmentId: string,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.call(doctorId, appointmentId);
  }

  @RateLimit({ limit: 60, windowSec: 60, bucket: 'queue-call' })
  @Post(':doctorId/queue/next')
  @ApiOperation({ summary: 'Keyingi raqamni chaqirish (oxirgi chaqirilgan + 1)' })
  callNext(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.callNext(doctorId);
  }

  @Get(':doctorId/queue/state')
  @ApiOperation({ summary: 'Bugungi elektron navbat holati (1–100)' })
  queueState(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.state(doctorId);
  }

  @RateLimit({ limit: 60, windowSec: 60, bucket: 'queue-call' })
  @Post(':doctorId/queue/call')
  @ApiOperation({ summary: 'Tanlangan raqamni chaqirish (1–100)' })
  callNumber(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor, @Body() dto: QueueCallNumberDto) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.callNumber(doctorId, dto.number);
  }

  @Get(':doctorId/queue/follow')
  @ApiOperation({ summary: 'Jonli navbat havolasi va QR kod (bemorlar bot orqali kuzatadi)' })
  queueFollow(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.followInfo(doctorId);
  }

  @Post(':doctorId/queue/reset')
  @ApiOperation({ summary: 'Bugungi tartibni 1 dan boshlash' })
  resetQueue(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.resetState(doctorId);
  }

  @Get(':doctorId/queue-group')
  @ApiOperation({ summary: 'Navbat guruhi ulanganmi' })
  getQueueGroup(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.getGroup(doctorId);
  }

  @RateLimit({ limit: 10, windowSec: 15 * 60, bucket: 'queue-group-link' })
  @Post(':doctorId/queue-group/link')
  @ApiOperation({ summary: 'Telegram guruhni ulash uchun bir martalik havola' })
  linkQueueGroup(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.createLink(doctorId);
  }

  @RateLimit({ limit: 5, windowSec: 60, bucket: 'queue-group-test' })
  @Post(':doctorId/queue-group/test')
  @ApiOperation({ summary: 'Guruhga sinov xabari' })
  testQueueGroup(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.testGroup(doctorId);
  }

  @Delete(':doctorId/queue-group')
  @ApiOperation({ summary: 'Navbat guruhini uzish' })
  unlinkQueueGroup(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.queueCall.unlink(doctorId);
  }

  // ─── Manual Appointment ─────────────────────────────

  @Post(':doctorId/appointments/manual')
  @ApiOperation({ summary: 'Add patient manually' })
  createManualAppointment(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Body() dto: CreateManualAppointmentDto,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.createManualAppointment(doctorId, dto);
  }

  // ─── Schedule ───────────────────────────────────────

  @Get(':doctorId/schedule')
  @ApiOperation({ summary: 'Get doctor schedule' })
  getSchedule(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.getSchedule(doctorId);
  }

  @Put(':doctorId/schedule/:dayOfWeek')
  @ApiOperation({ summary: 'Set schedule for a day' })
  upsertSchedule(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Param('dayOfWeek') dayOfWeek: string,
    @Body() body: DoctorScheduleDto,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.upsertSchedule(
      doctorId,
      parseDay(dayOfWeek),
      body.startTime,
      body.endTime,
    );
  }

  @Delete(':doctorId/schedule/:dayOfWeek')
  @ApiOperation({ summary: 'Remove schedule for a day' })
  deleteScheduleDay(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Param('dayOfWeek') dayOfWeek: string,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.deleteScheduleDay(
      doctorId,
      parseDay(dayOfWeek),
    );
  }

  // ─── Time Off ───────────────────────────────────────

  @Get(':doctorId/timeoffs')
  @ApiOperation({ summary: 'Get doctor time offs' })
  getTimeOffs(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.getTimeOffs(doctorId);
  }

  @Post(':doctorId/timeoffs')
  @ApiOperation({ summary: 'Create time off' })
  createTimeOff(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Body() dto: CreateTimeoffDto,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.createTimeOff(doctorId, dto);
  }

  @Delete(':doctorId/timeoffs/:timeOffId')
  @ApiOperation({ summary: 'Delete time off' })
  deleteTimeOff(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Param('timeOffId') timeOffId: string,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.deleteTimeOff(doctorId, timeOffId);
  }

  // ─── Settings ───────────────────────────────────────

  @Get(':doctorId/settings')
  @ApiOperation({ summary: 'Get doctor settings (price, avgServiceMin)' })
  getSettings(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.getSettings(doctorId);
  }

  @Put(':doctorId/settings')
  @ApiOperation({ summary: 'Update doctor settings' })
  updateSettings(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Body() body: DoctorSettingsDto,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.updateSettings(doctorId, body);
  }

  // ─── Available Slots ────────────────────────────────

  @Get(':doctorId/slots')
  @ApiOperation({ summary: 'Get available slots for a date' })
  getAvailableSlots(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Query('date') date: string,
  ) {
    assertSelfDoctor(actor, doctorId);
    return this.doctorPanelService.getAvailableSlots(doctorId, date);
  }
}
