import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, RateLimit } from '../common/security';
import { QueueCallService } from './queue-call.service';

/**
 * Bemor ilovasi uchun jonli navbat (ochiq, faqat o'qish).
 * Bemorlarning ismi va telefoni qaytarilmaydi — faqat raqamlar va shifokor kartasi.
 */
@ApiTags('Queue')
@Controller('queue')
@Public()
export class PublicQueueController {
  constructor(private readonly queue: QueueCallService) {}

  @RateLimit({ limit: 120, windowSec: 60, bucket: 'queue-public' })
  @Get('live')
  @ApiOperation({ summary: 'Jonli navbati ulangan shifokorlar va bugungi holat' })
  live() {
    return this.queue.liveDoctors();
  }

  @RateLimit({ limit: 240, windowSec: 60, bucket: 'queue-public' })
  @Get('doctors/:doctorId')
  @ApiOperation({ summary: 'Shifokorning bugungi jonli navbati: hozirgi raqam va kutayotganlar soni' })
  state(@Param('doctorId') doctorId: string) {
    return this.queue.publicState(doctorId);
  }
}
