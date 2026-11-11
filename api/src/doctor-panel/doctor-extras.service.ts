import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { MediaService, UploadedFileLike } from '../media/media.service';

const PROFILE_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
  photo: true,
  room: true,
  workLocation: true,
  experienceYears: true,
  price: true,
  firstVisitPrice: true,
  followUpPrice: true,
  familyDiscountPercent: true,
  avgServiceMin: true,
  biouz: true,
  bioru: true,
  username: true,
  isActive: true,
  isTelegramLinked: true,
  telegramUsername: true,
  subscriptionPrice: true,
  paidChatPrice: true,
  paidChatEnabled: true,
  paidChatApplicationStatus: true,
  personalSubscriptionEnabled: true,
  personalSubscriptionApplicationStatus: true,
  revenueSharePercent: true,
  clinicId: true,
  specialtyId: true,
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true, address: true, phone: true } },
} satisfies Prisma.DoctorSelect;

const VISIT_DOCTOR = {
  select: {
    id: true,
    firstName: true,
    lastName: true,
    specialty: { select: { nameUz: true, nameRu: true } },
    clinic: { select: { id: true, nameUz: true, nameRu: true } },
  },
} as const;

const PATIENT_SELECT = { id: true, firstName: true, lastName: true, phone: true, pnfl: true, passportSeries: true, birthDate: true, gender: true } as const;

function str(v: unknown, max: number) {
  if (v === undefined || v === null) return undefined;
  return String(v).trim().slice(0, max);
}

function int(v: unknown, min: number, max: number) {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new BadRequestException('Raqamli maydon noto‘g‘ri');
  return n;
}

function escapeHtml(s: unknown) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Shifokor kabinetining qo'shimcha bo'limlari: profil, xizmatlar, bemorlar, retseptlar, obunachilar. */
@Injectable()
export class DoctorExtrasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  // ─── Profil ───────────────────────────────────────────

  async profile(doctorId: string) {
    const d = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: PROFILE_SELECT });
    if (!d) throw new NotFoundException('Shifokor topilmadi');
    return { ...d, photoUrl: d.photo };
  }

  async updateProfile(doctorId: string, body: Record<string, unknown>, photo?: UploadedFileLike) {
    const data: Prisma.DoctorUpdateInput = {};
    const firstName = str(body.firstName, 100);
    const lastName = str(body.lastName, 100);
    if (firstName !== undefined) {
      if (!firstName) throw new BadRequestException('Ism bo‘sh bo‘lmasin');
      data.firstName = firstName;
    }
    if (lastName !== undefined) {
      if (!lastName) throw new BadRequestException('Familiya bo‘sh bo‘lmasin');
      data.lastName = lastName;
    }
    for (const key of ['room', 'workLocation', 'biouz', 'bioru'] as const) {
      const v = str(body[key], key.startsWith('bio') ? 4000 : 1000);
      if (v !== undefined) (data as any)[key] = v || null;
    }
    const exp = int(body.experienceYears, 0, 70);
    if (exp !== undefined) data.experienceYears = exp;
    const avg = int(body.avgServiceMin, 5, 480);
    if (avg !== undefined) data.avgServiceMin = avg;
    if (photo?.buffer?.length) {
      const saved = await this.media.save(photo, 'doctor', 'image');
      data.photo = saved.url;
    }
    await this.prisma.doctor.update({ where: { id: doctorId }, data });
    return this.profile(doctorId);
  }

  async changePassword(doctorId: string, currentPassword: string, newPassword: string) {
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) throw new BadRequestException('Yangi parol kamida 8 ta belgi bo‘lishi kerak');
    const d = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { password: true } });
    if (!d) throw new NotFoundException('Shifokor topilmadi');
    const ok = typeof currentPassword === 'string' && currentPassword.length > 0 && (await bcrypt.compare(currentPassword, d.password));
    if (!ok) throw new UnauthorizedException('Joriy parol noto‘g‘ri');
    await this.prisma.doctor.update({ where: { id: doctorId }, data: { password: await bcrypt.hash(newPassword, 12) } });
    return { success: true };
  }

  // ─── Qo'shimcha xizmatlar ─────────────────────────────

  extraServices(doctorId: string) {
    return this.prisma.doctor_extra_services.findMany({ where: { doctorId, isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  }

  async saveExtraServices(doctorId: string, services: { id?: string; nameUz: string; nameRu?: string; price: number }[]) {
    if (!Array.isArray(services) || services.length > 20) throw new BadRequestException('Ko‘pi bilan 20 ta xizmat');
    const clean = services.map((s, i) => {
      const nameUz = String(s?.nameUz || '').trim().slice(0, 200);
      const price = Number(s?.price);
      if (!nameUz || !Number.isInteger(price) || price < 0 || price > 100_000_000) throw new BadRequestException('Har bir xizmatning nomi va narxini to‘g‘ri kiriting');
      return { id: typeof s?.id === 'string' ? s.id : undefined, nameUz, nameRu: String(s?.nameRu || '').trim().slice(0, 200) || null, price, sortOrder: i };
    });
    const existing = await this.prisma.doctor_extra_services.findMany({ where: { doctorId }, select: { id: true } });
    const ids = new Set(existing.map((e) => e.id));
    await this.prisma.$transaction(async (tx) => {
      const keep: string[] = [];
      for (const s of clean) {
        if (s.id && ids.has(s.id)) {
          await tx.doctor_extra_services.update({ where: { id: s.id }, data: { nameUz: s.nameUz, nameRu: s.nameRu, price: s.price, sortOrder: s.sortOrder, isActive: true } });
          keep.push(s.id);
        } else {
          const created = await tx.doctor_extra_services.create({ data: { doctorId, nameUz: s.nameUz, nameRu: s.nameRu, price: s.price, sortOrder: s.sortOrder } });
          keep.push(created.id);
        }
      }
      // O'chirilganlar tarix uchun saqlanadi, faqat nofaol bo'ladi.
      await tx.doctor_extra_services.updateMany({ where: { doctorId, id: { notIn: keep } }, data: { isActive: false } });
    });
    return this.extraServices(doctorId);
  }

  // ─── Pullik xizmatlar holati va daromad ───────────────

  async paidChatRevenue(doctorId: string) {
    const d = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: PROFILE_SELECT });
    if (!d) throw new NotFoundException('Shifokor topilmadi');
    const now = new Date();
    const [chatActive, chatSum, subsActive, subsSum] = await Promise.all([
      this.prisma.paid_chat_accesses.count({ where: { doctorId, status: 'ACTIVE', expiresAt: { gt: now } } }),
      this.prisma.paid_chat_accesses.aggregate({ where: { doctorId }, _sum: { price: true }, _count: true }),
      this.prisma.doctor_subscriptions.count({ where: { doctorId, status: 'ACTIVE', nextPaymentDate: { gt: now } } }),
      this.prisma.doctor_subscription_payments.aggregate({ where: { status: 'PAID', doctor_subscriptions: { doctorId } }, _sum: { amount: true, doctorShareAmount: true }, _count: true }),
    ]);
    return {
      ...d,
      chat: { activeCount: chatActive, totalSales: chatSum._count, totalRevenue: chatSum._sum.price ?? 0 },
      subscriptions: { activeCount: subsActive, paidCount: subsSum._count, totalRevenue: subsSum._sum.amount ?? 0, doctorShare: subsSum._sum.doctorShareAmount ?? 0 },
    };
  }

  // ─── Bemorlar va kasallik tarixi ──────────────────────

  private patientWhere(q: string): Prisma.UserWhereInput {
    const query = q.trim();
    if (/^\d{14}$/.test(query)) return { pnfl: query };
    if (/^[A-Za-z]{2}\d{7}$/.test(query)) return { passportSeries: query.toUpperCase() };
    const digits = query.replace(/\D/g, '');
    if (digits.length >= 7 && digits.length === query.replace(/[\s+()-]/g, '').length) return { phone: { contains: digits.slice(-9) } };
    const words = query.split(/\s+/).filter(Boolean).slice(0, 3);
    return {
      AND: words.map((w) => ({ OR: [{ firstName: { contains: w, mode: 'insensitive' as const } }, { lastName: { contains: w, mode: 'insensitive' as const } }] })),
    };
  }

  async searchPatients(q: string) {
    if (!q || q.trim().length < 2) throw new BadRequestException('Kamida 2 ta belgi kiriting');
    return this.prisma.user.findMany({ where: this.patientWhere(q), select: PATIENT_SELECT, take: 20, orderBy: { updatedAt: 'desc' } });
  }

  private async visitsOf(userId: string) {
    const [appointments, prescriptions] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { userId, OR: [{ status: 'COMPLETED' }, { diagnosis: { isNot: null } }] },
        orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
        take: 100,
        include: { doctor: VISIT_DOCTOR, diagnosis: true },
      }),
      this.prisma.prescriptions.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    ]);
    const byAppt = new Map<string, any[]>();
    const loose: any[] = [];
    for (const rx of prescriptions) {
      if (rx.appointmentId) byAppt.set(rx.appointmentId, [...(byAppt.get(rx.appointmentId) || []), rx]);
      else loose.push(rx);
    }
    return appointments.map((a) => ({ ...a, prescriptions: byAppt.get(a.id) || [] })).concat(
      loose.map((rx) => ({ id: rx.id, date: rx.createdAt, doctor: null, diagnosis: { description: rx.diagnosis, prescription: rx.instructions }, prescriptions: [rx] }) as any),
    );
  }

  async patientHistory(userId: string) {
    const patient = await this.prisma.user.findUnique({ where: { id: userId }, select: PATIENT_SELECT });
    if (!patient) throw new NotFoundException('Bemor topilmadi');
    return { patient, appointments: await this.visitsOf(userId) };
  }

  async medicalHistorySearch(q: string) {
    const users = await this.searchPatients(q);
    const groups: any[] = [];
    for (const u of users.slice(0, 10)) {
      const visits = await this.visitsOf(u.id);
      if (!visits.length) continue;
      groups.push({ key: u.id, userId: u.id, name: [u.lastName, u.firstName].filter(Boolean).join(' ') || u.phone, pnfl: u.pnfl, phone: u.phone, visits });
    }
    return groups;
  }

  async attachPatient(doctorId: string, appointmentId: string, userId: string) {
    const [appointment, user] = await Promise.all([
      this.prisma.appointment.findFirst({ where: { id: appointmentId, doctorId } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: PATIENT_SELECT }),
    ]);
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (!user) throw new NotFoundException('Bemor topilmadi');
    if (appointment.userId && appointment.userId !== userId && appointment.paymentStatus === 'PAID') {
      throw new ForbiddenException('To‘langan navbatni boshqa bemorga o‘tkazib bo‘lmaydi');
    }
    return this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        userId,
        patientName: [user.firstName, user.lastName].filter(Boolean).join(' ') || appointment.patientName,
        patientPhone: user.phone || appointment.patientPhone,
        patientPnfl: user.pnfl || appointment.patientPnfl,
      },
      include: { user: { select: PATIENT_SELECT }, diagnosis: true },
    });
  }

  /**
   * Navbatga bemor biriktirilmagan bo'lsa (onlayn/bot/qo'lda yozilgan navbat),
   * PNFL yoki telefon orqali mavjud bemorni topadi; topilmasa navbatdagi
   * ism-telefon bilan yangi bemor yaratadi va navbatga biriktiradi.
   */
  async resolveAppointmentPatient(doctorId: string, appointmentId: string, opts: { create?: boolean } = {}) {
    const appointment = await this.prisma.appointment.findFirst({ where: { id: appointmentId, doctorId } });
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (appointment.userId) {
      const linked = await this.prisma.user.findUnique({ where: { id: appointment.userId }, select: PATIENT_SELECT });
      if (linked) return linked;
    }
    const pnfl = (appointment.patientPnfl || '').replace(/\D/g, '');
    const digits = (appointment.patientPhone || '').replace(/\D/g, '');
    const local = digits.length >= 9 ? digits.slice(-9) : '';
    let user: any = null;
    if (pnfl.length === 14) user = await this.prisma.user.findUnique({ where: { pnfl }, select: PATIENT_SELECT });
    if (!user && local) {
      user = await this.prisma.user.findFirst({ where: { phone: { endsWith: local } }, select: PATIENT_SELECT });
    }
    if (!user && opts.create) {
      if (!local) throw new BadRequestException('Navbatda bemor telefoni yo‘q. Bemorni qidiruv orqali tanlang yoki CRM’da qo‘shing');
      const [firstName, ...rest] = String(appointment.patientName || '').trim().split(/\s+/).filter(Boolean);
      try {
        user = await this.prisma.user.create({
          data: {
            phone: `+998${local}`,
            firstName: firstName || null,
            lastName: rest.join(' ') || null,
            pnfl: pnfl.length === 14 ? pnfl : null,
          },
          select: PATIENT_SELECT,
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          user = await this.prisma.user.findFirst({ where: { OR: [{ phone: { endsWith: local } }, ...(pnfl.length === 14 ? [{ pnfl }] : [])] }, select: PATIENT_SELECT });
        } else throw error;
      }
    }
    if (!user) return null;
    await this.prisma.appointment.update({ where: { id: appointmentId }, data: { userId: user.id } });
    return user;
  }

  // ─── Retseptlar ───────────────────────────────────────

  async prescriptionPatients(doctorId: string, q: string) {
    const query = (q || '').trim();
    if (query.length >= 2) return this.searchPatients(query);
    const recent = await this.prisma.appointment.findMany({
      where: { doctorId, userId: { not: null } },
      orderBy: { date: 'desc' },
      take: 200,
      select: { userId: true },
      distinct: ['userId'],
    });
    const ids = recent.map((r) => r.userId!).slice(0, 50);
    if (!ids.length) return [];
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: PATIENT_SELECT });
  }

  async prescriptions(doctorId: string) {
    const list = await this.prisma.prescriptions.findMany({
      where: { doctorId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { users: { select: PATIENT_SELECT } },
    });
    return list.map(({ users, ...rx }) => ({ ...rx, user: users, patient: users }));
  }

  async createPrescription(doctorId: string, dto: { userId?: string; appointmentId?: string; diagnosis: string; medications: any[]; instructions?: string }) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { clinicId: true, firstName: true, lastName: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    if (!dto.userId) {
      if (!dto.appointmentId) throw new BadRequestException('Bemorni tanlang');
      const resolved = await this.resolveAppointmentPatient(doctorId, dto.appointmentId, { create: true });
      if (!resolved) throw new BadRequestException('Bemorni qidiruv orqali tanlang');
      dto = { ...dto, userId: resolved.id };
    }
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId! }, select: { id: true } });
    if (!user) throw new NotFoundException('Bemor topilmadi');
    if (dto.appointmentId) {
      const a = await this.prisma.appointment.findFirst({ where: { id: dto.appointmentId, doctorId } });
      if (!a) throw new NotFoundException('Navbat topilmadi');
    }
    const diagnosis = String(dto.diagnosis || '').trim().slice(0, 2000);
    const medications = (Array.isArray(dto.medications) ? dto.medications : [])
      .map((m: any) => ({
        name: String(m?.name || '').trim().slice(0, 200),
        dosage: String(m?.dosage || '').trim().slice(0, 200),
        frequency: String(m?.frequency || '').trim().slice(0, 200),
        duration: String(m?.duration || '').trim().slice(0, 200),
      }))
      .filter((m) => m.name)
      .slice(0, 30);
    if (!diagnosis || !medications.length) throw new BadRequestException('Tashxis va kamida bitta dori majburiy');
    const code = `RX-${randomBytes(4).toString('hex').toUpperCase()}`;
    const rx = await this.prisma.prescriptions.create({
      data: {
        doctorId,
        userId: dto.userId!,
        clinicId: doctor.clinicId,
        appointmentId: dto.appointmentId || null,
        diagnosis,
        medications,
        instructions: dto.instructions ? String(dto.instructions).trim().slice(0, 4000) : null,
        publicToken: randomBytes(24).toString('hex'),
        code,
        sentAt: new Date(),
      },
    });
    await this.prisma.user_notifications.create({
      data: {
        userId: dto.userId!,
        title: 'Yangi retsept',
        body: `Dr. ${doctor.lastName} ${doctor.firstName} sizga retsept yozdi (${code}). "Tashxislarim" bo‘limida ko‘rishingiz mumkin.`,
        deepLink: 'diagnoses',
      },
    });
    return rx;
  }

  /** Chop etish uchun retsept (HTML; brauzer "PDF sifatida saqlash" ham qila oladi). */
  async prescriptionPrintable(doctorId: string, id: string) {
    const rx = await this.prisma.prescriptions.findFirst({
      where: { id, doctorId },
      include: {
        users: { select: PATIENT_SELECT },
        doctors: { select: { firstName: true, lastName: true, phone: true, specialty: { select: { nameUz: true } } } },
        clinics: { select: { nameUz: true, address: true, phone: true } },
      },
    });
    if (!rx) throw new NotFoundException('Retsept topilmadi');
    const meds = (Array.isArray(rx.medications) ? rx.medications : []) as any[];
    const date = new Date(rx.createdAt).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' });
    const birth = rx.users.birthDate ? new Date(rx.users.birthDate).toLocaleDateString('ru-RU') : '—';
    return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Retsept ${escapeHtml(rx.code)}</title>
<style>body{font-family:Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}h1{font-size:22px;margin:0}
.muted{color:#666;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border:1px solid #ccc;padding:8px;text-align:left;font-size:14px}
.box{border:1px solid #ddd;border-radius:8px;padding:12px;margin-top:14px}.row{display:flex;justify-content:space-between;gap:12px}@media print{body{margin:0}}</style></head>
<body><div class="row"><div><h1>${escapeHtml(rx.clinics.nameUz)}</h1><div class="muted">${escapeHtml(rx.clinics.address || '')} ${escapeHtml(rx.clinics.phone || '')}</div></div>
<div style="text-align:right"><b>RETSEPT</b><div class="muted">${escapeHtml(rx.code)} · ${escapeHtml(date)}</div></div></div>
<div class="box"><b>Bemor:</b> ${escapeHtml([rx.users.lastName, rx.users.firstName].filter(Boolean).join(' '))}<br><span class="muted">Tug‘ilgan sana: ${escapeHtml(birth)} · JSHSHIR: ${escapeHtml(rx.users.pnfl || '—')}</span></div>
<div class="box"><b>Tashxis:</b> ${escapeHtml(rx.diagnosis)}</div>
<table><thead><tr><th>#</th><th>Dori</th><th>Doza</th><th>Qabul qilish</th><th>Muddat</th></tr></thead><tbody>
${meds.map((m, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(m?.name)}</td><td>${escapeHtml(m?.dosage)}</td><td>${escapeHtml(m?.frequency)}</td><td>${escapeHtml(m?.duration)}</td></tr>`).join('')}
</tbody></table>
${rx.instructions ? `<div class="box"><b>Tavsiyalar:</b><br>${escapeHtml(rx.instructions).replace(/\n/g, '<br>')}</div>` : ''}
<div class="row" style="margin-top:32px"><div><b>Shifokor:</b> Dr. ${escapeHtml(rx.doctors.lastName)} ${escapeHtml(rx.doctors.firstName)}<br><span class="muted">${escapeHtml(rx.doctors.specialty?.nameUz || '')}</span></div><div>Imzo: ____________</div></div>
<p class="muted" style="margin-top:24px">Bee's Medical · bees.uz</p></body></html>`;
  }

  // ─── Obunachilar ──────────────────────────────────────

  async subscriptions(doctorId: string) {
    const list = await this.prisma.doctor_subscriptions.findMany({
      where: { doctorId, status: { not: 'CANCELLED' } },
      orderBy: { createdAt: 'desc' },
      include: { users: { select: PATIENT_SELECT }, doctor_subscription_payments: { orderBy: { dueDate: 'desc' }, take: 12 } },
    });
    const now = new Date();
    return list.map(({ users, doctor_subscription_payments, ...s }) => ({
      ...s,
      user: users,
      payments: doctor_subscription_payments,
      isActive: s.status === 'ACTIVE' && s.nextPaymentDate > now,
    }));
  }

  async subscription(doctorId: string, id: string) {
    const all = await this.subscriptions(doctorId);
    const sub = all.find((s) => s.id === id);
    if (!sub) throw new NotFoundException('Obuna topilmadi');
    return sub;
  }

  async subscriptionChildren(doctorId: string, id: string) {
    const sub = await this.prisma.doctor_subscriptions.findFirst({ where: { id, doctorId } });
    if (!sub) throw new NotFoundException('Obuna topilmadi');
    if (!sub.userId) return [];
    return this.prisma.userChild.findMany({ where: { userId: sub.userId }, orderBy: { createdAt: 'asc' } });
  }
}
