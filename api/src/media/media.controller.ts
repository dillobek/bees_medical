import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../common/security';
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
