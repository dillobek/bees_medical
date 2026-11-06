import { Global, Module } from '@nestjs/common';
import { AdminSettingsController, BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { ClickService } from './click.service';
import { SettingsService } from './settings.service';
import { WalletService } from './wallet.service';

@Global()
@Module({
  controllers: [BillingController, AdminSettingsController],
  providers: [BillingService, ClickService, SettingsService, WalletService],
  exports: [BillingService, ClickService, SettingsService, WalletService],
})
export class BillingModule {}
