import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminStaffController } from './admin-staff.controller';
import { AdminStaffService } from './admin-staff.service';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';

@Module({
  controllers: [AdminStaffController, CrmController, AdminController],
  providers: [AdminService, AdminStaffService, CrmService],
  exports: [AdminService],
})
export class AdminModule {}
