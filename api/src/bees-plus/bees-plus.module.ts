import { Module } from '@nestjs/common';
import { BeesPlusAdminController, BeesPlusPublicController } from './bees-plus.controller';
import { BeesPlusService } from './bees-plus.service';

@Module({
  controllers: [BeesPlusAdminController, BeesPlusPublicController],
  providers: [BeesPlusService],
})
export class BeesPlusModule {}
