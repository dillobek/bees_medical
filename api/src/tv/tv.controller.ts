import { BadRequestException, Body, Controller, Delete, Get, Logger, Param, Patch, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { MAX_TV_UPLOAD_BYTES } from '../media/media.service';
import type { Request, Response } from 'express';
import type { Subscription } from 'rxjs';
import { Actor, CLINIC_MANAGER_ROLES, CurrentActor, Public, RateLimit, Roles, assertSelfDoctor } from '../common/security';
import { QueueEvent, QueueEventsService } from '../doctor-panel/queue-events.service';
import { TvService } from './tv.service';
import { TvVoiceService } from './tv-voice.service';

export class TvPairDto {
  @Matches(/^\s*\d{3}\s?\d{3}\s*$/, { message: 'Televizordagi 6 xonali kodni kiriting' })
  code: string;

  @IsOptional()
  @IsString()
  clinicId?: string;
}

export class TvAdUpdateDto {
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(3) @Max(120) durationSec?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000) sortOrder?: number;
}

const tvFile = FileInterceptor('file', { limits: { fileSize: MAX_TV_UPLOAD_BYTES, files: 1 } });

const HEARTBEAT_MS = 20_000;
/** Ulanish 10 daqiqadan keyin yopiladi — televizor o'zi qayta ulanadi (osilib qolgan ulanishlar to'planmasin). */
const MAX_STREAM_MS = 10 * 60_000;

/** Ochiq TV endpointlari: faqat bees.uz/tv.bees.uz ilovasi (frontend kaliti) orqali. */
@ApiTags('TV ekranlar')
@Controller('tv')
export class TvController {
  private readonly logger = new Logger(TvController.name);

  constructor(
    private readonly tv: TvService,
    private readonly events: QueueEventsService,
    private readonly voice: TvVoiceService,
  ) {}

  /** Ovozli e'lon: "Yigirma uchinchi navbat egasi, uch yuz toʻqqizinchi xonaga keling." (UzbekVoice, Lola) */
  @Public()
  @Get('d/:token/voice/:n')
  async doctorVoice(@Param('token') token: string, @Param('n') n: string, @Res() res: Response) {
    const doctor = await this.tv.doctorRoomByToken(token);
    return this.sendVoice(res, doctor ? await this.voice.get(Number(n), doctor.room) : null);
  }

  @Public()
  @Get('c/:token/voice/:key/:n')
  async clinicVoice(@Param('token') token: string, @Param('key') key: string, @Param('n') n: string, @Res() res: Response) {
    const doctor = await this.tv.clinicDoctorRoom(token, key);
    return this.sendVoice(res, doctor ? await this.voice.get(Number(n), doctor.room) : null);
  }

  private sendVoice(res: Response, file: string | null) {
    if (!file) return res.status(404).json({ statusCode: 404, message: 'Ovoz topilmadi' });
    res.setHeader('Content-Type', file.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav');
    // Xona o'zgarishi mumkin — uzoq keshlamaymiz
    res.setHeader('Cache-Control', 'public, max-age=600');
    return res.sendFile(file);
  }

  @Public()
  @RateLimit({ limit: 20, windowSec: 600, bucket: 'tv-pair-start' })
  @Post('pair/start')
  @ApiOperation({ summary: 'Televizor uchun 6 xonali juftlash kodi' })
  pairStart() {
    return this.tv.pairStart();
  }

  @Public()
  @Get('pair/status')
  @ApiOperation({ summary: 'Juftlash holati (televizor kutadi)' })
  pairStatus(@Query('secret') secret: string) {
    return this.tv.pairStatus(secret);
  }

  @Public()
  @Get('d/:token')
  async doctor(@Param('token') token: string) {
    return (await this.tv.doctorBoard(token)).board;
  }

  @Public()
  @Get('c/:token')
  async clinic(@Param('token') token: string) {
    return (await this.tv.clinicBoard(token)).board;
  }

  /** Shifokor TV si uchun real vaqt (SSE). */
  @Public()
  @Get('d/:token/stream')
  async doctorStream(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const first = await this.tv.doctorBoard(token);
    this.voice.prewarm(first.board.doctor.room);
    this.openStream(req, res, first.board, (event, send) => {
      const mine = event.doctorId === first.doctorId || (event.type === 'refresh' && !!event.clinicId && event.clinicId === first.clinicId);
      if (!mine) return;
      void this.tv
        .doctorBoard(token)
        .then(({ board }) => (event.type === 'refresh' ? send('snapshot', board) : send(event.type, { number: event.number, board })))
        .catch(() => res.end());
    });
  }

  /** Zal tablosi uchun real vaqt (SSE). */
  @Public()
  @Get('c/:token/stream')
  async clinicStream(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const first = await this.tv.clinicBoard(token);
    void this.tv.clinicRooms(first.clinicId).then((rooms) => rooms.forEach((room) => this.voice.prewarm(room)));
    let doctorIds = new Set(first.doctorIds);
    this.openStream(req, res, first.board, (event, send) => {
      if (event.type === 'refresh') {
        if (event.clinicId !== first.clinicId) return;
        void this.tv
          .clinicBoard(token)
          .then((fresh) => send('snapshot', fresh.board))
          .catch(() => res.end());
        return;
      }
      if (!event.doctorId || !doctorIds.has(event.doctorId)) return;
      const doctorId = event.doctorId;
      void Promise.all([this.tv.clinicBoard(token), this.tv.doctorBrief(doctorId)])
        .then(([fresh, doctor]) => {
          doctorIds = new Set(fresh.doctorIds);
          send(event.type, { number: event.number, doctor, board: fresh.board });
        })
        .catch(() => res.end());
    });
  }

  private openStream(
    req: Request,
    res: Response,
    snapshot: unknown,
    onEvent: (event: QueueEvent, send: (name: string, data: unknown) => void) => void,
  ) {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    // no-transform: oraliq proksilar (Next.js gzip) oqimni bufferlamasin
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    const write = (chunk: string) => {
      if (!closed) res.write(chunk);
    };
    const send = (name: string, data: unknown) => write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);

    write('retry: 3000\n\n');
    send('snapshot', snapshot);

    const sub: Subscription = this.events.events$.subscribe((event) => {
      try {
        onEvent(event, send);
      } catch (error) {
        this.logger.warn(`TV stream xatosi: ${error instanceof Error ? error.message : error}`);
      }
    });
    const heartbeat = setInterval(() => write(`: ping ${Date.now()}\n\n`), HEARTBEAT_MS);
    const lifetime = setTimeout(() => cleanup(true), MAX_STREAM_MS);
    heartbeat.unref?.();
    lifetime.unref?.();

    function cleanup(end: boolean) {
      if (closed) return;
      closed = true;
      sub.unsubscribe();
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      if (end) res.end();
    }
    req.on('close', () => cleanup(false));
    res.on('error', () => cleanup(false));
  }
}

/** Klinika rahbariyati: zal tablosini ulash. */
@ApiTags('TV ekranlar')
@ApiBearerAuth()
@Controller('admin/clinic-tv')
@Roles('FOUNDER', ...CLINIC_MANAGER_ROLES, 'RECEPTIONIST')
export class ClinicTvController {
  constructor(private readonly tv: TvService) {}

  private clinicOf(actor: Actor, clinicId?: string) {
    const id = actor.role === 'FOUNDER' ? clinicId : actor.clinicId;
    if (!id) throw new BadRequestException('Klinika tanlanmagan');
    return id;
  }

  @Get()
  info(@CurrentActor() actor: Actor, @Query('clinicId') clinicId?: string) {
    return this.tv.clinicTvInfo(this.clinicOf(actor, clinicId));
  }

  @RateLimit({ limit: 20, windowSec: 600, bucket: 'tv-pair' })
  @Post('pair')
  pair(@CurrentActor() actor: Actor, @Body() dto: TvPairDto) {
    return this.tv.pairClinic(this.clinicOf(actor, dto.clinicId), dto.code);
  }

  // ─── Reklamalar ───

  @Get('ads')
  ads(@CurrentActor() actor: Actor, @Query('clinicId') clinicId?: string) {
    return this.tv.listAds(this.clinicOf(actor, clinicId));
  }

  @RateLimit({ limit: 30, windowSec: 600, bucket: 'tv-ad-upload' })
  @Post('ads')
  @UseInterceptors(tvFile)
  @ApiOperation({ summary: 'Reklama yuklash (rasm yoki video, 24 MB gacha)' })
  addAd(@CurrentActor() actor: Actor, @UploadedFile() file: any, @Body() body: Record<string, unknown>) {
    const clinicId = this.clinicOf(actor, typeof body.clinicId === 'string' ? body.clinicId : undefined);
    return this.tv.addAd(clinicId, file, {
      title: typeof body.title === 'string' ? body.title : undefined,
      durationSec: body.durationSec === undefined ? undefined : Number(body.durationSec),
    });
  }

  @Patch('ads/:id')
  updateAd(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: TvAdUpdateDto, @Query('clinicId') clinicId?: string) {
    return this.tv.updateAd(this.clinicOf(actor, clinicId), id, dto);
  }

  @Delete('ads/:id')
  deleteAd(@CurrentActor() actor: Actor, @Param('id') id: string, @Query('clinicId') clinicId?: string) {
    return this.tv.deleteAd(this.clinicOf(actor, clinicId), id);
  }

  @Post('reset')
  reset(@CurrentActor() actor: Actor, @Body() body: { clinicId?: string }) {
    return this.tv.resetClinicTv(this.clinicOf(actor, typeof body?.clinicId === 'string' ? body.clinicId : undefined));
  }
}

/** Shifokor paneli: eshik tepasidagi televizorni ulash. */
@ApiTags('TV ekranlar')
@ApiBearerAuth()
@Controller('doctor-panel/:doctorId/tv')
export class DoctorTvController {
  constructor(private readonly tv: TvService) {}

  @Get()
  info(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.tv.doctorTvInfo(doctorId);
  }

  @RateLimit({ limit: 20, windowSec: 600, bucket: 'tv-pair' })
  @Post('pair')
  pair(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor, @Body() dto: TvPairDto) {
    assertSelfDoctor(actor, doctorId);
    return this.tv.pairDoctor(doctorId, dto.code);
  }

  @Post('reset')
  reset(@Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfDoctor(actor, doctorId);
    return this.tv.resetDoctorTv(doctorId);
  }
}
