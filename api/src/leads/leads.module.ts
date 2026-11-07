import { Module } from '@nestjs/common';
import { LeadFormsController } from './leads.controller';

@Module({ controllers: [LeadFormsController] })
export class LeadsModule {}
