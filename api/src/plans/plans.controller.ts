import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { Actor, CurrentActor, Public, RateLimit, Roles, assertSelfUser } from '../common/security';
import { DoctorSubscriptionsService } from './doctor-subscriptions.service';
import { InsuranceService } from './insurance.service';

class MemberDto {
  @IsString() @MaxLength(100) firstName: string;
  @IsString() @MaxLength(100) lastName: string;
  @IsOptional() @IsString() @MaxLength(100) fatherName?: string;
  @IsString() @Matches(/^\d{14}$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' }) pnfl: string;
  @IsOptional() @IsString() @MaxLength(30) relation?: string;
}

export class PurchaseDto {
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @IsString() @MaxLength(100) holderFirstName: string;
  @IsString() @MaxLength(100) holderLastName: string;
  @IsString() @MaxLength(30) holderPhone: string;
  @IsString() @Matches(/^\d{14}$/, { message: 'JSHSHIR 14 ta raqam bo‘lishi kerak' }) holderPnfl: string;
  @IsOptional() @IsString() @MaxLength(12) passportSeries?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) numberOfPersons?: number;
  @IsOptional() @Type(() => Number) @IsIn([1, 3, 6, 12], { message: 'Muddat 1, 3, 6 yoki 12 oy bo‘lishi kerak' }) durationMonths?: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => MemberDto) members: MemberDto[];
}

export class UserRefDto {
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
}

export class InsuranceClickDto {
  @IsOptional() @IsString() @MaxLength(64) purchaseId?: string;
  @IsOptional() @IsString() @MaxLength(64) paymentId?: string;
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'] }) @MaxLength(500) returnUrl?: string;
}

export class DoctorSubClickDto {
  @IsString() @MaxLength(64) subscriptionId: string;
  @IsOptional() @IsString() @MaxLength(64) paymentId?: string;
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'] }) @MaxLength(500) returnUrl?: string;
}

export class PurchaseStatusDto {
  @IsString() @MaxLength(40) status: string;
  @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

/** Token egasi bemor bo'lsa — o'zi; founder bo'lsa — so'rovdagi userId. */
function who(actor: Actor, userId?: string) {
  if (actor?.role === 'USER') {
    if (userId && userId !== actor.sub) assertSelfUser(actor, userId);
    return actor.sub;
  }
  if (!userId) throw new BadRequestException('userId kerak');
  assertSelfUser(actor, userId);
  return userId;
}

@ApiTags("Bee's Plus")
@ApiBearerAuth()
@Controller()
@Roles('USER', 'FOUNDER')
export class PlansController {
  constructor(
    private readonly insurance: InsuranceService,
    private readonly subs: DoctorSubscriptionsService,
  ) {}

  // ─── Bee's Plus ──────────────────────────────────────

  @Public()
  @Get('clinic-insurance/plans')
  plans() {
    return this.insurance.plans();
  }

  @RateLimit({ limit: 20, windowSec: 60 * 60, bucket: 'insurance-purchase' })
  @Post('clinic-insurance/plans/:planId/purchase')
  purchase(@Param('planId') planId: string, @Body() dto: PurchaseDto, @CurrentActor() actor: Actor) {
    return this.insurance.purchase(who(actor, dto.userId), planId, dto as any);
  }

  @Post('clinic-insurance/purchases/:id/pay-becoin')
  payInsurance(@Param('id') id: string, @Body() dto: UserRefDto, @CurrentActor() actor: Actor) {
    return this.insurance.payWithBeCoin(who(actor, dto.userId), id);
  }

  @RateLimit({ limit: 20, windowSec: 60 * 60, bucket: 'insurance-cash' })
  @Post('clinic-insurance/purchases/:id/pay-cash')
  payCash(@Param('id') id: string, @Body() dto: UserRefDto, @CurrentActor() actor: Actor) {
    return this.insurance.requestCash(who(actor, dto.userId), id);
  }

  @Get('clinic-insurance/purchases/my/:userId')
  myPurchases(@Param('userId') userId: string, @CurrentActor() actor: Actor) {
    return this.insurance.myPurchases(who(actor, userId));
  }

  @Get('clinic-insurance/payments/my/:userId')
  myPayments(@Param('userId') userId: string, @Query('page') page: string, @Query('limit') limit: string, @CurrentActor() actor: Actor) {
    return this.insurance.myPayments(who(actor, userId), Number(page) || 1, Number(limit) || 10);
  }

  @Patch('clinic-insurance/purchases/:id/status')
  userStatus(@Param('id') id: string, @Body() dto: PurchaseStatusDto, @CurrentActor() actor: Actor) {
    return this.insurance.userUpdateStatus(who(actor), id, dto.status);
  }

  @RateLimit({ limit: 30, windowSec: 10 * 60, bucket: 'click-create' })
  @Post('click/insurance-payment')
  insuranceClick(@Body() dto: InsuranceClickDto, @CurrentActor() actor: Actor) {
    return this.insurance.clickLink(who(actor, dto.userId), { purchaseId: dto.purchaseId, paymentId: dto.paymentId }, dto.returnUrl);
  }

  // ─── Shaxsiy shifokor obunasi ─────────────────────────

  @Get('doctor-subscriptions/offerings/:userId')
  offerings(@Param('userId') userId: string, @CurrentActor() actor: Actor) {
    return this.subs.offerings(who(actor, userId));
  }

  @Get('doctor-subscriptions/my/:userId')
  mine(@Param('userId') userId: string, @CurrentActor() actor: Actor) {
    return this.subs.mine(who(actor, userId));
  }

  @RateLimit({ limit: 30, windowSec: 60 * 60, bucket: 'doctor-subscribe' })
  @Post('doctor-subscriptions/subscribe/:doctorId')
  subscribe(@Param('doctorId') doctorId: string, @Body() dto: UserRefDto, @CurrentActor() actor: Actor) {
    return this.subs.subscribe(who(actor, dto.userId), doctorId);
  }

  @Post('doctor-subscriptions/:id/pay-becoin')
  paySub(@Param('id') id: string, @Body() dto: UserRefDto, @CurrentActor() actor: Actor) {
    return this.subs.payWithBeCoin(who(actor, dto.userId), id);
  }

  @RateLimit({ limit: 30, windowSec: 10 * 60, bucket: 'click-create' })
  @Post('click/doctor-subscription-payment')
  subClick(@Body() dto: DoctorSubClickDto, @CurrentActor() actor: Actor) {
    return this.subs.clickLink(who(actor, dto.userId), dto.subscriptionId, dto.returnUrl);
  }
}
