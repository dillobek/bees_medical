import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/security';
import { SettingsService } from './settings.service';
import { UpdateClickSettingsDto } from './dto/billing.dto';

@ApiTags('Admin settings')
@ApiBearerAuth()
@Controller('admin/settings')
@Roles('FOUNDER')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('click')
  @ApiOperation({ summary: 'Click sozlamalari (maxfiy kalit yashirin)' })
  getClick() {
    return this.settings.clickPublicView();
  }

  @Put('click')
  @ApiOperation({ summary: 'Click sozlamalarini saqlash' })
  updateClick(@Body() dto: UpdateClickSettingsDto) {
    return this.settings.updateClick(dto);
  }
}
