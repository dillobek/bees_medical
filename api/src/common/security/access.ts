import { ForbiddenException } from '@nestjs/common';
import type { Actor } from './token.service';
import { CLINIC_STAFF_ROLES } from './decorators';

/**
 * Ownership checks (IDOR himoyasi). Founder har doim o‘tadi.
 */
export const isFounder = (actor?: Actor) => actor?.role === 'FOUNDER';

export function assertSelfUser(actor: Actor | undefined, userId: string) {
  if (isFounder(actor)) return;
  if (actor?.role === 'USER' && actor.sub === userId) return;
  throw new ForbiddenException('Bu ma’lumotga ruxsat yo‘q');
}

export function assertSelfDoctor(actor: Actor | undefined, doctorId: string) {
  if (isFounder(actor)) return;
  if (actor?.role === 'DOCTOR' && actor.sub === doctorId) return;
  throw new ForbiddenException('Bu shifokor kabinetiga ruxsat yo‘q');
}

export function assertClinicAccess(actor: Actor | undefined, clinicId: string | null | undefined) {
  if (isFounder(actor)) return;
  if (actor && clinicId && actor.clinicId === clinicId && CLINIC_STAFF_ROLES.includes(actor.role)) return;
  throw new ForbiddenException('Bu klinikaga ruxsat yo‘q');
}

/** Clinic staff or the doctor himself (for doctor-scoped data inside a clinic). */
export function assertDoctorOrClinic(actor: Actor | undefined, doctorId: string, doctorClinicId: string | null | undefined) {
  if (isFounder(actor)) return;
  if (actor?.role === 'DOCTOR' && actor.sub === doctorId) return;
  if (actor && doctorClinicId && actor.clinicId === doctorClinicId && CLINIC_STAFF_ROLES.includes(actor.role)) return;
  throw new ForbiddenException('Ruxsat yo‘q');
}
