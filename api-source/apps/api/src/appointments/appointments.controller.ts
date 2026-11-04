import { Controller, Get, Post, Body, Param, Query, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { PrismaService } from '../common/prisma.service';
import {
  Actor,
  CLINIC_STAFF_ROLES,
  CurrentActor,
  RateLimit,
  Roles,
  assertDoctorOrClinic,
  isFounder,
} from '../common/security';

@ApiTags('Appointments')
@ApiBearerAuth()
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly prisma: PrismaService,
  ) {}

  @Roles('USER', 'FOUNDER')
  @RateLimit({ limit: 20, windowSec: 60 * 60, bucket: 'book-appointment' })
  @Post()
  @ApiOperation({ summary: 'Book appointment (user)' })
  create(@Body() dto: CreateAppointmentDto, @CurrentActor() actor: Actor) {
    // Bemor faqat o‘zi uchun navbat oladi — userId tokendan olinadi.
    if (actor.role === 'USER') dto.userId = actor.sub;
    return this.appointmentsService.create(dto);
  }

  @Roles('USER', 'DOCTOR', 'FOUNDER', ...CLINIC_STAFF_ROLES)
  @Get(':id')
  @ApiOperation({ summary: 'Get appointment by ID' })
  async findById(@Param('id') id: string, @CurrentActor() actor: Actor) {
    const appointment = await this.appointmentsService.findById(id);
    if (isFounder(actor)) return appointment;
    if (actor.role === 'USER') {
      if (appointment.userId !== actor.sub) throw new NotFoundException('Appointment not found');
      return appointment;
    }
    assertDoctorOrClinic(actor, appointment.doctorId, appointment.doctor?.clinicId);
    return appointment;
  }

  @Roles('DOCTOR', 'FOUNDER', ...CLINIC_STAFF_ROLES)
  @Get('by-doctor/:doctorId')
  @ApiOperation({ summary: 'Get appointments by doctor' })
  async findByDoctor(
    @Param('doctorId') doctorId: string,
    @CurrentActor() actor: Actor,
    @Query('date') date?: string,
  ) {
    if (!isFounder(actor)) {
      const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { clinicId: true } });
      if (!doctor) throw new ForbiddenException('Ruxsat yo‘q');
      assertDoctorOrClinic(actor, doctorId, doctor.clinicId);
    }
    return this.appointmentsService.findByDoctor(doctorId, date);
  }
}
