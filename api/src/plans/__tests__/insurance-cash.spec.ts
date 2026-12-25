import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CASH_COMMENT, InsuranceService } from '../insurance.service';
import { FulfillmentService } from '../../billing/fulfillment.service';

function setup(purchase: any) {
  const payment = { id: 'pay-1', purchaseId: purchase?.id, status: 'PENDING', amount: 700000, periodIndex: 1, periodStart: new Date(), periodEnd: new Date(Date.now() + 30 * 864e5) };
  const calls: any[] = [];
  const tx: any = {
    clinic_insurance_payments: {
      findUnique: jest.fn().mockResolvedValue({ ...payment, clinic_insurance_purchases: purchase }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    clinic_insurance_purchases: { update: jest.fn() },
    user_notifications: { create: jest.fn() },
  };
  const prisma: any = {
    clinic_insurance_purchases: {
      findFirst: jest.fn(async ({ where }) => (purchase && where.id === purchase.id && where.userId === purchase.userId ? purchase : null)),
      findUnique: jest.fn(async () => purchase),
      findMany: jest.fn(async () => [{ ...purchase, status: 'PENDING', clinic_insurance_payments: [payment], clinic_insurance_members: [], clinic_insurance_plans: null }]),
      updateMany: jest.fn((a) => (calls.push(['rejectOthers', a]), a)),
      update: jest.fn((a) => (calls.push(['purchase', a]), a)),
    },
    clinic_insurance_payments: {
      findFirst: jest.fn(async () => payment),
      update: jest.fn((a) => (calls.push(['payment', a]), a)),
    },
    $transaction: jest.fn(async (arg: any) => (typeof arg === 'function' ? arg(tx) : arg)),
  };
  const service = new InsuranceService(prisma, {} as any, {} as any, new FulfillmentService(), {} as any);
  return { service, prisma, tx, calls };
}

describe("Bee's Plus: naqd to'lov", () => {
  const own = { id: 'pur-1', userId: 'u-1', status: 'PAYMENT_PENDING', startDate: null, endDate: null, approvedAt: null };

  it('bemor naqd to‘lovni tanlaydi: ariza "naqd kutilmoqda", to‘lov usuli CASH, obuna hali faol emas', async () => {
    const { service, calls } = setup(own);
    await service.requestCash('u-1', 'pur-1');
    const purchaseUpd = calls.find((c) => c[0] === 'purchase')[1];
    expect(purchaseUpd).toEqual({ where: { id: 'pur-1' }, data: { status: 'PENDING', comment: CASH_COMMENT } });
    expect(calls.find((c) => c[0] === 'payment')[1]).toEqual({ where: { id: 'pay-1' }, data: { paymentMethod: 'CASH' } });
    expect(calls.find((c) => c[0] === 'rejectOthers')[1].where).toMatchObject({ userId: 'u-1', id: { not: 'pur-1' }, comment: CASH_COMMENT });
  });

  it('begona yoki allaqachon faol ariza uchun naqd so‘rab bo‘lmaydi', async () => {
    await expect(setup(own).service.requestCash('u-2', 'pur-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup({ ...own, status: 'ACTIVE' }).service.requestCash('u-1', 'pur-1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('panel naqdni tasdiqlaydi: to‘lov PAID/CASH, obuna ACTIVE, bemorga bildirishnoma', async () => {
    const { service, tx } = setup({ ...own, status: 'PENDING' });
    await service.confirmCash('pur-1');
    expect(tx.clinic_insurance_payments.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PAID', paymentMethod: 'CASH' }) }));
    expect(tx.clinic_insurance_purchases.update.mock.calls[0][0].data.status).toBe('ACTIVE');
    expect(tx.user_notifications.create.mock.calls[0][0].data).toMatchObject({ userId: 'u-1', title: "Bee's Plus faollashdi", deepLink: 'bees-plus' });
  });

  it('ikkinchi marta tasdiqlash — xato (pul ikki marta yozilmaydi)', async () => {
    const { service, tx } = setup({ ...own, status: 'PENDING' });
    tx.clinic_insurance_payments.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.confirmCash('pur-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.user_notifications.create).not.toHaveBeenCalled();
  });
});
