import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BeesPlusService } from '../bees-plus.service';
import { BeesPlusPublicController } from '../bees-plus.controller';

function setup(opts: { subscribers?: string[]; ticketUser?: string | null; purchase?: Record<string, unknown> } = {}) {
  const notifications: any[] = [];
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
  };
  return { svc: new BeesPlusService(prisma), prisma, plan, purchase, notifications, messages };
}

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
