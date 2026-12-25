import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { ClickConfig, SettingsService } from './settings.service';
import { WalletService } from './wallet.service';
import { FulfillmentService } from './fulfillment.service';

/**
 * Click SHOP API (prepare / complete), mavjud click_transactions jadvali bilan.
 * merchant_trans_id: "appt:<appointmentId>", "coin:<becoin_purchases.id>",
 *   "ins:<clinic_insurance_payments.id>" yoki "dsub:<doctor_subscription_payments.id>".
 * Imzo: md5(click_trans_id + service_id + SECRET + merchant_trans_id [+ merchant_prepare_id] + amount + action + sign_time)
 */
export const CLICK_ERR = { OK: 0, SIGN: -1, AMOUNT: -2, ACTION: -3, ALREADY_PAID: -4, NOT_FOUND: -5, TX_NOT_FOUND: -6, UPDATE_FAILED: -7, BAD_REQUEST: -8, CANCELLED: -9 } as const;

const MAX_TOPUP = 10_000_000;

@Injectable()
export class ClickService {
  private readonly logger = new Logger('Click');

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly settings: SettingsService,
    private readonly fulfillment: FulfillmentService,
  ) {}

  /** Boshqa modullar (Bee's Plus, shifokor obunasi) uchun to'lov havolasi. */
  async link(merchantTransId: string, amount: number, returnUrl?: string) {
    const cfg = await this.config();
    if (!Number.isInteger(amount) || amount <= 0) throw new BadRequestException('To‘lov summasi noto‘g‘ri');
    return this.payUrl(cfg, merchantTransId, amount, returnUrl);
  }

  private async config() {
    const cfg = await this.settings.click();
    if (!cfg.serviceId || !cfg.merchantId || !cfg.secretKey) throw new ServiceUnavailableException('Click to‘lovi hali sozlanmagan');
    return cfg;
  }

  private payUrl(cfg: ClickConfig, merchantTransId: string, amount: number, returnUrl?: string) {
    const params = new URLSearchParams({ service_id: cfg.serviceId, merchant_id: cfg.merchantId, amount: String(amount), transaction_param: merchantTransId });
    if (cfg.merchantUserId) params.set('merchant_user_id', cfg.merchantUserId);
    if (returnUrl && /^https:\/\/([a-z0-9-]+\.)*bees\.uz(\/|$)/i.test(returnUrl)) params.set('return_url', returnUrl);
    return `https://my.click.uz/services/pay?${params.toString()}`;
  }

  async createTopup(userId: string, amount: number, returnUrl?: string) {
    const cfg = await this.config();
    const charge = await this.topupCharge(userId, amount);
    return { data: { paymentId: charge.merchantTransId.slice('coin:'.length), paymentUrl: this.payUrl(cfg, charge.merchantTransId, amount, returnUrl) } };
  }

  /** BeCoin hamyonini to'ldirish: kutilayotgan xarid yaratiladi va uning merchant_trans_id qaytadi. */
  async topupCharge(userId: string, amount: number) {
    if (!Number.isInteger(amount) || amount < 1000 || amount > MAX_TOPUP) throw new BadRequestException('Summa 1 000 dan 10 000 000 so‘mgacha bo‘lishi kerak');
    const id = randomUUID();
    const merchantTransId = `coin:${id}`;
    await this.prisma.becoin_purchases.create({ data: { id, userId, amount, coinAmount: amount, status: 'PENDING', merchantTransId } });
    return { merchantTransId, amount };
  }

  async createForAppointment(userId: string, appointmentId: string, returnUrl?: string) {
    const cfg = await this.config();
    const charge = await this.appointmentCharge(userId, appointmentId);
    return { data: { paymentId: appointmentId, paymentUrl: this.payUrl(cfg, charge.merchantTransId, charge.amount, returnUrl) } };
  }

  /** Navbat uchun to'lov: summa va merchant_trans_id (havola va karta orqali to'lov uchun umumiy). */
  async appointmentCharge(userId: string, appointmentId: string) {
    const a = await this.prisma.appointment.findFirst({ where: { id: appointmentId, userId } });
    if (!a) throw new NotFoundException('Navbat topilmadi');
    if (!['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(a.status)) throw new BadRequestException('Bu navbatni to‘lab bo‘lmaydi');
    if (a.paymentStatus === 'PAID') throw new BadRequestException('Navbat allaqachon to‘langan');
    const amount = a.finalPrice ?? a.basePrice ?? 0;
    if (amount <= 0) throw new BadRequestException('Navbat narxi belgilanmagan');
    return { merchantTransId: `appt:${a.id}`, amount };
  }

  private sign(parts: unknown[]) {
    return createHash('md5').update(parts.map((p) => String(p ?? '')).join('')).digest('hex');
  }

  private signOk(expected: string, given: unknown) {
    if (typeof given !== 'string' || given.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(expected), Buffer.from(given.toLowerCase()));
  }

  private amountOk(expected: number, given: unknown) {
    const n = Number(given);
    return Number.isFinite(n) && Math.abs(n - expected) < 0.01;
  }

  /** merchant_trans_id bo'yicha to'lov obyekti va summasi. */
  private async target(merchantTransId: string) {
    const [kind, id] = String(merchantTransId || '').split(/:(.+)/);
    if (kind === 'appt' && id) {
      const a = await this.prisma.appointment.findUnique({ where: { id } });
      if (!a) return null;
      return { kind: 'appt' as const, id, userId: a.userId, amount: a.finalPrice ?? a.basePrice ?? 0, paid: a.paymentStatus === 'PAID', cancelled: a.status === 'CANCELLED' };
    }
    if (kind === 'coin' && id) {
      const p = await this.prisma.becoin_purchases.findUnique({ where: { id } });
      if (!p) return null;
      return { kind: 'coin' as const, id, userId: p.userId, amount: p.amount, paid: p.status === 'PAID', cancelled: p.status === 'CANCELLED' };
    }
    if (kind === 'ins' && id) {
      const p = await this.prisma.clinic_insurance_payments.findUnique({ where: { id }, include: { clinic_insurance_purchases: { select: { userId: true, id: true } } } });
      if (!p) return null;
      return { kind: 'ins' as const, id, purchaseId: p.clinic_insurance_purchases.id, userId: p.clinic_insurance_purchases.userId, amount: p.amount, paid: p.status === 'PAID', cancelled: ['CANCELLED', 'CANCELED', 'FAILED'].includes(p.status) };
    }
    if (kind === 'dsub' && id) {
      const p = await this.prisma.doctor_subscription_payments.findUnique({ where: { id }, include: { doctor_subscriptions: { select: { userId: true, status: true } } } });
      if (!p) return null;
      return { kind: 'dsub' as const, id, userId: p.doctor_subscriptions.userId, amount: p.amount, paid: p.status === 'PAID', cancelled: p.status === 'FAILED' || p.doctor_subscriptions.status === 'CANCELLED' };
    }
    return null;
  }

  private async nextPrepareId() {
    for (let i = 0; i < 5; i++) {
      const candidate = String(Math.floor(Date.now() / 1000) - 1_700_000_000 + Math.floor(Math.random() * 1_000_000) * 100);
      const clash = await this.prisma.click_transactions.findFirst({ where: { prepareId: candidate }, select: { id: true } });
      if (!clash) return candidate;
    }
    return String(Date.now() % 2_000_000_000);
  }

  async prepare(body: Record<string, any>) {
    const base = { click_trans_id: body?.click_trans_id, merchant_trans_id: body?.merchant_trans_id };
    const fail = (error: number, error_note: string) => ({ ...base, merchant_prepare_id: null, error, error_note });
    const cfg = await this.settings.click();
    if (!cfg.secretKey) return fail(CLICK_ERR.BAD_REQUEST, 'Not configured');
    const required = ['click_trans_id', 'service_id', 'merchant_trans_id', 'amount', 'action', 'sign_time', 'sign_string'];
    if (required.some((k) => body?.[k] === undefined || body?.[k] === '')) return fail(CLICK_ERR.BAD_REQUEST, 'Error in request from click');
    if (String(body.action) !== '0') return fail(CLICK_ERR.ACTION, 'Action not found');
    if (String(body.service_id) !== cfg.serviceId) return fail(CLICK_ERR.BAD_REQUEST, 'Incorrect service_id');
    const expected = this.sign([body.click_trans_id, body.service_id, cfg.secretKey, body.merchant_trans_id, body.amount, body.action, body.sign_time]);
    if (!this.signOk(expected, body.sign_string)) return fail(CLICK_ERR.SIGN, 'SIGN CHECK FAILED!');

    const t = await this.target(body.merchant_trans_id);
    if (!t) return fail(CLICK_ERR.NOT_FOUND, 'User does not exist');
    if (t.paid) return fail(CLICK_ERR.ALREADY_PAID, 'Already paid');
    if (t.cancelled) return fail(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    if (!this.amountOk(t.amount, body.amount)) return fail(CLICK_ERR.AMOUNT, 'Incorrect parameter amount');

    const existing = await this.prisma.click_transactions.findUnique({ where: { clickTransId: String(body.click_trans_id) } });
    if (existing) return { ...base, merchant_prepare_id: Number(existing.prepareId), error: CLICK_ERR.OK, error_note: 'Success' };
    const prepareId = await this.nextPrepareId();
    await this.prisma.click_transactions.create({
      data: {
        clickTransId: String(body.click_trans_id),
        serviceId: String(body.service_id),
        clickPaydocId: body.click_paydoc_id ? String(body.click_paydoc_id) : null,
        orderId: t.kind === 'appt' ? t.id : null,
        beCoinPurchaseId: t.kind === 'coin' ? t.id : null,
        insurancePaymentId: t.kind === 'ins' ? t.id : null,
        purchaseId: t.kind === 'ins' ? (t as any).purchaseId : null,
        doctorSubscriptionPaymentId: t.kind === 'dsub' ? t.id : null,
        userId: t.userId,
        amount: Math.round(Number(body.amount)),
        state: 0,
        prepareId,
        createTime: BigInt(Date.now()),
      },
    });
    return { ...base, merchant_prepare_id: Number(prepareId), error: CLICK_ERR.OK, error_note: 'Success' };
  }

  async complete(body: Record<string, any>) {
    const base = { click_trans_id: body?.click_trans_id, merchant_trans_id: body?.merchant_trans_id };
    const fail = (error: number, error_note: string) => ({ ...base, merchant_confirm_id: null, error, error_note });
    const cfg = await this.settings.click();
    if (!cfg.secretKey) return fail(CLICK_ERR.BAD_REQUEST, 'Not configured');
    const required = ['click_trans_id', 'service_id', 'merchant_trans_id', 'merchant_prepare_id', 'amount', 'action', 'sign_time', 'sign_string'];
    if (required.some((k) => body?.[k] === undefined || body?.[k] === '')) return fail(CLICK_ERR.BAD_REQUEST, 'Error in request from click');
    if (String(body.action) !== '1') return fail(CLICK_ERR.ACTION, 'Action not found');
    if (String(body.service_id) !== cfg.serviceId) return fail(CLICK_ERR.BAD_REQUEST, 'Incorrect service_id');
    const expected = this.sign([body.click_trans_id, body.service_id, cfg.secretKey, body.merchant_trans_id, body.merchant_prepare_id, body.amount, body.action, body.sign_time]);
    if (!this.signOk(expected, body.sign_string)) return fail(CLICK_ERR.SIGN, 'SIGN CHECK FAILED!');

    const ct = await this.prisma.click_transactions.findUnique({ where: { clickTransId: String(body.click_trans_id) } });
    if (!ct || String(ct.prepareId) !== String(body.merchant_prepare_id)) return fail(CLICK_ERR.TX_NOT_FOUND, 'Transaction does not exist');
    if (ct.state === 1) return { ...base, merchant_confirm_id: Number(ct.prepareId), error: CLICK_ERR.ALREADY_PAID, error_note: 'Already paid' };
    if (ct.state === -1) return fail(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    if (!this.amountOk(ct.amount, body.amount)) return fail(CLICK_ERR.AMOUNT, 'Incorrect parameter amount');

    if (Number(body.error) < 0) {
      await this.prisma.click_transactions.update({ where: { id: ct.id }, data: { state: -1, cancelTime: BigInt(Date.now()), errorCode: Number(body.error), errorNote: String(body.error_note || '').slice(0, 500) } });
      if (ct.beCoinPurchaseId) await this.prisma.becoin_purchases.update({ where: { id: ct.beCoinPurchaseId }, data: { status: 'CANCELLED' } });
      return fail(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const marked = await tx.click_transactions.updateMany({ where: { id: ct.id, state: 0 }, data: { state: 1, performTime: BigInt(Date.now()) } });
        if (marked.count === 0) return;
        if (ct.beCoinPurchaseId) {
          const p = await tx.becoin_purchases.update({ where: { id: ct.beCoinPurchaseId }, data: { status: 'PAID', paidAt: new Date() } });
          await this.wallet.move(tx, p.userId, p.coinAmount, 'PURCHASE', { description: 'Click orqali to‘ldirildi', idempotencyKey: `click:${ct.clickTransId}` });
          return;
        }
        if (ct.insurancePaymentId || ct.doctorSubscriptionPaymentId) {
          const done = ct.insurancePaymentId
            ? await this.fulfillment.insurancePaid(tx, ct.insurancePaymentId, 'CLICK', ct.clickTransId)
            : await this.fulfillment.doctorSubscriptionPaid(tx, ct.doctorSubscriptionPaymentId!, 'CLICK', ct.clickTransId);
          // Allaqachon boshqa yo'l bilan to'langan bo'lsa — ikkinchi to'lov hamyonga tushadi.
          if (!done && ct.userId) {
            await this.wallet.move(tx, ct.userId, ct.amount, 'REFUND', { description: 'Takroriy to‘lov hamyonga qaytarildi', idempotencyKey: `click:${ct.clickTransId}` });
          }
          return;
        }
        const a = ct.orderId ? await tx.appointment.findUnique({ where: { id: ct.orderId } }) : null;
        if (a && ['PAYMENT_PENDING', 'PENDING', 'ACCEPTED'].includes(a.status) && a.paymentStatus !== 'PAID') {
          await tx.appointment.update({
            where: { id: a.id },
            data: { status: a.status === 'PAYMENT_PENDING' ? 'PENDING' : a.status, paymentMethod: 'CLICK', paymentStatus: 'PAID', paidAmount: ct.amount, paidAt: new Date() },
          });
        } else if (ct.userId) {
          // Navbat bekor bo'lib ketgan — pul yo'qolmaydi, hamyonga tushadi.
          await this.wallet.move(tx, ct.userId, ct.amount, 'REFUND', { appointmentId: ct.orderId || undefined, description: 'Navbat bekor bo‘lgani uchun hamyonga o‘tkazildi', idempotencyKey: `click:${ct.clickTransId}` });
        }
      });
    } catch (error) {
      this.logger.error(`complete failed ${ct.clickTransId}: ${(error as Error).message}`);
      return fail(CLICK_ERR.UPDATE_FAILED, 'Failed to update');
    }
    return { ...base, merchant_confirm_id: Number(ct.prepareId), error: CLICK_ERR.OK, error_note: 'Success' };
  }
}
