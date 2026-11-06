import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { BillingService } from './billing.service';
import { ClickConfig, SettingsService } from './settings.service';

/**
 * Click SHOP API.
 *   1) Biz to'lov havolasini beramiz: my.click.uz/services/pay?...&transaction_param=<ClickPayment.id>
 *   2) Click serveri /api/click/prepare (action=0) va /api/click/complete (action=1) ni chaqiradi.
 * Imzo: md5(click_trans_id + service_id + SECRET_KEY + merchant_trans_id [+ merchant_prepare_id] + amount + action + sign_time)
 */
export const CLICK_ERR = {
  OK: 0,
  SIGN: -1,
  AMOUNT: -2,
  ACTION: -3,
  ALREADY_PAID: -4,
  NOT_FOUND: -5,
  TX_NOT_FOUND: -6,
  UPDATE_FAILED: -7,
  BAD_REQUEST: -8,
  CANCELLED: -9,
} as const;

const MAX_TOPUP = 10_000_000;

@Injectable()
export class ClickService {
  private readonly logger = new Logger('Click');

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly settings: SettingsService,
  ) {}

  private payUrl(cfg: ClickConfig, paymentId: string, amount: number, returnUrl?: string) {
    const params = new URLSearchParams({
      service_id: cfg.serviceId,
      merchant_id: cfg.merchantId,
      amount: String(amount),
      transaction_param: paymentId,
    });
    if (cfg.merchantUserId) params.set('merchant_user_id', cfg.merchantUserId);
    if (returnUrl && /^https:\/\/([a-z0-9-]+\.)*bees\.uz(\/|$)/i.test(returnUrl)) params.set('return_url', returnUrl);
    return `https://my.click.uz/services/pay?${params.toString()}`;
  }

  private async config() {
    const cfg = await this.settings.click();
    if (!cfg.serviceId || !cfg.merchantId || !cfg.secretKey) throw new ServiceUnavailableException('Click to‘lovi hali sozlanmagan');
    return cfg;
  }

  async createTopup(userId: string, amount: number, returnUrl?: string) {
    const cfg = await this.config();
    if (!Number.isInteger(amount) || amount < 1000 || amount > MAX_TOPUP) {
      throw new BadRequestException('Summa 1 000 dan 10 000 000 so‘mgacha bo‘lishi kerak');
    }
    const payment = await this.prisma.clickPayment.create({ data: { userId, purpose: 'BECOIN_TOPUP', amount } });
    return { data: { paymentId: payment.id, paymentUrl: this.payUrl(cfg, payment.id, amount, returnUrl) } };
  }

  async createForAppointment(userId: string, appointmentId: string, returnUrl?: string) {
    const cfg = await this.config();
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, userId },
      include: { doctor: { select: { price: true } } },
    });
    if (!appointment) throw new NotFoundException('Navbat topilmadi');
    if (!['PENDING', 'ACCEPTED'].includes(appointment.status)) throw new BadRequestException('Bu navbatni to‘lab bo‘lmaydi');
    if (appointment.paymentStatus === 'PAID') throw new BadRequestException('Navbat allaqachon to‘langan');
    const amount = appointment.finalPrice ?? appointment.doctor.price;
    if (amount <= 0) throw new BadRequestException('Navbat narxi belgilanmagan');
    const payment = await this.prisma.clickPayment.create({
      data: { userId, purpose: 'APPOINTMENT', amount, appointmentId },
    });
    return { data: { paymentId: payment.id, paymentUrl: this.payUrl(cfg, payment.id, amount, returnUrl) } };
  }

  private sign(parts: (string | number | undefined)[]) {
    return createHash('md5').update(parts.map((p) => String(p ?? '')).join('')).digest('hex');
  }

  private signOk(expected: string, given: unknown) {
    if (typeof given !== 'string' || given.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(expected), Buffer.from(given.toLowerCase()));
  }

  private amountOk(paymentAmount: number, given: unknown) {
    const n = Number(given);
    return Number.isFinite(n) && Math.abs(n - paymentAmount) < 0.01;
  }

  async prepare(body: Record<string, any>) {
    const base = { click_trans_id: body?.click_trans_id, merchant_trans_id: body?.merchant_trans_id };
    const fail = (error: number, error_note: string) => ({ ...base, merchant_prepare_id: null, error, error_note });
    const cfg = await this.settings.click();
    if (!cfg.secretKey) return fail(CLICK_ERR.BAD_REQUEST, 'Not configured');
    const required = ['click_trans_id', 'service_id', 'merchant_trans_id', 'amount', 'action', 'sign_time', 'sign_string'];
    if (required.some((k) => body?.[k] === undefined || body?.[k] === '')) return fail(CLICK_ERR.BAD_REQUEST, 'Error in request from click');
    if (String(body.action) !== '0') return fail(CLICK_ERR.ACTION, 'Action not found');
    if (cfg.serviceId && String(body.service_id) !== cfg.serviceId) return fail(CLICK_ERR.BAD_REQUEST, 'Incorrect service_id');
    const expected = this.sign([body.click_trans_id, body.service_id, cfg.secretKey, body.merchant_trans_id, body.amount, body.action, body.sign_time]);
    if (!this.signOk(expected, body.sign_string)) return fail(CLICK_ERR.SIGN, 'SIGN CHECK FAILED!');

    const payment = await this.prisma.clickPayment.findUnique({ where: { id: String(body.merchant_trans_id) } }).catch(() => null);
    if (!payment) return fail(CLICK_ERR.NOT_FOUND, 'User does not exist');
    if (payment.status === 'PAID') return fail(CLICK_ERR.ALREADY_PAID, 'Already paid');
    if (payment.status === 'CANCELLED') return fail(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    if (!this.amountOk(payment.amount, body.amount)) return fail(CLICK_ERR.AMOUNT, 'Incorrect parameter amount');

    if (payment.appointmentId) {
      const appointment = await this.prisma.appointment.findUnique({ where: { id: payment.appointmentId } });
      if (!appointment || appointment.status === 'CANCELLED') return fail(CLICK_ERR.CANCELLED, 'Appointment cancelled');
      if (appointment.paymentStatus === 'PAID') return fail(CLICK_ERR.ALREADY_PAID, 'Already paid');
    }

    await this.prisma.clickPayment.update({
      where: { id: payment.id },
      data: { status: 'PREPARED', clickTransId: String(body.click_trans_id), clickPaydocId: body.click_paydoc_id ? String(body.click_paydoc_id) : null },
    });
    return { ...base, merchant_prepare_id: payment.prepareId, error: CLICK_ERR.OK, error_note: 'Success' };
  }

  async complete(body: Record<string, any>) {
    const base = { click_trans_id: body?.click_trans_id, merchant_trans_id: body?.merchant_trans_id };
    const fail = (error: number, error_note: string) => ({ ...base, merchant_confirm_id: null, error, error_note });
    const cfg = await this.settings.click();
    if (!cfg.secretKey) return fail(CLICK_ERR.BAD_REQUEST, 'Not configured');
    const required = ['click_trans_id', 'service_id', 'merchant_trans_id', 'merchant_prepare_id', 'amount', 'action', 'sign_time', 'sign_string'];
    if (required.some((k) => body?.[k] === undefined || body?.[k] === '')) return fail(CLICK_ERR.BAD_REQUEST, 'Error in request from click');
    if (String(body.action) !== '1') return fail(CLICK_ERR.ACTION, 'Action not found');
    if (cfg.serviceId && String(body.service_id) !== cfg.serviceId) return fail(CLICK_ERR.BAD_REQUEST, 'Incorrect service_id');
    const expected = this.sign([body.click_trans_id, body.service_id, cfg.secretKey, body.merchant_trans_id, body.merchant_prepare_id, body.amount, body.action, body.sign_time]);
    if (!this.signOk(expected, body.sign_string)) return fail(CLICK_ERR.SIGN, 'SIGN CHECK FAILED!');

    const payment = await this.prisma.clickPayment.findUnique({ where: { id: String(body.merchant_trans_id) } }).catch(() => null);
    if (!payment || String(payment.prepareId) !== String(body.merchant_prepare_id)) return fail(CLICK_ERR.TX_NOT_FOUND, 'Transaction does not exist');
    if (payment.status === 'PAID') return { ...base, merchant_confirm_id: payment.prepareId, error: CLICK_ERR.ALREADY_PAID, error_note: 'Already paid' };
    if (payment.status === 'CANCELLED') return fail(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    if (!this.amountOk(payment.amount, body.amount)) return fail(CLICK_ERR.AMOUNT, 'Incorrect parameter amount');

    // Click to'lov bajarilmaganini bildirsa (error < 0) — bekor qilamiz.
    if (Number(body.error) < 0) {
      await this.prisma.clickPayment.update({ where: { id: payment.id }, data: { status: 'CANCELLED', errorNote: String(body.error_note || body.error) } });
      return fail(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const marked = await tx.clickPayment.updateMany({ where: { id: payment.id, status: { in: ['CREATED', 'PREPARED'] } }, data: { status: 'PAID' } });
        if (marked.count === 0) return; // parallel complete — allaqachon bajarilgan
        if (payment.purpose === 'BECOIN_TOPUP') {
          await this.billing.move(tx, payment.userId, payment.amount, 'TOPUP', { clickPaymentId: payment.id, note: 'Click orqali to‘ldirildi' });
          return;
        }
        const appointment = payment.appointmentId ? await tx.appointment.findUnique({ where: { id: payment.appointmentId } }) : null;
        if (appointment && ['PENDING', 'ACCEPTED'].includes(appointment.status) && appointment.paymentStatus !== 'PAID') {
          await tx.appointment.update({
            where: { id: appointment.id },
            data: { paymentMethod: 'CLICK', paymentStatus: 'PAID', paidAmount: payment.amount },
          });
        } else {
          // Navbat bekor bo'lib ketgan (masalan, to'lov kechikdi) — pul yo'qolmasin, hamyonga tushadi.
          await this.billing.move(tx, payment.userId, payment.amount, 'REFUND', { clickPaymentId: payment.id, appointmentId: payment.appointmentId || undefined, note: 'Navbat bekor bo‘lgani uchun hamyonga o‘tkazildi' });
        }
      });
    } catch (error) {
      this.logger.error(`complete failed for ${payment.id}: ${(error as Error).message}`);
      return fail(CLICK_ERR.UPDATE_FAILED, 'Failed to update');
    }
    return { ...base, merchant_confirm_id: payment.prepareId, error: CLICK_ERR.OK, error_note: 'Success' };
  }
}
