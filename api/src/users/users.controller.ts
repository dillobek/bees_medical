import { Controller, Get, Post, Put, Patch, Delete, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateGenderDto } from './dto/update-gender.dto';
import { CreateChildDto } from './dto/create-child.dto';
import {
  Actor,
  CurrentActor,
  Public,
  RateLimit,
  Roles,
  TelegramInitDataDto,
  assertSelfUser,
} from '../common/security';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@Roles('USER', 'FOUNDER')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Public()
  @RateLimit({ limit: 30, windowSec: 10 * 60, bucket: 'user-auth' })
  @Post('auth/telegram')
  @ApiOperation({ summary: 'Login via signed Telegram WebApp initData' })
  authTelegram(@Body() dto: TelegramInitDataDto) {
    return this.usersService.authByTelegram(dto.initData);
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

  @Get(':id/children-medical')
  @ApiOperation({ summary: 'Farzandlar ro‘yxati' })
  listChildren(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.listChildren(id);
  }

  @RateLimit({ limit: 30, windowSec: 60 * 60, bucket: 'children-write' })
  @Post(':id/children')
  @ApiOperation({ summary: 'Farzand qo‘shish' })
  addChild(@Param('id') id: string, @Body() dto: CreateChildDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.usersService.addChild(id, dto);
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
