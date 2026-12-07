import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { escapeHtml, sendTelegramMessage } from '../common/telegram';
import { tashkentNow } from '../billing/billing.service';

/** Navbat raqami beriladigan holatlar (bekor qilingan va to'lovi kutilayotganlar raqam olmaydi). */
export const NUMBERED_STATUSES = ['PENDING', 'ACCEPTED', 'COMPLETED', 'NO_SHOW'] as const;
/** Chaqirish mumkin bo'lgan holatlar. */
const CALLABLE = ['PENDING', 'ACCEPTED'];
const LINK_TTL_SECONDS = 15 * 60;
export const MAX_QUEUE = 100;
export const QUEUE_LINK_PREFIX = 'bees:queue-group-link:';
/** Shifokorning hali ishlatilmagan ulash havolasi bormi (panel shu bo'yicha kutadi). */
export const QUEUE_LINK_PENDING_PREFIX = 'bees:queue-group-pending:';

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
  ) {}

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
    };
  }

  async resetState(doctorId: string) {
    await this.redis.del(this.stateKey(doctorId, tashkentNow().key));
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

    // 2) Shu raqamda yozilgan bemorning o'ziga — bot orqali
    let patient = false;
    const tg = appointment?.user?.telegramId;
    if (appointment && tg) {
      const ru = appointment.user?.language === 'RU';
      const doctorName = escapeHtml(`${doctor.lastName} ${doctor.firstName}`.trim());
      const body = ru
        ? [`Номер очереди: <b>№${number}</b>`, `Пациент: ${escapeHtml(fullName || '')}`, `Врач: ${doctorName}`, doctor.room ? `Кабинет: <b>${escapeHtml(doctor.room)}</b>` : '']
        : [`Navbat raqami: <b>№${number}</b>`, `Bemor: ${escapeHtml(fullName || '')}`, `Shifokor: ${doctorName}`, doctor.room ? `Xona: <b>${escapeHtml(doctor.room)}</b>` : ''];
      const text = [
        ru ? '🔔 <b>Ваша очередь подошла!</b>' : '🔔 <b>Navbatingiz keldi!</b>',
        body.filter(Boolean).join('\n'),
        ru ? 'Пожалуйста, пройдите к врачу.' : 'Iltimos, shifokor xonasiga kiring.',
      ].join('\n\n');
      const result = await sendTelegramMessage(tg.toString(), text);
      patient = result.ok;
      if (!result.ok) this.logger.warn(`Bemorga navbat xabari yuborilmadi (${appointment.id}): ${result.error}`);
    }

    // Holatni saqlash: hozirgi raqam = chaqirilgan raqam, "Keyingi" shundan davom etadi.
    const st = await this.readState(doctorId, day);
    const called = Array.from(new Set([...st.called, number])).sort((a, b) => a - b);
    await this.redis.set(this.stateKey(doctorId, day), JSON.stringify({ current: number, called }), 2 * 24 * 3600);

    return {
      queueNumber: number,
      appointmentId: appointment?.id ?? null,
      patientName: fullName ? shortName(fullName) : null,
      sent: { group, patient, groupLinked: !!doctor.queueGroupChatId, hasPatient: !!appointment },
      state: await this.state(doctorId),
    };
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
