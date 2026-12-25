import { BillingService } from '../billing.service';

type Appt = { id: string; userId: string | null; paymentStatus: string; paymentMethod: string | null; paidAmount: number; status: string };

function setup(appt: Appt, user = { id: 'u1', noShowCount: 0, payAtClinicBlockedAt: null as Date | null }) {
  const tx = {
    appointment: {
      findUnique: jest.fn(async () => ({ ...appt })),
      update: jest.fn(async ({ data }: { data: Partial<Appt> }) => Object.assign(appt, data)),
    },
    user: {
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (data.noShowCount) user.noShowCount += 1;
        if (data.payAtClinicBlockedAt) user.payAtClinicBlockedAt = data.payAtClinicBlockedAt as Date;
        return { ...user };
      }),
    },
  };
  const prisma = { $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) };
  const wallet = { move: jest.fn(async () => undefined) };
  const svc = new BillingService(prisma as never, wallet as never, {} as never, {} as never);
  return { svc, tx, wallet, appt, user };
}

const paid = (method: string): Appt => ({ id: 'a1', userId: 'u1', paymentStatus: 'PAID', paymentMethod: method, paidAmount: 250000, status: 'PENDING' });

describe('Qaytarimlar BeCoin hamyoniga', () => {
  it('Click bilan to‘langan navbat bekor qilinsa — to‘liq summa BeCoin’ga qaytadi', async () => {
    const { svc, wallet, appt } = setup(paid('CLICK'));
    await svc.cancelAppointment('a1');
    expect(wallet.move).toHaveBeenCalledWith(expect.anything(), 'u1', 250000, 'REFUND',
      expect.objectContaining({ appointmentId: 'a1', idempotencyKey: 'refund:a1', description: 'Bekor qilingan navbat uchun qaytarildi' }));
    expect(appt.paymentStatus).toBe('REFUNDED');
  });

  it('Click bilan to‘langan navbatga kelinmasa — BeCoin’ga qaytadi, “borganda to‘lash” hisoblagichi oshmaydi', async () => {
    const { svc, wallet, tx, appt } = setup(paid('CLICK'));
    await svc.markNoShow(appt);
    expect(wallet.move).toHaveBeenCalledWith(expect.anything(), 'u1', 250000, 'REFUND',
      expect.objectContaining({ idempotencyKey: 'refund:a1', description: 'Kelinmagan navbat uchun qaytarildi' }));
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(appt.paymentStatus).toBe('REFUNDED');
  });

  it('BeCoin bilan to‘langan navbatga kelinmasa ham BeCoin qaytadi', async () => {
    const { svc, wallet, appt } = setup(paid('BECOIN'));
    await svc.markNoShow(appt);
    expect(wallet.move).toHaveBeenCalledTimes(1);
  });

  it('Klinikada to‘lanadigan navbatga kelinmasa — qaytarim yo‘q, hisoblagich oshadi', async () => {
    const { svc, wallet, user } = setup({ id: 'a1', userId: 'u1', paymentStatus: 'PENDING', paymentMethod: 'PAY_AT_CLINIC', paidAmount: 0, status: 'ACCEPTED' });
    await svc.markNoShow({ id: 'a1', userId: 'u1', paymentStatus: 'PENDING', status: 'ACCEPTED' });
    expect(wallet.move).not.toHaveBeenCalled();
    expect(user.noShowCount).toBe(1);
  });

  it('Allaqachon “kelmadi” bo‘lgan navbat qayta belgilansa — ikkinchi marta qaytarilmaydi', async () => {
    const { svc, wallet } = setup({ ...paid('CLICK'), status: 'NO_SHOW' });
    await svc.markNoShow({ id: 'a1', userId: 'u1', paymentStatus: 'PAID', status: 'NO_SHOW' });
    expect(wallet.move).not.toHaveBeenCalled();
  });
});
