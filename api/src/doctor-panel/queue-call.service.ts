import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { escapeHtml, sendTelegramMessage } from '../common/telegram';
import { tashkentNow } from '../billing/billing.service';
import { QueueEventsService } from './queue-events.service';

/** Navbat raqami beriladigan holatlar (bekor qilingan va to'lovi kutilayotganlar raqam olmaydi). */
export const NUMBERED_STATUSES = ['PENDING', 'ACCEPTED', 'COMPLETED', 'NO_SHOW'] as const;
/** Chaqirish mumkin bo'lgan holatlar. */
const CALLABLE = ['PENDING', 'ACCEPTED'];
const LINK_TTL_SECONDS = 15 * 60;
export const MAX_QUEUE = 100;
export const QUEUE_LINK_PREFIX = 'bees:queue-group-link:';
/** Shifokorning hali ishlatilmagan ulash havolasi bormi (panel shu bo'yicha kutadi). */
export const QUEUE_LINK_PENDING_PREFIX = 'bees:queue-group-pending:';

/** Ochiq navbat javobidagi shifokor maydonlari (telefon va ichki maydonlarsiz). */
const PUBLIC_QUEUE_DOCTOR = {
  id: true,
  firstName: true,
  lastName: true,
  photo: true,
  room: true,
  experienceYears: true,
  avgServiceMin: true,
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true, address: true } },
} as const;

type Numbered = { id: string; date: Date; startTime: string; createdAt: Date; status: string };

/** Bir kunlik navbatlarga tartib raqami: vaqt bo'yicha, bir xil vaqtda — oldin yozilgan birinchi. */
export function assignQueueNumbers<T extends Numbered>(list: T[]): Map<string, number> {
  const byDay = new Map<string, T[]>();
  for (const a of list) {
    if (!(NUMBERED_STATUSES as readonly string[]).includes(a.status)) continue;
    const key = a.date.toISOString().slice(0, 10);
    byDay.set(key, [...(byDay.get(key) || []), a]);
  }
  const numbers = new Map<string, number>();
  for (const day of byDay.values()) {
    day
      .slice()
      .sort((x, y) => x.startTime.localeCompare(y.startTime) || x.createdAt.getTime() - y.createdAt.getTime())
      .forEach((a, i) => numbers.set(a.id, i + 1));
  }
  return numbers;
}

/** Guruhda bemorning to'liq ismi ko'rinmasin: "Ali Valiyev" -> "Ali V." */
function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Bemor';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}

@Injectable()
export class QueueCallService {
  private readonly logger = new Logger(QueueCallService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly events: QueueEventsService,
  ) {}

  /** Bugungi hozirgi (oxirgi chaqirilgan) raqam — TV ekranlari uchun. */
  async currentNumber(doctorId: string): Promise<number> {
    return (await this.readState(doctorId, tashkentNow().key)).current;
  }

  // ─── Guruhni ulash ─────────────────────────────────

  async getGroup(doctorId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      select: { queueGroupChatId: true, queueGroupTitle: true },
    });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const pending = !!(await this.redis.get(`${QUEUE_LINK_PENDING_PREFIX}${doctorId}`));
    return { linked: !!doctor.queueGroupChatId, title: doctor.queueGroupTitle, pending };
  }

  /** Bir martalik havola: t.me/<bot>?startgroup=dq_<kod>. Bot guruhga qo'shilganda kod orqali shifokorga bog'lanadi. */
  async createLink(doctorId: string) {
    const exists = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Shifokor topilmadi');
    const code = randomBytes(12).toString('hex');
    // Avvalgi ishlatilmagan havola bekor bo'ladi.
    const previous = await this.redis.get(`${QUEUE_LINK_PENDING_PREFIX}${doctorId}`);
    if (previous) await this.redis.del(`${QUEUE_LINK_PREFIX}${previous}`);
    await this.redis.set(`${QUEUE_LINK_PREFIX}${code}`, doctorId, LINK_TTL_SECONDS);
    await this.redis.set(`${QUEUE_LINK_PENDING_PREFIX}${doctorId}`, code, LINK_TTL_SECONDS);
    const bot = (process.env.TELEGRAM_BOT_USERNAME || 'BeesUz_bot').replace(/^@/, '');
    return {
      url: `https://t.me/${bot}?startgroup=dq_${code}`,
      command: `/start@${bot} dq_${code}`,
      expiresInMinutes: LINK_TTL_SECONDS / 60,
    };
  }

  async unlink(doctorId: string) {
    await this.prisma.doctor.update({ where: { id: doctorId }, data: { queueGroupChatId: null, queueGroupTitle: null } });
    return { linked: false, title: null, pending: false };
  }

  async testGroup(doctorId: string) {
    const doctor = await this.doctorInfo(doctorId);
    if (!doctor.queueGroupChatId) throw new BadRequestException('Avval Telegram guruhni ulang');
    const ok = await this.sendToGroup(doctor, `✅ <b>Bee's Medical</b>\n\n${escapeHtml(this.doctorLine(doctor))} navbat guruhi ulangan. Navbat chaqirilganda shu yerga xabar keladi.`);
    if (!ok) throw new BadRequestException('Guruhga xabar yuborib bo‘lmadi. Bot guruhda ekanini va yozish huquqi borligini tekshiring');
    return { success: true };
  }

  // ─── Elektron navbat (1–100) ───────────────────────

  private stateKey(doctorId: string, day: string) {
    return `bees:queue-state:${doctorId}:${day}`;
  }

  private async readState(doctorId: string, day: string): Promise<{ current: number; called: number[] }> {
    const raw = await this.redis.get(this.stateKey(doctorId, day));
    if (!raw) return { current: 0, called: [] };
    try {
      const parsed = JSON.parse(raw);
      return { current: Number(parsed.current) || 0, called: Array.isArray(parsed.called) ? parsed.called.map(Number) : [] };
    } catch {
      return { current: 0, called: [] };
    }
  }

  /** Bugungi navbat holati: hozirgi raqam, chaqirilganlar va qaysi raqamda yozilgan bemor bor. */
  async state(doctorId: string) {
    const day = tashkentNow().key;
    const [st, doctor, list] = await Promise.all([
      this.readState(doctorId, day),
      this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { queueGroupChatId: true } }),
      this.prisma.appointment.findMany({
        where: { doctorId, date: new Date(day) },
        select: { id: true, date: true, startTime: true, createdAt: true, status: true, bookingSource: true, patientName: true, user: { select: { firstName: true, lastName: true, telegramId: true } } },
      }),
    ]);
    const numbers = assignQueueNumbers(list);
    const booked = list
      .filter((a) => numbers.has(a.id))
      .map((a) => ({
        number: numbers.get(a.id)!,
        appointmentId: a.id,
        name: shortName(a.patientName?.trim() || [a.user?.firstName, a.user?.lastName].filter(Boolean).join(' ') || 'Bemor'),
        time: a.startTime,
        status: a.status,
        telegram: !!a.user?.telegramId,
      }))
      .sort((x, y) => x.number - y.number);
    return {
      date: day,
      max: MAX_QUEUE,
      current: st.current,
      next: st.current < MAX_QUEUE ? st.current + 1 : null,
      called: st.called,
      booked,
      groupLinked: !!doctor?.queueGroupChatId,
      followUrl: this.followUrl(doctorId),
      watchers: await this.redis.getClient().hlen(this.subsKey(doctorId, day)),
    };
  }

  async resetState(doctorId: string) {
    await this.redis.del(this.stateKey(doctorId, tashkentNow().key));
    this.events.emit({ type: 'reset', doctorId, number: null });
    return this.state(doctorId);
  }

  /** "Keyingi navbat": oxirgi chaqirilgan raqamdan keyingisi. */
  async callNext(doctorId: string) {
    const st = await this.readState(doctorId, tashkentNow().key);
    if (st.current >= MAX_QUEUE) throw new BadRequestException(`${MAX_QUEUE} ta navbat tugadi. Tartibni qaytadan boshlang`);
    return this.callNumber(doctorId, st.current + 1);
  }

  /** Ro'yxatdagi navbat qatoridan chaqirish — uning raqami bo'yicha. */
  async call(doctorId: string, appointmentId: string) {
    const appointment = await this.prisma.appointment.findFirst({ where: { id: appointmentId, doctorId }, select: { id: true, date: true, status: true } });
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (!CALLABLE.includes(appointment.status)) throw new BadRequestException('Bu navbatni chaqirib bo‘lmaydi (yakunlangan yoki bekor qilingan)');
    const day = appointment.date.toISOString().slice(0, 10);
    if (day !== tashkentNow().key) throw new BadRequestException('Faqat bugungi navbatni chaqirish mumkin');
    const number = assignQueueNumbers(await this.dayList(doctorId, day)).get(appointment.id);
    if (!number || number > MAX_QUEUE) throw new BadRequestException('Bu navbatga raqam berilmagan');
    return this.callNumber(doctorId, number);
  }

  /** N-raqamni chaqirish: guruhga xabar + shu raqamda yozilgan bemorga bot orqali xabar. */
  async callNumber(doctorId: string, number: number) {
    if (!Number.isInteger(number) || number < 1 || number > MAX_QUEUE) throw new BadRequestException(`Raqam 1–${MAX_QUEUE} oralig‘ida bo‘lsin`);
    const day = tashkentNow().key;

    // Tugma ketma-ket bosilsa guruhga bir xil xabar ko'p ketmasin.
    const lock = await this.redis.getClient().set(`bees:queue-call:${doctorId}:${day}:${number}`, '1', 'EX', 10, 'NX');
    if (!lock) throw new HttpException(`№${number} hozirgina chaqirildi. 10 soniyadan keyin qayta urinib ko‘ring`, HttpStatus.TOO_MANY_REQUESTS);

    const list = await this.prisma.appointment.findMany({
      where: { doctorId, date: new Date(day) },
      include: { user: { select: { firstName: true, lastName: true, telegramId: true, language: true } } },
    });
    const numbers = assignQueueNumbers(list);
    const appointment = list.find((a) => numbers.get(a.id) === number) || null;

    if (appointment?.status === 'PENDING') {
      await this.prisma.appointment.update({ where: { id: appointment.id }, data: { status: 'ACCEPTED' } });
    }

    const doctor = await this.doctorInfo(doctorId);
    const fullName = appointment
      ? appointment.patientName?.trim() || [appointment.user?.firstName, appointment.user?.lastName].filter(Boolean).join(' ').trim() || 'Bemor'
      : null;

    // 1) Shifokor guruhi
    let group = false;
    if (doctor.queueGroupChatId) {
      const lines = [
        fullName ? `👤 ${escapeHtml(shortName(fullName))}` : '',
        `👨‍⚕️ ${escapeHtml(this.doctorLine(doctor))}`,
        doctor.room ? `🚪 Xona: <b>${escapeHtml(doctor.room)}</b>` : '',
      ].filter(Boolean);
      group = await this.sendToGroup(doctor, `📢 <b>Navbat №${number}</b>\n\n${lines.join('\n')}`);
    }

    // 2) Jonli navbat: bugun shu shifokorni kutayotgan HAMMAGA bot orqali (fonda yuboriladi).
    const recipients = await this.liveRecipients(doctorId, day, list, numbers);
    void this.broadcast(recipients, number, doctor).catch((error) => this.logger.warn(`Jonli navbat xabarlari: ${error instanceof Error ? error.message : error}`));

    // Holatni saqlash: hozirgi raqam = chaqirilgan raqam, "Keyingi" shundan davom etadi.
    const st = await this.readState(doctorId, day);
    const called = Array.from(new Set([...st.called, number])).sort((a, b) => a - b);
    await this.redis.set(this.stateKey(doctorId, day), JSON.stringify({ current: number, called }), 2 * 24 * 3600);
    this.events.emit({ type: 'call', doctorId, number });

    return {
      queueNumber: number,
      appointmentId: appointment?.id ?? null,
      patientName: fullName ? shortName(fullName) : null,
      sent: { group, recipients: recipients.length, groupLinked: !!doctor.queueGroupChatId, hasPatient: !!appointment },
      state: await this.state(doctorId),
    };
  }

  // ─── Jonli navbat kuzatuvchilari ───────────────────

  private subsKey(doctorId: string, day: string) {
    return `bees:queue-subs:${doctorId}:${day}`;
  }

  /** Bot orqali kuzatishga yozilish (QR/havola: t.me/<bot>?start=q_<doctorId>). Klinikada qog'oz navbat olganlar uchun ham. */
  async subscribe(doctorId: string, chatId: string, ticket?: number) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, isActive: true },
      select: { id: true, firstName: true, lastName: true, room: true, specialty: { select: { nameUz: true } } },
    });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const day = tashkentNow().key;
    const key = this.subsKey(doctorId, day);
    const client = this.redis.getClient();
    if (ticket !== undefined) {
      if (!Number.isInteger(ticket) || ticket < 1 || ticket > MAX_QUEUE) throw new BadRequestException(`Raqam 1–${MAX_QUEUE} oralig‘ida bo‘lsin`);
    } else {
      // Avval raqam yozgan bo'lsa — saqlanib qoladi
      ticket = Number(await client.hget(key, chatId)) || 0;
    }
    await client.hset(key, chatId, String(ticket));
    await client.expire(key, 26 * 3600);
    const st = await this.readState(doctorId, day);
    return {
      doctorName: `${doctor.lastName} ${doctor.firstName}`.trim(),
      specialty: doctor.specialty?.nameUz ?? null,
      room: doctor.room,
      current: st.current,
      ticket: ticket || null,
      ahead: ticket && ticket > st.current ? ticket - st.current - 1 : null,
    };
  }

  async unsubscribe(doctorId: string, chatId: string) {
    await this.redis.getClient().hdel(this.subsKey(doctorId, tashkentNow().key), chatId);
    return { success: true };
  }

  /** Eshikka yopishtirish uchun: havola + QR (SVG). */
  async followInfo(doctorId: string) {
    const doctor = await this.doctorInfo(doctorId);
    const url = this.followUrl(doctorId);
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    return { url, svg, doctorName: `${doctor.lastName} ${doctor.firstName}`.trim(), room: doctor.room };
  }

  followUrl(doctorId: string) {
    const bot = (process.env.TELEGRAM_BOT_USERNAME || 'BeesUz_bot').replace(/^@/, '');
    return `https://t.me/${bot}?start=q_${doctorId}`;
  }

  /**
   * Kimga yuboriladi: bugun shu shifokorga yozilgan, hali qabuldan o'tmagan hamma bemor
   * (bot, ilova, klinika, qo'lda qo'shilgan — farqi yo'q; Telegram hisobi telefon bo'yicha ham topiladi)
   * + bot orqali kuzatishga yozilganlar.
   */
  private async liveRecipients(
    doctorId: string,
    day: string,
    list: Array<{ id: string; status: string; patientPhone: string | null; user: { telegramId: bigint | null } | null }>,
    numbers: Map<string, number>,
  ) {
    const byChat = new Map<string, number | null>();
    const waiting = list.filter((a) => ['PENDING', 'ACCEPTED'].includes(a.status));
    const phones = new Map<string, string>();
    for (const a of waiting) {
      const tg = a.user?.telegramId;
      if (tg) byChat.set(tg.toString(), numbers.get(a.id) ?? null);
      else {
        const local = (a.patientPhone || '').replace(/\D/g, '').slice(-9);
        if (local.length === 9) phones.set(local, a.id);
      }
    }
    if (phones.size) {
      const users = await this.prisma.user.findMany({
        where: { telegramId: { not: null }, OR: [...phones.keys()].map((p) => ({ phone: { endsWith: p } })) },
        select: { phone: true, telegramId: true },
      });
      for (const u of users) {
        const apptId = phones.get(u.phone.replace(/\D/g, '').slice(-9));
        if (apptId && u.telegramId && !byChat.has(u.telegramId.toString())) byChat.set(u.telegramId.toString(), numbers.get(apptId) ?? null);
      }
    }
    const subs = await this.redis.getClient().hgetall(this.subsKey(doctorId, day));
    for (const [chatId, raw] of Object.entries(subs)) {
      const ticket = Number(raw) || null;
      if (!byChat.has(chatId) || (byChat.get(chatId) == null && ticket)) byChat.set(chatId, ticket);
    }
    return [...byChat.entries()].map(([chatId, ticket]) => ({ chatId, ticket }));
  }

  private async broadcast(
    recipients: Array<{ chatId: string; ticket: number | null }>,
    number: number,
    doctor: { firstName: string; lastName: string; room: string | null },
  ) {
    const name = escapeHtml(`${doctor.lastName} ${doctor.firstName}`.trim());
    const room = doctor.room ? ` (${escapeHtml(doctor.room)}-xona)` : '';
    const head = `📢 <b>Jonli navbat</b> — ${name}${room}\n\nHozir qabulda: <b>№${number}</b>`;
    for (const r of recipients) {
      let text = head;
      let silent = true;
      if (r.ticket) {
        if (r.ticket === number) {
          text = `🔔 <b>Navbatingiz keldi! №${number}</b>\n\n${name}${room} xonasiga kiring.`;
          silent = false;
        } else if (r.ticket > number) {
          const ahead = r.ticket - number - 1;
          text += `\nSizning navbatingiz: <b>№${r.ticket}</b> — oldingizda ${ahead} ta navbat.`;
          if (ahead <= 2) {
            text += '\n⏳ Tez orada sizning navbatingiz — xona oldida bo‘ling.';
            silent = false;
          }
        }
      }
      const result = await sendTelegramMessage(r.chatId, text, { silent });
      if (!result.ok) this.logger.debug?.(`Jonli navbat xabari ${r.chatId}: ${result.error}`);
      await new Promise((resolve) => setTimeout(resolve, 40)); // Telegram limiti: ~30 xabar/soniya
    }
  }

  // ─── Bemor ilovasi uchun ochiq holat (bemor ismlarisiz) ───

  /** Bitta shifokorning bugungi jonli navbati: hozirgi raqam, keyingi va kutayotganlar soni. */
  async publicState(doctorId: string) {
    const doctor = await this.prisma.doctor.findFirst({ where: { id: doctorId, isActive: true }, select: PUBLIC_QUEUE_DOCTOR });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const day = tashkentNow().key;
    const [st, list] = await Promise.all([this.readState(doctorId, day), this.dayList(doctorId, day)]);
    return this.publicShape(doctor, day, st, list);
  }

  /** Jonli navbati ulangan shifokorlar: bugun navbat chaqirgan yoki navbat guruhini ulaganlar. Faollari birinchi. */
  async liveDoctors() {
    const day = tashkentNow().key;
    const keys = await this.scanKeys(`bees:queue-state:*:${day}`);
    const calledToday = keys.map((k) => k.split(':')[2]).filter(Boolean);
    const doctors = await this.prisma.doctor.findMany({
      where: { isActive: true, OR: [{ id: { in: calledToday } }, { queueGroupChatId: { not: null } }] },
      select: PUBLIC_QUEUE_DOCTOR,
      orderBy: { lastName: 'asc' },
      take: 200,
    });
    const rows = await Promise.all(
      doctors.map(async (d) => {
        const [st, list] = await Promise.all([this.readState(d.id, day), this.dayList(d.id, day)]);
        return this.publicShape(d, day, st, list);
      }),
    );
    return rows.sort((a, b) => Number(b.active) - Number(a.active));
  }

  private publicShape<D>(doctor: D, day: string, st: { current: number }, list: Numbered[]) {
    const numbers = assignQueueNumbers(list);
    const waiting = list.filter((a) => CALLABLE.includes(a.status) && (numbers.get(a.id) ?? 0) > st.current).length;
    return {
      doctor,
      date: day,
      active: st.current > 0,
      current: st.current,
      next: st.current < MAX_QUEUE ? st.current + 1 : null,
      waiting,
      total: numbers.size,
      max: MAX_QUEUE,
    };
  }

  private async scanKeys(pattern: string) {
    const client = this.redis.getClient();
    const keys: string[] = [];
    let cursor = '0';
    do {
      const [next, batch] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
      cursor = next;
      keys.push(...batch);
    } while (cursor !== '0' && keys.length < 2000);
    return keys;
  }

  // ─── Yordamchilar ──────────────────────────────────

  private dayList(doctorId: string, day: string) {
    return this.prisma.appointment.findMany({
      where: { doctorId, date: new Date(day) },
      select: { id: true, date: true, startTime: true, createdAt: true, status: true },
    });
  }

  private async doctorInfo(doctorId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        room: true,
        queueGroupChatId: true,
        specialty: { select: { nameUz: true } },
      },
    });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    return doctor;
  }

  private doctorLine(doctor: { firstName: string; lastName: string; specialty: { nameUz: string } | null }) {
    const name = `${doctor.lastName} ${doctor.firstName}`.trim();
    return doctor.specialty?.nameUz ? `${name} — ${doctor.specialty.nameUz}` : name;
  }

  /** Guruhga yuboradi; guruh superguruhga aylangan bo'lsa yangi ID ni saqlab, qayta yuboradi. */
  private async sendToGroup(doctor: { id: string; queueGroupChatId: string | null }, html: string): Promise<boolean> {
    if (!doctor.queueGroupChatId) return false;
    let result = await sendTelegramMessage(doctor.queueGroupChatId, html);
    if (!result.ok && result.migrateToChatId) {
      await this.prisma.doctor.update({ where: { id: doctor.id }, data: { queueGroupChatId: result.migrateToChatId } });
      result = await sendTelegramMessage(result.migrateToChatId, html);
    }
    if (!result.ok) this.logger.warn(`Navbat guruhiga xabar yuborilmadi (shifokor ${doctor.id}): ${result.error}`);
    return result.ok;
  }
}
