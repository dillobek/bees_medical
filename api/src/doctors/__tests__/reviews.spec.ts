import { BadRequestException } from '@nestjs/common';
import { ReviewsService, shortName } from '../reviews.service';

describe('ReviewsService — shifokor reytingi va izohlar', () => {
  function setup(opts: { completed?: boolean; existing?: boolean } = {}) {
    const prisma: any = {
      doctor: { findFirst: jest.fn(async () => ({ id: 'd1' })) },
      appointment: { findFirst: jest.fn(async () => (opts.completed ? { id: 'a1' } : null)) },
      review: {
        aggregate: jest.fn(async () => ({ _avg: { rating: 4.333 }, _count: { _all: 3 } })),
        groupBy: jest.fn(async () => [{ rating: 5, _count: { _all: 2 } }, { rating: 3, _count: { _all: 1 } }]),
        findMany: jest.fn(async () => [{ id: 'r1', rating: 5, comment: 'Zo‘r', createdAt: new Date(0), user: { firstName: 'Ali', lastName: 'Valiyev' } }]),
        findFirst: jest.fn(async () => (opts.existing ? { id: 'r-old' } : null)),
        create: jest.fn(async ({ data }) => ({ id: 'r-new', ...data })),
        update: jest.fn(async ({ data }) => ({ id: 'r-old', ...data })),
      },
    };
    return { service: new ReviewsService(prisma), prisma };
  }

  it('o‘rtacha baho, taqsimot va qisqartirilgan ism qaytaradi', async () => {
    const { service } = setup();
    const res = await service.forDoctor('d1');
    expect(res).toMatchObject({ average: 4.3, count: 3, distribution: { '5': 2, '3': 1, '1': 0 } });
    expect(res.items[0].author).toBe('Ali V.');
    expect(JSON.stringify(res)).not.toContain('Valiyev');
  });

  it('qabulda bo‘lmagan bemor fikr qoldira olmaydi', async () => {
    const { service, prisma } = setup({ completed: false });
    await expect(service.upsert('u1', { doctorId: 'd1', rating: 5 })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.review.create).not.toHaveBeenCalled();
  });

  it('yangi fikr yaratadi, qayta yozsa yangilaydi; bahoni tekshiradi', async () => {
    const fresh = setup({ completed: true });
    await fresh.service.upsert('u1', { doctorId: 'd1', rating: 4, comment: '  Juda   yaxshi ' });
    expect(fresh.prisma.review.create.mock.calls[0][0].data).toMatchObject({ rating: 4, comment: 'Juda yaxshi', userId: 'u1', doctorId: 'd1' });

    const again = setup({ completed: true, existing: true });
    await again.service.upsert('u1', { doctorId: 'd1', rating: 2 });
    expect(again.prisma.review.update).toHaveBeenCalled();
    expect(again.prisma.review.create).not.toHaveBeenCalled();

    await expect(fresh.service.upsert('u1', { doctorId: 'd1', rating: 7 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('shortName', () => {
    expect(shortName('Ali', 'Valiyev')).toBe('Ali V.');
    expect(shortName('Ali', null)).toBe('Ali');
    expect(shortName(null, null)).toBe('Bemor');
  });
});
