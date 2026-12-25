import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { Actor, CurrentActor, Public, RateLimit, assertSelfUser } from '../common/security';
import { ReviewsService } from './reviews.service';

export class ReviewDto {
  @IsString() @MaxLength(64) doctorId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @RateLimit({ limit: 120, windowSec: 60, bucket: 'reviews-public' })
  @Get('doctors/:id/reviews')
  @ApiOperation({ summary: 'Shifokor reytingi va bemorlar izohlari' })
  forDoctor(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.reviews.forDoctor(id, limit ? Number(limit) || 30 : 30);
  }

  @Get('users/:id/reviews/:doctorId')
  @ApiOperation({ summary: 'Bemor bu shifokorga fikr qoldira oladimi va avvalgi fikri' })
  eligibility(@Param('id') id: string, @Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.reviews.eligibility(id, doctorId);
  }

  @RateLimit({ limit: 20, windowSec: 60 * 60, bucket: 'review-write' })
  @Post('users/:id/reviews')
  @ApiOperation({ summary: 'Shifokorga baho va izoh qoldirish (qayta yozsa yangilanadi)' })
  upsert(@Param('id') id: string, @Body() dto: ReviewDto, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.reviews.upsert(id, dto);
  }

  @Delete('users/:id/reviews/:doctorId')
  @ApiOperation({ summary: 'O‘z fikrini o‘chirish' })
  remove(@Param('id') id: string, @Param('doctorId') doctorId: string, @CurrentActor() actor: Actor) {
    assertSelfUser(actor, id);
    return this.reviews.remove(id, doctorId);
  }
}
