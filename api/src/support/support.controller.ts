import { Body, Controller, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Actor, CurrentActor, RateLimit, Roles, assertSelfUser } from '../common/security';
import { MAX_UPLOAD_BYTES } from '../media/media.service';
import { SupportService } from './support.service';

export class CreateTicketDto {
  @IsString() @MinLength(3) @MaxLength(200) subject: string;
  @IsString() @MinLength(2) @MaxLength(4000) message: string;
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'URGENT']) priority?: string;
}

export class TicketMessageDto {
  @IsOptional() @IsString() @MaxLength(4000) message?: string;
}

@ApiTags('Support')
@ApiBearerAuth()
@Controller('users')
@Roles('USER', 'FOUNDER')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get(':id/support')
  list(@Param('id') id: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.support.list(id);
  }

  @RateLimit({ limit: 10, windowSec: 60 * 60, bucket: 'support-create' })
  @Post(':id/support')
  create(@Param('id') id: string, @Body() dto: CreateTicketDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.support.create(id, dto);
  }

  @RateLimit({ limit: 60, windowSec: 10 * 60, bucket: 'support-reply' })
  @Post(':id/support/:ticketId/messages')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  reply(
    @Param('id') id: string,
    @Param('ticketId') ticketId: string,
    @Body() dto: TicketMessageDto,
    @UploadedFile() file: any,
    @CurrentActor() actor: Actor,
  ) {
    assertSelfUser(actor, id);
    return this.support.reply(id, ticketId, dto.message, file);
  }
}
