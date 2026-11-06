import { Global, Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { ClickService } from './click.service';
import { SettingsService } from './settings.service';
import { AdminSettingsController } from './admin-settings.controller';

@Global()
@Module({
  controllers: [BillingController, AdminSettingsController],
  providers: [BillingService, ClickService, SettingsService],
  exports: [BillingService, ClickService, SettingsService],
})
export class BillingModule {}
