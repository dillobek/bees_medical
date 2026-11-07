import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { MediaService, UploadedFileLike } from '../media/media.service';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

/** Bemor <-> Bee's support murojaatlari (support_tickets / support_messages). */
@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  private shape(ticket: any) {
    const { support_messages, ...rest } = ticket;
    return { ...rest, messages: support_messages || [] };
  }

  async list(userId: string) {
    const tickets = await this.prisma.support_tickets.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      include: { support_messages: { orderBy: { createdAt: 'asc' }, take: 300 } },
    });
    return tickets.map((t) => this.shape(t));
  }

  async create(userId: string, dto: { subject: string; message: string; priority?: string }) {
    const subject = String(dto.subject || '').trim();
    const message = String(dto.message || '').trim();
    if (subject.length < 3 || message.length < 2) throw new BadRequestException('Mavzu va xabarni kiriting');
    const open = await this.prisma.support_tickets.count({ where: { userId, status: { in: ['OPEN', 'IN_PROGRESS'] } } });
    if (open >= 10) throw new BadRequestException('Ochiq murojaatlar juda ko‘p. Avvalgilariga javobni kuting');
    const priority = PRIORITIES.includes(dto.priority as any) ? (dto.priority as any) : 'MEDIUM';
    const ticket = await this.prisma.support_tickets.create({
      data: {
        userId,
        subject: subject.slice(0, 200),
        priority,
        support_messages: { create: { sender: 'USER', message: message.slice(0, 4000) } },
      },
      include: { support_messages: { orderBy: { createdAt: 'asc' } } },
    });
    return this.shape(ticket);
  }

  async reply(userId: string, ticketId: string, text: string | undefined, file?: UploadedFileLike) {
    const ticket = await this.prisma.support_tickets.findFirst({ where: { id: ticketId, userId } });
    if (!ticket) throw new NotFoundException('Murojaat topilmadi');
    const message = String(text || '').trim();
    if (!file && message.length < 2) throw new BadRequestException('Xabar juda qisqa');
    const saved = file ? await this.media.save(file, 'support', 'image-audio') : null;
    await this.prisma.$transaction([
      this.prisma.support_messages.create({
        data: {
          ticketId,
          sender: 'USER',
          message: (message || 'Media').slice(0, 4000),
          ...(saved
            ? { mediaType: saved.mediaType, mediaPath: saved.url, mimeType: saved.mimeType, originalName: saved.originalName, mediaSize: saved.size }
            : {}),
        },
      }),
      this.prisma.support_tickets.update({
        where: { id: ticketId },
        data: { status: ['RESOLVED', 'CLOSED'].includes(ticket.status) ? 'OPEN' : ticket.status },
      }),
    ]);
    const fresh = await this.prisma.support_tickets.findUniqueOrThrow({
      where: { id: ticketId },
      include: { support_messages: { orderBy: { createdAt: 'asc' } } },
    });
    return this.shape(fresh);
  }
}
