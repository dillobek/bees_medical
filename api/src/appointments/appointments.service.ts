import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateAppointmentDto) {
    const date = new Date(`${dto.date}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Sana noto‘g‘ri');
    if (dto.startTime >= dto.endTime) throw new BadRequestException('Boshlanish vaqti tugash vaqtidan oldin bo‘lishi kerak');
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (date < today) throw new BadRequestException('O‘tib ketgan sanaga navbat olib bo‘lmaydi');

    const doctor = await this.prisma.doctor.findUnique({ where: { id: dto.doctorId }, select: { id: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');

    // Check if slot is available
    const existing = await this.prisma.appointment.findFirst({
      where: {
        doctorId: dto.doctorId,
        date: new Date(dto.date),
        startTime: dto.startTime,
        status: { in: ['PENDING', 'ACCEPTED'] },
      },
    });
    if (existing) {
      throw new ConflictException('Bu vaqt allaqachon band');
    }

    // Check time off
    const timeOff = await this.prisma.timeOff.findFirst({
      where: {
        doctorId: dto.doctorId,
        date: new Date(dto.date),
        OR: [
          { startTime: null, endTime: null }, // full day off
          {
            startTime: { lte: dto.startTime },
            endTime: { gte: dto.endTime },
          },
        ],
      },
    });
    if (timeOff) {
      throw new ConflictException('Shifokor dam olish kunida — navbat olib bo\'lmaydi');
    }

    return this.prisma.appointment.create({
      data: {
        ...dto,
        date: new Date(dto.date),
      },
      include: { doctor: { include: { clinic: true } } },
    });
  }

  async findById(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        doctor: { include: { clinic: true } },
        user: true,
        diagnosis: true,
      },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return appointment;
  }

  async findByDoctor(doctorId: string, date?: string) {
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime()))) {
      throw new BadRequestException('Sana YYYY-MM-DD formatida bo‘lishi kerak');
    }
    const where: any = { doctorId };
    if (date) where.date = new Date(date);
    return this.prisma.appointment.findMany({
      where,
      include: { user: true, diagnosis: true },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
  }
}
