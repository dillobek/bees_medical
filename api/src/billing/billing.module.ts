import { Global, Module } from '@nestjs/common';
import { AdminSettingsController, BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { ClickService } from './click.service';
import { ClickCardService } from './click-card.service';
import { SettingsService } from './settings.service';
import { WalletService } from './wallet.service';
import { FulfillmentService } from './fulfillment.service';

@Global()
@Module({
  controllers: [BillingController, AdminSettingsController],
  providers: [BillingService, ClickService, ClickCardService, SettingsService, WalletService, FulfillmentService],
  exports: [BillingService, ClickService, ClickCardService, SettingsService, WalletService, FulfillmentService],
})
export class BillingModule {}
