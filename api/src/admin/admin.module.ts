import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminStaffController } from './admin-staff.controller';
import { AdminStaffService } from './admin-staff.service';

@Module({
  controllers: [AdminStaffController, AdminController],
  providers: [AdminService, AdminStaffService],
  exports: [AdminService],
})
export class AdminModule {}
