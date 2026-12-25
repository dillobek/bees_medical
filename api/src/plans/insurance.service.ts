import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ClickService } from '../billing/click.service';
import { addMonths, FulfillmentService } from '../billing/fulfillment.service';
import { WalletService } from '../billing/wallet.service';
import { PlusPricingService } from './plus-pricing.service';

const PNFL = /^\d{14}$/;
const LIVE_STATUSES = ['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED', 'MEDICAL_CHECK_PASSED', 'WAITING_MEDICAL_CHECK'];
const RENEW_WINDOW_DAYS = 5;
/** Naqd to'lov so'ralgan arizalar belgisi (panelda va takroriy arizalarni bekor qilishda ishlatiladi). */
export const CASH_COMMENT = 'Naqd to‘lov: to‘lov qabul qilingach faollashadi';

export interface PurchaseInput {
  holderFirstName: string;
  holderLastName: string;
  holderPhone: string;
  holderPnfl: string;
  numberOfPersons?: number;
  /** Obuna muddati (1, 3, 6 yoki 12 oy). Ko'rsatilmasa — 1 oy (eski mijozlar). */
  durationMonths?: number;
  members: { firstName: string; lastName: string; pnfl: string; relation?: string; fatherName?: string }[];
}

/** Ikki sana orasidagi to'liq oylar soni (to'lov davri uzunligi). */
export function monthsBetween(start: Date, end: Date) {
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / (30.44 * 24 * 3600 * 1000)));
}

/**
 * Bee's Plus obunasi. Narx muddat bo'yicha (1/3/6/12 oy, plus.bees.uz panelida belgilanadi):
 * bitta to'lov butun muddatni qoplaydi, uzaytirish ham shu muddatga bo'ladi.
 * Eski arizalar (oyma-oy to'lov, durationMonths=12) avvalgidek oyma-oy davom etadi.
 */
@Injectable()
export class InsuranceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly click: ClickService,
    private readonly fulfillment: FulfillmentService,
    private readonly pricing: PlusPricingService,
  ) {}

  async plans() {
    const plans = await this.prisma.clinic_insurance_plans.findMany({
      where: { isActive: true, clinics: { isActive: true } },
      orderBy: [{ pricePerPerson: 'asc' }],
      include: { clinics: { select: { id: true, nameUz: true, nameRu: true, address: true, phone: true, logoUrl: true } } },
    });
    return plans.map(({ clinics, ...p }) => ({ ...p, clinic: clinics }));
  }

  async purchase(userId: string, planId: string, dto: PurchaseInput) {
    const plan = await this.prisma.clinic_insurance_plans.findFirst({ where: { id: planId, isActive: true } });
    if (!plan) throw new NotFoundException('Paket topilmadi yoki faol emas');
    const members = Array.isArray(dto.members) ? dto.members : [];
    if (!members.length) throw new BadRequestException('Kamida bitta a’zo kiriting');
    for (const m of members) {
      if (!String(m?.firstName || '').trim() || !String(m?.lastName || '').trim()) throw new BadRequestException('Har bir a’zoning ism-familiyasini kiriting');
      if (!PNFL.test(String(m?.pnfl || ''))) throw new BadRequestException('JSHSHIR 14 ta raqam bo‘lishi kerak');
    }
    const pnfls = members.map((m) => m.pnfl);
    if (new Set(pnfls).size !== pnfls.length) throw new BadRequestException('Bir xil JSHSHIR ikki marta kiritilgan');
    if (!PNFL.test(String(dto.holderPnfl || ''))) throw new BadRequestException('Ariza beruvchining JSHSHIR i noto‘g‘ri');
    if (!String(dto.holderFirstName || '').trim() || !String(dto.holderLastName || '').trim() || !String(dto.holderPhone || '').trim()) {
      throw new BadRequestException('Ariza beruvchi ma’lumotlarini to‘ldiring');
    }
    const persons = members.length;
    if (persons < (plan.minPersons || 1)) throw new BadRequestException(`Kamida ${plan.minPersons} kishi bo‘lishi kerak`);
    if (plan.maxPersons && persons > plan.maxPersons) throw new BadRequestException(`Ko‘pi bilan ${plan.maxPersons} kishi`);

    // To'lov kutilayotgan yoki "naqd to'layman" deb qoldirilgan eski ariza bo'lsa — eskisini bekor qilamiz (takroriy bosish).
    await this.prisma.clinic_insurance_purchases.updateMany({
      where: { userId, planId, OR: [{ status: 'PAYMENT_PENDING' }, { status: 'PENDING', comment: CASH_COMMENT }] },
      data: { status: 'REJECTED', comment: 'Yangi ariza bilan almashtirildi' },
    });

    const months = dto.durationMonths ?? 1;
    const tier = await this.pricing.tierFor(months);
    const now = new Date();
    const total = tier.price * persons;
    const purchase = await this.prisma.clinic_insurance_purchases.create({
      data: {
        planId,
        userId,
        holderFirstName: dto.holderFirstName.trim().slice(0, 100),
        holderLastName: dto.holderLastName.trim().slice(0, 100),
        holderPhone: dto.holderPhone.trim().slice(0, 30),
        holderPnfl: dto.holderPnfl,
        numberOfPersons: persons,
        pricePerPerson: tier.price,
        totalPrice: total,
        durationMonths: months,
        status: 'PAYMENT_PENDING',
        clinic_insurance_members: {
          create: members.map((m) => ({
            firstName: m.firstName.trim().slice(0, 100),
            lastName: m.lastName.trim().slice(0, 100),
            fatherName: m.fatherName ? String(m.fatherName).trim().slice(0, 100) : null,
            pnfl: m.pnfl,
            relation: m.relation ? String(m.relation).slice(0, 30) : null,
          })),
        },
        clinic_insurance_payments: {
          create: { periodIndex: 1, periodStart: now, periodEnd: addMonths(now, months), amount: total, status: 'PENDING', payerName: `${dto.holderLastName} ${dto.holderFirstName}`.trim() },
        },
      },
      include: { clinic_insurance_payments: true, clinic_insurance_members: true },
    });
    return this.shapePurchase({ ...purchase, clinic_insurance_plans: plan });
  }

  private shapePurchase(p: any) {
    const { clinic_insurance_plans, clinic_insurance_payments, clinic_insurance_members, ...rest } = p;
    const plan = clinic_insurance_plans ? { ...clinic_insurance_plans, clinic: clinic_insurance_plans.clinics, clinics: undefined } : undefined;
    return { ...rest, plan, clinic: plan?.clinic, payments: clinic_insurance_payments || [], members: clinic_insurance_members || [] };
  }

  async myPurchases(userId: string) {
    const list = await this.prisma.clinic_insurance_purchases.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        clinic_insurance_plans: { include: { clinics: { select: { id: true, nameUz: true, nameRu: true, phone: true, address: true } } } },
        clinic_insurance_payments: { orderBy: { periodIndex: 'asc' } },
        clinic_insurance_members: { select: { id: true, firstName: true, lastName: true, fatherName: true, pnfl: true, relation: true, medicalCheckPassed: true } },
      },
    });
    const now = new Date();
    return list.map((p) => {
      const shaped = this.shapePurchase(p);
      // Muddati o'tgan faol obuna "EXPIRED" ko'rinadi (bazani o'zgartirmasdan).
      if (LIVE_STATUSES.includes(p.status) && p.endDate && p.endDate < now) shaped.status = 'EXPIRED';
      return shaped;
    });
  }

  async myPayments(userId: string, page = 1, limit = 10) {
    const take = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
    const where = { clinic_insurance_purchases: { userId } };
    const [total, items] = await Promise.all([
      this.prisma.clinic_insurance_payments.count({ where }),
      this.prisma.clinic_insurance_payments.findMany({
        where,
        orderBy: [{ periodStart: 'desc' }],
        skip,
        take,
        include: { clinic_insurance_purchases: { include: { clinic_insurance_plans: { include: { clinics: { select: { id: true, nameUz: true, nameRu: true } } } } } } },
      }),
    ]);
    return {
      items: items.map(({ clinic_insurance_purchases: pur, ...pay }) => ({
        ...pay,
        purchaseId: pur.id,
        numberOfPersons: pur.numberOfPersons,
        plan: { id: pur.clinic_insurance_plans.id, nameUz: pur.clinic_insurance_plans.nameUz, nameRu: pur.clinic_insurance_plans.nameRu },
        clinic: pur.clinic_insurance_plans.clinics,
      })),
      total,
      page: Math.floor(skip / take) + 1,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  /** To'lanadigan oy: berilgan paymentId, yoki birinchi to'lanmagan oy, yoki keyingi oy. */
  private async payable(userId: string, ref: { purchaseId?: string; paymentId?: string }) {
    if (ref.paymentId) {
      const pay = await this.prisma.clinic_insurance_payments.findUnique({ where: { id: ref.paymentId }, include: { clinic_insurance_purchases: true } });
      if (!pay || pay.clinic_insurance_purchases.userId !== userId) throw new NotFoundException('To‘lov topilmadi');
      if (pay.status === 'PAID') throw new BadRequestException('Bu oy allaqachon to‘langan');
      if (['CANCELLED', 'CANCELED'].includes(pay.status)) throw new BadRequestException('Bu to‘lov bekor qilingan');
      return pay;
    }
    const purchase = await this.prisma.clinic_insurance_purchases.findFirst({ where: { id: ref.purchaseId, userId } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    if (['REJECTED', 'REJECTED_BY_ADMIN', 'MEDICAL_CHECK_FAILED'].includes(purchase.status)) throw new BadRequestException('Bu ariza rad etilgan');
    const pending = await this.prisma.clinic_insurance_payments.findFirst({
      where: { purchaseId: purchase.id, status: { in: ['PENDING', 'PREPARED', 'FAILED'] } },
      orderBy: { periodIndex: 'asc' },
    });
    if (pending) {
      if (pending.status === 'FAILED') return this.prisma.clinic_insurance_payments.update({ where: { id: pending.id }, data: { status: 'PENDING' } });
      return pending;
    }
    const last = await this.prisma.clinic_insurance_payments.findFirst({ where: { purchaseId: purchase.id }, orderBy: { periodIndex: 'desc' } });
    const nextIndex = (last?.periodIndex ?? 0) + 1;
    // Davr uzunligi oldingi to'lovdan olinadi: yangi arizalarda u butun muddat (1/3/6/12 oy),
    // eski arizalarda 1 oy — ular paket muddati (masalan 12 oy) tugaguncha oyma-oy to'lanadi.
    const periodMonths = last ? monthsBetween(last.periodStart, last.periodEnd) : purchase.durationMonths || 1;
    const legacyMonthly = periodMonths < (purchase.durationMonths || 1);
    if (legacyMonthly && nextIndex > purchase.durationMonths) throw new BadRequestException('Paket muddatidagi barcha oylar to‘langan');
    const now = new Date();
    const start = last && last.periodEnd > now ? last.periodEnd : now;
    if (last && last.periodEnd.getTime() - now.getTime() > RENEW_WINDOW_DAYS * 24 * 3600 * 1000) {
      throw new BadRequestException('Joriy oy to‘langan. Keyingi oyni muddat yaqinlashganda to‘lashingiz mumkin');
    }
    return this.prisma.clinic_insurance_payments.create({
      data: { purchaseId: purchase.id, periodIndex: nextIndex, periodStart: start, periodEnd: addMonths(start, periodMonths), amount: purchase.totalPrice, status: 'PENDING', payerName: `${purchase.holderLastName} ${purchase.holderFirstName}` },
    });
  }

  async payWithBeCoin(userId: string, purchaseId: string) {
    const pay = await this.payable(userId, { purchaseId });
    await this.prisma.$transaction(async (tx) => {
      await this.wallet.move(tx, userId, -pay.amount, 'PAYMENT', { description: 'Bee’s Plus to‘lovi', idempotencyKey: `ins:${pay.id}` });
      const done = await this.fulfillment.insurancePaid(tx, pay.id, 'BECOIN');
      if (!done) throw new BadRequestException('To‘lov allaqachon qabul qilingan');
    });
    const list = await this.myPurchases(userId);
    return list.find((p) => p.id === purchaseId);
  }

  async clickLink(userId: string, ref: { purchaseId?: string; paymentId?: string }, returnUrl?: string) {
    const charge = await this.clickCharge(userId, ref);
    return { data: { paymentId: charge.paymentId, paymentUrl: await this.click.link(charge.merchantTransId, charge.amount, returnUrl) } };
  }

  /** Bee's Plus to'lovi uchun summa va merchant_trans_id (havola va karta orqali to'lov uchun umumiy). */
  async clickCharge(userId: string, ref: { purchaseId?: string; paymentId?: string }) {
    if (!ref.purchaseId && !ref.paymentId) throw new BadRequestException('purchaseId yoki paymentId kerak');
    const pay = await this.payable(userId, ref);
    const merchantTransId = `ins:${pay.id}`;
    if (pay.merchantTransId !== merchantTransId) {
      await this.prisma.clinic_insurance_payments.update({ where: { id: pay.id }, data: { merchantTransId } });
    }
    return { paymentId: pay.id, merchantTransId, amount: pay.amount };
  }

  /**
   * Naqd to'lov: bemor arizani "naqd to'layman" deb yuboradi. Obuna darhol faollashmaydi —
   * Bee's Plus panelida to'lov qabul qilingach (confirmCash) faollashadi.
   */
  async requestCash(userId: string, purchaseId: string) {
    const purchase = await this.prisma.clinic_insurance_purchases.findFirst({ where: { id: purchaseId, userId } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    if (purchase.status !== 'PAYMENT_PENDING' && purchase.status !== 'PENDING') throw new BadRequestException('Bu ariza uchun naqd to‘lov tanlab bo‘lmaydi');
    const pay = await this.payable(userId, { purchaseId });
    await this.prisma.$transaction([
      // Shu bemorning boshqa "naqd kutilmoqda" arizalari (takroriy bosish) bekor qilinadi.
      this.prisma.clinic_insurance_purchases.updateMany({
        where: { userId, id: { not: purchaseId }, status: 'PENDING', comment: CASH_COMMENT },
        data: { status: 'REJECTED', comment: 'Yangi ariza bilan almashtirildi' },
      }),
      this.prisma.clinic_insurance_purchases.update({ where: { id: purchaseId }, data: { status: 'PENDING', comment: CASH_COMMENT } }),
      this.prisma.clinic_insurance_payments.update({ where: { id: pay.id }, data: { paymentMethod: 'CASH' } }),
    ]);
    const list = await this.myPurchases(userId);
    return list.find((p) => p.id === purchaseId);
  }

  /** Bee's Plus paneli: naqd to'lov qabul qilindi — to'lov yoziladi, obuna faollashadi, bemorga xabar boradi. */
  async confirmCash(purchaseId: string) {
    const purchase = await this.prisma.clinic_insurance_purchases.findUnique({ where: { id: purchaseId } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    const userId = purchase.userId;
    if (!userId) throw new BadRequestException('Ariza foydalanuvchiga bog‘lanmagan');
    const pay = await this.payable(userId, { purchaseId });
    await this.prisma.$transaction(async (tx) => {
      const done = await this.fulfillment.insurancePaid(tx, pay.id, 'CASH');
      if (!done) throw new BadRequestException('To‘lov allaqachon qabul qilingan');
      await tx.user_notifications.create({
        data: {
          userId,
          title: "Bee's Plus faollashdi",
          body: `Naqd to‘lov qabul qilindi (${pay.amount.toLocaleString('ru-RU')} so‘m). Obunangiz faol.`,
          deepLink: 'bees-plus',
        },
      });
    });
    return this.prisma.clinic_insurance_purchases.findUnique({ where: { id: purchaseId } });
  }

  /** Bemor o'z arizasini faqat to'lovdan oldin bekor qila oladi. */
  async userUpdateStatus(userId: string, purchaseId: string, status: string) {
    const purchase = await this.prisma.clinic_insurance_purchases.findFirst({ where: { id: purchaseId, userId } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    if (status !== 'REJECTED') throw new ForbiddenException('Bu holatni faqat klinika o‘zgartiradi');
    if (purchase.status !== 'PAYMENT_PENDING' && purchase.status !== 'PENDING') throw new BadRequestException('To‘langan arizani bekor qilib bo‘lmaydi');
    return this.prisma.clinic_insurance_purchases.update({ where: { id: purchaseId }, data: { status: 'REJECTED', comment: 'Bemor bekor qildi' } });
  }
}
