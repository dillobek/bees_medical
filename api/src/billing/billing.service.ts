import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { SettingsService } from './settings.service';
import { WalletService } from './wallet.service';
import { ClickCardService } from './click-card.service';

/** "Borganda to'lash": shuncha marta kelinmasa yopiladi. */
export const NO_SHOW_LIMIT = 2;
/** Click orqali to'lanmagan navbat shuncha daqiqa band turadi. */
export const CLICK_HOLD_MINUTES = 20;
export const PAY_METHODS = ['PAY_AT_CLINIC', 'BECOIN', 'CLICK'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

type Tx = Prisma.TransactionClient;

/** Toshkent vaqti (UTC+5). */
export function tashkentNow(now = new Date()) {
  const t = new Date(now.getTime() + 5 * 3600 * 1000);
  return { key: t.toISOString().slice(0, 10), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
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
    private readonly wallet: WalletService,
    private readonly settings: SettingsService,
    private readonly clickCard: ClickCardService,
  ) {}

  bookableDates() {
    const { key } = tashkentNow();
    return [key, addDays(key, 1)];
  }

  async policy(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { noShowCount: true, payAtClinicBlockedAt: true } });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');
    const remainingPayAtClinic = user.payAtClinicBlockedAt ? 0 : Math.max(0, NO_SHOW_LIMIT - user.noShowCount);
    return {
      noShowCount: user.noShowCount,
      noShowLimit: NO_SHOW_LIMIT,
      remainingPayAtClinic,
      canPayAtClinic: remainingPayAtClinic > 0,
      bookableDates: this.bookableDates(),
      clickEnabled: await this.settings.clickConfigured(),
      // Ilova ichida karta bilan to'lov (Merchant API: merchant_user_id ham kerak).
      clickCardEnabled: await this.clickCard.enabled(),
    };
  }

  /** Click orqali to'lanmay qolgan navbatlar vaqtni band qilib turmasin. */
  async releaseStaleClickHolds(doctorId?: string) {
    await this.prisma.appointment.updateMany({
      where: {
        ...(doctorId ? { doctorId } : {}),
        status: 'PAYMENT_PENDING',
        createdAt: { lt: new Date(Date.now() - CLICK_HOLD_MINUTES * 60 * 1000) },
      },
      data: { status: 'CANCELLED' },
    });
  }

  /** Navbatni bekor qilish; oldindan to'langan bo'lsa (BeCoin/Click) — BeCoin hamyoniga qaytadi. */
  async cancelAppointment(appointmentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.appointment.update({ where: { id: appointmentId }, data: { status: 'CANCELLED' } });
      await this.refundIfPaid(tx, appointmentId);
      return updated;
    });
  }

  /**
   * Oldindan to'langan navbat pulini BeCoin hamyoniga qaytaradi.
   * Click to'lovi ham kartaga emas, BeCoin'ga qaytadi: kartaga qaytarishda to'langan soliq qaytmaydi.
   */
  async refundIfPaid(tx: Tx, appointmentId: string, description = 'Bekor qilingan navbat uchun qaytarildi') {
    const a = await tx.appointment.findUnique({ where: { id: appointmentId } });
    if (!a?.userId || a.paymentStatus !== 'PAID' || a.paidAmount <= 0) return;
    if (!['BECOIN', 'CLICK'].includes(a.paymentMethod || '')) return;
    await this.wallet.move(tx, a.userId, a.paidAmount, 'REFUND', {
      appointmentId,
      description,
      idempotencyKey: `refund:${appointmentId}`,
    });
    await tx.appointment.update({ where: { id: appointmentId }, data: { paymentStatus: 'REFUNDED' } });
  }

  /** Shifokor "Kelmadi" deganda: borganda to'lash navbati bo'lsa — hisoblagich oshadi, 2 tadan keyin yopiladi. */
  async recordNoShow(tx: Tx, appointment: { userId: string | null; paymentStatus: string; status: string }) {
    if (!appointment.userId || appointment.status === 'NO_SHOW' || appointment.paymentStatus === 'PAID') return;
    const user = await tx.user.update({ where: { id: appointment.userId }, data: { noShowCount: { increment: 1 } } });
    if (user.noShowCount >= NO_SHOW_LIMIT && !user.payAtClinicBlockedAt) {
      await tx.user.update({ where: { id: user.id }, data: { payAtClinicBlockedAt: new Date() } });
    }
  }

  /**
   * Shifokor "Kelmadi" deganda: borganda to'lash navbati — hisoblagich oshadi;
   * oldindan to'langan (Click/BeCoin) navbat — pul BeCoin hamyoniga qaytadi.
   */
  async markNoShow(appointment: { id: string; userId: string | null; paymentStatus: string; status: string }) {
    if (appointment.status === 'NO_SHOW') return;
    await this.prisma.$transaction(async (tx) => {
      await this.recordNoShow(tx, appointment);
      await this.refundIfPaid(tx, appointment.id, 'Kelinmagan navbat uchun qaytarildi');
    });
  }

  /** Mavjud, to'lanmagan navbatni BeCoin bilan to'lash. */
  async payAppointmentWithBeCoin(userId: string, appointmentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const a = await tx.appointment.findFirst({ where: { id: appointmentId, userId } });
      if (!a) throw new NotFoundException('Navbat topilmadi');
      if (!['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(a.status)) throw new BadRequestException('Bu navbatni to‘lab bo‘lmaydi');
      if (a.paymentStatus === 'PAID') throw new BadRequestException('Navbat allaqachon to‘langan');
      const amount = a.finalPrice ?? a.basePrice ?? 0;
      if (amount <= 0) throw new BadRequestException('Navbat narxi belgilanmagan');
      await this.wallet.move(tx, userId, -amount, 'PAYMENT', { appointmentId, description: 'Navbat to‘lovi', idempotencyKey: `pay:${appointmentId}` });
      return tx.appointment.update({
        where: { id: appointmentId },
        data: {
          status: a.status === 'PAYMENT_PENDING' ? 'PENDING' : a.status,
          paymentMethod: 'BECOIN', paymentStatus: 'PAID', paidAmount: amount, beCoinPaid: amount, paidAt: new Date(),
        },
      });
    });
  }
}
