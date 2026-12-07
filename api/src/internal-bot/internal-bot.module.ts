import { Module } from '@nestjs/common';
import { DoctorsModule } from '../doctors/doctors.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { BillingModule } from '../billing/billing.module';
import { DoctorPanelModule } from '../doctor-panel/doctor-panel.module';
import { BotClientGuard, InternalBotController } from './internal-bot.controller';
import { InternalBotService } from './internal-bot.service';

@Module({
  imports: [DoctorsModule, AppointmentsModule, BillingModule, DoctorPanelModule],
  controllers: [InternalBotController],
  providers: [InternalBotService, BotClientGuard],
})
export class InternalBotModule {}
