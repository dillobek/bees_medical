import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { LoginOtpService } from '../common/login-otp.service';
import { CreateManualAppointmentDto } from './dto/create-manual-appointment.dto';
import { CreateTimeoffDto } from './dto/create-timeoff.dto';
import { UpdateAppointmentStatusDto } from './dto/update-appointment-status.dto';
import * as bcrypt from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import { TokenService } from '../common/security/token.service';
import { LoginAttemptsService } from '../common/security/login-attempts.service';
import { verifyTelegramInitData } from '../common/security/telegram-init-data';
import { BillingService } from '../billing/billing.service';
import { assignQueueNumbers } from './queue-call.service';

@Injectable()
export class DoctorPanelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: LoginOtpService,
    private readonly tokens: TokenService,
    private readonly attempts: LoginAttemptsService,
    private readonly billing: BillingService,
  ) {}

  private session(doctor: any) {
    return {
      id: doctor.id,
      firstName: doctor.firstName,
      lastName: doctor.lastName,
      phone: doctor.phone,
      photo: doctor.photo,
      room: doctor.room,
      specialtyId: doctor.specialtyId,
      specialty: doctor.specialty,
      price: doctor.price,
      avgServiceMin: doctor.avgServiceMin,
      clinicId: doctor.clinicId,
      clinic: doctor.clinic,
      paidChatEnabled: doctor.paidChatEnabled,
      personalSubscriptionEnabled: doctor.personalSubscriptionEnabled,
      personalSubscriptionApplicationStatus: doctor.personalSubscriptionApplicationStatus,
      ...this.tokens.issue({ sub: doctor.id, role: 'DOCTOR', clinicId: doctor.clinicId }),
    };
  }

  /** Mini App ichida: Telegram initData imzosi tekshiriladi, shifokor telegramId bo'yicha topiladi. */
  async loginWithTelegram(initData: string) {
    const { user: tg } = verifyTelegramInitData(initData);
    const found = await this.doctorByTelegram(String(tg.id));
    const doctor = found ? await this.prisma.doctor.findUnique({ where: { id: found.id }, include: { clinic: true, specialty: true } }) : null;
    if (!doctor || !doctor.isActive) throw new UnauthorizedException('Bu Telegram hisobi shifokor profiliga ulanmagan');
    return this.session(doctor);
  }

  /** Bemor profilidagi "Shifokor paneliga o'tish" qatori uchun. */
  async findActiveByTelegram(telegramId: string) {
    const found = await this.doctorByTelegram(telegramId);
    if (!found?.isActive) return { doctor: null };
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: found.id },
      select: { id: true, firstName: true, lastName: true, isActive: true, specialty: { select: { nameUz: true, nameRu: true } }, clinic: { select: { nameUz: true, nameRu: true } } },
    });
    return { doctor };
  }

  /**
   * Shifokorni Telegram akkaunti bo'yicha topadi: to'g'ridan-to'g'ri doctors.telegramId,
   * yoki admin panelda biriktirilgan bot foydalanuvchisi (doctors.telegramUserId = users.id).
   * Ikkinchi holatda telegramId ham yozib qo'yiladi (keyingi safar tezroq topiladi).
   */
  private async doctorByTelegram(telegramId: string) {
    if (!/^\d{1,20}$/.test(telegramId)) return null;
    const tgId = BigInt(telegramId);
    const direct = await this.prisma.doctor.findUnique({ where: { telegramId: tgId }, select: { id: true, isActive: true } });
    if (direct) return direct;
    const user = await this.prisma.user.findUnique({ where: { telegramId: tgId }, select: { id: true, telegramUsername: true } });
    if (!user) return null;
    const viaUser = await this.prisma.doctor.findFirst({ where: { telegramUserId: user.id, telegramId: null }, orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }], select: { id: true, isActive: true } });
    if (!viaUser) return null;
    await this.prisma.doctor
      .update({ where: { id: viaUser.id }, data: { telegramId: tgId, isTelegramLinked: true, ...(user.telegramUsername ? { telegramUsername: user.telegramUsername } : {}) } })
      .catch(() => undefined);
    return viaUser;
  }

  // ─── Auth ───────────────────────────────────────────

  async login(identifier: string, password: string) {
    const login = (identifier || '').trim();
    if (!login) throw new UnauthorizedException('Login yoki parol xato');
    await this.attempts.assertNotLocked('doctor', login);
    const matches = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      'SELECT id FROM doctors WHERE phone = $1 OR LOWER(COALESCE(username, \'\')) = LOWER($1) LIMIT 1',
      login,
    );
    const id = matches[0]?.id;
    const doctor = id
      ? await this.prisma.doctor.findUnique({ where: { id }, include: { clinic: true, specialty: true } })
      : null;
    // Bir xil xabar va vaqt — login mavjudligini oshkor qilmaydi.
    const valid = await this.attempts.verifyPassword(password, doctor?.password);
    if (!doctor || !valid) {
      await this.attempts.registerFailure('doctor', login);
      throw new UnauthorizedException('Login yoki parol xato');
    }
    await this.attempts.reset('doctor', login);

    const telegram = await this.prisma.$queryRawUnsafe<Array<{ telegramId: string | null }>>(
      'SELECT "telegramId"::text AS "telegramId" FROM doctors WHERE id = $1 LIMIT 1',
      doctor.id,
    );
    if (!telegram[0]?.telegramId) {
      throw new BadRequestException('Telegram bot hali bu shifokor profiliga ulanmagan');
    }
    return this.otp.issue({ actorType: 'DOCTOR', actorId: doctor.id, telegramId: telegram[0].telegramId, purpose: 'login' });
  }

  async verifyLoginOtp(challengeId: string, code: string) {
    const challenge = await this.otp.consume(challengeId, code, 'login');
    if (challenge.actorType !== 'DOCTOR') throw new ConflictException('Kod ushbu kabinetga tegishli emas');
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: challenge.actorId },
      include: { clinic: true, specialty: true },
    });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    return {
      id: doctor.id,
      firstName: doctor.firstName,
      lastName: doctor.lastName,
      phone: doctor.phone,
      specialtyId: doctor.specialtyId,
      specialty: doctor.specialty,
      price: doctor.price,
      avgServiceMin: doctor.avgServiceMin,
      clinicId: doctor.clinicId,
      clinic: doctor.clinic,
      ...this.tokens.issue({ sub: doctor.id, role: 'DOCTOR', clinicId: doctor.clinicId }),
    };
  }

  async requestPasswordReset(identifier: string) {
    const matches = await this.prisma.$queryRawUnsafe<Array<{ id: string; telegramId: string | null }>>(
      'SELECT id, "telegramId"::text AS "telegramId" FROM doctors WHERE phone = $1 OR LOWER(COALESCE(username, \'\')) = LOWER($1) LIMIT 1',
      identifier.trim(),
    );
    const doctor = matches[0];
    if (doctor?.telegramId) {
      try {
        const challenge = await this.otp.issue({ actorType: 'DOCTOR', actorId: doctor.id, telegramId: doctor.telegramId, purpose: 'password-reset' });
        return { ...challenge, delivered: true };
      } catch (error) {
        // A request must not reveal whether a username exists. Delivery failures are
        // intentionally indistinguishable from an unknown or unlinked account.
        return { delivered: false };
      }
    }
    return { delivered: false };
  }

  async resetPassword(challengeId: string, code: string, newPassword: string) {
    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new BadRequestException('Yangi parol 8–128 belgidan iborat bo‘lishi kerak');
    }
    const challenge = await this.otp.consume(challengeId, code, 'password-reset');
    if (challenge.actorType !== 'DOCTOR') throw new ConflictException('Kod ushbu kabinetga tegishli emas');
    await this.prisma.$executeRawUnsafe(
      'UPDATE doctors SET password = $1, "updatedAt" = NOW() WHERE id = $2',
      await bcrypt.hash(newPassword, 12),
      challenge.actorId,
    );
    return { success: true };
  }

  // ─── Appointments (My Patients) ─────────────────────

  async getMyAppointments(doctorId: string, date?: string) {
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime()))) {
      throw new BadRequestException('Sana YYYY-MM-DD formatida bo‘lishi kerak');
    }
    const where: any = { doctorId };
    if (date) where.date = new Date(date);
    const list = await this.prisma.appointment.findMany({
      where,
      include: { user: true, diagnosis: true },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
    // Bemor biriktirilmagan navbatlarni PNFL yoki telefon bo'yicha mavjud bemorga ulaymiz
    for (const a of list) {
      if (a.userId || a.status === 'CANCELLED') continue;
      const pnfl = (a.patientPnfl || '').replace(/\D/g, '');
      const local = (a.patientPhone || '').replace(/\D/g, '').slice(-9);
      let user: any = null;
      if (pnfl.length === 14) user = await this.prisma.user.findUnique({ where: { pnfl } });
      if (!user && local.length === 9) user = await this.prisma.user.findFirst({ where: { phone: { endsWith: local } } });
      if (!user) continue;
      await this.prisma.appointment.update({ where: { id: a.id }, data: { userId: user.id } });
      (a as any).userId = user.id;
      (a as any).user = user;
    }
    // Kunlik navbat raqami (№) — chaqirish tugmasi va Telegram xabarlari bilan bir xil tartib.
    const numbers = assignQueueNumbers(list);
    return list.map((a) => ({ ...a, queueNumber: numbers.get(a.id) ?? null }));
  }

  async updateAppointmentStatus(
    doctorId: string,
    appointmentId: string,
    dto: UpdateAppointmentStatusDto,
  ) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, doctorId },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    // If completing with diagnosis
    if (dto.status === 'COMPLETED' && dto.diagnosis) {
      await this.prisma.diagnosis.upsert({
        where: { appointmentId },
        create: {
          appointmentId,
          doctorId,
          description: dto.diagnosis,
          prescription: dto.prescription || null,
        },
        update: {
          description: dto.diagnosis,
          prescription: dto.prescription || null,
        },
      });
    }

    if (dto.status === 'CANCELLED' && appointment.status !== 'CANCELLED') {
      await this.billing.cancelAppointment(appointmentId);
    }
    if (dto.status === 'NO_SHOW' && appointment.status !== 'NO_SHOW') {
      await this.prisma.$transaction((tx) => this.billing.recordNoShow(tx, appointment));
    }
    const updateData: any = { status: dto.status };
    if (dto.finalPrice !== undefined && dto.finalPrice !== null) {
      updateData.finalPrice = dto.finalPrice;
    }

    return this.prisma.appointment.update({
      where: { id: appointmentId },
      data: updateData,
      include: { user: true, diagnosis: true },
    });
  }

  async cancelAppointment(doctorId: string, appointmentId: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, doctorId },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    // Oldindan to'langan bo'lsa — bemorning BeCoin hamyoniga qaytariladi.
    await this.billing.cancelAppointment(appointmentId);
    return this.prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId }, include: { user: true } });
  }


  // ─── Manual Appointment (Doctor adds patient) ───────

  async createManualAppointment(
    doctorId: string,
    dto: CreateManualAppointmentDto,
  ) {
    // Check if slot is available
    const existing = await this.prisma.appointment.findFirst({
      where: {
        doctorId,
        date: new Date(dto.date),
        startTime: dto.startTime,
        status: { in: ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'] },
      },
    });
    if (existing) {
      throw new ConflictException('Bu vaqt allaqachon band');
    }

    // Check time off
    const timeOff = await this.prisma.timeOff.findFirst({
      where: {
        doctorId,
        date: new Date(dto.date),
        OR: [
          { startTime: null, endTime: null },
          {
            startTime: { lte: dto.startTime },
            endTime: { gte: dto.endTime },
          },
        ],
      },
    });
    if (timeOff) {
      throw new ConflictException('Bu kun dam olish kuni — navbat qo\'shib bo\'lmaydi');
    }

    const patientName = (dto.patientName || [dto.firstName, dto.lastName].filter(Boolean).join(' ')).trim();
    if (!patientName) throw new BadRequestException('Bemorning ism-familiyasini kiriting');
    if (dto.endTime <= dto.startTime) throw new BadRequestException('Tugash vaqti boshlanishidan keyin bo‘lishi kerak');
    // Bazada shu bemor bo'lsa — navbat uning profiliga bog'lanadi (kasallik tarixi uchun).
    const phoneDigits = dto.patientPhone.replace(/\D/g, '').slice(-9);
    const or: any[] = [];
    if (dto.pnfl) or.push({ pnfl: dto.pnfl });
    if (dto.passportSeries) or.push({ passportSeries: dto.passportSeries });
    if (phoneDigits.length === 9) or.push({ phone: { endsWith: phoneDigits } });
    const user = or.length ? await this.prisma.user.findFirst({ where: { OR: or }, select: { id: true } }) : null;
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { price: true, firstVisitPrice: true } });

    return this.prisma.appointment.create({
      data: {
        doctorId,
        userId: user?.id ?? null,
        date: new Date(dto.date),
        startTime: dto.startTime,
        endTime: dto.endTime,
        patientName,
        patientPhone: dto.patientPhone,
        patientPnfl: dto.pnfl || null,
        basePrice: doctor?.firstVisitPrice || doctor?.price || null,
        paymentMethod: 'PAY_AT_CLINIC',
        bookingSource: 'DOCTOR',
        createdById: doctorId,
        status: 'ACCEPTED',
      },
    });
  }

  // ─── Schedule ───────────────────────────────────────

  async getSchedule(doctorId: string) {
    return this.prisma.schedule.findMany({
      where: { doctorId },
      orderBy: { dayOfWeek: 'asc' },
    });
  }

  async upsertSchedule(
    doctorId: string,
    dayOfWeek: number,
    startTime: string,
    endTime: string,
  ) {
    return this.prisma.schedule.upsert({
      where: { doctorId_dayOfWeek: { doctorId, dayOfWeek } },
      create: { doctorId, dayOfWeek, startTime, endTime },
      update: { startTime, endTime },
    });
  }

  async deleteScheduleDay(doctorId: string, dayOfWeek: number) {
    return this.prisma.schedule.deleteMany({
      where: { doctorId, dayOfWeek },
    });
  }

  // ─── Time Off ───────────────────────────────────────

  async getTimeOffs(doctorId: string) {
    return this.prisma.timeOff.findMany({
      where: { doctorId },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
  }

  async createTimeOff(doctorId: string, dto: CreateTimeoffDto) {
    const dateObj = new Date(dto.date);

    // Check if there are booked appointments in this time range
    const whereCondition: any = {
      doctorId,
      date: dateObj,
      status: { in: ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'] },
    };

    if (dto.startTime && dto.endTime) {
      // Partial day off - check overlapping appointments
      whereCondition.OR = [
        {
          startTime: { lt: dto.endTime },
          endTime: { gt: dto.startTime },
        },
      ];
    }

    const existingAppointments = await this.prisma.appointment.findMany({
      where: whereCondition,
    });

    if (existingAppointments.length > 0) {
      throw new ConflictException(
        'Cannot set time off: there are booked appointments in this time range',
      );
    }

    return this.prisma.timeOff.create({
      data: {
        doctorId,
        date: dateObj,
        startTime: dto.startTime || null,
        endTime: dto.endTime || null,
        reason: dto.reason || null,
      },
    });
  }

  async deleteTimeOff(doctorId: string, timeOffId: string) {
    const timeOff = await this.prisma.timeOff.findFirst({
      where: { id: timeOffId, doctorId },
    });
    if (!timeOff) throw new NotFoundException('Time off not found');
    return this.prisma.timeOff.delete({ where: { id: timeOffId } });
  }

  // ─── Settings (price, avgServiceMin) ────────────────

  private readonly settingsSelect = {
    id: true,
    price: true,
    firstVisitPrice: true,
    followUpPrice: true,
    familyDiscountPercent: true,
    avgServiceMin: true,
    subscriptionPrice: true,
    paidChatPrice: true,
    paidChatEnabled: true,
    paidChatApplicationStatus: true,
    personalSubscriptionEnabled: true,
    personalSubscriptionApplicationStatus: true,
  } as const;

  async getSettings(doctorId: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: this.settingsSelect });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }

  async updateSettings(
    doctorId: string,
    dto: {
      price?: number;
      firstVisitPrice?: number;
      followUpPrice?: number;
      familyDiscountPercent?: number;
      avgServiceMin?: number;
      subscriptionPrice?: number;
      paidChatPrice?: number;
      paidChatEnabled?: boolean;
    },
  ) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    const data: any = {};
    for (const key of ['avgServiceMin', 'familyDiscountPercent', 'subscriptionPrice', 'paidChatPrice', 'followUpPrice'] as const) {
      if (dto[key] !== undefined) data[key] = dto[key];
    }
    // Birinchi qabul narxi = asosiy narx (bemor ilovasida shu ko'rinadi).
    const first = dto.firstVisitPrice ?? dto.price;
    if (first !== undefined) {
      data.firstVisitPrice = first;
      data.price = first;
    }
    if (dto.paidChatEnabled !== undefined) {
      if (dto.paidChatEnabled && doctor.paidChatApplicationStatus !== 'APPROVED') {
        throw new BadRequestException('Shaxsiy chat hali tasdiqlanmagan. Avval ariza yuboring');
      }
      data.paidChatEnabled = dto.paidChatEnabled;
    }
    return this.prisma.doctor.update({ where: { id: doctorId }, data, select: this.settingsSelect });
  }

  // ─── Available Slots (for doctor panel) ─────────────

  async getAvailableSlots(doctorId: string, date: string) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime())) {
      throw new BadRequestException('Sana YYYY-MM-DD formatida bo‘lishi kerak');
    }
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { schedules: true },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const dateObj = new Date(date);
    const dayOfWeek = dateObj.getDay();

    const schedule = doctor.schedules.find((s) => s.dayOfWeek === dayOfWeek);
    if (!schedule) return [];

    const timeOffs = await this.prisma.timeOff.findMany({
      where: { doctorId, date: dateObj },
    });

    const fullDayOff = timeOffs.find((t) => !t.startTime && !t.endTime);
    if (fullDayOff) return [];

    const appointments = await this.prisma.appointment.findMany({
      where: {
        doctorId,
        date: dateObj,
        status: { in: ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'] },
      },
    });

    const slots: { startTime: string; endTime: string; available: boolean }[] = [];
    const avgMin = doctor.avgServiceMin || 30;

    const [startH, startM] = schedule.startTime.split(':').map(Number);
    const [endH, endM] = schedule.endTime.split(':').map(Number);

    let currentMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    while (currentMinutes + avgMin <= endMinutes) {
      const slotStart = `${String(Math.floor(currentMinutes / 60)).padStart(2, '0')}:${String(currentMinutes % 60).padStart(2, '0')}`;
      const slotEndMin = currentMinutes + avgMin;
      const slotEnd = `${String(Math.floor(slotEndMin / 60)).padStart(2, '0')}:${String(slotEndMin % 60).padStart(2, '0')}`;

      const isTimeOff = timeOffs.some((t) => {
        if (!t.startTime || !t.endTime) return false;
        return slotStart < t.endTime && slotEnd > t.startTime;
      });

      const isBooked = appointments.some(
        (a) => slotStart < a.endTime && slotEnd > a.startTime,
      );

      slots.push({
        startTime: slotStart,
        endTime: slotEnd,
        available: !isTimeOff && !isBooked,
      });

      currentMinutes = slotEndMin;
    }

    return slots;
  }
}
