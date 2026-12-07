import { Module } from '@nestjs/common';
import { DoctorPanelController } from './doctor-panel.controller';
import { DoctorPanelService } from './doctor-panel.service';
import { DoctorExtrasController } from './doctor-extras.controller';
import { DoctorExtrasService } from './doctor-extras.service';
import { QueueCallService } from './queue-call.service';
import { QueueEventsService } from './queue-events.service';

@Module({
  controllers: [DoctorExtrasController, DoctorPanelController],
  providers: [DoctorPanelService, DoctorExtrasService, QueueCallService, QueueEventsService],
  exports: [DoctorPanelService, QueueCallService, QueueEventsService],
})
export class DoctorPanelModule {}
