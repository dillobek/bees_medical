import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/security';
import { InternalBotService } from './internal-bot.service';
import { BotCreateAppointmentDto, BotCrmLinkDto, BotLanguageDto, BotPayDto, BotQueueFollowDto, BotQueueGroupLinkDto, BotRealNameDto, BotRegisterUserDto } from './internal-bot.dto';

/**
 * Faqat bot kaliti (API_KEY_BOT) bilan kelgan so'rovlar o'tadi.
 * Kalitlar sozlanmagan development rejimida ham bu endpointlar yopiq qoladi.
 */
@Injectable()
export class BotClientGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    if (req.apiClient !== 'bot') throw new ForbiddenException('Faqat bot servisi uchun');
    return true;
  }
}

@ApiTags('Internal: Bot')
@ApiSecurity('api-key')
@Controller('internal/bot')
// JWT talab qilinmaydi — bot o'zini API kaliti bilan tanitadi.
@Public()
@UseGuards(BotClientGuard)
export class InternalBotController {
  constructor(private readonly service: InternalBotService) {}

  @Get('users/:telegramId')
  @ApiOperation({ summary: 'Telegram ID bo‘yicha foydalanuvchi' })
  findUser(@Param('telegramId') telegramId: string) {
    return this.service.findUser(telegramId);
  }

  @Post('users')
  @ApiOperation({ summary: 'Bot orqali ro‘yxatdan o‘tish (kontakt ulashilgandan keyin)' })
  register(@Body() dto: BotRegisterUserDto) {
    return this.service.registerUser(dto);
  }

  @Patch('users/:telegramId/language')
  @ApiOperation({ summary: 'Foydalanuvchi tilini o‘zgartirish' })
  setLanguage(@Param('telegramId') telegramId: string, @Body() dto: BotLanguageDto) {
    return this.service.setLanguage(telegramId, dto.language);
  }

  @Patch('users/:telegramId/real-name')
  @ApiOperation({ summary: 'Foydalanuvchi kiritgan haqiqiy ism-familiyani saqlash' })
  setRealName(@Param('telegramId') telegramId: string, @Body() dto: BotRealNameDto) {
    return this.service.setRealName(telegramId, dto);
  }

  @Get('users/:telegramId/appointments')
  @ApiOperation({ summary: 'Foydalanuvchi navbatlari (oxirgi 10 ta)' })
  appointments(@Param('telegramId') telegramId: string) {
    return this.service.userAppointments(telegramId);
  }

  @Get('users/:telegramId/payment-options')
  @ApiOperation({ summary: 'Navbat to‘lovi imkoniyatlari (narx, BeCoin, Click, klinikada)' })
  paymentOptions(@Param('telegramId') telegramId: string, @Query('doctorId') doctorId: string) {
    return this.service.paymentOptions(telegramId, String(doctorId || ''));
  }

  @Post('users/:telegramId/appointments/:appointmentId/pay')
  @ApiOperation({ summary: 'Navbatni BeCoin bilan to‘lash yoki Click havolasini olish' })
  pay(@Param('telegramId') telegramId: string, @Param('appointmentId') appointmentId: string, @Body() dto: BotPayDto) {
    return this.service.payAppointment(telegramId, appointmentId, dto.method);
  }

  @Get('users/:telegramId/appointments/:appointmentId/live')
  @ApiOperation({ summary: 'Jonli navbat: oldinda nechta bemor bor, taxminiy kutish' })
  live(@Param('telegramId') telegramId: string, @Param('appointmentId') appointmentId: string) {
    return this.service.liveQueue(telegramId, appointmentId);
  }

  @Post('users/:telegramId/appointments/:appointmentId/cancel')
  @ApiOperation({ summary: 'Foydalanuvchi o‘z navbatini bekor qiladi' })
  cancel(@Param('telegramId') telegramId: string, @Param('appointmentId') appointmentId: string) {
    return this.service.cancelAppointment(telegramId, appointmentId);
  }

  @Get('users/:telegramId/diagnoses')
  @ApiOperation({ summary: 'Foydalanuvchi tashxislari (oxirgi 10 ta)' })
  diagnoses(@Param('telegramId') telegramId: string) {
    return this.service.userDiagnoses(telegramId);
  }

  @Get('regions')
  regions() {
    return this.service.regions();
  }

  @Get('regions/:regionId/clinics')
  clinics(@Param('regionId') regionId: string) {
    return this.service.clinicsByRegion(regionId);
  }

  @Get('clinics/:clinicId/specialties')
  specialties(@Param('clinicId') clinicId: string) {
    return this.service.specialtiesByClinic(clinicId);
  }

  @Get('clinics/:clinicId/doctors')
  doctors(@Param('clinicId') clinicId: string, @Query('specialtyId') specialtyId?: string) {
    return this.service.doctorsByClinic(clinicId, specialtyId);
  }

  @Get('doctors/:doctorId')
  doctor(@Param('doctorId') doctorId: string) {
    return this.service.doctor(doctorId);
  }

  @Get('doctors/:doctorId/slots')
  slots(@Param('doctorId') doctorId: string, @Query('date') date: string) {
    return this.service.freeSlots(doctorId, date);
  }

  @Post('appointments')
  @ApiOperation({ summary: 'Bot orqali navbat olish' })
  createAppointment(@Body() dto: BotCreateAppointmentDto) {
    return this.service.createAppointment(dto);
  }

  @Post('crm-link')
  @ApiOperation({ summary: 'Klinika CRM kabinetini Telegramga bog‘lash' })
  crmLink(@Body() dto: BotCrmLinkDto) {
    return this.service.linkCrmAccount(dto);
  }

  @Post('queue-group-link')
  @ApiOperation({ summary: 'Shifokor navbat guruhini Telegram guruhga bog‘lash' })
  queueGroupLink(@Body() dto: BotQueueGroupLinkDto) {
    return this.service.linkQueueGroup(dto);
  }

  @Post('queue-follow')
  @ApiOperation({ summary: 'Shifokorning jonli navbatini bot orqali kuzatish (ixtiyoriy: qo‘ldagi raqam)' })
  queueFollow(@Body() dto: BotQueueFollowDto) {
    return this.service.followQueue(dto.doctorId, dto.chatId, dto.ticket);
  }

  @Post('queue-unfollow')
  @ApiOperation({ summary: 'Jonli navbat kuzatuvini to‘xtatish' })
  queueUnfollow(@Body() dto: BotQueueFollowDto) {
    return this.service.unfollowQueue(dto.doctorId, dto.chatId);
  }
}
