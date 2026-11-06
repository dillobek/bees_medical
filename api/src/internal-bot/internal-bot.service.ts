import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Language } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { DoctorsService } from '../doctors/doctors.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { BotCreateAppointmentDto, BotCrmLinkDto, BotRegisterUserDto, isDate, isTelegramId } from './internal-bot.dto';

const doctorPublic = {
  id: true,
  firstName: true,
  lastName: true,
  price: true,
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true } },
} as const;

const userPublic = { id: true, phone: true, firstName: true, lastName: true, language: true } as const;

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
      firstName: dto.firstName || undefined,
      lastName: dto.lastName || undefined,
      language: dto.language || Language.UZ,
      telegramId,
    };
    // Shu Telegram hisobi avval boshqa raqamga bog'langan bo'lsa — eski bog'lanishni uzamiz.
    await this.prisma.user.updateMany({ where: { telegramId, NOT: { phone: dto.phone } }, data: { telegramId: null } });
    const user = await this.prisma.user.upsert({
      where: { phone: dto.phone },
      create: { phone: dto.phone, ...data },
      update: data,
      select: userPublic,
    });
    return { user };
  }

  async setLanguage(telegramId: string, language: Language) {
    const user = await this.requireUser(telegramId);
    await this.prisma.user.update({ where: { id: user.id }, data: { language } });
    return { ok: true };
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
    const appointment = await this.appointments.create({
      doctorId: dto.doctorId,
      date: dto.date,
      startTime: dto.startTime,
      endTime: dto.endTime,
      userId: user.id,
    });
    return { id: appointment.id, status: appointment.status };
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
        doctor: { select: doctorPublic },
        diagnosis: { select: { description: true, prescription: true } },
      },
      orderBy: { date: 'desc' },
      take: 10,
    });
  }

  async cancelAppointment(telegramId: string, appointmentId: string) {
    const user = await this.requireUser(telegramId);
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, userId: user.id },
      select: { id: true, status: true },
    });
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (appointment.status !== 'PENDING') throw new ConflictException('Faqat kutilayotgan navbatni bekor qilish mumkin');
    await this.prisma.appointment.update({ where: { id: appointment.id }, data: { status: 'CANCELLED' } });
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
}
