import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Actor, CurrentActor, Public, Roles } from '../common/security';
import { ADMIN_PURCHASE_STATUSES, BeesPlusService } from './bees-plus.service';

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
@Roles('FOUNDER')
export class BeesPlusAdminController {
  constructor(private readonly plus: BeesPlusService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Umumiy ko‘rsatkichlar' })
  overview() {
    return this.plus.overview();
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
  @ApiOperation({ summary: 'Joriy narx (bir kishi uchun, oyiga)' })
  async pricing() {
    const plan = await this.plus.currentPlan();
    return {
      available: Boolean(plan),
      planId: plan?.id ?? null,
      pricePerPerson: plan?.pricePerPerson ?? null,
      durationMonths: plan?.durationMonths ?? null,
      minPersons: plan?.minPersons ?? null,
      maxPersons: plan?.maxPersons ?? null,
    };
  }
}
