import { Module } from '@nestjs/common';
import { DoctorSubscriptionsService } from './doctor-subscriptions.service';
import { InsuranceService } from './insurance.service';
import { PlansController } from './plans.controller';

@Module({
  controllers: [PlansController],
  providers: [InsuranceService, DoctorSubscriptionsService],
  exports: [InsuranceService, DoctorSubscriptionsService],
})
export class PlansModule {}
