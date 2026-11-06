import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, BeCoinTxType } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from './settings.service';

/** "Borganda to'lash" imkoniyati: shuncha marta kelinmasa yopiladi. */
export const NO_SHOW_LIMIT = 2;
/** Click orqali to'lanmagan navbat shuncha daqiqadan keyin bo'shatiladi. */
export const CLICK_HOLD_MINUTES = 20;

type Tx = Prisma.TransactionClient;

/** Toshkent vaqti (UTC+5, yozgi vaqt yo'q). */
export function tashkentNow(now = new Date()) {
  const t = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const key = t.toISOString().slice(0, 10);
  const minutes = t.getUTCHours() * 60 + t.getUTCMinutes();
  return { key, minutes };
}

export function addDays(key: string, days: number) {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Navbat faqat bugun yoki ertaga uchun olinadi (Toshkent vaqti). */
  bookableDates() {
    const { key } = tashkentNow();
    return [key, addDays(key, 1)];
  }

  // ─── Navbat siyosati ──────────────────────────────────────────

  async policy(userId: string) {
    const noShowCount = await this.prisma.appointment.count({
      where: { userId, status: 'NO_SHOW', paymentMethod: 'PAY_AT_CLINIC' },
    });
    const remainingPayAtClinic = Math.max(0, NO_SHOW_LIMIT - noShowCount);
    return {
      noShowCount,
      noShowLimit: NO_SHOW_LIMIT,
      remainingPayAtClinic,
      canPayAtClinic: remainingPayAtClinic > 0,
      bookableDates: this.bookableDates(),
      clickEnabled: await this.settings.clickConfigured(),
    };
  }

  /** Click orqali to'lanmay qolgan eski navbatlarni bekor qilib, vaqtni bo'shatadi. */
  async releaseStaleClickHolds(doctorId?: string) {
    const cutoff = new Date(Date.now() - CLICK_HOLD_MINUTES * 60 * 1000);
    await this.prisma.appointment.updateMany({
      where: {
        ...(doctorId ? { doctorId } : {}),
        paymentMethod: 'CLICK',
        paymentStatus: 'UNPAID',
        status: 'PENDING',
        createdAt: { lt: cutoff },
      },
      data: { status: 'CANCELLED' },
    });
  }

  // ─── BeCoin hamyoni ───────────────────────────────────────────

  async wallet(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { beCoinBalance: true } });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');
    const transactions = await this.prisma.beCoinTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const [earned, spent] = await Promise.all([
      this.prisma.beCoinTransaction.aggregate({ where: { userId, amount: { gt: 0 } }, _sum: { amount: true } }),
      this.prisma.beCoinTransaction.aggregate({ where: { userId, amount: { lt: 0 } }, _sum: { amount: true } }),
    ]);
    return {
      balance: user.beCoinBalance,
      earned: earned._sum.amount ?? 0,
      spent: Math.abs(spent._sum.amount ?? 0),
      transactions,
    };
  }

  /**
   * Hamyon balansini o'zgartiradi (tranzaksiya ichida). Manfiy balansga
   * tushishga yo'l qo'yilmaydi — shart UPDATE ichida tekshiriladi (race-safe).
   */
  async move(tx: Tx, userId: string, amount: number, type: BeCoinTxType, extra: { appointmentId?: string; clickPaymentId?: string; note?: string } = {}) {
    if (!Number.isInteger(amount) || amount === 0) throw new BadRequestException('Summa noto‘g‘ri');
    if (amount < 0) {
      const res = await tx.user.updateMany({
        where: { id: userId, beCoinBalance: { gte: -amount } },
        data: { beCoinBalance: { increment: amount } },
      });
      if (res.count === 0) throw new BadRequestException('BeCoin balansi yetarli emas');
    } else {
      await tx.user.update({ where: { id: userId }, data: { beCoinBalance: { increment: amount } } });
    }
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { beCoinBalance: true } });
    await tx.beCoinTransaction.create({
      data: { userId, amount, balanceAfter: user.beCoinBalance, type, ...extra },
    });
    return user.beCoinBalance;
  }

  /** Mavjud (to'lanmagan) navbatni BeCoin bilan to'lash. */
  async payAppointmentWithBeCoin(userId: string, appointmentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id: appointmentId, userId },
        include: { doctor: { select: { price: true } } },
      });
      if (!appointment) throw new NotFoundException('Navbat topilmadi');
      if (!['PENDING', 'ACCEPTED'].includes(appointment.status)) throw new BadRequestException('Bu navbatni to‘lab bo‘lmaydi');
      if (appointment.paymentStatus === 'PAID') throw new BadRequestException('Navbat allaqachon to‘langan');
      const amount = appointment.finalPrice ?? appointment.doctor.price;
      if (amount > 0) await this.move(tx, userId, -amount, 'APPOINTMENT_PAYMENT', { appointmentId, note: 'Navbat to‘lovi' });
      return tx.appointment.update({
        where: { id: appointmentId },
        data: { paymentMethod: 'BECOIN', paymentStatus: 'PAID', paidAmount: amount },
      });
    });
  }

  /**
   * Navbat bekor qilinganda oldindan to'langan summa BeCoin hamyoniga qaytariladi
   * (BeCoin yoki Click bilan to'langan bo'lsa ham).
   */
  async refundIfPaid(tx: Tx, appointmentId: string) {
    const appointment = await tx.appointment.findUnique({ where: { id: appointmentId } });
    if (!appointment || !appointment.userId) return;
    if (appointment.paymentStatus !== 'PAID' || appointment.paidAmount <= 0) return;
    await this.move(tx, appointment.userId, appointment.paidAmount, 'REFUND', { appointmentId, note: 'Bekor qilingan navbat uchun qaytarildi' });
    await tx.appointment.update({ where: { id: appointmentId }, data: { paymentStatus: 'REFUNDED' } });
  }

  /** Navbatni bekor qilish + kerak bo'lsa pulni qaytarish (bemor yoki shifokor tomonidan). */
  async cancelAppointment(appointmentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.appointment.update({ where: { id: appointmentId }, data: { status: 'CANCELLED' } });
      await this.refundIfPaid(tx, appointmentId);
      return updated;
    });
  }
}

