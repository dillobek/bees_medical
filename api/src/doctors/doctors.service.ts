import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { BillingService, tashkentNow } from '../billing/billing.service';

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
  ) {}

  private readonly publicDoctorSelect = {
    id: true,
    firstName: true,
    lastName: true,
    photo: true,
    phone: true,
    workLocation: true,
    biouz: true,
    bioru: true,
    firstVisitPrice: true,
    followUpPrice: true,
    isActive: true,
    room: true,
    specialtyId: true,
    experienceYears: true,
    price: true,
    avgServiceMin: true,
    clinicId: true,
    clinic: {
      select: {
        id: true,
        nameUz: true,
        nameRu: true,
        address: true,
        phone: true,
        regionId: true,
      },
    },
    specialty: {
      select: {
        id: true,
        nameUz: true,
        nameRu: true,
      },
    },
    reviews: {
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
      },
    },
  } satisfies Prisma.DoctorSelect;

  async findAll() {
    return this.prisma.doctor.findMany({
      where: { isActive: true },
      select: this.publicDoctorSelect,
      orderBy: [
        { firstName: 'asc' },
        { lastName: 'asc' },
      ],
    });
  }

  async findByClinicAndSpecialty(clinicId: string, specialtyId: string) {
    return this.prisma.doctor.findMany({
      where: { clinicId, specialtyId },
      select: this.publicDoctorSelect,
      orderBy: { firstName: 'asc' },
    });
  }

  async findById(id: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id },
      select: {
        ...this.publicDoctorSelect,
        schedules: true,
      },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return doctor;
  }

  async getAvailableSlots(doctorId: string, date: string) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime())) {
      throw new BadRequestException('Sana YYYY-MM-DD formatida bo‘lishi kerak');
    }
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { schedules: true },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const dateObj = new Date(date);
    const dayOfWeek = dateObj.getDay();

    const schedule = doctor.schedules.find((s) => s.dayOfWeek === dayOfWeek);
    if (!schedule) return [];

    // Get time offs for this date
    const timeOffs = await this.prisma.timeOff.findMany({
      where: {
        doctorId,
        date: dateObj,
      },
    });

    // Full day off check
    const fullDayOff = timeOffs.find((t) => !t.startTime && !t.endTime);
    if (fullDayOff) return [];

    // To'lanmay qolgan Click navbatlari vaqtni band qilib turmasin.
    await this.billing.releaseStaleClickHolds(doctorId);

    // Get existing appointments for this date
    const appointments = await this.prisma.appointment.findMany({
      where: {
        doctorId,
        date: dateObj,
        status: { in: ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'] },
      },
    });

    // Generate slots based on avgServiceMin
    const slots: { startTime: string; endTime: string; available: boolean }[] = [];
    const avgMin = doctor.avgServiceMin || 30;

    const [startH, startM] = schedule.startTime.split(':').map(Number);
    const [endH, endM] = schedule.endTime.split(':').map(Number);

    let currentMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;
    // Bugun bo'lsa — o'tib ketgan (va hozir boshlanayotgan) vaqtlar band hisoblanadi (Toshkent vaqti)
    const now = tashkentNow();
    const passedUntil = date === now.key ? now.minutes : -1;

    while (currentMinutes + avgMin <= endMinutes) {
      const slotStart = `${String(Math.floor(currentMinutes / 60)).padStart(2, '0')}:${String(currentMinutes % 60).padStart(2, '0')}`;
      const slotEndMin = currentMinutes + avgMin;
      const slotEnd = `${String(Math.floor(slotEndMin / 60)).padStart(2, '0')}:${String(slotEndMin % 60).padStart(2, '0')}`;

      // Check if slot overlaps with time off
      const isTimeOff = timeOffs.some((t) => {
        if (!t.startTime || !t.endTime) return false;
        return slotStart < t.endTime && slotEnd > t.startTime;
      });

      // Check if slot overlaps with existing appointment
      const isBooked = appointments.some(
        (a) => slotStart < a.endTime && slotEnd > a.startTime,
      );

      slots.push({
        startTime: slotStart,
        endTime: slotEnd,
        available: !isTimeOff && !isBooked && currentMinutes > passedUntil,
        ...(currentMinutes <= passedUntil ? { passed: true } : {}),
      });

      currentMinutes = slotEndMin;
    }

    return slots;
  }
}
