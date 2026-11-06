import { Body, Controller, Get, HttpCode, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Actor, CurrentActor, Public, RateLimit, Roles, assertSelfUser } from '../common/security';
import { BillingService } from './billing.service';
import { ClickService } from './click.service';
import { SettingsService } from './settings.service';
import { WalletService } from './wallet.service';
import { BeCoinPayDto, ClickAppointmentDto, ClickTopupDto, UpdateClickSettingsDto } from './dto/billing.dto';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller()
@Roles('USER', 'FOUNDER')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly wallet: WalletService,
    private readonly click: ClickService,
  ) {}

  @Get('appointments/policy/:userId')
  @ApiOperation({ summary: "Navbat siyosati: 'borganda to'lash' imkoniyati va ruxsat etilgan sanalar" })
  policy(@Param('userId') userId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.billing.policy(userId);
  }

  @Get('users/:id/becoin')
  @ApiOperation({ summary: 'BeCoin hamyoni' })
  walletSummary(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.wallet.summary(id);
  }

  @RateLimit({ limit: 20, windowSec: 3600, bucket: 'becoin-pay' })
  @Post('users/:id/becoin/pay')
  @ApiOperation({ summary: 'Navbatni BeCoin bilan to‘lash' })
  payWithBeCoin(@Param('id') id: string, @Body() dto: BeCoinPayDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.billing.payAppointmentWithBeCoin(id, dto.appointmentId);
  }

  @RateLimit({ limit: 20, windowSec: 3600, bucket: 'click-create' })
  @Post('click/becoin-payment')
  @ApiOperation({ summary: 'BeCoin hamyonini Click orqali to‘ldirish' })
  topup(@Body() dto: ClickTopupDto, @CurrentActor() actor: Actor) {
    return this.click.createTopup(actor.role === 'USER' ? actor.sub : dto.userId || actor.sub, dto.amount, dto.returnUrl);
  }

  @RateLimit({ limit: 20, windowSec: 3600, bucket: 'click-create' })
  @Post('click/appointment-payment')
  @ApiOperation({ summary: 'Navbat uchun Click havolasi' })
  appointmentPayment(@Body() dto: ClickAppointmentDto, @CurrentActor() actor: Actor) {
    return this.click.createForAppointment(actor.role === 'USER' ? actor.sub : dto.userId || actor.sub, dto.appointmentId, dto.returnUrl);
  }

  @Public()
  @HttpCode(200)
  @Post('click/prepare')
  @ApiOperation({ summary: 'Click SHOP API: prepare' })
  prepare(@Req() req: Request) {
    return this.click.prepare((req.body || {}) as Record<string, any>);
  }

  @Public()
  @HttpCode(200)
  @Post('click/complete')
  @ApiOperation({ summary: 'Click SHOP API: complete' })
  complete(@Req() req: Request) {
    return this.click.complete((req.body || {}) as Record<string, any>);
  }
}

@ApiTags('Admin settings')
@ApiBearerAuth()
@Controller('admin/settings')
@Roles('FOUNDER')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('click')
  getClick() {
    return this.settings.clickPublicView();
  }

  @Put('click')
  updateClick(@Body() dto: UpdateClickSettingsDto) {
    return this.settings.updateClick(dto);
  }
}
