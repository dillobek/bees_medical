import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ClickService } from '../billing/click.service';
import { addMonths, FulfillmentService } from '../billing/fulfillment.service';
import { WalletService } from '../billing/wallet.service';

const PNFL = /^\d{14}$/;
const LIVE_STATUSES = ['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED', 'MEDICAL_CHECK_PASSED', 'WAITING_MEDICAL_CHECK'];
const RENEW_WINDOW_DAYS = 5;

export interface PurchaseInput {
  holderFirstName: string;
  holderLastName: string;
  holderPhone: string;
  holderPnfl: string;
  numberOfPersons?: number;
  members: { firstName: string; lastName: string; pnfl: string; relation?: string; fatherName?: string }[];
}

/** Bee's Plus — klinika oilaviy sug'urtasi. Narx: har bir kishi uchun oyiga, to'lov oyma-oy. */
@Injectable()
export class InsuranceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly click: ClickService,
    private readonly fulfillment: FulfillmentService,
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

    // Shu odamlar uchun allaqachon to'lov kutilayotgan ariza bo'lsa — eskisini bekor qilamiz (takroriy bosish).
    await this.prisma.clinic_insurance_purchases.updateMany({
      where: { userId, planId, status: 'PAYMENT_PENDING' },
      data: { status: 'REJECTED', comment: 'Yangi ariza bilan almashtirildi' },
    });

    const now = new Date();
    const total = plan.pricePerPerson * persons;
    const purchase = await this.prisma.clinic_insurance_purchases.create({
      data: {
        planId,
        userId,
        holderFirstName: dto.holderFirstName.trim().slice(0, 100),
        holderLastName: dto.holderLastName.trim().slice(0, 100),
        holderPhone: dto.holderPhone.trim().slice(0, 30),
        holderPnfl: dto.holderPnfl,
        numberOfPersons: persons,
        pricePerPerson: plan.pricePerPerson,
        totalPrice: total,
        durationMonths: plan.durationMonths,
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
          create: { periodIndex: 1, periodStart: now, periodEnd: addMonths(now, 1), amount: total, status: 'PENDING', payerName: `${dto.holderLastName} ${dto.holderFirstName}`.trim() },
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
    if (purchase.durationMonths && nextIndex > purchase.durationMonths) throw new BadRequestException('Paket muddatidagi barcha oylar to‘langan');
    const now = new Date();
    const start = last && last.periodEnd > now ? last.periodEnd : now;
    if (last && last.periodEnd.getTime() - now.getTime() > RENEW_WINDOW_DAYS * 24 * 3600 * 1000) {
      throw new BadRequestException('Joriy oy to‘langan. Keyingi oyni muddat yaqinlashganda to‘lashingiz mumkin');
    }
    return this.prisma.clinic_insurance_payments.create({
      data: { purchaseId: purchase.id, periodIndex: nextIndex, periodStart: start, periodEnd: addMonths(start, 1), amount: purchase.totalPrice, status: 'PENDING', payerName: `${purchase.holderLastName} ${purchase.holderFirstName}` },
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

  /** Bemor o'z arizasini faqat to'lovdan oldin bekor qila oladi. */
  async userUpdateStatus(userId: string, purchaseId: string, status: string) {
    const purchase = await this.prisma.clinic_insurance_purchases.findFirst({ where: { id: purchaseId, userId } });
    if (!purchase) throw new NotFoundException('Ariza topilmadi');
    if (status !== 'REJECTED') throw new ForbiddenException('Bu holatni faqat klinika o‘zgartiradi');
    if (purchase.status !== 'PAYMENT_PENDING' && purchase.status !== 'PENDING') throw new BadRequestException('To‘langan arizani bekor qilib bo‘lmaydi');
    return this.prisma.clinic_insurance_purchases.update({ where: { id: purchaseId }, data: { status: 'REJECTED', comment: 'Bemor bekor qildi' } });
  }
}
