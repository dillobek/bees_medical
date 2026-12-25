import { BadRequestException, Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Actor, CurrentActor, RateLimit, Roles } from '../common/security';
import { ClickCardService, ClickCharge } from '../billing/click-card.service';
import { ClickService } from '../billing/click.service';
import { DoctorSubscriptionsService } from './doctor-subscriptions.service';
import { InsuranceService } from './insurance.service';

export class CardTokenRequestDto {
  @IsString() @Matches(/^[\d ]{16,19}$/, { message: 'Karta raqami noto‘g‘ri' }) cardNumber: string;
  @IsString() @Matches(/^(0[1-9]|1[0-2])\d{2}$/, { message: 'Amal qilish muddati MMYY ko‘rinishida' }) expireDate: string;
}

export class CardTokenVerifyDto {
  @IsString() @MaxLength(64) cardToken: string;
  @IsString() @Matches(/^\d{4,6}$/, { message: 'SMS kod noto‘g‘ri' }) smsCode: string;
}

export const CARD_TARGETS = ['appointment', 'topup', 'insurance', 'doctor-subscription'] as const;

export class CardPayDto {
  @IsString() @MaxLength(64) cardToken: string;
  @IsIn(CARD_TARGETS) target: (typeof CARD_TARGETS)[number];
  /** appointment: navbat id; insurance: paymentId yoki purchaseId; doctor-subscription: obuna id. */
  @IsOptional() @IsString() @MaxLength(64) id?: string;
  @IsOptional() @IsString() @MaxLength(64) purchaseId?: string;
  /** Faqat topup uchun. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1000) @Max(10_000_000) amount?: number;
}

/**
 * Ilova va webapp ichida Click karta orqali to'lov (Click saytiga yo'naltirmasdan).
 * Summa har doim serverda, to'lanadigan narsadan hisoblanadi — mijoz yuborgan summa ishlatilmaydi
 * (faqat BeCoin to'ldirishda summani foydalanuvchi o'zi tanlaydi).
 */
@ApiTags('Billing')
@ApiBearerAuth()
@Controller('click/card')
@Roles('USER')
export class ClickCardController {
  constructor(
    private readonly card: ClickCardService,
    private readonly click: ClickService,
    private readonly insurance: InsuranceService,
    private readonly subs: DoctorSubscriptionsService,
  ) {}

  @Get('status')
  async status() {
    return { enabled: await this.card.enabled() };
  }

  @ApiOperation({ summary: 'Karta raqamini yuborish — Click kartaga bog‘langan raqamga SMS kod yuboradi' })
  @RateLimit({ limit: 10, windowSec: 3600, bucket: 'click-card-request' })
  @Post('request')
  @HttpCode(200)
  request(@Body() dto: CardTokenRequestDto, @CurrentActor() actor: Actor) {
    return this.card.requestToken(actor.sub, dto.cardNumber, dto.expireDate);
  }

  @ApiOperation({ summary: 'SMS kodni tasdiqlash' })
  @RateLimit({ limit: 20, windowSec: 3600, bucket: 'click-card-verify' })
  @Post('verify')
  @HttpCode(200)
  verify(@Body() dto: CardTokenVerifyDto, @CurrentActor() actor: Actor) {
    return this.card.verifyToken(actor.sub, dto.cardToken, dto.smsCode);
  }

  @ApiOperation({ summary: 'Tasdiqlangan karta bilan to‘lash' })
  @RateLimit({ limit: 20, windowSec: 3600, bucket: 'click-card-pay' })
  @Post('pay')
  @HttpCode(200)
  async pay(@Body() dto: CardPayDto, @CurrentActor() actor: Actor) {
    const charge = await this.charge(actor.sub, dto);
    return { data: await this.card.pay(actor.sub, dto.cardToken, charge) };
  }

  private async charge(userId: string, dto: CardPayDto): Promise<ClickCharge> {
    switch (dto.target) {
      case 'appointment':
        if (!dto.id) throw new BadRequestException('Navbat id kerak');
        return this.click.appointmentCharge(userId, dto.id);
      case 'topup':
        if (!dto.amount) throw new BadRequestException('Summa kerak');
        return this.click.topupCharge(userId, dto.amount);
      case 'insurance':
        if (!dto.id && !dto.purchaseId) throw new BadRequestException('purchaseId yoki paymentId kerak');
        return this.insurance.clickCharge(userId, { paymentId: dto.id, purchaseId: dto.purchaseId });
      case 'doctor-subscription':
        if (!dto.id) throw new BadRequestException('Obuna id kerak');
        return this.subs.clickCharge(userId, dto.id);
    }
  }
}
