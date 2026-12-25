import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../common/prisma.service';
import { Actor, signClinicMedicalUrl } from '../common/security';
import { tashkentNow, toMinutes } from '../billing/billing.service';
import { MediaService, UploadedFileLike } from '../media/media.service';
import { normalizePhone } from './admin-staff.service';

const PATIENT_SELECT = {
  id: true, firstName: true, lastName: true, phone: true, pnfl: true, passportSeries: true, birthDate: true, gender: true, createdAt: true,
} as const;

const QUEUE_INCLUDE = {
  doctor: { select: { id: true, firstName: true, lastName: true, price: true, firstVisitPrice: true, followUpPrice: true, room: true, specialty: { select: { nameUz: true, nameRu: true } } } },
  user: { select: { id: true, firstName: true, lastName: true, phone: true, pnfl: true } },
} as const;

const ACTIVE = ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'] as any[];
const PAY_ROLES = ['CLINIC_OWNER', 'CLINIC_ADMIN', 'DIRECTOR', 'CASHIER'];
const CHECKIN_ROLES = ['CLINIC_OWNER', 'CLINIC_ADMIN', 'DIRECTOR', 'RECEPTIONIST', 'NURSE'];

function hhmm(minutes: number) {
  const m = Math.min(Math.max(minutes, 0), 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function fullName(u: { firstName?: string | null; lastName?: string | null }) {
  return [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
}

/** Klinika CRM: qabulxona (offline bemor, navbat), kassa (to'lov), bildirishnomalar. */
@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  private clinicOf(actor: Actor) {
    if (!actor.clinicId) throw new ForbiddenException('Bu bo‘lim faqat klinika xodimlari uchun');
    return actor.clinicId;
  }

  // ─── Bemorlar ─────────────────────────────────────────

  async searchPatients(actor: Actor, q: string) {
    const clinicId = this.clinicOf(actor);
    const query = String(q || '').trim();
    if (query.length < 2) return [];
    let where: Prisma.UserWhereInput;
    const digits = query.replace(/\D/g, '');
    if (/^\d{14}$/.test(query)) where = { pnfl: query };
    else if (/^[A-Za-z]{2}\d{7}$/.test(query)) where = { passportSeries: query.toUpperCase() };
    else if (digits.length >= 7 && digits.length >= query.replace(/[\s+()-]/g, '').length) where = { phone: { contains: digits.slice(-9) } };
    else {
      const words = query.split(/\s+/).filter(Boolean).slice(0, 3);
      where = { AND: words.map((w) => ({ OR: [{ firstName: { contains: w, mode: 'insensitive' as const } }, { lastName: { contains: w, mode: 'insensitive' as const } }] })) };
    }
    const users = await this.prisma.user.findMany({ where, select: PATIENT_SELECT, take: 15, orderBy: { updatedAt: 'desc' } });
    if (!users.length) return [];
    const ids = users.map((u) => u.id);
    const [appointments, documents] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { userId: { in: ids }, doctor: { clinicId } },
        orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
        take: 100,
        include: { doctor: { select: { firstName: true, lastName: true, specialty: { select: { nameUz: true } } } }, diagnosis: true },
      }),
      this.prisma.clinic_medical_documents.findMany({ where: { userId: { in: ids }, clinicId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    ]);
    return users.map((u) => ({
      ...u,
      appointments: appointments.filter((a) => a.userId === u.id).slice(0, 10),
      medicalDocuments: documents.filter((d) => d.userId === u.id).slice(0, 10).map((d) => ({ ...d, fileUrl: signClinicMedicalUrl(d.fileUrl) })),
    }));
  }

  async createPatient(actor: Actor, body: Record<string, unknown>) {
    this.clinicOf(actor);
    const s = (k: string, max = 100) => (body[k] === undefined || body[k] === null ? '' : String(body[k]).trim().slice(0, max));
    const firstName = s('firstName');
    const lastName = s('lastName');
    const pnfl = s('pnfl', 14);
    const birthRaw = s('birthDate', 10);
    const passport = s('passportSeries', 9).toUpperCase().replace(/\s/g, '');
    const gender = s('gender', 10).toUpperCase();
    if (!firstName || !lastName) throw new BadRequestException('Ism va familiyani kiriting');
    if (!/^\d{14}$/.test(pnfl)) throw new BadRequestException('JSHSHIR aynan 14 ta raqam bo‘lishi kerak');
    const phone = normalizePhone(s('phone', 30));
    if (!phone) throw new BadRequestException('Telefon raqamni kiriting');
    if (passport && !/^[A-Z]{2}\d{7}$/.test(passport)) throw new BadRequestException('Pasport AB1234567 ko‘rinishida bo‘lishi kerak');
    let birthDate: Date | null = null;
    if (birthRaw) {
      birthDate = new Date(`${birthRaw}T00:00:00.000Z`);
      if (Number.isNaN(birthDate.getTime()) || birthDate > new Date()) throw new BadRequestException('Tug‘ilgan sana noto‘g‘ri');
    }

    // Shu JSHSHIR bilan bemor bor — yangisini yaratmaymiz, bo'sh maydonlarini to'ldirib qaytaramiz.
    const existing = await this.prisma.user.findUnique({ where: { pnfl }, select: { ...PATIENT_SELECT } });
    if (existing) {
      const patch: Prisma.UserUpdateInput = {};
      if (!existing.birthDate && birthDate) patch.birthDate = birthDate;
      if (!existing.passportSeries && passport) patch.passportSeries = passport;
      if (!existing.firstName) patch.firstName = firstName;
      if (!existing.lastName) patch.lastName = lastName;
      const user = Object.keys(patch).length
        ? await this.prisma.user.update({ where: { id: existing.id }, data: patch, select: PATIENT_SELECT }).catch(() => existing)
        : existing;
      return { ...user, existing: true };
    }

    const phoneOwner = await this.prisma.user.findUnique({ where: { phone }, select: { firstName: true, lastName: true, pnfl: true } });
    if (phoneOwner) {
      throw new ConflictException(
        `Bu telefon raqam boshqa bemorga biriktirilgan (${fullName(phoneOwner) || 'ismi kiritilmagan'}${phoneOwner.pnfl ? `, JSHSHIR …${phoneOwner.pnfl.slice(-4)}` : ''}). ` +
          'Bemorni qidiruvdan toping yoki boshqa telefon raqam kiriting.',
      );
    }
    if (passport) {
      const passOwner = await this.prisma.user.findUnique({ where: { passportSeries: passport }, select: { id: true } });
      if (passOwner) throw new ConflictException('Bu pasport seriyasi boshqa bemorga biriktirilgan');
    }
    try {
      return await this.prisma.user.create({
        data: {
          firstName,
          lastName,
          phone,
          pnfl,
          birthDate,
          passportSeries: passport || null,
          ...(gender === 'MALE' || gender === 'FEMALE' ? { gender: gender as any } : {}),
        },
        select: PATIENT_SELECT,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Bunday bemor allaqachon mavjud. Qidiruvdan toping');
      throw error;
    }
  }

  // ─── Shifokorlar va navbat ────────────────────────────

  doctors(actor: Actor) {
    return this.prisma.doctor.findMany({
      where: { clinicId: this.clinicOf(actor), isActive: true },
      orderBy: [{ lastName: 'asc' }],
      select: {
        id: true, firstName: true, lastName: true, room: true, price: true, firstVisitPrice: true, followUpPrice: true,
        familyDiscountPercent: true, avgServiceMin: true, specialty: { select: { id: true, nameUz: true, nameRu: true } },
      },
    });
  }

  async queue(actor: Actor) {
    const clinicId = this.clinicOf(actor);
    const today = new Date(`${tashkentNow().key}T00:00:00.000Z`);
    return this.prisma.appointment.findMany({
      where: { doctor: { clinicId }, date: today, status: { not: 'CANCELLED' } },
      orderBy: [{ startTime: 'asc' }],
      include: QUEUE_INCLUDE,
      take: 500,
    });
  }

  async createQueue(actor: Actor, body: Record<string, unknown>) {
    const clinicId = this.clinicOf(actor);
    const userId = String(body.userId || '');
    const doctorId = String(body.doctorId || '');
    const startTime = String(body.startTime || '');
    const visitType = body.visitType === 'FOLLOW_UP' ? 'FOLLOW_UP' : 'FIRST';
    const method = body.paymentMethod === 'CARD' ? 'CARD' : 'CASH';
    const dateKey = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : tashkentNow().key;
    const familyGroupId = typeof body.familyGroupId === 'string' && /^[0-9a-f-]{36}$/i.test(body.familyGroupId) ? body.familyGroupId : null;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) throw new BadRequestException('Vaqt HH:MM ko‘rinishida bo‘lishi kerak');
    if (dateKey < tashkentNow().key) throw new BadRequestException('O‘tgan sanaga navbat qo‘yib bo‘lmaydi');

    const [doctor, user] = await Promise.all([
      this.prisma.doctor.findFirst({ where: { id: doctorId, clinicId, isActive: true } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: PATIENT_SELECT }),
    ]);
    if (!doctor) throw new NotFoundException('Shifokor topilmadi yoki bu klinikada emas');
    if (!user) throw new NotFoundException('Bemor topilmadi');

    const date = new Date(`${dateKey}T00:00:00.000Z`);
    const clash = await this.prisma.appointment.findFirst({ where: { doctorId, date, startTime, status: { in: ACTIVE } }, select: { id: true } });
    if (clash) throw new ConflictException(`${startTime} da shifokorda boshqa bemor bor. Boshqa vaqt tanlang`);

    const base = visitType === 'FOLLOW_UP' ? doctor.followUpPrice || doctor.price : doctor.firstVisitPrice || doctor.price;
    let manual: number | undefined;
    if (body.finalPrice !== undefined && body.finalPrice !== null && body.finalPrice !== '') {
      manual = Number(body.finalPrice);
      if (!Number.isInteger(manual) || manual < 0 || manual > 100_000_000) throw new BadRequestException('Narx noto‘g‘ri');
    }
    const endTime = hhmm(toMinutes(startTime) + (doctor.avgServiceMin || 30));
    const isToday = dateKey === tashkentNow().key;

    const created = await this.prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.create({
        data: {
          doctorId,
          userId,
          date,
          startTime,
          endTime,
          status: 'ACCEPTED',
          bookingSource: 'OFFLINE',
          visitType,
          paymentMethod: method,
          paymentStatus: 'UNPAID',
          basePrice: base,
          finalPrice: manual ?? base,
          patientName: fullName(user) || null,
          patientPhone: user.phone,
          patientPnfl: user.pnfl,
          referralNote: body.referralNote ? String(body.referralNote).trim().slice(0, 1000) || null : null,
          createdById: actor.sub,
          receptionistId: actor.sub,
          checkedInAt: isToday ? new Date() : null,
          familyGroupId,
        },
      });
      // Oilaviy chegirma: guruhda 2+ bemor bo'lsa, hali to'lanmaganlarining hammasiga qo'llanadi.
      if (familyGroupId && doctor.familyDiscountPercent > 0) {
        const group = await tx.appointment.findMany({ where: { familyGroupId, paymentStatus: { not: 'PAID' }, status: { not: 'CANCELLED' } } });
        if (group.length >= 2) {
          for (const g of group) {
            const gBase = g.basePrice ?? g.finalPrice ?? 0;
            const pct = doctor.familyDiscountPercent;
            const discountAmount = Math.round((gBase * pct) / 100);
            await tx.appointment.update({ where: { id: g.id }, data: { discountPercent: pct, discountAmount, finalPrice: gBase - discountAmount } });
          }
        }
      }
      return appt;
    });

    const full = await this.prisma.appointment.findUniqueOrThrow({ where: { id: created.id }, include: QUEUE_INCLUDE });
    if (!familyGroupId) return full;
    const familySummary = await this.prisma.appointment.aggregate({
      where: { familyGroupId, status: { not: 'CANCELLED' } },
      _count: { id: true },
      _sum: { finalPrice: true },
    });
    return { ...full, familySummary };
  }

  private async ownAppointment(actor: Actor, id: string) {
    const appt = await this.prisma.appointment.findFirst({ where: { id, doctor: { clinicId: this.clinicOf(actor) } } });
    if (!appt) throw new NotFoundException('Navbat topilmadi');
    return appt;
  }

  async pay(actor: Actor, id: string, dto: { amount?: number; method?: string }) {
    if (!PAY_ROLES.includes(actor.role)) throw new ForbiddenException('To‘lovni faqat kassir yoki rahbar qabul qiladi');
    const appt = await this.ownAppointment(actor, id);
    if (appt.status === 'CANCELLED') throw new BadRequestException('Bekor qilingan navbat');
    if (appt.paymentStatus === 'PAID') throw new BadRequestException('Bu navbat allaqachon to‘langan');
    const amount = Number(dto.amount ?? appt.finalPrice ?? 0);
    if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) throw new BadRequestException('Summa noto‘g‘ri');
    const method = dto.method === 'CARD' ? 'CARD' : 'CASH';
    const marked = await this.prisma.appointment.updateMany({
      where: { id, paymentStatus: { not: 'PAID' } },
      data: { paymentStatus: 'PAID', paymentMethod: method, paidAmount: amount, paidAt: new Date(), cashierId: actor.sub },
    });
    if (marked.count === 0) throw new BadRequestException('Bu navbat allaqachon to‘langan');
    return this.prisma.appointment.findUniqueOrThrow({ where: { id }, include: QUEUE_INCLUDE });
  }

  async checkIn(actor: Actor, id: string) {
    if (!CHECKIN_ROLES.includes(actor.role)) throw new ForbiddenException('Bemor kelganini qabulxona belgilaydi');
    const appt = await this.ownAppointment(actor, id);
    if (appt.status === 'CANCELLED') throw new BadRequestException('Bekor qilingan navbat');
    if (appt.checkedInAt) return this.prisma.appointment.findUniqueOrThrow({ where: { id }, include: QUEUE_INCLUDE });
    return this.prisma.appointment.update({ where: { id }, data: { checkedInAt: new Date(), receptionistId: actor.sub }, include: QUEUE_INCLUDE });
  }

  // ─── Parol ────────────────────────────────────────────

  async changePassword(actor: Actor, currentPassword: string, newPassword: string) {
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) throw new BadRequestException('Yangi parol kamida 8 ta belgi bo‘lishi kerak');
    if (actor.role === 'CLINIC_OWNER') {
      const owner = await this.prisma.clinicOwner.findUnique({ where: { id: actor.sub }, select: { password: true } });
      if (!owner || !(await bcrypt.compare(String(currentPassword || ''), owner.password))) throw new UnauthorizedException('Joriy parol noto‘g‘ri');
      await this.prisma.clinicOwner.update({ where: { id: actor.sub }, data: { password: await bcrypt.hash(newPassword, 12) } });
      return { success: true };
    }
    const acc = await this.prisma.clinic_crm_accounts.findUnique({ where: { id: actor.sub }, select: { password: true } });
    if (!acc || !(await bcrypt.compare(String(currentPassword || ''), acc.password))) throw new UnauthorizedException('Joriy parol noto‘g‘ri');
    await this.prisma.clinic_crm_accounts.update({ where: { id: actor.sub }, data: { password: await bcrypt.hash(newPassword, 12), mustChangePassword: false } });
    return { success: true };
  }

  // ─── Bildirishnomalar (Founder → barcha klinika xodimlari) ─────

  async notifications(actor: Actor) {
    const list = await this.prisma.crm_notifications.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { crm_notification_reads: { where: { actorId: actor.sub }, select: { readAt: true } } },
    });
    return list.map(({ crm_notification_reads, ...n }) => ({ ...n, readAt: crm_notification_reads[0]?.readAt ?? null, isRead: crm_notification_reads.length > 0 }));
  }

  async markRead(actor: Actor, id: string) {
    const exists = await this.prisma.crm_notifications.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Bildirishnoma topilmadi');
    await this.prisma.crm_notification_reads.upsert({
      where: { notificationId_actorId: { notificationId: id, actorId: actor.sub } },
      create: { notificationId: id, actorId: actor.sub },
      update: {},
    });
    return { success: true };
  }

  async founderNotifications() {
    const list = await this.prisma.crm_notifications.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { _count: { select: { crm_notification_reads: true } } } });
    return list.map(({ _count, ...n }) => ({ ...n, readCount: _count.crm_notification_reads }));
  }

  async createNotification(body: Record<string, unknown>, image?: UploadedFileLike) {
    const title = String(body.title || '').trim().slice(0, 200);
    const text = String(body.body || '').trim().slice(0, 4000);
    if (title.length < 2 || text.length < 2) throw new BadRequestException('Sarlavha va matnni kiriting');
    const imageUrl = image?.buffer?.length ? (await this.media.save(image, 'docs', 'image')).url : null;
    return this.prisma.crm_notifications.create({ data: { title, body: text, imageUrl } });
  }
}
