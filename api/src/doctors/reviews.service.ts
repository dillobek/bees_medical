import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

/** Bemor qoldirgan baho va izoh. Har bemor har shifokorga bitta fikr qoldiradi (qayta yozsa — yangilanadi). */
@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Shifokor haqidagi fikrlar: o'rtacha baho, yulduzlar taqsimoti va oxirgi izohlar (bemor ismi qisqartiriladi). */
  async forDoctor(doctorId: string, limit = 30) {
    const doctor = await this.prisma.doctor.findFirst({ where: { id: doctorId, isActive: true }, select: { id: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');
    const [stats, groups, items] = await Promise.all([
      this.prisma.review.aggregate({ where: { doctorId }, _avg: { rating: true }, _count: { _all: true } }),
      this.prisma.review.groupBy({ by: ['rating'], where: { doctorId }, _count: { _all: true } }),
      this.prisma.review.findMany({
        where: { doctorId },
        orderBy: { createdAt: 'desc' },
        take: Math.min(Math.max(limit, 1), 100),
        select: { id: true, rating: true, comment: true, createdAt: true, user: { select: { firstName: true, lastName: true } } },
      }),
    ]);
    const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    for (const g of groups) distribution[String(g.rating)] = g._count._all;
    return {
      average: stats._avg.rating ? Number(stats._avg.rating.toFixed(1)) : 0,
      count: stats._count._all,
      distribution,
      items: items.map(({ user, ...r }) => ({ ...r, author: shortName(user?.firstName, user?.lastName) })),
    };
  }

  /** Bemor bu shifokorga fikr qoldira oladimi (yakunlangan qabuli bo'lsa) va avvalgi fikri. */
  async eligibility(userId: string, doctorId: string) {
    const [visit, review] = await Promise.all([
      this.completedVisit(userId, doctorId),
      this.prisma.review.findFirst({ where: { userId, doctorId }, orderBy: { createdAt: 'desc' }, select: { id: true, rating: true, comment: true, createdAt: true } }),
    ]);
    return { canReview: Boolean(visit), review };
  }

  async upsert(userId: string, dto: { doctorId: string; rating: number; comment?: string }) {
    const rating = Math.round(Number(dto.rating));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new BadRequestException('Baho 1 dan 5 gacha bo‘lishi kerak');
    const comment = dto.comment?.trim().replace(/\s+/g, ' ') || null;
    if (!(await this.completedVisit(userId, dto.doctorId))) {
      throw new BadRequestException('Fikr faqat shifokor qabulida bo‘lgandan keyin qoldiriladi');
    }
    const existing = await this.prisma.review.findFirst({ where: { userId, doctorId: dto.doctorId }, select: { id: true } });
    const data = { rating, comment };
    const select = { id: true, doctorId: true, rating: true, comment: true, createdAt: true };
    return existing
      ? this.prisma.review.update({ where: { id: existing.id }, data, select })
      : this.prisma.review.create({ data: { ...data, userId, doctorId: dto.doctorId }, select });
  }

  async remove(userId: string, doctorId: string) {
    const { count } = await this.prisma.review.deleteMany({ where: { userId, doctorId } });
    return { deleted: count };
  }

  private completedVisit(userId: string, doctorId: string) {
    return this.prisma.appointment.findFirst({ where: { userId, doctorId, status: 'COMPLETED' }, select: { id: true } });
  }
}

/** "Ali Valiyev" -> "Ali V." — boshqa bemorlarning to'liq ismi ko'rinmasin. */
export function shortName(first?: string | null, last?: string | null) {
  const f = (first || '').trim();
  const l = (last || '').trim();
  if (!f && !l) return 'Bemor';
  return l ? `${f || l} ${f ? `${l.charAt(0).toUpperCase()}.` : ''}`.trim() : f;
}
