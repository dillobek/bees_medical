import { createHash } from 'crypto';
import { BillingService, addDays, tashkentNow } from './billing.service';
import { ClickService, CLICK_ERR } from './click.service';

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const settings: any = {
  click: async () => ({ serviceId: '111', merchantId: '222', secretKey: 'secret', merchantUserId: '' }),
  clickConfigured: async () => true,
};

function makePrisma(state: { balance: number; payment?: any; appointment?: any; noShows?: number }) {
  const txs: any[] = [];
  const prisma: any = {
    txs,
    user: {
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.beCoinBalance?.gte !== undefined && state.balance < where.beCoinBalance.gte) return { count: 0 };
        state.balance += data.beCoinBalance.increment;
        return { count: 1 };
      }),
      update: jest.fn(async ({ data }: any) => { state.balance += data.beCoinBalance.increment; }),
      findUniqueOrThrow: jest.fn(async () => ({ beCoinBalance: state.balance })),
    },
    beCoinTransaction: { create: jest.fn(async ({ data }: any) => { txs.push(data); return data; }) },
    appointment: {
      count: jest.fn(async () => state.noShows ?? 0),
      findUnique: jest.fn(async () => state.appointment ?? null),
      update: jest.fn(async ({ data }: any) => { Object.assign(state.appointment, data); return state.appointment; }),
    },
    clickPayment: {
      findUnique: jest.fn(async () => state.payment ?? null),
      update: jest.fn(async ({ data }: any) => { Object.assign(state.payment, data); return state.payment; }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (!where.status.in.includes(state.payment.status)) return { count: 0 };
        Object.assign(state.payment, data);
        return { count: 1 };
      }),
    },
  };
  prisma.$transaction = jest.fn(async (fn: any) => fn(prisma));
  return prisma;
}

describe('BillingService', () => {
  it("2 marta kelinmasa 'borganda to'lash' yopiladi", async () => {
    const svc = new BillingService(makePrisma({ balance: 0, noShows: 1 }), settings);
    expect((await svc.policy('u')).canPayAtClinic).toBe(true);
    expect((await svc.policy('u')).remainingPayAtClinic).toBe(1);
    const closed = new BillingService(makePrisma({ balance: 0, noShows: 2 }), settings);
    const p = await closed.policy('u');
    expect(p.canPayAtClinic).toBe(false);
    expect(p.remainingPayAtClinic).toBe(0);
  });

  it('balans yetmasa yechilmaydi, yetsa tarixga yoziladi', async () => {
    const state = { balance: 50_000 };
    const prisma = makePrisma(state);
    const svc = new BillingService(prisma, settings);
    await expect(svc.move(prisma, 'u', -80_000, 'APPOINTMENT_PAYMENT')).rejects.toThrow('yetarli emas');
    expect(state.balance).toBe(50_000);
    await svc.move(prisma, 'u', -30_000, 'APPOINTMENT_PAYMENT');
    expect(state.balance).toBe(20_000);
    expect(prisma.txs[0]).toMatchObject({ amount: -30_000, balanceAfter: 20_000 });
  });

  it('faqat bugun va ertaga (Toshkent vaqti)', () => {
    // 2026-11-06 20:30 UTC = 2026-11-07 01:30 Toshkent
    const { key, minutes } = tashkentNow(new Date('2026-11-06T20:30:00Z'));
    expect(key).toBe('2026-11-07');
    expect(minutes).toBe(90);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('ClickService', () => {
  const env = { CLICK_SERVICE_ID: '111', CLICK_MERCHANT_ID: '222', CLICK_SECRET_KEY: 'secret' };
  beforeAll(() => Object.assign(process.env, env));

  const prepareBody = (over: any = {}) => {
    const b: any = { click_trans_id: '9001', service_id: '111', click_paydoc_id: '77', merchant_trans_id: 'pay-1', amount: '100000', action: '0', error: '0', sign_time: '2026-11-06 21:00:00', ...over };
    b.sign_string = md5(`${b.click_trans_id}${b.service_id}secret${b.merchant_trans_id}${b.amount}${b.action}${b.sign_time}`);
    return b;
  };
  const completeBody = (over: any = {}) => {
    const b: any = { click_trans_id: '9001', service_id: '111', merchant_trans_id: 'pay-1', merchant_prepare_id: '5', amount: '100000', action: '1', error: '0', sign_time: '2026-11-06 21:01:00', ...over };
    b.sign_string = md5(`${b.click_trans_id}${b.service_id}secret${b.merchant_trans_id}${b.merchant_prepare_id}${b.amount}${b.action}${b.sign_time}`);
    return b;
  };

  it('boshqa service_id bilan kelgan so‘rov rad etiladi', async () => {
    const prisma = makePrisma({ balance: 0, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'CREATED', userId: 'u', purpose: 'BECOIN_TOPUP' } });
    const click = new ClickService(prisma, new BillingService(prisma, settings), settings);
    expect((await click.prepare(prepareBody({ service_id: '999' }))).error).toBe(CLICK_ERR.BAD_REQUEST);
  });

  it('noto‘g‘ri imzoni rad etadi', async () => {
    const prisma = makePrisma({ balance: 0, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'CREATED', userId: 'u', purpose: 'BECOIN_TOPUP' } });
    const click = new ClickService(prisma, new BillingService(prisma, settings), settings);
    const res = await click.prepare({ ...prepareBody(), sign_string: 'x'.repeat(32) });
    expect(res.error).toBe(CLICK_ERR.SIGN);
  });

  it('summa mos kelmasa rad etadi', async () => {
    const prisma = makePrisma({ balance: 0, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'CREATED', userId: 'u', purpose: 'BECOIN_TOPUP' } });
    const click = new ClickService(prisma, new BillingService(prisma, settings), settings);
    expect((await click.prepare(prepareBody({ amount: '5000' }))).error).toBe(CLICK_ERR.AMOUNT);
  });

  it('to‘ldirish: prepare + complete hamyonga tushiradi, takror complete ikki marta qo‘shmaydi', async () => {
    const state: any = { balance: 0, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'CREATED', userId: 'u', purpose: 'BECOIN_TOPUP' } };
    const prisma = makePrisma(state);
    const click = new ClickService(prisma, new BillingService(prisma, settings), settings);
    const p = await click.prepare(prepareBody());
    expect(p).toMatchObject({ error: 0, merchant_prepare_id: 5 });
    const c = await click.complete(completeBody());
    expect(c).toMatchObject({ error: 0, merchant_confirm_id: 5 });
    expect(state.balance).toBe(100000);
    const again = await click.complete(completeBody());
    expect(again.error).toBe(CLICK_ERR.ALREADY_PAID);
    expect(state.balance).toBe(100000);
  });

  it('navbat to‘lovi: navbat PAID bo‘ladi; navbat bekor bo‘lgan bo‘lsa pul hamyonga tushadi', async () => {
    const appointment: any = { id: 'a1', status: 'PENDING', paymentStatus: 'UNPAID' };
    const state: any = { balance: 0, appointment, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'PREPARED', userId: 'u', purpose: 'APPOINTMENT', appointmentId: 'a1' } };
    const prisma = makePrisma(state);
    const click = new ClickService(prisma, new BillingService(prisma, settings), settings);
    expect((await click.complete(completeBody())).error).toBe(0);
    expect(appointment).toMatchObject({ paymentStatus: 'PAID', paidAmount: 100000, paymentMethod: 'CLICK' });

    const cancelled: any = { id: 'a2', status: 'CANCELLED', paymentStatus: 'UNPAID' };
    const state2: any = { balance: 0, appointment: cancelled, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'PREPARED', userId: 'u', purpose: 'APPOINTMENT', appointmentId: 'a2' } };
    const prisma2 = makePrisma(state2);
    const click2 = new ClickService(prisma2, new BillingService(prisma2, settings), settings);
    expect((await click2.complete(completeBody())).error).toBe(0);
    expect(state2.balance).toBe(100000);
    expect(cancelled.paymentStatus).toBe('UNPAID');
  });

  it('Click xato yuborsa (error<0) to‘lov bekor qilinadi', async () => {
    const state: any = { balance: 0, payment: { id: 'pay-1', prepareId: 5, amount: 100000, status: 'PREPARED', userId: 'u', purpose: 'BECOIN_TOPUP' } };
    const prisma = makePrisma(state);
    const click = new ClickService(prisma, new BillingService(prisma, settings), settings);
    expect((await click.complete(completeBody({ error: '-5017' }))).error).toBe(CLICK_ERR.CANCELLED);
    expect(state.payment.status).toBe('CANCELLED');
    expect(state.balance).toBe(0);
  });
});
