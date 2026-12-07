import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes, randomInt } from 'crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { MAX_QUEUE, QueueCallService } from '../doctor-panel/queue-call.service';
import { QueueEventsService } from '../doctor-panel/queue-events.service';
import { MediaService, UploadedFileLike } from '../media/media.service';

const PAIR_TTL = 10 * 60; // televizordagi kod 10 daqiqa amal qiladi
const PAIR_PREFIX = 'bees:tv-pair:';
const PAIR_SECRET_PREFIX = 'bees:tv-pair-secret:';
const TOKEN_RE = /^[0-9a-f]{40}$/;

type PairRecord = { secret: string; kind?: 'doctor' | 'clinic'; token?: string };

export function tvBaseUrl() {
  return (process.env.TV_BASE_URL || 'https://tv.bees.uz').replace(/\/$/, '');
}

const newToken = () => randomBytes(20).toString('hex');

/**
 * Televizor ekranlari:
 *  - /d/<token> — shifokor eshigi tepasidagi TV (o'z navbati)
 *  - /c/<token> — klinika zalidagi umumiy tablo (barcha shifokorlar)
 * Token maxfiy: shifokor yoki klinika ID si ochiq ko'rinmaydi. Ekranda bemor ismlari yo'q — faqat raqamlar.
 */
@Injectable()
export class TvService {
  private readonly qrCache = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueCallService,
    private readonly media: MediaService,
    private readonly events: QueueEventsService,
  ) {}

  // ─── Reklamalar (klinika TV lari uchun) ─────────────

  private static readonly MAX_ADS = 30;

  /** Ekranga beriladigan faol reklamalar ro'yxati. */
  async activeAds(clinicId: string | null | undefined) {
    if (!clinicId) return [];
    const ads = await this.prisma.tvAd.findMany({
      where: { clinicId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, mediaUrl: true, mediaType: true, durationSec: true },
    });
    return ads.map((a) => ({
      id: a.id.slice(0, 8),
      url: a.mediaUrl,
      type: a.mediaType === 'VIDEO' ? ('video' as const) : ('image' as const),
      duration: Math.min(Math.max(a.durationSec, 3), 120),
    }));
  }

  listAds(clinicId: string) {
    return this.prisma.tvAd.findMany({ where: { clinicId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  }

  async addAd(clinicId: string, file: UploadedFileLike | undefined, body: { title?: string; durationSec?: number }) {
    const count = await this.prisma.tvAd.count({ where: { clinicId } });
    if (count >= TvService.MAX_ADS) throw new BadRequestException(`Ko‘pi bilan ${TvService.MAX_ADS} ta reklama qo‘shish mumkin`);
    const saved = await this.media.saveTvAd(file);
    const last = await this.prisma.tvAd.findFirst({ where: { clinicId }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
    const ad = await this.prisma.tvAd.create({
      data: {
        clinicId,
        title: body.title?.trim().slice(0, 120) || null,
        mediaUrl: saved.url,
        mediaType: saved.mediaType,
        durationSec: clampDuration(body.durationSec),
        sortOrder: (last?.sortOrder ?? 0) + 1,
      },
    });
    this.refreshClinic(clinicId);
    return ad;
  }

  async updateAd(clinicId: string, id: string, body: { title?: string; durationSec?: number; isActive?: boolean; sortOrder?: number }) {
    const ad = await this.prisma.tvAd.findFirst({ where: { id, clinicId } });
    if (!ad) throw new NotFoundException('Reklama topilmadi');
    const updated = await this.prisma.tvAd.update({
      where: { id },
      data: {
        title: body.title === undefined ? undefined : body.title.trim().slice(0, 120) || null,
        durationSec: body.durationSec === undefined ? undefined : clampDuration(body.durationSec),
        isActive: body.isActive,
        sortOrder: body.sortOrder,
      },
    });
    this.refreshClinic(clinicId);
    return updated;
  }

  async deleteAd(clinicId: string, id: string) {
    const ad = await this.prisma.tvAd.findFirst({ where: { id, clinicId } });
    if (!ad) throw new NotFoundException('Reklama topilmadi');
    await this.prisma.tvAd.delete({ where: { id } });
    await this.media.remove(ad.mediaUrl);
    this.refreshClinic(clinicId);
    return { success: true };
  }

  /** Klinikaning barcha TV ekranlari (zal + shifokor eshiklari) yangi ma'lumotni olsin. */
  private refreshClinic(clinicId: string) {
    this.events.emit({ type: 'refresh', clinicId, number: null });
  }

  // ─── Juftlash (televizorda 6 xonali kod) ─────────────

  async pairStart() {
    const client = this.redis.getClient();
    const secret = randomBytes(24).toString('hex');
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = String(randomInt(100000, 1000000));
      const record: PairRecord = { secret };
      const ok = await client.set(`${PAIR_PREFIX}${code}`, JSON.stringify(record), 'EX', PAIR_TTL, 'NX');
      if (ok) {
        await client.set(`${PAIR_SECRET_PREFIX}${secret}`, code, 'EX', PAIR_TTL);
        return { code, secret, expiresIn: PAIR_TTL };
      }
    }
    throw new BadRequestException('Kod yaratib bo‘lmadi, qayta urinib ko‘ring');
  }

  /** Televizor shu so'rov bilan kutadi: shifokor kodni kiritgach, maxfiy havola qaytadi. */
  async pairStatus(secret: string) {
    if (!/^[0-9a-f]{48}$/.test(secret || '')) return { status: 'expired' as const };
    const client = this.redis.getClient();
    const code = await client.get(`${PAIR_SECRET_PREFIX}${secret}`);
    if (!code) return { status: 'expired' as const };
    const raw = await client.get(`${PAIR_PREFIX}${code}`);
    if (!raw) return { status: 'expired' as const };
    const record = JSON.parse(raw) as PairRecord;
    if (record.secret !== secret) return { status: 'expired' as const };
    if (!record.token || !record.kind) return { status: 'pending' as const };
    await client.del(`${PAIR_PREFIX}${code}`, `${PAIR_SECRET_PREFIX}${secret}`);
    return { status: 'paired' as const, path: `/${record.kind === 'doctor' ? 'd' : 'c'}/${record.token}` };
  }

  private async attach(code: string, kind: 'doctor' | 'clinic', token: string) {
    const clean = String(code || '').replace(/\D/g, '');
    if (clean.length !== 6) throw new BadRequestException('Televizordagi 6 xonali kodni kiriting');
    const client = this.redis.getClient();
    const key = `${PAIR_PREFIX}${clean}`;
    const raw = await client.get(key);
    if (!raw) throw new NotFoundException('Kod topilmadi yoki eskirgan. Televizordagi kodni tekshiring');
    const record = JSON.parse(raw) as PairRecord;
    if (record.token) throw new BadRequestException('Bu kod allaqachon ishlatilgan');
    await client.set(key, JSON.stringify({ ...record, kind, token }), 'EX', 120);
  }

  // ─── Shifokor TV si ─────────────────────────────────

  private async doctorToken(doctorId: string, rotate = false) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { tvToken: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    if (doctor.tvToken && !rotate) return doctor.tvToken;
    const token = newToken();
    await this.prisma.doctor.update({ where: { id: doctorId }, data: { tvToken: token } });
    return token;
  }

  async doctorTvInfo(doctorId: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { tvToken: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    return { url: doctor.tvToken ? `${tvBaseUrl()}/d/${doctor.tvToken}` : null, pairUrl: tvBaseUrl() };
  }

  async pairDoctor(doctorId: string, code: string) {
    const token = await this.doctorToken(doctorId);
    await this.attach(code, 'doctor', token);
    return { success: true, url: `${tvBaseUrl()}/d/${token}` };
  }

  /** Yangi maxfiy kod: eski havoladagi barcha televizorlar uziladi. */
  async resetDoctorTv(doctorId: string) {
    const token = await this.doctorToken(doctorId, true);
    return { url: `${tvBaseUrl()}/d/${token}`, pairUrl: tvBaseUrl() };
  }

  // ─── Klinika zali tablosi ───────────────────────────

  private async clinicToken(clinicId: string, rotate = false) {
    const clinic = await this.prisma.clinic.findUnique({ where: { id: clinicId }, select: { tvToken: true } });
    if (!clinic) throw new NotFoundException('Klinika topilmadi');
    if (clinic.tvToken && !rotate) return clinic.tvToken;
    const token = newToken();
    await this.prisma.clinic.update({ where: { id: clinicId }, data: { tvToken: token } });
    return token;
  }

  async clinicTvInfo(clinicId: string) {
    const clinic = await this.prisma.clinic.findUnique({ where: { id: clinicId }, select: { tvToken: true } });
    if (!clinic) throw new NotFoundException('Klinika topilmadi');
    return { url: clinic.tvToken ? `${tvBaseUrl()}/c/${clinic.tvToken}` : null, pairUrl: tvBaseUrl() };
  }

  async pairClinic(clinicId: string, code: string) {
    const token = await this.clinicToken(clinicId);
    await this.attach(code, 'clinic', token);
    return { success: true, url: `${tvBaseUrl()}/c/${token}` };
  }

  async resetClinicTv(clinicId: string) {
    const token = await this.clinicToken(clinicId, true);
    return { url: `${tvBaseUrl()}/c/${token}`, pairUrl: tvBaseUrl() };
  }

  // ─── Ekran ma'lumotlari (ochiq, token bo'yicha) ─────

  private async qrSvg(url: string) {
    const cached = this.qrCache.get(url);
    if (cached) return cached;
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1e1e1e', light: '#ffffff' } });
    if (this.qrCache.size > 500) this.qrCache.clear();
    this.qrCache.set(url, svg);
    return svg;
  }

  /** Rasmiy bot: ekrandagi "botdan navbat oling" reklamasi uchun havola va QR. */
  private async botInfo() {
    const username = (process.env.TELEGRAM_BOT_USERNAME || 'BeesUz_bot').replace(/^@/, '');
    const url = `https://t.me/${username}`;
    return { username, qr: await this.qrSvg(url) };
  }

  /** Shifokor TV si: { doctorId (ichki), board (ekranga) } */
  async doctorBoard(token: string) {
    if (!TOKEN_RE.test(token || '')) throw new NotFoundException('Ekran topilmadi');
    const doctor = await this.prisma.doctor.findFirst({
      where: { tvToken: token, isActive: true },
      select: {
        id: true,
        clinicId: true,
        firstName: true,
        lastName: true,
        room: true,
        photo: true,
        specialty: { select: { nameUz: true } },
        clinic: { select: { nameUz: true, logoUrl: true } },
      },
    });
    if (!doctor) throw new NotFoundException('Ekran topilmadi');
    const current = await this.queue.currentNumber(doctor.id);
    const followUrl = this.queue.followUrl(doctor.id);
    const next: number[] = [];
    for (let n = current + 1; n <= MAX_QUEUE && next.length < 3; n++) next.push(n);
    return {
      doctorId: doctor.id,
      clinicId: doctor.clinicId,
      board: {
        kind: 'doctor' as const,
        clinic: { name: doctor.clinic?.nameUz ?? "Bee's Medical", logoUrl: doctor.clinic?.logoUrl ?? null },
        doctor: {
          name: `${doctor.lastName} ${doctor.firstName}`.trim(),
          specialty: doctor.specialty?.nameUz ?? null,
          room: doctor.room,
          photo: doctor.photo,
        },
        current,
        next,
        followQr: await this.qrSvg(followUrl),
        bot: await this.botInfo(),
        ads: await this.activeAds(doctor.clinicId),
        serverTime: new Date().toISOString(),
      },
    };
  }

  /** Zal tablosi: klinikaning barcha faol shifokorlari va hozirgi raqamlari. */
  async clinicBoard(token: string) {
    if (!TOKEN_RE.test(token || '')) throw new NotFoundException('Ekran topilmadi');
    const clinic = await this.prisma.clinic.findFirst({
      where: { tvToken: token, isActive: true },
      select: { id: true, nameUz: true, logoUrl: true },
    });
    if (!clinic) throw new NotFoundException('Ekran topilmadi');
    const doctors = await this.prisma.doctor.findMany({
      where: { clinicId: clinic.id, isActive: true },
      select: { id: true, firstName: true, lastName: true, room: true, photo: true, specialty: { select: { nameUz: true } } },
      orderBy: [{ lastName: 'asc' }],
    });
    const rows = await Promise.all(
      doctors.map(async (d) => ({
        key: d.id.slice(0, 8), // ekranda kalit sifatida (to'liq ID emas)
        name: `${d.lastName} ${d.firstName}`.trim(),
        specialty: d.specialty?.nameUz ?? null,
        room: d.room,
        photo: d.photo,
        current: await this.queue.currentNumber(d.id),
      })),
    );
    return {
      clinicId: clinic.id,
      doctorIds: doctors.map((d) => d.id),
      board: {
        kind: 'clinic' as const,
        clinic: { name: clinic.nameUz, logoUrl: clinic.logoUrl },
        doctors: rows,
        ads: await this.activeAds(clinic.id),
        serverTime: new Date().toISOString(),
      },
    };
  }

  /** Ovozli e'lon uchun: token bo'yicha shifokor xonasi (topilmasa — undefined). */
  async doctorRoomByToken(token: string): Promise<{ room: string | null } | undefined> {
    if (!TOKEN_RE.test(token || '')) return undefined;
    const d = await this.prisma.doctor.findFirst({ where: { tvToken: token, isActive: true }, select: { room: true } });
    return d ? { room: d.room } : undefined;
  }

  /** Zal tablosi: klinika tokeni + shifokor kaliti (ID boshi) bo'yicha xona. */
  async clinicDoctorRoom(token: string, key: string): Promise<{ room: string | null } | undefined> {
    if (!TOKEN_RE.test(token || '') || !/^[0-9a-f-]{8}$/i.test(key || '')) return undefined;
    const clinic = await this.prisma.clinic.findFirst({ where: { tvToken: token, isActive: true }, select: { id: true } });
    if (!clinic) return undefined;
    const d = await this.prisma.doctor.findFirst({ where: { clinicId: clinic.id, id: { startsWith: key } }, select: { room: true } });
    return d ? { room: d.room } : undefined;
  }

  /** Klinikadagi faol shifokorlar xonalari (ovozlarni oldindan tayyorlash uchun). */
  async clinicRooms(clinicId: string): Promise<Array<string | null>> {
    const rows = await this.prisma.doctor.findMany({ where: { clinicId, isActive: true }, select: { room: true } });
    return Array.from(new Set(rows.map((r) => r.room)));
  }

  /** Zal tablosida chaqiruv e'loni uchun: shifokor nomi va xonasi. */
  async doctorBrief(doctorId: string) {
    const d = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { firstName: true, lastName: true, room: true } });
    return d ? { key: doctorId.slice(0, 8), name: `${d.lastName} ${d.firstName}`.trim(), room: d.room } : null;
  }
}

function clampDuration(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n <= 0) return 10;
  return Math.min(Math.max(n, 3), 120);
}
