import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public, SkipApiKey } from '../common/security';

@ApiTags('Health')
@Controller('health')
@Public()
// Deploy skripti va Docker health check kalitsiz tekshiradi.
@SkipApiKey()
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Health check' })
  check() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
