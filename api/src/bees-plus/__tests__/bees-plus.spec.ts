import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BeesPlusService } from '../bees-plus.service';
import { BeesPlusPublicController } from '../bees-plus.controller';
import { PlusPricingService } from '../../plans/plus-pricing.service';

function setup(opts: { subscribers?: string[]; ticketUser?: string | null; purchase?: Record<string, unknown> } = {}) {
  const notifications: any[] = [];
  const settings = new Map<string, string>();
  const messages: any[] = [];
  const plan = { id: 'p1', pricePerPerson: 350000, durationMonths: 12, minPersons: 1, maxPersons: 10, isActive: true };
  const purchase: any = { id: 'pu1', userId: 'u1', status: 'PAYMENT_PENDING', durationMonths: 12, startDate: null, endDate: null, comment: null, ...opts.purchase };
  const tx = {
    support_messages: { create: jest.fn(async ({ data }: any) => { messages.push(data); return { id: 'm1', ...data }; }) },
    support_tickets: { update: jest.fn(async ({ data }: any) => data) },
    user_notifications: { create: jest.fn(async ({ data }: any) => { notifications.push(data); return data; }) },
  };
  const prisma: any = {
    $transaction: jest.fn(async (fn: any) => fn(tx)),
    clinic_insurance_plans: {
      findFirst: jest.fn(async () => plan),
      findUnique: jest.fn(async ({ where }: any) => (where.id === 'p1' ? plan : null)),
      update: jest.fn(async ({ data }: any) => Object.assign(plan, data)),
    },
    clinic_insurance_purchases: {
      findMany: jest.fn(async () => (opts.subscribers ?? ['u1']).map((userId) => ({ userId }))),
      findUnique: jest.fn(async () => purchase),
      update: jest.fn(async ({ data }: any) => Object.assign(purchase, data)),
    },
    support_tickets: { findUnique: jest.fn(async () => ({ id: 't1', userId: opts.ticketUser === undefined ? 'u1' : opts.ticketUser, status: 'OPEN' })) },
    user_notifications: tx.user_notifications,
    appSetting: {
      findUnique: jest.fn(async ({ where }: any) => (settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null)),
      upsert: jest.fn(async ({ where, create }: any) => { settings.set(where.key, create.value); return create; }),
    },
  };
  return { svc: new BeesPlusService(prisma, new PlusPricingService(prisma)), prisma, plan, purchase, notifications, messages, settings };
}

describe("Bee's Plus: muddat narxlari va muddat boshqaruvi", () => {
  const tiers = [
    { months: 1, price: 350000, active: true },
    { months: 3, price: 990000, active: true },
    { months: 6, price: 1890000, active: false },
    { months: 12, price: 3500000, active: true },
  ];

  it('saqlanmagan bo‘lsa faqat 1 oylik sotuvda — paketning oylik narxi bilan', async () => {
    const { svc } = setup();
    const t = await svc.tiers();
    expect(t.map((x) => [x.months, x.price, x.active])).toEqual([[1, 350000, true], [3, 1050000, false], [6, 2100000, false], [12, 4200000, false]]);
  });

  it('panelda saqlangan narxlar ochiq pricing endpointida faqat sotuvdagilari bilan chiqadi', async () => {
    const { svc } = setup();
    await svc.saveTiers(tiers);
    const pricing: any = await new BeesPlusPublicController(svc).pricing();
    expect(pricing.tiers).toEqual([
      { months: 1, price: 350000, perMonth: 350000 },
      { months: 3, price: 990000, perMonth: 330000 },
      { months: 12, price: 3500000, perMonth: 291667 },
    ]);
    expect(pricing.pricePerPerson).toBe(350000);
  });

  it('1 oylik o‘chirilsa eski ilovalar uchun oylik narx eng qisqa muddatdan olinadi va paket narxi yangilanadi', async () => {
    const { svc, plan } = setup();
    await svc.saveTiers(tiers.map((t) => ({ ...t, active: t.months === 3 })));
    const pricing: any = await new BeesPlusPublicController(svc).pricing();
    expect(pricing.tiers.map((t: any) => t.months)).toEqual([3]);
    expect(pricing.pricePerPerson).toBe(330000);
    expect(plan.pricePerPerson).toBe(330000);
  });

  it('noto‘g‘ri narxlar rad etiladi', async () => {
    const { svc } = setup();
    await expect(svc.saveTiers(tiers.map((t) => ({ ...t, active: false })))).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.saveTiers([{ months: 2, price: 500000, active: true }])).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.saveTiers([{ months: 1, price: 500, active: true }])).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.saveTiers([{ months: 1, price: 350000, active: true }, { months: 1, price: 1, active: false }])).rejects.toBeInstanceOf(BadRequestException);
  });

  it('muddatni uzaytirish tugash sanasidan hisoblanadi va bemorga xabar boradi', async () => {
    const end = new Date(Date.now() + 10 * 864e5);
    const { svc, purchase, notifications } = setup({ purchase: { status: 'ACTIVE', startDate: new Date(Date.now() - 20 * 864e5), endDate: end } });
    await svc.setPurchasePeriod('pu1', { addMonths: 3 });
    const expected = new Date(end);
    expected.setMonth(expected.getMonth() + 3);
    expect(purchase.endDate.toISOString().slice(0, 10)).toBe(expected.toISOString().slice(0, 10));
    expect(notifications[0]).toMatchObject({ userId: 'u1', title: "Bee's Plus muddati yangilandi" });
  });

  it('tugagan obunani uzaytirish bugundan boshlanadi va uni qayta faollashtiradi', async () => {
    const { svc, purchase } = setup({ purchase: { status: 'EXPIRED', startDate: new Date(Date.now() - 90 * 864e5), endDate: new Date(Date.now() - 30 * 864e5) } });
    await svc.setPurchasePeriod('pu1', { addMonths: 1 });
    expect(purchase.status).toBe('ACTIVE');
    expect(purchase.endDate.getTime()).toBeGreaterThan(Date.now() + 27 * 864e5);
  });

  it('tugash sanasini o‘tmishga qo‘yish obunani tugatadi; kutilayotgan arizaga muddat qo‘yib bo‘lmaydi', async () => {
    const { svc, purchase } = setup({ purchase: { status: 'ACTIVE', startDate: new Date(Date.now() - 60 * 864e5), endDate: new Date(Date.now() + 30 * 864e5) } });
    await svc.setPurchasePeriod('pu1', { endDate: new Date(Date.now() - 864e5).toISOString().slice(0, 10) });
    expect(purchase.status).toBe('EXPIRED');
    await expect(setup().svc.setPurchasePeriod('pu1', { addMonths: 1 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.setPurchasePeriod('pu1', { addMonths: 0 })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe("Bee's Plus paneli", () => {
  it('narx adminkadan o‘zgaradi va ochiq pricing endpointida ko‘rinadi', async () => {
    const { svc, plan } = setup();
    await svc.updatePlan('p1', { pricePerPerson: 420000 });
    expect(plan.pricePerPerson).toBe(420000);
    const pricing = await new BeesPlusPublicController(svc).pricing();
    expect(pricing).toMatchObject({ available: true, planId: 'p1', pricePerPerson: 420000 });
  });

  it('noto‘g‘ri narx va yo‘q paket rad etiladi', async () => {
    const { svc } = setup();
    await expect(svc.updatePlan('p1', { pricePerPerson: 10 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.updatePlan('p1', { pricePerPerson: 1.5 as any })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.updatePlan('nope', { pricePerPerson: 400000 })).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.updatePlan('p1', {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('arizani faollashtirish muddat qo‘yadi va bemorga xabar yuboradi', async () => {
    const { svc, purchase, notifications } = setup();
    await svc.setPurchaseStatus('pu1', 'ACTIVE');
    expect(purchase.status).toBe('ACTIVE');
    expect(purchase.startDate).toBeInstanceOf(Date);
    const months = (purchase.endDate.getFullYear() - purchase.startDate.getFullYear()) * 12 + purchase.endDate.getMonth() - purchase.startDate.getMonth();
    expect(months).toBe(12);
    expect(notifications[0]).toMatchObject({ userId: 'u1', title: "Bee's Plus faollashdi" });
  });

  it('noma’lum holat rad etiladi', async () => {
    const { svc } = setup();
    await expect(svc.setPurchaseStatus('pu1', 'PAID')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('obunadorning chatiga javob yoziladi, bemorga bildirishnoma boradi', async () => {
    const { svc, messages, notifications } = setup();
    await svc.reply('admin1', 't1', 'Salom, yordam beramiz');
    expect(messages[0]).toMatchObject({ ticketId: 't1', adminId: 'admin1', sender: 'ADMIN', message: 'Salom, yordam beramiz' });
    expect(notifications[0]).toMatchObject({ userId: 'u1', deepLink: 'support' });
  });

  it('obuna bo‘lmagan foydalanuvchi murojaatiga Plus panelidan javob berilmaydi', async () => {
    const { svc } = setup({ ticketUser: 'stranger' });
    await expect(svc.reply('admin1', 't1', 'salom')).rejects.toBeInstanceOf(NotFoundException);
    const { svc: svc2 } = setup({ ticketUser: null });
    await expect(svc2.setChatStatus('t1', 'CLOSED')).rejects.toBeInstanceOf(NotFoundException);
  });
});
