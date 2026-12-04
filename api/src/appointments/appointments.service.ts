import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { BillingService, tashkentNow, toMinutes } from '../billing/billing.service';
import { SettingsService } from '../billing/settings.service';
import { WalletService } from '../billing/wallet.service';
import { DoctorAppointmentNotifier } from './doctor-appointment-notifier.service';

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly wallet: WalletService,
    private readonly settings: SettingsService,
    private readonly notifier: DoctorAppointmentNotifier,
  ) {}

  async create(dto: CreateAppointmentDto) {
    const date = new Date(`${dto.date}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Sana noto‘g‘ri');
    if (dto.startTime >= dto.endTime) throw new BadRequestException('Boshlanish vaqti tugash vaqtidan oldin bo‘lishi kerak');
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (date < today) throw new BadRequestException('O‘tib ketgan sanaga navbat olib bo‘lmaydi');

    // Bemor (Mini App / bot) faqat bugun yoki ertaga uchun navbat oladi (Toshkent vaqti).
    if (dto.userId) {
      if (!dto.patientName?.trim() || dto.patientName.trim().split(/\s+/).length < 2) {
        throw new BadRequestException('Bemorning ism-familiyasini kiriting');
      }
      dto.patientName = dto.patientName.trim().replace(/\s+/g, ' ');
      const [todayKey, tomorrowKey] = this.billing.bookableDates();
      if (dto.date !== todayKey && dto.date !== tomorrowKey) throw new BadRequestException('Navbatni faqat bugun yoki ertaga uchun olish mumkin');
      if (dto.date === todayKey && toMinutes(dto.startTime) <= tashkentNow().minutes) throw new BadRequestException('Bu vaqt o‘tib ketgan');
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { id: dto.doctorId },
      select: { id: true, isActive: true, price: true, firstVisitPrice: true, followUpPrice: true },
    });
    if (!doctor || !doctor.isActive) throw new NotFoundException('Shifokor topilmadi');
    const price = dto.visitType === 'FOLLOW_UP' ? doctor.followUpPrice || doctor.price : doctor.firstVisitPrice || doctor.price;

    const method = dto.paymentMethod ?? 'PAY_AT_CLINIC';
    if (dto.userId) {
      const user = await this.prisma.user.findUnique({ where: { id: dto.userId }, select: { isBlocked: true } });
      if (user?.isBlocked) throw new BadRequestException('Profilingiz vaqtincha bloklangan. Yordam markaziga murojaat qiling.');
      if (method === 'PAY_AT_CLINIC') {
        const policy = await this.billing.policy(dto.userId);
        if (!policy.canPayAtClinic) throw new BadRequestException('2 marta navbatga kelinmagani uchun "borganda to‘lash" yopilgan. Click yoki BeCoin bilan to‘lang.');
      }
      if (method !== 'PAY_AT_CLINIC' && price <= 0) throw new BadRequestException('Shifokor narxi belgilanmagan — faqat klinikada to‘lash mumkin');
      if (method === 'CLICK' && !(await this.settings.clickConfigured())) throw new BadRequestException('Click to‘lovi hali ulanmagan');
      if (dto.childId) {
        const child = await this.prisma.userChild.findFirst({ where: { id: dto.childId, userId: dto.userId } });
        if (!child) throw new NotFoundException('Farzand topilmadi');
        if (!dto.patientPnfl && child.pnfl) dto.patientPnfl = child.pnfl;
        dto.patientRelation = 'CHILD';
      }
    }
    await this.billing.releaseStaleClickHolds(dto.doctorId);

    // Check if slot is available (Click to'lovi kutilayotgan navbat ham vaqtni band qiladi)
    const existing = await this.prisma.appointment.findFirst({
      where: {
        doctorId: dto.doctorId,
        date: new Date(dto.date),
        startTime: dto.startTime,
        status: { in: ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'] },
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

    const { childId: _childId, extraServiceIds: _extra, paymentMethod: _pm, ...fields } = dto;
    const created = await this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.create({
        data: {
          ...fields,
          date: new Date(dto.date),
          basePrice: price || null,
          paymentMethod: method,
          paymentStatus: 'UNPAID',
          status: method === 'CLICK' ? 'PAYMENT_PENDING' : 'PENDING',
        },
      });
      // BeCoin — darhol hamyondan yechiladi; balans yetmasa navbat ham yaratilmaydi.
      if (method === 'BECOIN' && dto.userId) {
        await this.wallet.move(tx, dto.userId, -price, 'PAYMENT', { appointmentId: appointment.id, description: 'Navbat to‘lovi', idempotencyKey: `pay:${appointment.id}` });
        await tx.appointment.update({ where: { id: appointment.id }, data: { paymentStatus: 'PAID', paidAmount: price, beCoinPaid: price, paidAt: new Date() } });
      }
      return tx.appointment.findUniqueOrThrow({
        where: { id: appointment.id },
        include: { doctor: { select: { id: true, firstName: true, lastName: true, phone: true, room: true, workLocation: true, clinic: true, specialty: true } } },
      });
    });
    await this.notifier.notify(created).catch((error) => {
      this.logger.warn(`Navbat ${created.id} uchun Telegram xabari yuborilmadi: ${error instanceof Error ? error.message : 'unknown error'}`);
    });
    return created;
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
