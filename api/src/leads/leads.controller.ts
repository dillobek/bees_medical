import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { PrismaService } from '../common/prisma.service';
import { Public, RateLimit } from '../common/security';
import { clientIp } from '../common/security/client-ip';

export class SubmitLeadDto {
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(200) campaign?: string;
  @IsObject() answers: Record<string, unknown>;
}

const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);

/** bees.uz/lead/<slug> — klinikaning reklama arizasi formasi (ochiq). */
@ApiTags('Lead forms')
@Controller('consultations/lead-forms')
@Public()
export class LeadFormsController {
  constructor(private readonly prisma: PrismaService) {}

  private async form(slug: string) {
    const form = await this.prisma.clinic_lead_forms.findFirst({
      where: { slug: clip(slug, 120), isActive: true, clinics: { isActive: true } },
      include: { clinics: { select: { id: true, nameUz: true, nameRu: true, logoUrl: true, phone: true } } },
    });
    if (!form) throw new NotFoundException('Forma topilmadi');
    return form;
  }

  @RateLimit({ limit: 60, windowSec: 10 * 60, bucket: 'lead-view' })
  @Get(':slug')
  async get(@Param('slug') slug: string, @Query('source') source: string, @Query('campaign') campaign: string, @Req() req: Request) {
    const form = await this.form(slug);
    await this.prisma.clinic_lead_events
      .create({
        data: {
          clinicId: form.clinicId,
          source: clip(source || 'direct', 100),
          campaign: campaign ? clip(campaign, 200) : null,
          referrer: clip(req.headers.referer, 500) || null,
          userAgent: clip(req.headers['user-agent'], 300) || null,
          ipAddress: clientIp(req) || null,
        },
      })
      .catch(() => undefined);
    const { clinics, ...rest } = form;
    return { id: rest.id, slug: rest.slug, title: rest.title, description: rest.description, fields: rest.fields, clinic: clinics };
  }

  @RateLimit({ limit: 5, windowSec: 10 * 60, bucket: 'lead-submit' })
  @Post(':slug/submit')
  async submit(@Param('slug') slug: string, @Body() dto: SubmitLeadDto) {
    const form = await this.form(slug);
    const fields = (Array.isArray(form.fields) ? form.fields : []) as any[];
    const answers: Record<string, string> = {};
    for (const f of fields) {
      const id = String(f?.id ?? '');
      if (!id) continue;
      const value = clip(dto.answers?.[id], 2000);
      if (f.required && !value) throw new BadRequestException(`"${clip(f.label, 100)}" maydonini to‘ldiring`);
      if (value) answers[id] = value;
    }
    const byType = (t: string) => fields.find((f) => f?.type === t || String(f?.id).toLowerCase().includes(t));
    const phoneField = byType('phone');
    const nameField = fields.find((f) => /name|ism/i.test(String(f?.id)) || /ism/i.test(String(f?.label)));
    const phone = phoneField ? answers[phoneField.id] : undefined;
    if (phone && phone.replace(/\D/g, '').length < 9) throw new BadRequestException('Telefon raqam noto‘g‘ri');
    await this.prisma.clinic_leads.create({
      data: {
        clinicId: form.clinicId,
        formId: form.id,
        source: clip(dto.source || 'direct', 100),
        campaign: dto.campaign ? clip(dto.campaign, 200) : null,
        firstName: nameField ? answers[nameField.id] || null : null,
        phone: phone || null,
        answers,
      },
    });
    return { ok: true };
  }
}
