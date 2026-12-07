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

  // ─── Navbatni chaqirish ────────────────────────────

  async callNext(doctorId: string) {
    const { key } = tashkentNow();
    const list = await this.dayList(doctorId, key);
    const numbers = assignQueueNumbers(list);
    const next = list
      .filter((a) => a.status === 'PENDING')
      .sort((x, y) => (numbers.get(x.id) || 0) - (numbers.get(y.id) || 0))[0];
    if (!next) throw new NotFoundException('Bugun chaqiriladigan navbat qolmadi');
    return this.call(doctorId, next.id);
  }

  async call(doctorId: string, appointmentId: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, doctorId },
      include: { user: { select: { firstName: true, lastName: true, telegramId: true, language: true } } },
    });
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (!CALLABLE.includes(appointment.status)) throw new BadRequestException('Bu navbatni chaqirib bo‘lmaydi (yakunlangan yoki bekor qilingan)');
    const day = appointment.date.toISOString().slice(0, 10);
    if (day !== tashkentNow().key) throw new BadRequestException('Faqat bugungi navbatni chaqirish mumkin');

    // Tugma ketma-ket bosilsa guruhga bir xil xabar ko'p ketmasin.
    const lock = await this.redis.getClient().set(`bees:queue-call:${appointmentId}`, '1', 'EX', 10, 'NX');
    if (!lock) throw new HttpException('Bu navbat hozirgina chaqirildi. 10 soniyadan keyin qayta urinib ko‘ring', HttpStatus.TOO_MANY_REQUESTS);

    const numbers = assignQueueNumbers(await this.dayList(doctorId, day));
    const queueNumber = numbers.get(appointment.id) ?? null;

    const updated =
      appointment.status === 'PENDING'
        ? await this.prisma.appointment.update({ where: { id: appointment.id }, data: { status: 'ACCEPTED' }, include: { user: true, diagnosis: true } })
        : await this.prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id }, include: { user: true, diagnosis: true } });

    const doctor = await this.doctorInfo(doctorId);
    const fullName =
      appointment.patientName?.trim() ||
      [appointment.user?.firstName, appointment.user?.lastName].filter(Boolean).join(' ').trim() ||
      'Bemor';
    const no = queueNumber ? `№${queueNumber}` : '';

    // 1) Shifokor guruhi
    let group = false;
    if (doctor.queueGroupChatId) {
      const lines = [
        `👤 ${escapeHtml(shortName(fullName))}`,
        `👨‍⚕️ ${escapeHtml(this.doctorLine(doctor))}`,
        doctor.room ? `🚪 Xona: <b>${escapeHtml(doctor.room)}</b>` : '',
        `🕐 ${appointment.startTime}`,
      ].filter(Boolean);
      group = await this.sendToGroup(doctor, `📢 <b>Navbat ${no}</b>\n\n${lines.join('\n')}`);
    }

    // 2) Bemorning o'ziga — bot orqali (navbat Telegram hisobiga bog'langan bo'lsa)
    let patient = false;
    const tg = appointment.user?.telegramId;
    if (tg) {
      const ru = appointment.user?.language === 'RU';
      const doctorName = escapeHtml(`${doctor.lastName} ${doctor.firstName}`.trim());
      const body = ru
        ? [
            no ? `Номер очереди: <b>${no}</b>` : '',
            `Пациент: ${escapeHtml(fullName)}`,
            `Врач: ${doctorName}`,
            doctor.room ? `Кабинет: <b>${escapeHtml(doctor.room)}</b>` : '',
          ]
        : [
            no ? `Navbat raqami: <b>${no}</b>` : '',
            `Bemor: ${escapeHtml(fullName)}`,
            `Shifokor: ${doctorName}`,
            doctor.room ? `Xona: <b>${escapeHtml(doctor.room)}</b>` : '',
          ];
      const text = [
        ru ? '🔔 <b>Ваша очередь подошла!</b>' : '🔔 <b>Navbatingiz keldi!</b>',
        body.filter(Boolean).join('\n'),
        ru ? 'Пожалуйста, пройдите к врачу.' : 'Iltimos, shifokor xonasiga kiring.',
      ].join('\n\n');
      const result = await sendTelegramMessage(tg.toString(), text);
      patient = result.ok;
      if (!result.ok) this.logger.warn(`Bemorga navbat xabari yuborilmadi (${appointment.id}): ${result.error}`);
    }

    return { appointment: { ...updated, queueNumber }, queueNumber, sent: { group, patient, groupLinked: !!doctor.queueGroupChatId } };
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
