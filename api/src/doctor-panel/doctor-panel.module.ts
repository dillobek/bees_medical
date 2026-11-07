import { Module } from '@nestjs/common';
import { DoctorPanelController } from './doctor-panel.controller';
import { DoctorPanelService } from './doctor-panel.service';
import { DoctorExtrasController } from './doctor-extras.controller';
import { DoctorExtrasService } from './doctor-extras.service';

@Module({
  controllers: [DoctorExtrasController, DoctorPanelController],
  providers: [DoctorPanelService, DoctorExtrasService],
  exports: [DoctorPanelService],
})
export class DoctorPanelModule {}
