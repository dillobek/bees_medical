import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

export interface QueueEvent {
  /** call — raqam chaqirildi, reset — tartib tozalandi, refresh — ekran ma'lumoti o'zgardi (masalan, reklamalar) */
  type: 'call' | 'reset' | 'refresh';
  doctorId?: string;
  /** refresh hodisasi butun klinika ekranlari uchun */
  clinicId?: string;
  /** Chaqirilgan raqam (reset/refresh bo'lsa null) */
  number: number | null;
}

/**
 * Navbat hodisalari (raqam chaqirildi / tartib tozalandi) — TV ekranlariga SSE orqali real vaqtda boradi.
 * API bitta konteynerda ishlagani uchun jarayon ichidagi Subject yetarli.
 */
@Injectable()
export class QueueEventsService {
  private readonly subject = new Subject<QueueEvent>();
  readonly events$ = this.subject.asObservable();

  emit(event: QueueEvent) {
    this.subject.next(event);
  }
}
