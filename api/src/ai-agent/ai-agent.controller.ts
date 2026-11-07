import { BadRequestException, Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../common/prisma.service';
import { Actor, CurrentActor, RateLimit, Roles, assertSelfDoctor } from '../common/security';

export class RenameAgentDto {
  @IsString() @MinLength(2) @MaxLength(40) agentName: string;
}

/** Shifokorning AI yordamchisi (Jarvis) — ariza va holat. Faollashtirishni founder qiladi. */
@ApiTags('AI agent')
@ApiBearerAuth()
@Controller('ai-agent/doctor')
@Roles('DOCTOR', 'FOUNDER')
export class AiAgentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':doctorId')
  async get(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return (await this.prisma.ai_agent_subscriptions.findUnique({ where: { doctorId } })) ?? null;
  }

  @RateLimit({ limit: 5, windowSec: 60 * 60, bucket: 'ai-apply' })
  @Post(':doctorId/apply')
  async apply(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    const existing = await this.prisma.ai_agent_subscriptions.findUnique({ where: { doctorId } });
    if (existing && existing.status !== 'REJECTED' && existing.status !== 'DISABLED') return existing;
    return this.prisma.ai_agent_subscriptions.upsert({
      where: { doctorId },
      create: { doctorId, status: 'PENDING' },
      update: { status: 'PENDING', disabledReason: null },
    });
  }

  @Patch(':doctorId/name')
  async rename(@Param('doctorId') doctorId: string, @Body() dto: RenameAgentDto, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    const existing = await this.prisma.ai_agent_subscriptions.findUnique({ where: { doctorId } });
    if (!existing) throw new BadRequestException('Avval Jarvis uchun ariza yuboring');
    return this.prisma.ai_agent_subscriptions.update({ where: { doctorId }, data: { agentName: dto.agentName.trim() } });
  }
}
