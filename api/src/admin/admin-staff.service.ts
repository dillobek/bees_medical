import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../common/prisma.service';
import { Actor, assertClinicAccess, isFounder } from '../common/security';
import { MediaService, UploadedFileLike } from '../media/media.service';

type Body = Record<string, unknown>;

const DOCTOR_INCLUDE = {
  clinic: { select: { id: true, nameUz: true, nameRu: true, address: true, phone: true } },
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
} as const;

/** Bo'sh qatorni "berilmagan" deb hisoblaydi (FormData hamma narsani matn qilib yuboradi). */
function text(body: Body, key: string, max: number) {
  const v = body[key];
  if (v === undefined || v === null) return undefined;
  return String(v).trim().slice(0, max);
}

function int(body: Body, key: string, min: number, max: number, label: string) {
  const v = body[key];
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new BadRequestException(`${label}: ${min}–${max} oralig‘ida butun son kiriting`);
  return n;
}

function bool(body: Body, key: string) {
  const v = body[key];
  if (v === undefined || v === null || v === '') return undefined;
  return v === true || v === 'true' || v === '1' || v === 1;
}

/** +998 XX XXX XX XX ko'rinishiga keltiradi. */
export function normalizePhone(raw: string | undefined) {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('998') ? digits.slice(3) : digits.length === 9 ? digits : null;
  if (!local) throw new BadRequestException('Telefon raqam +998XXXXXXXXX formatida bo‘lishi kerak');
  return `+998${local}`;
}

function uniqueError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const target = String((error.meta as any)?.target || '');
    if (target.includes('phone')) throw new ConflictException('Bu telefon raqam boshqa xodimga biriktirilgan');
    if (target.includes('username')) throw new ConflictException('Bu login band. Boshqa login tanlang');
    if (target.includes('telegramId')) throw new ConflictException('Bu Telegram akkaunt boshqa xodimga biriktirilgan');
    throw new ConflictException('Bunday ma’lumot allaqachon mavjud');
  }
  throw error;
}

/**
 * Bosh admin (Founder) va klinika menejerlari uchun xodimlarni boshqarish:
 * shifokorlarni to'liq tahrirlash, faollik / pullik xizmat ruxsatlari, hamshiralar.
 */
@Injectable()
export class AdminStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  // ─── Telegram orqali bog'lash uchun bot foydalanuvchilari ─────────

  async telegramCandidates(q: string) {
    const query = String(q || '').trim().replace(/^@/, '');
    const where: Prisma.UserWhereInput = { telegramId: { not: null } };
    const digits = query.replace(/\D/g, '');
    if (digits.length >= 7) where.phone = { contains: digits.slice(-9) };
    else if (query.length >= 2) {
      where.OR = [
        { firstName: { contains: query, mode: 'insensitive' } },
        { lastName: { contains: query, mode: 'insensitive' } },
        { telegramUsername: { contains: query, mode: 'insensitive' } },
      ];
    }
    const users = await this.prisma.user.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: { id: true, firstName: true, lastName: true, phone: true, telegramId: true, telegramUsername: true },
    });
    const ids = users.map((u) => u.id);
    const tgIds = users.map((u) => u.telegramId).filter((v): v is bigint => v !== null);
    const [doctors, nurses, crm] = await Promise.all([
      this.prisma.doctor.findMany({ where: { OR: [{ telegramUserId: { in: ids } }, { telegramId: { in: tgIds } }] }, select: { telegramUserId: true, telegramId: true } }),
      this.prisma.nurses.findMany({ where: { OR: [{ telegramUserId: { in: ids } }, { telegramId: { in: tgIds } }] }, select: { telegramUserId: true, telegramId: true } }),
      this.prisma.clinic_crm_accounts.findMany({ where: { OR: [{ telegramUserId: { in: ids } }, { telegramId: { in: tgIds } }] }, select: { telegramUserId: true, telegramId: true } }),
    ]);
    const hit = (rows: { telegramUserId: string | null; telegramId: bigint | null }[], u: (typeof users)[number]) =>
      rows.some((r) => r.telegramUserId === u.id || (r.telegramId !== null && r.telegramId === u.telegramId));
    return users.map((u) => {
      const linkedAs = [hit(doctors, u) ? 'Shifokor' : '', hit(nurses, u) ? 'Hamshira' : '', hit(crm, u) ? 'CRM xodim' : ''].filter(Boolean);
      const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ') || u.phone;
      return { ...u, telegramId: u.telegramId?.toString() ?? null, fullName, name: fullName, linkedAs, available: linkedAs.length === 0 };
    });
  }

  private async linkTelegram(userId: string | undefined) {
    if (!userId) return {};
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { telegramId: true, telegramUsername: true } });
    if (!user?.telegramId) throw new BadRequestException('Tanlangan foydalanuvchi Telegram botdan ro‘yxatdan o‘tmagan');
    return { telegramUserId: userId, telegramId: user.telegramId, telegramUsername: user.telegramUsername ?? null };
  }

  // ─── Shifokorlar ──────────────────────────────────────

  private async doctorData(body: Body, create: boolean) {
    const data: Record<string, any> = {};
    const required = (key: string, label: string, max = 100) => {
      const v = text(body, key, max);
      if (create && !v) throw new BadRequestException(`${label} kiritilmagan`);
      if (v !== undefined && v === '' && !create) throw new BadRequestException(`${label} bo‘sh bo‘lmasin`);
      if (v) data[key] = v;
    };
    required('firstName', 'Ism');
    const lastName = text(body, 'lastName', 100);
    if (lastName !== undefined) data.lastName = lastName;
    if (create && data.lastName === undefined) data.lastName = '';

    const phone = text(body, 'phone', 30);
    if (create && !phone) throw new BadRequestException('Telefon raqam kiritilmagan');
    if (phone) data.phone = normalizePhone(phone);

    const username = text(body, 'username', 64);
    if (username !== undefined) {
      if (username && !/^[a-z0-9._-]{3,64}$/i.test(username)) throw new BadRequestException('Login faqat lotin harf, raqam, nuqta va chiziqchadan iborat bo‘lsin (kamida 3 ta)');
      data.username = username ? username.toLowerCase() : null;
    }

    const password = text(body, 'password', 128);
    if (create && !password) throw new BadRequestException('Parol kiritilmagan');
    if (password) {
      if (password.length < 8) throw new BadRequestException('Parol kamida 8 ta belgi bo‘lishi kerak');
      data.password = await bcrypt.hash(password, 12);
    }

    for (const key of ['clinicId', 'specialtyId'] as const) {
      const v = text(body, key, 64);
      if (create && !v) throw new BadRequestException(key === 'clinicId' ? 'Klinika tanlanmagan' : 'Mutaxassislik tanlanmagan');
      if (v) data[key] = v;
    }
    for (const key of ['room', 'workLocation'] as const) {
      const v = text(body, key, key === 'workLocation' ? 1000 : 100);
      if (v !== undefined) data[key] = v || null;
    }
    for (const key of ['biouz', 'bioru'] as const) {
      const v = text(body, key, 4000);
      if (v !== undefined) data[key] = v || null;
    }

    const ints: [string, number, number, string][] = [
      ['experienceYears', 0, 70, 'Tajriba'],
      ['firstVisitPrice', 0, 100_000_000, 'Birinchi ko‘rik narxi'],
      ['followUpPrice', 0, 100_000_000, 'Qayta ko‘rik narxi'],
      ['price', 0, 100_000_000, 'Narx'],
      ['avgServiceMin', 5, 480, 'Qabul davomiyligi'],
      ['revenueSharePercent', 0, 100, 'Shifokor ulushi'],
      ['familyDiscountPercent', 0, 100, 'Oilaviy chegirma'],
      ['subscriptionPrice', 0, 100_000_000, 'Obuna narxi'],
      ['paidChatPrice', 0, 100_000_000, 'Chat narxi'],
    ];
    for (const [key, min, max, label] of ints) {
      const v = int(body, key, min, max, label);
      if (v !== undefined) data[key] = v;
    }
    // Bemor ilovasida ko'rinadigan asosiy narx = birinchi ko'rik narxi.
    if (data.firstVisitPrice !== undefined && data.price === undefined) data.price = data.firstVisitPrice;
    if (data.price !== undefined && data.firstVisitPrice === undefined && create) data.firstVisitPrice = data.price;

    const isActive = bool(body, 'isActive');
    if (isActive !== undefined) data.isActive = isActive;
    return data;
  }

  private async checkRefs(data: Record<string, any>) {
    if (data.clinicId && !(await this.prisma.clinic.findUnique({ where: { id: data.clinicId }, select: { id: true } }))) throw new NotFoundException('Klinika topilmadi');
    if (data.specialtyId && !(await this.prisma.specialty.findUnique({ where: { id: data.specialtyId }, select: { id: true } }))) throw new NotFoundException('Mutaxassislik topilmadi');
  }

  async createDoctor(actor: Actor, body: Body, photo?: UploadedFileLike) {
    const data = await this.doctorData(body, true);
    assertClinicAccess(actor, data.clinicId);
    await this.checkRefs(data);
    Object.assign(data, await this.linkTelegram(text(body, 'telegramUserId', 64) || undefined));
    if (photo?.buffer?.length) data.photo = (await this.media.save(photo, 'doctor', 'image')).url;
    try {
      return await this.prisma.doctor.create({ data: data as any, include: DOCTOR_INCLUDE });
    } catch (error) {
      uniqueError(error);
    }
  }

  async updateDoctor(actor: Actor, id: string, body: Body, photo?: UploadedFileLike) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, select: { clinicId: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    assertClinicAccess(actor, doctor.clinicId);
    const data = await this.doctorData(body, false);
    if (data.clinicId && data.clinicId !== doctor.clinicId && !isFounder(actor)) throw new ForbiddenException('Shifokorni boshqa klinikaga faqat bosh admin o‘tkaza oladi');
    // Pullik xizmat narxi va ulushini faqat bosh admin o'zgartiradi.
    if (!isFounder(actor)) {
      delete data.revenueSharePercent;
      delete data.subscriptionPrice;
      delete data.paidChatPrice;
    }
    await this.checkRefs(data);
    const tg = text(body, 'telegramUserId', 64);
    if (tg) Object.assign(data, await this.linkTelegram(tg));
    if (bool(body, 'removePhoto')) data.photo = null;
    if (photo?.buffer?.length) data.photo = (await this.media.save(photo, 'doctor', 'image')).url;
    try {
      return await this.prisma.doctor.update({ where: { id }, data: data as any, include: DOCTOR_INCLUDE });
    } catch (error) {
      uniqueError(error);
    }
  }

  async setDoctorActive(actor: Actor, id: string, isActive: boolean) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, select: { clinicId: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    assertClinicAccess(actor, doctor.clinicId);
    return this.prisma.doctor.update({ where: { id }, data: { isActive }, include: DOCTOR_INCLUDE });
  }

  /** Pullik chat ruxsati (ariza tasdiqlash / rad etish / o'chirish) va narxi. */
  async setPaidChat(id: string, dto: { enabled?: boolean; reject?: boolean; price?: number }) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, select: { id: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const data: Prisma.DoctorUpdateInput = { paidChatReviewedAt: new Date() };
    if (dto.reject) {
      data.paidChatEnabled = false;
      data.paidChatApplicationStatus = 'REJECTED';
    } else if (dto.enabled !== undefined) {
      data.paidChatEnabled = dto.enabled;
      data.paidChatApplicationStatus = dto.enabled ? 'APPROVED' : 'NONE';
    }
    if (dto.price !== undefined) data.paidChatPrice = dto.price;
    return this.prisma.doctor.update({ where: { id }, data, include: DOCTOR_INCLUDE });
  }

  /** Shaxsiy (oylik) obuna ruxsati va narxi. */
  async setPersonalSubscription(id: string, dto: { enabled?: boolean; reject?: boolean; price?: number }) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, select: { id: true, subscriptionPrice: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const data: Prisma.DoctorUpdateInput = { personalSubscriptionReviewedAt: new Date() };
    if (dto.reject) {
      data.personalSubscriptionEnabled = false;
      data.personalSubscriptionApplicationStatus = 'REJECTED';
    } else if (dto.enabled !== undefined) {
      data.personalSubscriptionEnabled = dto.enabled;
      data.personalSubscriptionApplicationStatus = dto.enabled ? 'APPROVED' : 'NONE';
      if (dto.enabled && !doctor.subscriptionPrice && !dto.price) throw new BadRequestException('Obuna narxini kiriting');
    }
    if (dto.price !== undefined) data.subscriptionPrice = dto.price;
    return this.prisma.doctor.update({ where: { id }, data, include: DOCTOR_INCLUDE });
  }

  // ─── Klinika xodimlari (CRM kabinetlari) — klinika menejeri uchun ─────

  async linkStaffTelegram(accountId: string, telegramUserId?: string) {
    if (!telegramUserId) return;
    const link = await this.linkTelegram(telegramUserId);
    try {
      await this.prisma.clinic_crm_accounts.update({ where: { id: accountId }, data: { telegramUserId: link.telegramUserId, telegramId: link.telegramId } });
    } catch (error) {
      uniqueError(error);
    }
  }

  async assertStaffInClinic(actor: Actor, accountId: string) {
    const acc = await this.prisma.clinic_crm_accounts.findUnique({ where: { id: accountId }, select: { clinicId: true, role: true } });
    if (!acc) throw new NotFoundException('Xodim topilmadi');
    assertClinicAccess(actor, acc.clinicId);
    return acc;
  }

  // ─── Hamshiralar ──────────────────────────────────────

  private readonly nurseSelect = {
    id: true, firstName: true, lastName: true, phone: true, username: true, clinicId: true, isActive: true,
    telegramUserId: true, telegramId: true, createdAt: true, updatedAt: true,
    clinics: { select: { id: true, nameUz: true, nameRu: true } },
  } as const;

  private shapeNurse(n: any) {
    const { clinics, ...rest } = n;
    return { ...rest, telegramId: rest.telegramId?.toString() ?? null, clinic: clinics };
  }

  async listNurses(actor: Actor) {
    const where = isFounder(actor) ? {} : { clinicId: actor.clinicId ?? '__none__' };
    const list = await this.prisma.nurses.findMany({ where, orderBy: { createdAt: 'desc' }, select: this.nurseSelect });
    return list.map((n) => this.shapeNurse(n));
  }

  private async nurseData(body: Body, create: boolean) {
    const data: Record<string, any> = {};
    const firstName = text(body, 'firstName', 100);
    if (create && !firstName) throw new BadRequestException('Ism kiritilmagan');
    if (firstName) data.firstName = firstName;
    const lastName = text(body, 'lastName', 100);
    if (lastName !== undefined) data.lastName = lastName || null;
    const phone = text(body, 'phone', 30);
    if (create && !phone) throw new BadRequestException('Telefon raqam kiritilmagan');
    if (phone) data.phone = normalizePhone(phone);
    const username = text(body, 'username', 64);
    if (username !== undefined) {
      if (username && !/^[a-z0-9._-]{3,64}$/i.test(username)) throw new BadRequestException('Login faqat lotin harf, raqam, nuqta va chiziqchadan iborat bo‘lsin');
      data.username = username ? username.toLowerCase() : null;
    }
    const password = text(body, 'password', 128);
    if (create && !password) throw new BadRequestException('Parol kiritilmagan');
    if (password) {
      if (password.length < 8) throw new BadRequestException('Parol kamida 8 ta belgi bo‘lishi kerak');
      data.password = await bcrypt.hash(password, 12);
      data.passwordChangedAt = new Date();
    }
    const clinicId = text(body, 'clinicId', 64);
    if (create && !clinicId) throw new BadRequestException('Klinika tanlanmagan');
    if (clinicId) data.clinicId = clinicId;
    const isActive = bool(body, 'isActive');
    if (isActive !== undefined) data.isActive = isActive;
    return data;
  }

  async createNurse(actor: Actor, body: Body) {
    const data = await this.nurseData(body, true);
    assertClinicAccess(actor, data.clinicId);
    await this.checkRefs({ clinicId: data.clinicId });
    Object.assign(data, await this.linkTelegram(text(body, 'telegramUserId', 64) || undefined));
    try {
      return this.shapeNurse(await this.prisma.nurses.create({ data: data as any, select: this.nurseSelect }));
    } catch (error) {
      uniqueError(error);
    }
  }

  async updateNurse(actor: Actor, id: string, body: Body) {
    const nurse = await this.prisma.nurses.findUnique({ where: { id }, select: { clinicId: true } });
    if (!nurse) throw new NotFoundException('Hamshira topilmadi');
    assertClinicAccess(actor, nurse.clinicId);
    const data = await this.nurseData(body, false);
    if (data.clinicId && data.clinicId !== nurse.clinicId) {
      if (!isFounder(actor)) throw new ForbiddenException('Hamshirani boshqa klinikaga faqat bosh admin o‘tkaza oladi');
      await this.checkRefs({ clinicId: data.clinicId });
    }
    const tg = text(body, 'telegramUserId', 64);
    if (tg) Object.assign(data, await this.linkTelegram(tg));
    try {
      return this.shapeNurse(await this.prisma.nurses.update({ where: { id }, data: data as any, select: this.nurseSelect }));
    } catch (error) {
      uniqueError(error);
    }
  }

  async deleteNurse(actor: Actor, id: string) {
    const nurse = await this.prisma.nurses.findUnique({ where: { id }, select: { clinicId: true } });
    if (!nurse) throw new NotFoundException('Hamshira topilmadi');
    assertClinicAccess(actor, nurse.clinicId);
    const visits = await this.prisma.clinic_home_visit_requests.count({ where: { nurseId: id } });
    if (visits > 0) {
      // Tarix saqlanadi — faqat kirish yopiladi.
      await this.prisma.nurses.update({ where: { id }, data: { isActive: false } });
      return { success: true, deactivated: true };
    }
    await this.prisma.nurses.delete({ where: { id } });
    return { success: true };
  }
}
