import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs, existsSync } from 'fs';
import * as path from 'path';

export interface UploadedFileLike {
  buffer: Buffer;
  mimetype?: string;
  originalname?: string;
  size?: number;
}

export type MediaKind = 'chat' | 'support' | 'doctor' | 'docs' | 'tv';
export type MediaAllow = 'image' | 'image-audio' | 'document';

export interface SavedMedia {
  relPath: string;
  url: string;
  mediaType: 'IMAGE' | 'AUDIO' | 'FILE';
  mimeType: string;
  originalName: string;
  size: number;
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** TV reklamalari (video) uchun — nginx client_max_body_size 25m dan kichik. */
export const MAX_TV_UPLOAD_BYTES = 24 * 1024 * 1024;

/** Fayl turini ichidagi baytlardan aniqlaydi (brauzer yuborgan mimetype ga ishonmaymiz). */
function sniff(buf: Buffer): { mime: string; ext: string; type: 'IMAGE' | 'AUDIO' | 'FILE' } | null {
  if (buf.length < 12) return null;
  const hex = buf.subarray(0, 12).toString('hex');
  const ascii = buf.subarray(0, 12).toString('latin1');
  if (hex.startsWith('ffd8ff')) return { mime: 'image/jpeg', ext: 'jpg', type: 'IMAGE' };
  if (hex.startsWith('89504e470d0a1a0a')) return { mime: 'image/png', ext: 'png', type: 'IMAGE' };
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp', type: 'IMAGE' };
  if (ascii.startsWith('%PDF')) return { mime: 'application/pdf', ext: 'pdf', type: 'FILE' };
  if (hex.startsWith('1a45dfa3')) return { mime: 'audio/webm', ext: 'webm', type: 'AUDIO' };
  if (ascii.startsWith('OggS')) return { mime: 'audio/ogg', ext: 'ogg', type: 'AUDIO' };
  if (ascii.startsWith('ID3') || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3', type: 'AUDIO' };
  if (ascii.slice(4, 8) === 'ftyp') return { mime: 'audio/mp4', ext: 'm4a', type: 'AUDIO' };
  return null;
}

/**
 * Yuklangan fayllar diskda (Docker volume) saqlanadi: UPLOAD_DIR/<kind>/<uuid>.<ext>.
 * Fayl nomi tasodifiy UUID — taxmin qilib bo'lmaydi.
 */
@Injectable()
export class MediaService {
  readonly root = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));

  async save(file: UploadedFileLike | undefined, kind: MediaKind, allow: MediaAllow): Promise<SavedMedia> {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi');
    if (file.buffer.length > MAX_UPLOAD_BYTES) throw new BadRequestException('Fayl hajmi 10 MB dan oshmasligi kerak');
    const kindOf = sniff(file.buffer);
    const ok =
      kindOf &&
      ((allow === 'image' && kindOf.type === 'IMAGE') ||
        (allow === 'image-audio' && (kindOf.type === 'IMAGE' || kindOf.type === 'AUDIO')) ||
        (allow === 'document' && (kindOf.type === 'IMAGE' || kindOf.mime === 'application/pdf')));
    if (!ok || !kindOf) {
      const hint = allow === 'image' ? 'JPG, PNG yoki WEBP rasm' : allow === 'document' ? 'PDF yoki rasm' : 'rasm yoki ovozli xabar';
      throw new BadRequestException(`Faqat ${hint} yuborish mumkin`);
    }
    const name = `${randomUUID()}.${kindOf.ext}`;
    const dir = path.join(this.root, kind);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), file.buffer, { mode: 0o640 });
    const relPath = `${kind}/${name}`;
    return {
      relPath,
      url: `/api/media/${relPath}`,
      mediaType: kindOf.type,
      mimeType: kindOf.mime,
      originalName: String(file.originalname || name).slice(0, 200),
      size: file.buffer.length,
    };
  }

  /** TV reklamasi: JPG/PNG/WEBP rasm yoki MP4/WEBM video (24 MB gacha). */
  async saveTvAd(file: UploadedFileLike | undefined): Promise<{ url: string; mediaType: 'IMAGE' | 'VIDEO' }> {
    if (!file?.buffer?.length) throw new BadRequestException('Fayl yuborilmadi');
    if (file.buffer.length > MAX_TV_UPLOAD_BYTES) throw new BadRequestException('Fayl hajmi 24 MB dan oshmasligi kerak');
    const buf = file.buffer;
    const hex = buf.subarray(0, 12).toString('hex');
    const ascii = buf.subarray(0, 12).toString('latin1');
    let found: { ext: string; type: 'IMAGE' | 'VIDEO' } | null = null;
    if (hex.startsWith('ffd8ff')) found = { ext: 'jpg', type: 'IMAGE' };
    else if (hex.startsWith('89504e470d0a1a0a')) found = { ext: 'png', type: 'IMAGE' };
    else if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') found = { ext: 'webp', type: 'IMAGE' };
    else if (ascii.slice(4, 8) === 'ftyp') found = { ext: 'mp4', type: 'VIDEO' };
    else if (hex.startsWith('1a45dfa3')) found = { ext: 'webm', type: 'VIDEO' };
    if (!found) throw new BadRequestException('Faqat JPG, PNG, WEBP rasm yoki MP4, WEBM video yuklash mumkin');
    const name = `${randomUUID()}.${found.ext}`;
    const dir = path.join(this.root, 'tv');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), buf, { mode: 0o640 });
    return { url: `/api/media/tv/${name}`, mediaType: found.type };
  }

  /** Faylni o'chiradi (topilmasa — jim). */
  async remove(url: string | null | undefined) {
    try {
      await fs.unlink(this.resolve(url));
    } catch {
      /* allaqachon yo'q */
    }
  }

  /** relPath yoki /api/media/... URL dan diskdagi xavfsiz to'liq yo'l. */
  resolve(relOrUrl: string | null | undefined) {
    if (!relOrUrl) throw new NotFoundException('Fayl topilmadi');
    const rel = relOrUrl.replace(/^\/?api\/media\//, '').replace(/^\/+/, '');
    if (!/^(chat|support|doctor|docs|tv|clinic-medical)\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf|webm|ogg|mp3|m4a|mp4)$/i.test(rel)) throw new NotFoundException('Fayl topilmadi');
    const abs = path.join(this.root, rel);
    if (!abs.startsWith(this.root + path.sep) || !existsSync(abs)) throw new NotFoundException('Fayl topilmadi');
    return abs;
  }

  mimeOf(abs: string) {
    const ext = path.extname(abs).slice(1).toLowerCase();
    if (abs.includes(`${path.sep}tv${path.sep}`) && ext === 'webm') return 'video/webm';
    return (
      { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', webm: 'audio/webm', ogg: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4' } as Record<string, string>
    )[ext] || 'application/octet-stream';
  }
}
