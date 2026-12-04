import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class DoctorAppointmentNotifier {
  private readonly logger = new Logger(DoctorAppointmentNotifier.name);

  constructor(private readonly prisma: PrismaService) {}

  async notify(appointment: { id: string; doctorId: string; patientName: string | null; date: Date; startTime: string; endTime: string; status: string }) {
    const token = process.env.BOT_TOKEN;
    if (!token) {
      this.logger.warn('BOT_TOKEN sozlanmagan; shifokorga navbat xabari yuborilmadi');
      return;
    }
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: appointment.doctorId },
      select: { telegramId: true, telegramUserId: true },
    });
    let telegramId = doctor?.telegramId;
    if (!telegramId && doctor?.telegramUserId) {
      telegramId = (await this.prisma.user.findUnique({ where: { id: doctor.telegramUserId }, select: { telegramId: true } }))?.telegramId ?? null;
    }
    if (!telegramId) {
      this.logger.warn(`Shifokor Telegramga ulanmagan; navbat ${appointment.id} xabari yuborilmadi`);
      return;
    }
    const date = appointment.date.toISOString().slice(0, 10);
    const paymentNote = appointment.status === 'PAYMENT_PENDING' ? '\n⏳ Click to‘lovi kutilmoqda' : '';
    const message = `🏥 Yangi navbat\n\n👤 Bemor: ${appointment.patientName || 'Ism kiritilmagan'}\n📅 Sana: ${date}\n🕐 Vaqt: ${appointment.startTime}–${appointment.endTime}${paymentNote}`;
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: telegramId.toString(), text: message }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      this.logger.warn(`Navbat ${appointment.id} uchun Telegram xabari yuborilmadi: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }
}
