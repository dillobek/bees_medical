import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

export function addMonths(date: Date, months: number) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() < day) d.setUTCDate(0); // 31-yanvar + 1 oy = 28/29-fevral
  return d;
}

/**
 * To'lov qabul qilinganda (BeCoin yoki Click) obuna / Bee's Plus holatini yangilaydi.
 * Har ikkala funksiya idempotent: to'lov allaqachon PAID bo'lsa hech narsa qilmaydi va false qaytaradi.
 */
@Injectable()
export class FulfillmentService {
  /** Shaxsiy shifokor obunasi oylik to'lovi. */
  async doctorSubscriptionPaid(tx: Tx, paymentId: string, method: 'BECOIN' | 'CLICK', transactionId?: string) {
    const payment = await tx.doctor_subscription_payments.findUnique({
      where: { id: paymentId },
      include: { doctor_subscriptions: { include: { doctors: { select: { revenueSharePercent: true } } } } },
    });
    if (!payment) return false;
    const share = payment.doctor_subscriptions.doctors.revenueSharePercent > 0 ? payment.doctor_subscriptions.doctors.revenueSharePercent : payment.doctorSharePercent || 40;
    const doctorShareAmount = Math.round((payment.amount * share) / 100);
    const marked = await tx.doctor_subscription_payments.updateMany({
      where: { id: paymentId, status: 'PENDING' },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        paymentMethod: method,
        transactionId: transactionId ?? null,
        doctorSharePercent: share,
        doctorShareAmount,
        projectShareAmount: payment.amount - doctorShareAmount,
      },
    });
    if (marked.count === 0) return false;
    const sub = payment.doctor_subscriptions;
    const now = new Date();
    const from = sub.status === 'ACTIVE' && sub.nextPaymentDate > now ? sub.nextPaymentDate : now;
    await tx.doctor_subscriptions.update({
      where: { id: sub.id },
      data: { status: 'ACTIVE', nextPaymentDate: addMonths(from, 1), ...(sub.status === 'ACTIVE' ? {} : { startDate: now }) },
    });
    return true;
  }

  /** Bee's Plus (klinika sug'urtasi) oylik to'lovi. */
  async insurancePaid(tx: Tx, paymentId: string, method: 'BECOIN' | 'CLICK' | 'CASH', receipt?: string) {
    const payment = await tx.clinic_insurance_payments.findUnique({ where: { id: paymentId }, include: { clinic_insurance_purchases: true } });
    if (!payment) return false;
    const marked = await tx.clinic_insurance_payments.updateMany({
      where: { id: paymentId, status: { in: ['PENDING', 'PREPARED'] } },
      data: { status: 'PAID', paidAt: new Date(), paymentMethod: method, receiptNumber: receipt ?? null },
    });
    if (marked.count === 0) return false;
    const purchase = payment.clinic_insurance_purchases;
    const endDate = purchase.endDate && purchase.endDate > payment.periodEnd ? purchase.endDate : payment.periodEnd;
    const keep = ['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED', 'MEDICAL_CHECK_PASSED'].includes(purchase.status);
    await tx.clinic_insurance_purchases.update({
      where: { id: purchase.id },
      data: {
        status: keep ? purchase.status : 'ACTIVE',
        startDate: purchase.startDate ?? payment.periodStart,
        endDate,
        approvedAt: purchase.approvedAt ?? new Date(),
      },
    });
    return true;
  }
}
