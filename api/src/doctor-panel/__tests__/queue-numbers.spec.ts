import { assignQueueNumbers } from '../queue-call.service';

const at = (id: string, day: string, startTime: string, status = 'PENDING', created = 0) => ({
  id,
  date: new Date(`${day}T00:00:00.000Z`),
  startTime,
  status,
  createdAt: new Date(created),
});

describe('assignQueueNumbers', () => {
  it('vaqt bo‘yicha raqamlaydi, bekor qilingan va to‘lov kutilayotganlarni o‘tkazib yuboradi', () => {
    const n = assignQueueNumbers([
      at('c', '2026-12-07', '10:00'),
      at('a', '2026-12-07', '09:00', 'COMPLETED'),
      at('x', '2026-12-07', '09:30', 'CANCELLED'),
      at('p', '2026-12-07', '09:45', 'PAYMENT_PENDING'),
      at('b', '2026-12-07', '09:30', 'ACCEPTED'),
    ]);
    expect([n.get('a'), n.get('b'), n.get('c')]).toEqual([1, 2, 3]);
    expect(n.has('x')).toBe(false);
    expect(n.has('p')).toBe(false);
  });

  it('har kun alohida 1 dan boshlanadi; bir xil vaqtda oldin yozilgan birinchi', () => {
    const n = assignQueueNumbers([
      at('d2', '2026-12-08', '09:00'),
      at('late', '2026-12-07', '09:00', 'PENDING', 2000),
      at('early', '2026-12-07', '09:00', 'PENDING', 1000),
    ]);
    expect(n.get('early')).toBe(1);
    expect(n.get('late')).toBe(2);
    expect(n.get('d2')).toBe(1);
  });
});
