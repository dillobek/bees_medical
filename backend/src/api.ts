/**
 * Bee's Medical API klienti. Har bir so'rovga botning API kaliti qo'shiladi:
 *   X-API-Key: <API_KEY>
 * Bot bazaga to'g'ridan-to'g'ri ulanmaydi — hamma ma'lumot shu klient orqali.
 */

export type Language = 'UZ' | 'RU';
export type AppointmentStatus = 'PENDING' | 'ACCEPTED' | 'COMPLETED' | 'CANCELLED' | 'PAYMENT_PENDING' | 'NO_SHOW';
export type PaymentMethod = 'PAY_AT_CLINIC' | 'BECOIN' | 'CLICK';

export interface Named {
  id: string;
  nameUz: string;
  nameRu: string;
}

export interface BotUser {
  id: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  realNameConfirmedAt: string | null;
  language: Language;
}

export interface Doctor {
  id: string;
  firstName: string;
  lastName: string;
  price: number;
  specialty: Named | null;
  clinic: Named | null;
}

export interface QueueFollow {
  doctorName: string;
  specialty: string | null;
  room: string | null;
  current: number;
  ticket: number | null;
  ahead: number | null;
}

export interface Slot {
  start: string;
  end: string;
}

export interface Appointment {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  finalPrice: number | null;
  basePrice?: number | null;
  paymentStatus?: string;
  paymentMethod?: string | null;
  doctor: Doctor;
  diagnosis: { description: string; prescription: string | null } | null;
}

export interface Diagnosis {
  id: string;
  description: string;
  prescription: string | null;
  createdAt: string;
  doctor: { firstName: string; lastName: string };
  appointment: { finalPrice: number | null } | null;
}

export interface LiveQueue {
  id: string;
  status: string;
  date: string;
  startTime: string;
  endTime: string;
  checkedIn: boolean;
  today: boolean;
  minutesToStart: number | null;
  doctor: Doctor;
  payment: { status: string; method: string | null; amount: number; holdMinutesLeft: number | null };
  queue: {
    ahead: number;
    position: number;
    total: number;
    done: number;
    currentTime: string | null;
    isYourTurn: boolean;
    delayMinutes: number;
    waitMinutes: number;
  } | null;
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export class BeesApi {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly timeoutMs = 10_000,
  ) {}

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/api/internal/bot${path}`, {
      method,
      headers: {
        'x-api-key': this.apiKey,
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message || res.statusText;
      throw new ApiError(res.status, String(message));
    }
    return data as T;
  }

  private id(value: string | number) {
    return encodeURIComponent(String(value));
  }

  // Foydalanuvchi
  async findUser(telegramId: number) {
    return (await this.request<{ user: BotUser | null }>('GET', `/users/${this.id(telegramId)}`)).user;
  }

  async registerUser(data: { telegramId: number; phone: string; language: Language }) {
    return (await this.request<{ user: BotUser }>('POST', '/users', { ...data, telegramId: String(data.telegramId) })).user;
  }

  setLanguage(telegramId: number, language: Language) {
    return this.request<{ ok: true }>('PATCH', `/users/${this.id(telegramId)}/language`, { language });
  }

  async setRealName(telegramId: number, firstName: string, lastName: string) {
    return (await this.request<{ user: BotUser }>('PATCH', `/users/${this.id(telegramId)}/real-name`, { firstName, lastName })).user;
  }

  // Katalog
  regions() {
    return this.request<Named[]>('GET', '/regions');
  }

  clinics(regionId: string) {
    return this.request<Named[]>('GET', `/regions/${this.id(regionId)}/clinics`);
  }

  specialties(clinicId: string) {
    return this.request<Named[]>('GET', `/clinics/${this.id(clinicId)}/specialties`);
  }

  doctors(clinicId: string, specialtyId?: string) {
    const query = specialtyId ? `?specialtyId=${this.id(specialtyId)}` : '';
    return this.request<Doctor[]>('GET', `/clinics/${this.id(clinicId)}/doctors${query}`);
  }

  doctor(doctorId: string) {
    return this.request<Doctor>('GET', `/doctors/${this.id(doctorId)}`);
  }

  slots(doctorId: string, date: string) {
    return this.request<Slot[]>('GET', `/doctors/${this.id(doctorId)}/slots?date=${this.id(date)}`);
  }

  // Navbatlar
  createAppointment(data: { telegramId: number; doctorId: string; date: string; startTime: string; endTime: string; paymentMethod?: PaymentMethod; patientName: string }) {
    return this.request<{ id: string; status: AppointmentStatus; paymentStatus: string; paymentUrl: string | null }>('POST', '/appointments', {
      ...data,
      telegramId: String(data.telegramId),
    });
  }

  appointments(telegramId: number) {
    return this.request<Appointment[]>('GET', `/users/${this.id(telegramId)}/appointments`);
  }

  paymentOptions(telegramId: number, doctorId: string) {
    return this.request<{ price: number; canPayAtClinic: boolean; becoinBalance: number; becoinEnough: boolean; clickEnabled: boolean }>(
      'GET',
      `/users/${this.id(telegramId)}/payment-options?doctorId=${this.id(doctorId)}`,
    );
  }

  payAppointment(telegramId: number, appointmentId: string, method: 'BECOIN' | 'CLICK') {
    return this.request<{ paid: boolean; paymentUrl: string | null }>(
      'POST',
      `/users/${this.id(telegramId)}/appointments/${this.id(appointmentId)}/pay`,
      { method },
    );
  }

  liveQueue(telegramId: number, appointmentId: string) {
    return this.request<LiveQueue>('GET', `/users/${this.id(telegramId)}/appointments/${this.id(appointmentId)}/live`);
  }

  cancelAppointment(telegramId: number, appointmentId: string) {
    return this.request<{ ok: true }>('POST', `/users/${this.id(telegramId)}/appointments/${this.id(appointmentId)}/cancel`);
  }

  diagnoses(telegramId: number) {
    return this.request<Diagnosis[]>('GET', `/users/${this.id(telegramId)}/diagnoses`);
  }

  // Klinika CRM kabinetini bog'lash
  async linkCrm(linkId: string, chatId: number, telegramUserId: number) {
    return (
      await this.request<{ status: 'linked' | 'expired' | 'not_found' }>('POST', '/crm-link', {
        linkId,
        chatId: String(chatId),
        telegramUserId: String(telegramUserId),
      })
    ).status;
  }

  // Shifokorning navbat guruhini bog'lash (bot guruhga dq_<kod> bilan qo'shilganda)
  linkQueueGroup(code: string, chatId: number, title?: string) {
    return this.request<{ status: 'linked' | 'expired'; doctorName?: string }>('POST', '/queue-group-link', {
      code,
      chatId: String(chatId),
      title: title?.slice(0, 255),
    });
  }

  // Jonli navbat: shifokor navbatini kuzatish (klinikada qog'oz navbat olganlar uchun ham)
  followQueue(doctorId: string, chatId: number, ticket?: number) {
    return this.request<QueueFollow>('POST', '/queue-follow', { doctorId, chatId: String(chatId), ...(ticket ? { ticket } : {}) });
  }

  unfollowQueue(doctorId: string, chatId: number) {
    return this.request<{ success: boolean }>('POST', '/queue-unfollow', { doctorId, chatId: String(chatId) });
  }
}
