import { Module } from '@nestjs/common';
import { PlansModule } from '../plans/plans.module';
import { BeesPlusAdminController, BeesPlusPublicController } from './bees-plus.controller';
import { BeesPlusService } from './bees-plus.service';

@Module({
  imports: [PlansModule],
  controllers: [BeesPlusAdminController, BeesPlusPublicController],
  providers: [BeesPlusService],
})
export class BeesPlusModule {}
