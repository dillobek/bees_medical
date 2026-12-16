import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

/**
 * SMS yuborish — Eskiz.uz (notify.eskiz.uz). Hozircha faqat mobil ilovaning telefon kirishi uchun.
 * Kerakli env: ESKIZ_EMAIL, ESKIZ_PASSWORD, ixtiyoriy ESKIZ_FROM (default "4546").
 * Eskiz faqat tasdiqlangan matnni yuboradi — OTP matnlari: login-otp.service.ts → SMS_OTP_TEMPLATES.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly baseUrl = process.env.ESKIZ_BASE_URL || 'https://notify.eskiz.uz/api';
  private readonly timeoutMs = Number(process.env.ESKIZ_TIMEOUT_MS) || 15000;
  private token: string | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD);
  }

  /** phone: +998XXXXXXXXX */
  async send(phone: string, message: string): Promise<void> {
    if (!this.isConfigured()) {
      if (process.env.NODE_ENV === 'development') {
        this.logger.warn(`[DEV] SMS sozlanmagan. ${phone.slice(0, 6)}***: ${message}`);
        return;
      }
      this.logger.error('Eskiz sozlanmagan: ESKIZ_EMAIL / ESKIZ_PASSWORD API konteynerida yo‘q');
      throw new ServiceUnavailableException('SMS xizmati hozir sozlanmagan');
    }

    let response = await this.post(phone, message);
    if (response.status === 401) {
      this.token = null;
      response = await this.post(phone, message);
    }
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      this.logger.warn(`Eskiz SMS rad etildi: status ${response.status} ${SmsService.short(text)}`);
      throw new ServiceUnavailableException('SMS yuborib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring');
    }
    this.logger.log(`Eskiz SMS qabul qildi: ${phone.slice(0, 6)}*** ${SmsService.short(text)}`);
  }

  private async post(phone: string, message: string) {
    const token = await this.getToken();
    const body = new FormData();
    body.append('mobile_phone', phone.replace(/^\+/, ''));
    body.append('message', message);
    body.append('from', process.env.ESKIZ_FROM || '4546');
    return this.request('message/sms/send', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body });
  }

  private async getToken(): Promise<string> {
    if (this.token) return this.token;
    const body = new FormData();
    body.append('email', process.env.ESKIZ_EMAIL as string);
    body.append('password', process.env.ESKIZ_PASSWORD as string);
    const response = await this.request('auth/login', { method: 'POST', body });
    const text = await response.text().catch(() => '');
    let token: string | undefined;
    try {
      token = JSON.parse(text)?.data?.token;
    } catch {
      token = undefined;
    }
    if (!response.ok || !token) {
      // Javobda token bo'lsa ham logga yozilmaydi: bu yerga faqat muvaffaqiyatsiz holat tushadi.
      this.logger.warn(`Eskiz login rad etildi: status ${response.status} ${SmsService.short(text)}`);
      throw new ServiceUnavailableException('SMS xizmatiga ulanib bo‘lmadi');
    }
    this.token = token;
    return token;
  }

  /** Eskiz javob bermasa so'rov osilib qolmasin: timeout va tarmoq xatosi logga yoziladi. */
  private async request(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(`${this.baseUrl}/${path}`, { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (error: any) {
      const reason = error?.name === 'TimeoutError' ? `${this.timeoutMs} ms ichida javob yo‘q` : `${error?.message ?? error} ${error?.cause?.code ?? ''}`;
      this.logger.error(`Eskiz ${path} ga ulanib bo‘lmadi: ${reason}`);
      throw new ServiceUnavailableException('SMS xizmati javob bermayapti. Birozdan keyin qayta urinib ko‘ring');
    }
  }

  private static short(text: string): string {
    return text.replace(/\s+/g, ' ').slice(0, 300);
  }
}
