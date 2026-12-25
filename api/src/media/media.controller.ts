import { Controller, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public, verifyResource } from '../common/security';
import { MediaService } from './media.service';

/**
 * Shifokor rasmlari va support fayllari. Fayl nomi tasodifiy UUID bo'lgani uchun
 * havolasiz topib bo'lmaydi. Chat fayllari alohida (egasini tekshirib) beriladi.
 */
@ApiTags('Media')
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Public()
  @Get(':kind/:file')
  get(@Param('kind') kind: string, @Param('file') file: string, @Res() res: Response) {
    if (!['doctor', 'support', 'docs', 'tv'].includes(kind)) return res.status(404).json({ statusCode: 404, message: 'Fayl topilmadi' });
    const abs = this.media.resolve(`${kind}/${file}`);
    res.setHeader('Content-Type', this.media.mimeOf(abs));
    // TV reklamalari o'zgarmaydi (nomi tasodifiy UUID) — televizor brauzeri uzoq saqlab qo'ysin
    res.setHeader('Cache-Control', kind === 'tv' ? 'public, max-age=2592000, immutable' : 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(abs);
  }
}

/**
 * Klinika yuklagan tibbiy hujjatlar (tahlil natijalari): bazada fileUrl = /api/uploads/clinic-medical/<uuid>.<ext>.
 * Fayl faqat imzolangan, muddatli havola bilan ochiladi (?exp=…&sig=…): API havolani faqat
 * hujjat egasiga ro'yxat qaytarayotganda imzolaydi (signClinicMedicalUrl). Imzosiz — 404.
 */
@ApiTags('Media')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly media: MediaService) {}

  @Public()
  @Get('clinic-medical/:file')
  clinicMedical(@Param('file') file: string, @Query('exp') exp: string, @Query('sig') sig: string, @Res() res: Response) {
    // Imzo xato yoki muddati o'tgan bo'lsa ham 404 — fayl bor-yo'qligi oshkor bo'lmasin.
    if (!verifyResource(`clinic-medical/${String(file).toLowerCase()}`, exp, sig)) throw new NotFoundException('Fayl topilmadi');
    const abs = this.media.resolve(`clinic-medical/${file}`);
    res.setHeader('Content-Type', this.media.mimeOf(abs));
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(abs);
  }
}
