import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { addMonths } from '../billing/fulfillment.service';
import { perMonth, PlusPricingService } from '../plans/plus-pricing.service';

/** Shuncha kun ichida tugaydigan faol obunalar "tugayotgan" hisoblanadi. */
export const EXPIRING_DAYS = 7;

/** Faol Bee's Plus obunasi holatlari (users.service.beesPlusStatus bilan bir xil). */
export const ACTIVE_PLUS_STATUSES = ['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED'] as const;

/** Founder o'rnatishi mumkin bo'lgan ariza holatlari. */
export const ADMIN_PURCHASE_STATUSES = ['ACTIVE', 'REJECTED', 'EXPIRED', 'CONTACTED', 'WAITING_MEDICAL_CHECK'] as const;

const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;

export interface PlanInput {
  clinicId?: string;
  nameUz?: string;
  nameRu?: string;
  descriptionUz?: string | null;
  descriptionRu?: string | null;
  pricePerPerson?: number;
  minPersons?: number;
  maxPersons?: number | null;
  durationMonths?: number;
  isActive?: boolean;
}

const userSelect = { id: true, firstName: true, lastName: true, phone: true } as const;

/**
 * Bee's Plus paneli (founder): obunalar, obunadorlar chatlari, navbatlari, to'lovlari va narx.
 * Hamma o'qish so'rovlari ro'yxat uzunligi bilan cheklangan.
 */
@Injectable()
export class BeesPlusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PlusPricingService,
  ) {}

  /** Hozir faol obunasi bor foydalanuvchilar. */
  private activeWhere(now = new Date()): Prisma.clinic_insurance_purchasesWhereInput {
    return {
      status: { in: [...ACTIVE_PLUS_STATUSES] as any },
      OR: [{ endDate: null }, { endDate: { gt: now } }],
    };
  }

  private async subscriberIds(): Promise<string[]> {
    const rows = await this.prisma.clinic_insurance_purchases.findMany({
      where: { ...this.activeWhere(), userId: { not: null } },
      select: { userId: true },
      distinct: ['userId'],
    });
    return rows.map((r) => r.userId!).filter(Boolean);
  }

  // ─── Umumiy ko'rsatkichlar ─────────────────────────

  async overview() {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const ids = await this.subscriberIds();
    const soon = new Date(now.getTime() + EXPIRING_DAYS * 24 * 3600 * 1000);
    const [totalUsers, pending, activePurchases, paidMonth, paidAll, openChats, upcoming, tiers, expiring] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.clinic_insurance_purchases.count({ where: { status: { in: ['PENDING', 'PAYMENT_PENDING', 'CONTACTED', 'WAITING_MEDICAL_CHECK'] as any } } }),
      this.prisma.clinic_insurance_purchases.findMany({ where: this.activeWhere(now), select: { numberOfPersons: true } }),
      this.prisma.clinic_insurance_payments.aggregate({ where: { status: 'PAID', paidAt: { gte: monthStart } }, _sum: { amount: true } }),
      this.prisma.clinic_insurance_payments.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
      ids.length
        ? this.prisma.support_tickets.count({ where: { userId: { in: ids }, status: { in: ['OPEN', 'IN_PROGRESS'] } } })
        : Promise.resolve(0),
      ids.length
        ? this.prisma.appointment.count({ where: { userId: { in: ids }, date: { gte: new Date(now.toISOString().slice(0, 10)) }, status: { in: ['PENDING', 'ACCEPTED'] as any } } })
        : Promise.resolve(0),
      this.pricing.tiers(),
      this.prisma.clinic_insurance_purchases.count({ where: { ...this.activeWhere(now), endDate: { gt: now, lte: soon } } }),
    ]);
    return {
      totalUsers,
      subscribers: ids.length,
      nonSubscribers: Math.max(0, totalUsers - ids.length),
      coveredPersons: activePurchases.reduce((sum, p) => sum + (p.numberOfPersons || 0), 0),
      pendingRequests: pending,
      revenueMonth: paidMonth._sum.amount || 0,
      revenueTotal: paidAll._sum.amount || 0,
      openChats,
      upcomingVisits: upcoming,
      pricePerPerson: perMonth(tiers.filter((t) => t.active)),
      tiers,
      expiringSoon: expiring,
    };
  }

  // ─── Muddat narxlari (1 / 3 / 6 / 12 oy) ───────────

  tiers() {
    return this.pricing.tiers();
  }

  saveTiers(input: unknown) {
    return this.pricing.saveTiers(input);
  }

  // ─── Narx va paketlar ──────────────────────────────

  /** Ilovalarda ko'rsatiladigan asosiy (eng arzon faol) paket: klinika va kishi soni chegaralari. */
  currentPlan() {
    return this.pricing.currentPlan();
  }

  async plans() {
    const plans = await this.prisma.clinic_insurance_plans.findMany({
      orderBy: [{ isActive: 'desc' }, { pricePerPerson: 'asc' }],
      include: {
        clinics: { select: { id: true, nameUz: true, isActive: true } },
        _count: { select: { clinic_insurance_purchases: true } },
      },
    });
    return plans.map(({ clinics, _count, ...p }) => ({ ...p, clinic: clinics, purchases: _count.clinic_insurance_purchases }));
  }

  private checkPlan(input: PlanInput, creating: boolean) {
    const name = input.nameUz?.trim();
    if (creating && !name) throw new BadRequestException('Paket nomi majburiy');
    if (input.pricePerPerson !== undefined) {
      const p = Number(input.pricePerPerson);
      if (!Number.isInteger(p) || p < 1000 || p > 100_000_000) throw new BadRequestException('Narx 1 000 dan 100 000 000 so‘mgacha butun son bo‘lishi kerak');
    } else if (creating) {
      throw new BadRequestException('Narx majburiy');
    }
    if (input.durationMonths !== undefined && (!Number.isInteger(input.durationMonths) || input.durationMonths < 1 || input.durationMonths > 60)) {
      throw new BadRequestException('Muddat 1–60 oy bo‘lishi kerak');
    }
    if (input.minPersons !== undefined && (!Number.isInteger(input.minPersons) || input.minPersons < 1 || input.minPersons > 50)) {
      throw new BadRequestException('Eng kam kishi soni 1–50 bo‘lishi kerak');
    }
    if (input.maxPersons != null && (!Number.isInteger(input.maxPersons) || input.maxPersons < (input.minPersons ?? 1) || input.maxPersons > 100)) {
      throw new BadRequestException('Eng ko‘p kishi soni noto‘g‘ri');
    }
  }

  private planData(input: PlanInput) {
    const data: Record<string, unknown> = {};
    if (input.nameUz !== undefined) data.nameUz = input.nameUz.trim().slice(0, 120);
    if (input.nameRu !== undefined) data.nameRu = input.nameRu.trim().slice(0, 120);
    if (input.descriptionUz !== undefined) data.descriptionUz = input.descriptionUz?.trim().slice(0, 2000) || null;
    if (input.descriptionRu !== undefined) data.descriptionRu = input.descriptionRu?.trim().slice(0, 2000) || null;
    if (input.pricePerPerson !== undefined) data.pricePerPerson = Number(input.pricePerPerson);
    if (input.minPersons !== undefined) data.minPersons = input.minPersons;
    if (input.maxPersons !== undefined) data.maxPersons = input.maxPersons;
    if (input.durationMonths !== undefined) data.durationMonths = input.durationMonths;
    if (input.isActive !== undefined) data.isActive = Boolean(input.isActive);
    return data;
  }

  async createPlan(input: PlanInput) {
    this.checkPlan(input, true);
    const clinic = input.clinicId ? await this.prisma.clinic.findUnique({ where: { id: input.clinicId }, select: { id: true } }) : null;
    if (!clinic) throw new BadRequestException('Klinikani tanlang');
    const data = this.planData(input);
    return this.prisma.clinic_insurance_plans.create({
      data: { ...(data as any), clinicId: clinic.id, nameRu: (data.nameRu as string) || (data.nameUz as string) },
    });
  }

  /** Narx o'zgarsa faqat yangi arizalarga ta'sir qiladi: eski arizalar o'z narxini saqlaydi. */
  async updatePlan(id: string, input: PlanInput) {
    this.checkPlan(input, false);
    const plan = await this.prisma.clinic_insurance_plans.findUnique({ where: { id }, select: { id: true } });
    if (!plan) throw new NotFoundException('Paket topilmadi');
    const data = this.planData(input);
    if (!Object.keys(data).length) throw new BadRequestException('O‘zgartirish yo‘q');
    return this.prisma.clinic_insurance_plans.update({ where: { id }, data });
  }

  // ─── Obunalar ──────────────────────────────────────

  async purchases(q?: string, status?: string, take = 100) {
    const text = q?.trim();
    const where: Prisma.clinic_insurance_purchasesWhereInput = {
      ...(status === 'ACTIVE_NOW'
        ? this.activeWhere()
        : status === 'EXPIRING'
          ? { ...this.activeWhere(), endDate: { gt: new Date(), lte: new Date(Date.now() + EXPIRING_DAYS * 24 * 3600 * 1000) } }
          : status ? { status: status as any } : {}),
      ...(text
        ? {
            AND: [{
              OR: [
                { holderFirstName: { contains: text, mode: 'insensitive' } },
                { holderLastName: { contains: text, mode: 'insensitive' } },
                { holderPhone: { contains: text.replace(/\D/g, '') || text } },
                { users: { phone: { contains: text.replace(/\D/g, '') || text } } },
              ],
            }],
          }
        : {}),
    };
    const rows = await this.prisma.clinic_insurance_purchases.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(take, 1), 300),
      include: {
        users: { select: userSelect },
        clinic_insurance_plans: { select: { id: true, nameUz: true, clinics: { select: { id: true, nameUz: true } } } },
        clinic_insurance_members: true,
        clinic_insurance_payments: { orderBy: { periodIndex: 'asc' }, select: { id: true, periodIndex: true, amount: true, status: true, paidAt: true, paymentMethod: true } },
      },
    });
    return rows.map(({ users, clinic_insurance_plans, clinic_insurance_members, clinic_insurance_payments, ...p }) => ({
      ...p,
      user: users,
      plan: clinic_insurance_plans ? { id: clinic_insurance_plans.id, nameUz: clinic_insurance_plans.nameUz, clinic: clinic_insurance_plans.clinics } : null,
      members: clinic_insurance_members,
      payments: clinic_insurance_payments,
    }));
  }

  async setPurchaseStatus(id: string, status: string, comment?: string) {
    if (!(ADMIN_PURCHASE_STATUSES as readonly string[]).includes(status)) throw new BadRequestException('Noto‘g‘ri holat');
    const purchase = await this.prisma.clinic_insurance_purchases.findUnique({ where: { id } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    const data: Prisma.clinic_insurance_purchasesUpdateInput = { status: status as any, comment: comment?.trim().slice(0, 500) || purchase.comment };
    if (status === 'ACTIVE') {
      const start = purchase.startDate && purchase.startDate <= new Date() ? purchase.startDate : new Date();
      const end = new Date(start);
      end.setMonth(end.getMonth() + (purchase.durationMonths || 12));
      Object.assign(data, { startDate: start, endDate: purchase.endDate && purchase.endDate > new Date() ? purchase.endDate : end, approvedAt: new Date() });
    }
    const previous = purchase.status;
    const updated = await this.prisma.clinic_insurance_purchases.update({ where: { id }, data });
    if (purchase.userId && previous !== status && (status === 'ACTIVE' || status === 'REJECTED')) {
      await this.prisma.user_notifications.create({
        data: {
          userId: purchase.userId,
          title: status === 'ACTIVE' ? "Bee's Plus faollashdi" : "Bee's Plus arizasi rad etildi",
          body: status === 'ACTIVE'
            ? `Obunangiz ${updated.endDate?.toISOString().slice(0, 10) ?? ''} gacha amal qiladi.`
            : comment?.trim() || 'Batafsil ma’lumot uchun yordam chatiga yozing.',
          deepLink: 'bees-plus',
        },
      });
    }
    return updated;
  }

  /**
   * Obuna muddatini boshqarish: `addMonths` — tugash sanasidan (o'tib ketgan bo'lsa bugundan) uzaytirish
   * (manfiy — qisqartirish), `endDate` — aniq tugash sanasi. Bemorga bildirishnoma yuboriladi.
   */
  async setPurchasePeriod(id: string, input: { addMonths?: number; endDate?: string; comment?: string }) {
    const purchase = await this.prisma.clinic_insurance_purchases.findUnique({ where: { id } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    if (!(ACTIVE_PLUS_STATUSES as readonly string[]).includes(purchase.status) && purchase.status !== 'EXPIRED') {
      throw new BadRequestException('Muddatni faqat faol yoki tugagan obunada o‘zgartirish mumkin');
    }
    const now = new Date();
    const start = purchase.startDate ?? now;
    let end: Date;
    if (input.endDate) {
      end = new Date(input.endDate);
      if (Number.isNaN(end.getTime())) throw new BadRequestException('Sana noto‘g‘ri');
      end.setUTCHours(23, 59, 59, 0);
    } else {
      const n = Number(input.addMonths);
      if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 36) throw new BadRequestException('Oy soni −36 dan 36 gacha (0 emas) bo‘lishi kerak');
      const base = n > 0 && (!purchase.endDate || purchase.endDate < now) ? now : purchase.endDate ?? now;
      end = addMonths(base, n);
    }
    if (end <= start) throw new BadRequestException('Tugash sanasi boshlanish sanasidan keyin bo‘lishi kerak');
    if (end.getTime() - now.getTime() > 5 * 366 * 24 * 3600 * 1000) throw new BadRequestException('Ko‘pi bilan 5 yil oldinga');
    const active = end > now;
    const updated = await this.prisma.clinic_insurance_purchases.update({
      where: { id },
      data: {
        startDate: start,
        endDate: end,
        status: active ? (purchase.status === 'EXPIRED' ? 'ACTIVE' : purchase.status) : 'EXPIRED',
        approvedAt: purchase.approvedAt ?? now,
        comment: input.comment?.trim().slice(0, 500) || purchase.comment,
      },
    });
    if (purchase.userId) {
      await this.prisma.user_notifications.create({
        data: {
          userId: purchase.userId,
          title: "Bee's Plus muddati yangilandi",
          body: active ? `Obunangiz ${end.toISOString().slice(0, 10)} gacha amal qiladi.` : 'Obunangiz muddati yakunlandi.',
          deepLink: 'bees-plus',
        },
      });
    }
    return updated;
  }

  // ─── Obunadorlar chatlari ──────────────────────────

  async chats(status?: string) {
    const ids = await this.subscriberIds();
    if (!ids.length) return [];
    const tickets = await this.prisma.support_tickets.findMany({
      where: { userId: { in: ids }, ...(status && (TICKET_STATUSES as readonly string[]).includes(status) ? { status: status as any } : {}) },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        users: { select: userSelect },
        support_messages: { orderBy: { createdAt: 'asc' }, take: 300 },
      },
    });
    return tickets.map(({ users, support_messages, ...t }) => ({ ...t, user: users, messages: support_messages }));
  }

  /** Faqat Plus obunadorining murojaatiga javob beriladi. */
  private async plusTicket(ticketId: string) {
    const ticket = await this.prisma.support_tickets.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Murojaat topilmadi');
    if (!ticket.userId || !(await this.subscriberIds()).includes(ticket.userId)) {
      throw new NotFoundException('Bu murojaat Bee’s Plus obunadoriga tegishli emas');
    }
    return ticket;
  }

  async reply(adminId: string, ticketId: string, text: string) {
    const message = (text || '').trim();
    if (message.length < 1) throw new BadRequestException('Javob matnini yozing');
    const ticket = await this.plusTicket(ticketId);
    const created = await this.prisma.$transaction(async (tx) => {
      const m = await tx.support_messages.create({ data: { ticketId, adminId, sender: 'ADMIN', message: message.slice(0, 4000) } });
      await tx.support_tickets.update({ where: { id: ticketId }, data: { status: ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status } });
      await tx.user_notifications.create({
        data: { userId: ticket.userId!, title: "Bee's Plus yordam", body: message.slice(0, 200), deepLink: 'support' },
      });
      return m;
    });
    return created;
  }

  async setChatStatus(ticketId: string, status: string) {
    if (!(TICKET_STATUSES as readonly string[]).includes(status)) throw new BadRequestException('Noto‘g‘ri holat');
    await this.plusTicket(ticketId);
    return this.prisma.support_tickets.update({ where: { id: ticketId }, data: { status: status as any } });
  }

  // ─── Obunadorlar navbatlari ─────────────────────────

  async appointments(scope: 'upcoming' | 'past' = 'upcoming') {
    const ids = await this.subscriberIds();
    if (!ids.length) return [];
    const today = new Date(new Date().toISOString().slice(0, 10));
    const rows = await this.prisma.appointment.findMany({
      where: { userId: { in: ids }, date: scope === 'upcoming' ? { gte: today } : { lt: today } },
      orderBy: scope === 'upcoming' ? [{ date: 'asc' }, { startTime: 'asc' }] : [{ date: 'desc' }, { startTime: 'desc' }],
      take: 200,
      select: {
        id: true, date: true, startTime: true, status: true, paymentStatus: true, patientName: true,
        user: { select: userSelect },
        doctor: { select: { id: true, firstName: true, lastName: true, clinic: { select: { id: true, nameUz: true } } } },
      },
    });
    return rows;
  }

  // ─── To'lovlar ─────────────────────────────────────

  async payments(status?: string) {
    const rows = await this.prisma.clinic_insurance_payments.findMany({
      where: status ? { status: status as any } : {},
      orderBy: [{ paidAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: 200,
      include: {
        clinic_insurance_purchases: {
          select: { id: true, holderFirstName: true, holderLastName: true, holderPhone: true, numberOfPersons: true, users: { select: userSelect } },
        },
      },
    });
    return rows.map(({ clinic_insurance_purchases, ...p }) => ({
      ...p,
      purchase: clinic_insurance_purchases ? { ...clinic_insurance_purchases, users: undefined, user: clinic_insurance_purchases.users } : null,
    }));
  }
}
