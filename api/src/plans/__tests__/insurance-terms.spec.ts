import { BadRequestException } from '@nestjs/common';
import { InsuranceService, monthsBetween } from '../insurance.service';
import { FulfillmentService, addMonths } from '../../billing/fulfillment.service';
import { PlusPricingService } from '../plus-pricing.service';

const tiers = [
  { months: 1, price: 350000, active: true },
  { months: 3, price: 990000, active: true },
  { months: 6, price: 1890000, active: false },
  { months: 12, price: 3500000, active: true },
];
const plan = { id: 'p1', pricePerPerson: 350000, durationMonths: 12, minPersons: 1, maxPersons: 10, isActive: true };
const member = (pnfl: string) => ({ firstName: 'Ali', lastName: 'Valiyev', pnfl });
const dto = (extra: Record<string, unknown> = {}) => ({
  holderFirstName: 'Ali', holderLastName: 'Valiyev', holderPhone: '+998901234567', holderPnfl: '12345678901234',
  members: [member('12345678901234'), member('12345678901235')], ...extra,
});

function setup(opts: { purchase?: any; payments?: any[] } = {}) {
  const created: any[] = [];
  const prisma: any = {
    appSetting: { findUnique: jest.fn(async () => ({ key: 'plus.tiers', value: JSON.stringify(tiers) })) },
    clinic_insurance_plans: { findFirst: jest.fn(async () => plan) },
    clinic_insurance_purchases: {
      updateMany: jest.fn(async () => ({ count: 0 })),
      create: jest.fn(async ({ data }: any) => {
        const payment = data.clinic_insurance_payments.create;
        return { id: 'pur-1', ...data, clinic_insurance_payments: [{ id: 'pay-1', ...payment }], clinic_insurance_members: data.clinic_insurance_members.create };
      }),
      findFirst: jest.fn(async () => opts.purchase),
    },
    clinic_insurance_payments: {
      findFirst: jest.fn(async ({ where, orderBy }: any) => {
        const list = opts.payments || [];
        if (where?.status) return null; // to'lanmagan davr yo'q
        return orderBy?.periodIndex === 'desc' ? list[list.length - 1] : list[0];
      }),
      create: jest.fn(async ({ data }: any) => { created.push(data); return data; }),
    },
  };
  const service = new InsuranceService(prisma, {} as any, {} as any, new FulfillmentService(), new PlusPricingService(prisma));
  return { service, prisma, created };
}

describe("Bee's Plus: muddat bo'yicha ariza va uzaytirish", () => {
  it('3 oylik ariza: narx muddat narxidan, bitta to‘lov butun 3 oyni qoplaydi', async () => {
    const { service } = setup();
    const p: any = await service.purchase('u-1', 'p1', dto({ durationMonths: 3 }));
    expect(p.durationMonths).toBe(3);
    expect(p.pricePerPerson).toBe(990000);
    expect(p.totalPrice).toBe(1980000);
    const pay = p.payments[0];
    expect(pay.amount).toBe(1980000);
    expect(monthsBetween(pay.periodStart, pay.periodEnd)).toBe(3);
  });

  it('muddat ko‘rsatilmasa — 1 oy (eski ilova va WebApp)', async () => {
    const p: any = await setup().service.purchase('u-1', 'p1', dto());
    expect(p.durationMonths).toBe(1);
    expect(p.totalPrice).toBe(700000);
  });

  it('sotuvda bo‘lmagan muddat rad etiladi', async () => {
    await expect(setup().service.purchase('u-1', 'p1', dto({ durationMonths: 6 }))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('12 oylik obunani uzaytirish yana 12 oyga, cheklovsiz', async () => {
    const start = new Date(Date.now() - 362 * 864e5);
    const last = { periodIndex: 1, periodStart: start, periodEnd: addMonths(start, 12) };
    const { service, created } = setup({ purchase: { id: 'pur-1', userId: 'u-1', status: 'ACTIVE', durationMonths: 12, totalPrice: 3500000, holderFirstName: 'A', holderLastName: 'V' }, payments: [last] });
    await (service as any).payable('u-1', { purchaseId: 'pur-1' });
    expect(created[0].periodIndex).toBe(2);
    expect(monthsBetween(created[0].periodStart, created[0].periodEnd)).toBe(12);
    expect(created[0].amount).toBe(3500000);
  });

  it('eski oyma-oy arizalar (12 oylik paket) avvalgidek 1 oydan, 12-oydan keyin to‘xtaydi', async () => {
    const start = new Date(Date.now() - 28 * 864e5);
    const last = { periodIndex: 3, periodStart: start, periodEnd: addMonths(start, 1) };
    const legacy = { id: 'pur-1', userId: 'u-1', status: 'ACTIVE', durationMonths: 12, totalPrice: 350000, holderFirstName: 'A', holderLastName: 'V' };
    const { service, created } = setup({ purchase: legacy, payments: [last] });
    await (service as any).payable('u-1', { purchaseId: 'pur-1' });
    expect(monthsBetween(created[0].periodStart, created[0].periodEnd)).toBe(1);

    const done = setup({ purchase: legacy, payments: [{ ...last, periodIndex: 12 }] });
    await expect((done.service as any).payable('u-1', { purchaseId: 'pur-1' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
