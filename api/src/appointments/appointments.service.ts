import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { BillingService, tashkentNow, toMinutes } from '../billing/billing.service';

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
  ) {}

  async create(dto: CreateAppointmentDto) {
    const date = new Date(`${dto.date}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Sana noto‘g‘ri');
    if (dto.startTime >= dto.endTime) throw new BadRequestException('Boshlanish vaqti tugash vaqtidan oldin bo‘lishi kerak');
    // Navbat faqat bugun yoki ertaga uchun (Toshkent vaqti).
    const [todayKey, tomorrowKey] = this.billing.bookableDates();
    if (dto.userId && dto.date !== todayKey && dto.date !== tomorrowKey) {
      throw new BadRequestException('Navbatni faqat bugun yoki ertaga uchun olish mumkin');
    }
    if (dto.date === todayKey && toMinutes(dto.startTime) <= tashkentNow().minutes) {
      throw new BadRequestException('Bu vaqt o‘tib ketgan');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { id: dto.doctorId }, select: { id: true, price: true } });
    if (!doctor) throw new NotFoundException('Shifokor topilmadi');

    const method = dto.paymentMethod ?? 'PAY_AT_CLINIC';
    if (dto.userId) {
      if (method === 'PAY_AT_CLINIC') {
        const policy = await this.billing.policy(dto.userId);
        if (!policy.canPayAtClinic) {
          throw new BadRequestException('Ikki marta navbatga kelinmagani uchun "borganda to‘lash" yopilgan. Click yoki BeCoin bilan to‘lang.');
        }
      }
      if (method !== 'PAY_AT_CLINIC' && doctor.price <= 0) {
        throw new BadRequestException('Shifokor narxi belgilanmagan — faqat klinikada to‘lash mumkin');
      }
      if (dto.childId) {
        const child = await this.prisma.child.findFirst({ where: { id: dto.childId, userId: dto.userId } });
        if (!child) throw new NotFoundException('Farzand topilmadi');
        if (!dto.patientName) dto.patientName = `${child.firstName} ${child.lastName}`.trim();
      }
    }
    await this.billing.releaseStaleClickHolds(dto.doctorId);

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

    return this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.create({
        data: {
          ...dto,
          paymentMethod: method,
          date: new Date(dto.date),
        },
      });
      // BeCoin — darhol hamyondan yechiladi (balans yetmasa navbat yaratilmaydi).
      if (method === 'BECOIN' && dto.userId) {
        await this.billing.move(tx, dto.userId, -doctor.price, 'APPOINTMENT_PAYMENT', { appointmentId: appointment.id, note: 'Navbat to‘lovi' });
        await tx.appointment.update({ where: { id: appointment.id }, data: { paymentStatus: 'PAID', paidAmount: doctor.price } });
      }
      return tx.appointment.findUniqueOrThrow({
        where: { id: appointment.id },
        include: { doctor: { include: { clinic: true, specialty: true } } },
      });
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
