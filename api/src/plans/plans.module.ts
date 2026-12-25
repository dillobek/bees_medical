import { Module } from '@nestjs/common';
import { DoctorSubscriptionsService } from './doctor-subscriptions.service';
import { InsuranceService } from './insurance.service';
import { PlusPricingService } from './plus-pricing.service';
import { PlansController } from './plans.controller';
import { ClickCardController } from './click-card.controller';

@Module({
  controllers: [PlansController, ClickCardController],
  providers: [InsuranceService, DoctorSubscriptionsService, PlusPricingService],
  exports: [InsuranceService, DoctorSubscriptionsService, PlusPricingService],
})
export class PlansModule {}
