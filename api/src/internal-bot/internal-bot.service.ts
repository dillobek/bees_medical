import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Language } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { DoctorsService } from '../doctors/doctors.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { BillingService, CLICK_HOLD_MINUTES, tashkentNow, toMinutes } from '../billing/billing.service';
import { ClickService } from '../billing/click.service';
import { SettingsService } from '../billing/settings.service';
import { WalletService } from '../billing/wallet.service';
import { QUEUE_LINK_PENDING_PREFIX, QUEUE_LINK_PREFIX, QueueCallService } from '../doctor-panel/queue-call.service';
import { BotCreateAppointmentDto, BotCrmLinkDto, BotQueueGroupLinkDto, BotRealNameDto, BotRegisterUserDto, isDate, isTelegramId } from './internal-bot.dto';

const doctorPublic = {
  id: true,
  firstName: true,
  lastName: true,
  price: true,
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true } },
} as const;

const userPublic = { id: true, phone: true, firstName: true, lastName: true, realNameConfirmedAt: true, language: true } as const;

/**
 * Telegram bot (backend servisi) uchun ma'lumotlar qatlami.
 * Bot bazaga to'g'ridan-to'g'ri ulanmaydi — hammasi shu endpointlar orqali.
 * Foydalanuvchi Telegram ID bo'yicha aniqlanadi; bunga faqat bot kaliti bilan kirish mumkin.
 */
@Injectable()
export class InternalBotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly doctors: DoctorsService,
    private readonly appointments: AppointmentsService,
    private readonly billing: BillingService,
    private readonly click: ClickService,
    private readonly settings: SettingsService,
    private readonly wallet: WalletService,
    private readonly queue: QueueCallService,
  ) {}

  private tg(telegramId: string): bigint {
    if (!isTelegramId(telegramId)) throw new BadRequestException('Telegram ID noto‘g‘ri');
    return BigInt(telegramId);
  }

  private async requireUser(telegramId: string) {
    const user = await this.prisma.user.findUnique({ where: { telegramId: this.tg(telegramId) }, select: userPublic });
    if (!user) throw new NotFoundException('Foydalanuvchi ro‘yxatdan o‘tmagan');
    return user;
  }

  // ─── Foydalanuvchi ─────────────────────────────────

  async findUser(telegramId: string) {
    const user = await this.prisma.user.findUnique({ where: { telegramId: this.tg(telegramId) }, select: userPublic });
    return { user };
  }

  async registerUser(dto: BotRegisterUserDto) {
    const telegramId = this.tg(dto.telegramId);
    const data = {
      language: dto.language || Language.UZ,
      telegramId,
    };
    // Shu Telegram hisobi avval boshqa raqamga bog'langan bo'lsa — eski bog'lanishni uzamiz.
    await this.prisma.user.updateMany({ where: { telegramId, NOT: { phone: dto.phone } }, data: { telegramId: null } });
    const user = await this.prisma.user.upsert({
      where: { phone: dto.phone },
      create: { phone: dto.phone, ...data },
      update: { ...data, realNameConfirmedAt: null },
      select: userPublic,
    });
    return { user };
  }

  async setLanguage(telegramId: string, language: Language) {
    const user = await this.requireUser(telegramId);
    await this.prisma.user.update({ where: { id: user.id }, data: { language } });
    return { ok: true };
  }

  async setRealName(telegramId: string, dto: BotRealNameDto) {
    const user = await this.requireUser(telegramId);
    const firstName = dto.firstName.trim().replace(/\s+/g, ' ');
    const lastName = dto.lastName.trim().replace(/\s+/g, ' ');
    if (firstName.length < 2 || lastName.length < 2) throw new BadRequestException('Ism va familiyani kiriting');
    return { user: await this.prisma.user.update({ where: { id: user.id }, data: { firstName, lastName, realNameConfirmedAt: new Date() }, select: userPublic }) };
  }

  // ─── Katalog ───────────────────────────────────────

  regions() {
    return this.prisma.region.findMany({ select: { id: true, nameUz: true, nameRu: true }, orderBy: { nameUz: 'asc' } });
  }

  clinicsByRegion(regionId: string) {
    return this.prisma.clinic.findMany({
      where: { regionId },
      select: { id: true, nameUz: true, nameRu: true },
      orderBy: { nameUz: 'asc' },
    });
  }

  async specialtiesByClinic(clinicId: string) {
    const doctors = await this.prisma.doctor.findMany({
      where: { clinicId },
      select: { specialty: { select: { id: true, nameUz: true, nameRu: true } } },
      distinct: ['specialtyId'],
    });
    return doctors.map((d) => d.specialty);
  }

  doctorsByClinic(clinicId: string, specialtyId?: string) {
    return this.prisma.doctor.findMany({
      where: { clinicId, ...(specialtyId ? { specialtyId } : {}) },
      select: doctorPublic,
      orderBy: { firstName: 'asc' },
    });
  }

  async doctor(id: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, select: doctorPublic });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    return doctor;
  }

  async freeSlots(doctorId: string, date: string) {
    if (!isDate(date || '')) throw new BadRequestException('Sana YYYY-MM-DD formatida bo‘lishi kerak');
    const slots = await this.doctors.getAvailableSlots(doctorId, date);
    return slots.filter((s) => s.available).map((s) => ({ start: s.startTime, end: s.endTime }));
  }

  // ─── Navbatlar ─────────────────────────────────────

  async createAppointment(dto: BotCreateAppointmentDto) {
    const user = await this.requireUser(dto.telegramId);
    if (!user.realNameConfirmedAt) throw new BadRequestException('Avval haqiqiy ism-familiyangizni botda kiriting');
    const appointment = await this.appointments.create({
      doctorId: dto.doctorId,
      date: dto.date,
      startTime: dto.startTime,
      endTime: dto.endTime,
      userId: user.id,
      paymentMethod: dto.paymentMethod,
      patientName: dto.patientName.trim().replace(/\s+/g, ' '),
    } as any);
    const paymentUrl =
      appointment.status === 'PAYMENT_PENDING'
        ? (await this.click.createForAppointment(user.id, appointment.id).catch(() => null))?.data.paymentUrl || null
        : null;
    return { id: appointment.id, status: appointment.status, paymentStatus: appointment.paymentStatus, paymentUrl };
  }

  /** Shifokorga navbat olishdagi to'lov imkoniyatlari: narx, BeCoin balansi, Click, "klinikada to'lash". */
  async paymentOptions(telegramId: string, doctorId: string) {
    const user = await this.requireUser(telegramId);
    const doctor = await this.prisma.doctor.findFirst({
      where: { id: doctorId, isActive: true },
      select: { price: true, firstVisitPrice: true },
    });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const price = doctor.firstVisitPrice || doctor.price || 0;
    const [policy, summary] = await Promise.all([this.billing.policy(user.id), this.wallet.summary(user.id)]);
    return {
      price,
      canPayAtClinic: policy.canPayAtClinic,
      becoinBalance: summary.balance,
      becoinEnough: price > 0 && summary.balance >= price,
      clickEnabled: price > 0 && policy.clickEnabled,
    };
  }

  /** Olingan, hali to'lanmagan navbatni to'lash: BeCoin — darhol, Click — havola. */
  async payAppointment(telegramId: string, appointmentId: string, method: 'BECOIN' | 'CLICK') {
    const user = await this.requireUser(telegramId);
    const a = await this.prisma.appointment.findFirst({ where: { id: appointmentId, userId: user.id } });
    if (!a) throw new NotFoundException('Navbat topilmadi');
    if (a.paymentStatus === 'PAID') throw new ConflictException('Navbat allaqachon to‘langan');
    if (!['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(a.status)) throw new BadRequestException('Bu navbatni to‘lab bo‘lmaydi');
    const amount = a.finalPrice ?? a.basePrice ?? 0;
    if (amount <= 0) throw new BadRequestException('Navbat narxi belgilanmagan — klinikada to‘lanadi');
    if (method === 'CLICK') {
      if (!(await this.settings.clickConfigured())) throw new BadRequestException('Click to‘lovi hali ulanmagan');
      const link = await this.click.createForAppointment(user.id, a.id);
      return { paid: false, paymentUrl: link.data.paymentUrl };
    }
    await this.prisma.$transaction(async (tx) => {
      // Ikki marta bosilsa ham bir marta yechiladi (idempotencyKey + holatni qayta tekshirish)
      const fresh = await tx.appointment.findUniqueOrThrow({ where: { id: a.id } });
      if (fresh.paymentStatus === 'PAID') throw new ConflictException('Navbat allaqachon to‘langan');
      await this.wallet.move(tx, user.id, -amount, 'PAYMENT', { appointmentId: a.id, description: 'Navbat to‘lovi', idempotencyKey: `pay:${a.id}` });
      await tx.appointment.update({
        where: { id: a.id },
        data: {
          paymentStatus: 'PAID',
          paymentMethod: 'BECOIN',
          paidAmount: amount,
          beCoinPaid: amount,
          paidAt: new Date(),
          ...(a.status === 'PAYMENT_PENDING' ? { status: 'PENDING' } : {}),
        },
      });
    });
    return { paid: true, paymentUrl: null };
  }

  async userAppointments(telegramId: string) {
    const user = await this.requireUser(telegramId);
    return this.prisma.appointment.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        finalPrice: true,
        basePrice: true,
        paymentStatus: true,
        paymentMethod: true,
        doctor: { select: doctorPublic },
        diagnosis: { select: { description: true, prescription: true } },
      },
      orderBy: { date: 'desc' },
      take: 10,
    });
  }

  /**
   * Jonli navbat: bemorning bugungi navbati shifokor navbatida nechanchi ekanini,
   * oldinda nechta odam borligini va taxminiy kutish vaqtini qaytaradi.
   * Boshqa bemorlarning ismi yoki telefoni qaytarilmaydi — faqat sonlar.
   */
  async liveQueue(telegramId: string, appointmentId: string) {
    const user = await this.requireUser(telegramId);
    await this.billing.releaseStaleClickHolds();
    const mine = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, userId: user.id },
      select: {
        id: true, doctorId: true, date: true, startTime: true, endTime: true, status: true, checkedInAt: true,
        createdAt: true, paymentStatus: true, paymentMethod: true, finalPrice: true, basePrice: true,
        doctor: { select: doctorPublic },
      },
    });
    if (!mine) throw new NotFoundException('Navbat topilmadi');
    const now = tashkentNow();
    const day = mine.date.toISOString().slice(0, 10);
    const base = {
      id: mine.id,
      status: mine.status,
      date: day,
      startTime: mine.startTime,
      endTime: mine.endTime,
      checkedIn: !!mine.checkedInAt,
      doctor: mine.doctor,
      today: day === now.key,
      minutesToStart: day === now.key ? toMinutes(mine.startTime) - now.minutes : null,
      payment: {
        status: mine.paymentStatus,
        method: mine.paymentMethod,
        amount: mine.finalPrice ?? mine.basePrice ?? 0,
        // Click to'lovi kutilayotgan bo'lsa — vaqt qancha band turadi
        holdMinutesLeft:
          mine.status === 'PAYMENT_PENDING'
            ? Math.max(0, Math.ceil(CLICK_HOLD_MINUTES - (Date.now() - mine.createdAt.getTime()) / 60000))
            : null,
      },
    };
    if (day !== now.key || !['PENDING', 'ACCEPTED'].includes(mine.status)) return { ...base, queue: null };

    const list = await this.prisma.appointment.findMany({
      where: { doctorId: mine.doctorId, date: mine.date, status: { in: ['PENDING', 'ACCEPTED', 'COMPLETED', 'NO_SHOW'] } },
      select: { id: true, startTime: true, endTime: true, status: true },
      orderBy: { startTime: 'asc' },
    });
    const open = list.filter((a) => a.status === 'PENDING' || a.status === 'ACCEPTED');
    const ahead = open.filter((a) => a.startTime < mine.startTime).length;
    const current = open[0] || null;
    const slot = Math.max(5, toMinutes(mine.endTime) - toMinutes(mine.startTime));
    // Shifokor kechikishi: hali qabul qilinmagan eng birinchi bemorning vaqti o'tib ketgan bo'lsa
    const delay = current ? Math.max(0, now.minutes - toMinutes(current.startTime)) : 0;
    const byTime = Math.max(0, toMinutes(mine.startTime) - now.minutes);
    const wait = ahead === 0 ? 0 : Math.max(byTime, ahead * slot);
    return {
      ...base,
      queue: {
        ahead,
        position: ahead + 1,
        total: list.length,
        done: list.length - open.length,
        currentTime: current?.startTime || null,
        isYourTurn: current?.id === mine.id,
        delayMinutes: delay,
        waitMinutes: wait,
      },
    };
  }

  async cancelAppointment(telegramId: string, appointmentId: string) {
    const user = await this.requireUser(telegramId);
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, userId: user.id },
      select: { id: true, status: true },
    });
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (appointment.status !== 'PENDING' && appointment.status !== 'PAYMENT_PENDING') {
      throw new ConflictException('Faqat kutilayotgan navbatni bekor qilish mumkin');
    }
    // Oldindan to'langan bo'lsa (BeCoin/Click) pul BeCoin hamyoniga qaytadi
    await this.billing.cancelAppointment(appointment.id);
    return { ok: true };
  }

  async userDiagnoses(telegramId: string) {
    const user = await this.requireUser(telegramId);
    return this.prisma.diagnosis.findMany({
      where: { appointment: { userId: user.id } },
      select: {
        id: true,
        description: true,
        prescription: true,
        createdAt: true,
        doctor: { select: { firstName: true, lastName: true } },
        appointment: { select: { finalPrice: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  }

  // ─── Klinika CRM kabinetini Telegramga bog'lash ────

  async linkCrmAccount(dto: BotCrmLinkDto): Promise<{ status: 'linked' | 'expired' | 'not_found' }> {
    const raw = await this.redis.get(`bees:crm-link:${dto.linkId}`);
    if (!raw) return { status: 'expired' };
    const { accountId } = JSON.parse(raw) as { accountId: string };
    const accounts = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id FROM clinic_crm_accounts WHERE id = $1 LIMIT 1',
      accountId,
    );
    if (!accounts[0]) return { status: 'not_found' };
    await this.prisma.$executeRawUnsafe(
      'UPDATE clinic_crm_accounts SET "telegramId" = $1, "telegramUserId" = $2, "updatedAt" = NOW() WHERE id = $3',
      BigInt(dto.chatId),
      dto.telegramUserId,
      accountId,
    );
    return { status: 'linked' };
  }

  /** Bot guruhga `dq_<kod>` bilan qo'shilganda: kod bo'yicha shifokorni topib, guruhni unga bog'laydi. */
  async linkQueueGroup(dto: BotQueueGroupLinkDto): Promise<{ status: 'linked' | 'expired'; doctorName?: string }> {
    const key = `${QUEUE_LINK_PREFIX}${dto.code}`;
    const doctorId = await this.redis.get(key);
    if (!doctorId) return { status: 'expired' };
    await this.redis.del(key);
    await this.redis.del(`${QUEUE_LINK_PENDING_PREFIX}${doctorId}`);
    const doctor = await this.prisma.doctor.update({
      where: { id: doctorId },
      data: { queueGroupChatId: dto.chatId, queueGroupTitle: dto.title?.trim() || null },
      select: { firstName: true, lastName: true },
    });
    return { status: 'linked', doctorName: `${doctor.lastName} ${doctor.firstName}`.trim() };
  }

  // ─── Jonli navbat (bot orqali kuzatish) ────────────

  followQueue(doctorId: string, chatId: string, ticket?: number) {
    return this.queue.subscribe(doctorId, chatId, ticket);
  }

  unfollowQueue(doctorId: string, chatId: string) {
    return this.queue.unsubscribe(doctorId, chatId);
  }
}
