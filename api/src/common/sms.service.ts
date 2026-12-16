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
      throw new ServiceUnavailableException('SMS xizmati hozir sozlanmagan');
    }

    let response = await this.post(phone, message);
    if (response.status === 401) {
      this.token = null;
      response = await this.post(phone, message);
    }
    if (!response.ok) {
      this.logger.warn(`Eskiz SMS failed: status ${response.status}`);
      throw new ServiceUnavailableException('SMS yuborib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring');
    }
  }

  private async post(phone: string, message: string) {
    const token = await this.getToken();
    const body = new FormData();
    body.append('mobile_phone', phone.replace(/^\+/, ''));
    body.append('message', message);
    body.append('from', process.env.ESKIZ_FROM || '4546');
    return fetch(`${this.baseUrl}/message/sms/send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body,
    });
  }

  private async getToken(): Promise<string> {
    if (this.token) return this.token;
    const body = new FormData();
    body.append('email', process.env.ESKIZ_EMAIL as string);
    body.append('password', process.env.ESKIZ_PASSWORD as string);
    const response = await fetch(`${this.baseUrl}/auth/login`, { method: 'POST', body });
    const json: any = response.ok ? await response.json().catch(() => null) : null;
    const token = json?.data?.token;
    if (!token) {
      this.logger.warn(`Eskiz auth failed: status ${response.status}`);
      throw new ServiceUnavailableException('SMS xizmatiga ulanib bo‘lmadi');
    }
    this.token = token;
    return token;
  }
}
