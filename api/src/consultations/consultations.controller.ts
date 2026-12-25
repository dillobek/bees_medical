import { Body, Controller, Get, Param, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Response } from 'express';
import { Actor, CurrentActor, Public, RateLimit, Roles, assertSelfDoctor, assertSelfUser } from '../common/security';
import { MAX_UPLOAD_BYTES } from '../media/media.service';
import { ConsultationsService } from './consultations.service';

export class ChatMessageDto {
  @IsString() @MinLength(1) @MaxLength(4000) message: string;
}

export class CreateConsultationDto {
  @IsString() @MaxLength(64) doctorId: string;
  @IsOptional() @IsString() @MaxLength(200) subject?: string;
  @IsString() @MinLength(1) @MaxLength(4000) message: string;
}

const upload = FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });

@ApiTags('Consultations')
@ApiBearerAuth()
@Controller('consultations')
export class ConsultationsController {
  constructor(private readonly chat: ConsultationsService) {}

  // ─── Fayl (rasm / ovoz) — <img src> orqali; faqat imzolangan muddatli havola (mediaUrl) ──────

  @Public()
  @Get('media/:messageId')
  async media(@Param('messageId') messageId: string, @Query('exp') exp: string, @Query('sig') sig: string, @Res() res: Response) {
    const file = await this.chat.mediaFile(messageId, exp, sig);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(file.abs);
  }

  // ─── Bemor ───────────────────────────────────────────

  @Roles('USER', 'FOUNDER')
  @Get('users/:userId')
  userThreads(@Param('userId') userId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.chat.userThreads(userId);
  }

  @Roles('USER', 'FOUNDER')
  @Get('users/:userId/offerings')
  offerings(@Param('userId') userId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.chat.offerings(userId);
  }

  @Roles('USER', 'FOUNDER')
  @RateLimit({ limit: 20, windowSec: 60 * 60, bucket: 'chat-purchase' })
  @Post('users/:userId/purchase/:doctorId')
  purchase(@Param('userId') userId: string, @Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.chat.purchase(userId, doctorId);
  }

  @Roles('USER', 'FOUNDER')
  @Post('users/:userId')
  create(@Param('userId') userId: string, @Body() dto: CreateConsultationDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.chat.userCreate(userId, dto);
  }

  @Roles('USER', 'FOUNDER')
  @RateLimit({ limit: 120, windowSec: 10 * 60, bucket: 'chat-send' })
  @Post('users/:userId/:consultationId/messages')
  userReply(@Param('userId') userId: string, @Param('consultationId') id: string, @Body() dto: ChatMessageDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.chat.userReply(userId, id, dto.message);
  }

  @Roles('USER', 'FOUNDER')
  @RateLimit({ limit: 30, windowSec: 10 * 60, bucket: 'chat-media' })
  @Post('users/:userId/:consultationId/media')
  @UseInterceptors(upload)
  userMedia(@Param('userId') userId: string, @Param('consultationId') id: string, @UploadedFile() file: any, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, userId);
    return this.chat.userMedia(userId, id, file);
  }

  // ─── Shifokor ────────────────────────────────────────

  @Roles('DOCTOR', 'FOUNDER')
  @Get('doctors/:doctorId')
  doctorThreads(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.doctorThreads(doctorId);
  }

  @Roles('DOCTOR', 'FOUNDER')
  @Post('doctors/:doctorId/paid-chat-application')
  applyPaidChat(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.applyPaidChat(doctorId);
  }

  @Roles('DOCTOR', 'FOUNDER')
  @Post('doctors/:doctorId/personal-subscription-application')
  applyPersonal(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.applyPersonalSubscription(doctorId);
  }

  @Roles('DOCTOR', 'FOUNDER')
  @RateLimit({ limit: 200, windowSec: 10 * 60, bucket: 'chat-send' })
  @Post('doctors/:doctorId/:consultationId/messages')
  doctorReply(@Param('doctorId') doctorId: string, @Param('consultationId') id: string, @Body() dto: ChatMessageDto, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.doctorReply(doctorId, id, dto.message);
  }

  @Roles('DOCTOR', 'FOUNDER')
  @RateLimit({ limit: 60, windowSec: 10 * 60, bucket: 'chat-media' })
  @Post('doctors/:doctorId/:consultationId/media')
  @UseInterceptors(upload)
  doctorMedia(@Param('doctorId') doctorId: string, @Param('consultationId') id: string, @UploadedFile() file: any, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.doctorMedia(doctorId, id, file);
  }

  // ─── Shifokorga savollar ──────────────────────────────

  @Roles('DOCTOR', 'FOUNDER')
  @Get('questions/doctors/:doctorId')
  questions(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.doctorQuestions(doctorId);
  }

  @Roles('DOCTOR', 'FOUNDER')
  @Post('questions/doctors/:doctorId/:questionId/messages')
  replyQuestion(@Param('doctorId') doctorId: string, @Param('questionId') id: string, @Body() dto: ChatMessageDto, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.chat.replyQuestion(doctorId, id, dto.message);
  }
}
