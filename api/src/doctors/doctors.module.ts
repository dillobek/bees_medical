import { Module } from '@nestjs/common';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  controllers: [DoctorsController, ReviewsController],
  providers: [DoctorsService, ReviewsService],
  exports: [DoctorsService],
})
export class DoctorsModule {}
