import { Module } from '@nestjs/common';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { DoctorAppointmentNotifier } from './doctor-appointment-notifier.service';

@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService, DoctorAppointmentNotifier],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
