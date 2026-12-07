import { Module } from '@nestjs/common';
import { DoctorPanelModule } from '../doctor-panel/doctor-panel.module';
import { ClinicTvController, DoctorTvController, TvController } from './tv.controller';
import { TvService } from './tv.service';

@Module({
  imports: [DoctorPanelModule],
  controllers: [TvController, ClinicTvController, DoctorTvController],
  providers: [TvService],
  exports: [TvService],
})
export class TvModule {}
