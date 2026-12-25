import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Actor, CurrentActor, Public, Roles } from '../common/security';
import { ADMIN_PURCHASE_STATUSES, BeesPlusService } from './bees-plus.service';
import { InsuranceService } from '../plans/insurance.service';
import { perMonth, PLUS_TERMS } from '../plans/plus-pricing.service';

export class PlanDto {
  @IsOptional() @IsString() @MaxLength(64) clinicId?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) nameUz?: string;
  @IsOptional() @IsString() @MaxLength(120) nameRu?: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionUz?: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionRu?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1000) @Max(100_000_000) pricePerPerson?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) minPersons?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) maxPersons?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) durationMonths?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class TierDto {
  @Type(() => Number) @IsIn([...PLUS_TERMS]) months: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) price: number;
  @IsBoolean() active: boolean;
}

export class TiersDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => TierDto) tiers: TierDto[];
}

export class PeriodDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(-36) @Max(36) addMonths?: number;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

export class PurchaseStatusDto {
  @IsIn([...ADMIN_PURCHASE_STATUSES]) status: string;
  @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

export class ReplyDto {
  @IsString() @MinLength(1) @MaxLength(4000) message: string;
}

export class ChatStatusDto {
  @IsIn(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']) status: string;
}

/** Bee's Plus paneli — faqat founder. */
@ApiTags("Bee's Plus panel")
@ApiBearerAuth()
@Controller('admin/bees-plus')
@Roles('FOUNDER', 'PLUS_ADMIN')
export class BeesPlusAdminController {
  constructor(private readonly plus: BeesPlusService, private readonly insurance: InsuranceService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Umumiy ko‘rsatkichlar' })
  overview() {
    return this.plus.overview();
  }

  @Get('tiers')
  @ApiOperation({ summary: 'Muddat narxlari: 1, 3, 6, 12 oy (bir kishi uchun, butun muddatga)' })
  tiers() {
    return this.plus.tiers();
  }

  @Put('tiers')
  @ApiOperation({ summary: 'Muddat narxlarini saqlash — ilovalar darhol yangi narxni ko‘radi' })
  saveTiers(@Body() dto: TiersDto) {
    return this.plus.saveTiers(dto.tiers);
  }

  @Patch('purchases/:id/period')
  @ApiOperation({ summary: 'Obuna muddatini uzaytirish/qisqartirish yoki tugash sanasini belgilash' })
  setPeriod(@Param('id') id: string, @Body() dto: PeriodDto) {
    return this.plus.setPurchasePeriod(id, dto);
  }

  @Get('plans')
  plans() {
    return this.plus.plans();
  }

  @Post('plans')
  @ApiOperation({ summary: 'Yangi paket' })
  createPlan(@Body() dto: PlanDto) {
    return this.plus.createPlan(dto);
  }

  @Patch('plans/:id')
  @ApiOperation({ summary: 'Paket narxi/nomi/faolligini o‘zgartirish' })
  updatePlan(@Param('id') id: string, @Body() dto: PlanDto) {
    return this.plus.updatePlan(id, dto);
  }

  @Get('purchases')
  purchases(@Query('q') q?: string, @Query('status') status?: string) {
    return this.plus.purchases(q, status);
  }

  @ApiOperation({ summary: 'Naqd to‘lov qabul qilindi — to‘lov yoziladi, obuna faollashadi' })
  @Post('purchases/:id/cash-paid')
  confirmCash(@Param('id') id: string) {
    return this.insurance.confirmCash(id);
  }

  @Patch('purchases/:id/status')
  setPurchaseStatus(@Param('id') id: string, @Body() dto: PurchaseStatusDto) {
    return this.plus.setPurchaseStatus(id, dto.status, dto.comment);
  }

  @Get('chats')
  chats(@Query('status') status?: string) {
    return this.plus.chats(status);
  }

  @Post('chats/:id/reply')
  reply(@Param('id') id: string, @Body() dto: ReplyDto, @CurrentActor() actor: Actor) {
    return this.plus.reply(actor.sub, id, dto.message);
  }

  @Patch('chats/:id/status')
  setChatStatus(@Param('id') id: string, @Body() dto: ChatStatusDto) {
    return this.plus.setChatStatus(id, dto.status);
  }

  @Get('appointments')
  appointments(@Query('scope') scope?: string) {
    return this.plus.appointments(scope === 'past' ? 'past' : 'upcoming');
  }

  @Get('payments')
  payments(@Query('status') status?: string) {
    return this.plus.payments(status);
  }
}

/** Ilovalar uchun ochiq: Bee's Plus'ning joriy narxi (adminkada o'zgartiriladi). */
@ApiTags("Bee's Plus")
@Controller('bees-plus')
export class BeesPlusPublicController {
  constructor(private readonly plus: BeesPlusService) {}

  @Public()
  @Get('pricing')
  @ApiOperation({ summary: 'Joriy narxlar: sotuvdagi muddatlar (1/3/6/12 oy) va oylik narx' })
  async pricing() {
    const [plan, all] = await Promise.all([this.plus.currentPlan(), this.plus.tiers()]);
    const active = plan ? all.filter((t) => t.active && t.price > 0) : [];
    return {
      available: Boolean(plan) && active.length > 0,
      planId: plan?.id ?? null,
      // Eski ilova versiyalari uchun: eng qisqa muddatning oylik narxi.
      pricePerPerson: perMonth(active),
      tiers: active.map((t) => ({ months: t.months, price: t.price, perMonth: Math.round(t.price / t.months) })),
      durationMonths: active[0]?.months ?? null,
      minPersons: plan?.minPersons ?? null,
      maxPersons: plan?.maxPersons ?? null,
    };
  }
}
