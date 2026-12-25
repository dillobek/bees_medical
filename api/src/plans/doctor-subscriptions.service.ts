import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ClickService } from '../billing/click.service';
import { FulfillmentService } from '../billing/fulfillment.service';
import { WalletService } from '../billing/wallet.service';

/** To'lov muddatiga shuncha kun qolganda keyingi oy uchun to'lash mumkin. */
const RENEW_WINDOW_DAYS = 5;

const DOCTOR_CARD = {
  id: true,
  firstName: true,
  lastName: true,
  photo: true,
  phone: true,
  experienceYears: true,
  subscriptionPrice: true,
  personalSubscriptionEnabled: true,
  specialty: { select: { id: true, nameUz: true, nameRu: true } },
  clinic: { select: { id: true, nameUz: true, nameRu: true, address: true, phone: true } },
} as const;

/**
 * Shaxsiy shifokor obunasi: founder ruxsat bergan (personalSubscriptionEnabled) shifokorlar,
 * har bir obuna aniq bitta shifokor uchun. Oylik to'lov — BeCoin yoki Click.
 */
@Injectable()
export class DoctorSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly click: ClickService,
    private readonly fulfillment: FulfillmentService,
  ) {}

  isActive(sub: { status: string; nextPaymentDate: Date }) {
    return sub.status === 'ACTIVE' && sub.nextPaymentDate > new Date();
  }

  /** Bemorning shu shifokorga faol obunasi bormi (pullik chat uchun ham ishlatiladi). */
  async activeFor(userId: string, doctorId: string) {
    const sub = await this.prisma.doctor_subscriptions.findFirst({
      where: { userId, doctorId, status: 'ACTIVE', nextPaymentDate: { gt: new Date() } },
      select: { id: true },
    });
    return Boolean(sub);
  }

  async offerings(userId: string) {
    const [doctors, subs] = await Promise.all([
      this.prisma.doctor.findMany({
        where: { isActive: true, personalSubscriptionEnabled: true, subscriptionPrice: { gt: 0 } },
        select: DOCTOR_CARD,
        orderBy: [{ lastName: 'asc' }],
      }),
      this.prisma.doctor_subscriptions.findMany({ where: { userId, status: { not: 'CANCELLED' } } }),
    ]);
    return doctors.map((d) => {
      const sub = subs.find((s) => s.doctorId === d.id);
      return {
        ...d,
        effectiveSubscriptionPrice: d.subscriptionPrice,
        hasActiveSubscription: Boolean(sub && this.isActive(sub)),
        subscriptionId: sub?.id ?? null,
        nextPaymentDate: sub?.nextPaymentDate ?? null,
      };
    });
  }

  private shape(sub: any) {
    const { doctors, doctor_subscription_payments, ...rest } = sub;
    return { ...rest, doctor: doctors, payments: doctor_subscription_payments || [], isActive: this.isActive(sub) };
  }

  async mine(userId: string) {
    const subs = await this.prisma.doctor_subscriptions.findMany({
      where: { userId, status: { not: 'CANCELLED' } },
      orderBy: { createdAt: 'desc' },
      include: { doctors: { select: DOCTOR_CARD }, doctor_subscription_payments: { orderBy: { dueDate: 'desc' }, take: 12 } },
    });
    return subs.map((s) => this.shape(s));
  }

  /** To'lanishi kerak bo'lgan (PENDING) to'lovni topadi yoki yaratadi. Faol va muddati uzoq bo'lsa — null. */
  private async pendingPayment(subId: string) {
    const sub = await this.prisma.doctor_subscriptions.findUniqueOrThrow({ where: { id: subId } });
    const existing = await this.prisma.doctor_subscription_payments.findFirst({ where: { subscriptionId: subId, status: 'PENDING' }, orderBy: { dueDate: 'asc' } });
    if (existing) {
      if (existing.amount !== sub.monthlyPrice && sub.monthlyPrice > 0) {
        return this.prisma.doctor_subscription_payments.update({ where: { id: existing.id }, data: { amount: sub.monthlyPrice } });
      }
      return existing;
    }
    const soon = new Date(Date.now() + RENEW_WINDOW_DAYS * 24 * 3600 * 1000);
    if (this.isActive(sub) && sub.nextPaymentDate > soon) return null;
    return this.prisma.doctor_subscription_payments.create({
      data: { subscriptionId: subId, amount: sub.monthlyPrice, dueDate: sub.nextPaymentDate > new Date() ? sub.nextPaymentDate : new Date(), status: 'PENDING', payerName: sub.patientName },
    });
  }

  async subscribe(userId: string, doctorId: string) {
    const doctor = await this.prisma.doctor.findFirst({ where: { id: doctorId, isActive: true }, select: { id: true, personalSubscriptionEnabled: true, subscriptionPrice: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    if (!doctor.personalSubscriptionEnabled || doctor.subscriptionPrice <= 0) throw new BadRequestException('Bu shifokor uchun shaxsiy obuna hali ochilmagan');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, phone: true, pnfl: true } });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');

    let sub = await this.prisma.doctor_subscriptions.findFirst({ where: { userId, doctorId, status: { not: 'CANCELLED' } }, orderBy: { createdAt: 'desc' } });
    if (!sub) {
      sub = await this.prisma.doctor_subscriptions.create({
        data: {
          doctorId,
          userId,
          patientName: [user.firstName, user.lastName].filter(Boolean).join(' ') || null,
          patientPhone: user.phone,
          patientPnfl: user.pnfl,
          monthlyPrice: doctor.subscriptionPrice,
          status: 'PAUSED', // birinchi to'lovdan keyin ACTIVE bo'ladi
          nextPaymentDate: new Date(),
        },
      });
    } else if (!this.isActive(sub) && sub.monthlyPrice !== doctor.subscriptionPrice) {
      sub = await this.prisma.doctor_subscriptions.update({ where: { id: sub.id }, data: { monthlyPrice: doctor.subscriptionPrice } });
    }
    await this.pendingPayment(sub.id);
    const full = await this.prisma.doctor_subscriptions.findUniqueOrThrow({
      where: { id: sub.id },
      include: { doctors: { select: DOCTOR_CARD }, doctor_subscription_payments: { orderBy: { dueDate: 'desc' }, take: 12 } },
    });
    return this.shape(full);
  }

  private async ownSub(userId: string, subscriptionId: string) {
    const sub = await this.prisma.doctor_subscriptions.findFirst({ where: { id: subscriptionId, userId } });
    if (!sub) throw new NotFoundException('Obuna topilmadi');
    if (sub.status === 'CANCELLED') throw new BadRequestException('Obuna bekor qilingan');
    return sub;
  }

  async payWithBeCoin(userId: string, subscriptionId: string) {
    await this.ownSub(userId, subscriptionId);
    const payment = await this.pendingPayment(subscriptionId);
    if (!payment) throw new BadRequestException('Obunangiz faol. Keyingi to‘lov muddati yaqinlashganda to‘lashingiz mumkin');
    await this.prisma.$transaction(async (tx) => {
      await this.wallet.move(tx, userId, -payment.amount, 'PAYMENT', { description: 'Shifokor obunasi to‘lovi', idempotencyKey: `dsub:${payment.id}` });
      const done = await this.fulfillment.doctorSubscriptionPaid(tx, payment.id, 'BECOIN');
      if (!done) throw new BadRequestException('To‘lov allaqachon qabul qilingan');
    });
    return this.mine(userId).then((list) => list.find((s) => s.id === subscriptionId));
  }

  async clickLink(userId: string, subscriptionId: string, returnUrl?: string) {
    const charge = await this.clickCharge(userId, subscriptionId);
    return { data: { paymentId: charge.paymentId, paymentUrl: await this.click.link(charge.merchantTransId, charge.amount, returnUrl) } };
  }

  /** Obuna to'lovi uchun summa va merchant_trans_id (havola va karta orqali to'lov uchun umumiy). */
  async clickCharge(userId: string, subscriptionId: string) {
    await this.ownSub(userId, subscriptionId);
    const payment = await this.pendingPayment(subscriptionId);
    if (!payment) throw new BadRequestException('Obunangiz faol. Keyingi to‘lov muddati yaqinlashganda to‘lashingiz mumkin');
    const merchantTransId = `dsub:${payment.id}`;
    if (payment.merchantTransId !== merchantTransId) {
      await this.prisma.doctor_subscription_payments.update({ where: { id: payment.id }, data: { merchantTransId } });
    }
    return { paymentId: payment.id, merchantTransId, amount: payment.amount };
  }
}
