import { QueueCallService } from '../queue-call.service';
import { tashkentNow } from '../../billing/billing.service';
import { QueueEventsService } from '../queue-events.service';

describe('QueueCallService — bemor ilovasi uchun ochiq navbat', () => {
  const day = tashkentNow().key;
  const date = new Date(day);
  const appt = (id: string, startTime: string, status = 'PENDING') => ({ id, date, startTime, createdAt: new Date(0), status });
  const doctor = { id: 'd1', firstName: 'Aziz', lastName: 'Karimov', photo: null, room: '12', experienceYears: 12, avgServiceMin: 20, specialty: null, clinic: null };

  function setup(state: object | null, list: any[], scanKeys: string[] = []) {
    const client = { scan: jest.fn(async () => ['0', scanKeys]) };
    const redis: any = { getClient: () => client, get: jest.fn(async () => (state ? JSON.stringify(state) : null)) };
    const prisma: any = {
      appointment: { findMany: jest.fn(async () => list) },
      doctor: { findFirst: jest.fn(async () => doctor), findMany: jest.fn(async () => [doctor]) },
    };
    return { service: new QueueCallService(prisma, redis, new QueueEventsService()), prisma };
  }

  it('hozirgi raqam va kutayotganlar sonini qaytaradi, bemor ma’lumotisiz', async () => {
    const list = [appt('a1', '09:00', 'COMPLETED'), appt('a2', '09:30', 'ACCEPTED'), appt('a3', '10:00'), appt('a4', '10:30', 'CANCELLED'), appt('a5', '11:00')];
    const { service } = setup({ current: 2, called: [1, 2] }, list);
    const result = await service.publicState('d1');
    expect(result).toMatchObject({ active: true, current: 2, next: 3, waiting: 2, total: 4, date: day });
    expect(JSON.stringify(result)).not.toMatch(/patient|phone|telegram/i);
  });

  it('bugun chaqirgan shifokorlarni Redis kalitlaridan topadi', async () => {
    const { service, prisma } = setup({ current: 5, called: [5] }, [], [`bees:queue-state:d1:${day}`]);
    const rows = await service.liveDoctors();
    expect(prisma.doctor.findMany.mock.calls[0][0].where.OR[0]).toEqual({ id: { in: ['d1'] } });
    expect(rows[0]).toMatchObject({ active: true, current: 5, doctor: { id: 'd1' } });
  });
});
