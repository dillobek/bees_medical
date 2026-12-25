import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { HealthModule } from './health/health.module';
import { AdminModule } from './admin/admin.module';
import { UsersModule } from './users/users.module';
import { ClinicsModule } from './clinics/clinics.module';
import { DoctorsModule } from './doctors/doctors.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { DoctorPanelModule } from './doctor-panel/doctor-panel.module';
import { InternalBotModule } from './internal-bot/internal-bot.module';
import { BillingModule } from './billing/billing.module';
import { MediaModule } from './media/media.module';
import { SupportModule } from './support/support.module';
import { PlansModule } from './plans/plans.module';
import { BeesPlusModule } from './bees-plus/bees-plus.module';
import { ConsultationsModule } from './consultations/consultations.module';
import { AiAgentModule } from './ai-agent/ai-agent.module';
import { LeadsModule } from './leads/leads.module';
import { TvModule } from './tv/tv.module';

@Module({
  imports: [
    CommonModule,
    BillingModule,
    MediaModule,
    HealthModule,
    AdminModule,
    UsersModule,
    ClinicsModule,
    DoctorsModule,
    AppointmentsModule,
    DoctorPanelModule,
    InternalBotModule,
    SupportModule,
    PlansModule,
    BeesPlusModule,
    ConsultationsModule,
    AiAgentModule,
    LeadsModule,
    TvModule,
  ],
})
export class AppModule {}
