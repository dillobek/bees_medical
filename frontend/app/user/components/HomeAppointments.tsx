'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3, MapPin, Phone, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cancelUserAppointment, getUserAppointments } from '../../../lib/api';

export default function HomeAppointments({ user, refreshTrigger = 0 }: { user: any; refreshTrigger?: number }) {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [cancellingId, setCancellingId] = useState('');
  const load = useCallback(async () => {
    try {
      const { data } = await getUserAppointments(user.id);
      setAppointments((data || []).filter((item: any) => ['PENDING', 'ACCEPTED'].includes(item.status)));
    } catch { setAppointments([]); }
  }, [user.id]);

  useEffect(() => { void load(); }, [load, refreshTrigger]);

  const cancel = async (appointment: any) => {
    if (!window.confirm('Navbatni bekor qilmoqchimisiz?')) return;
    setCancellingId(appointment.id);
    try {
      await cancelUserAppointment(user.id, appointment.id);
      setAppointments((items) => items.filter((item) => item.id !== appointment.id));
      toast.success('Navbat bekor qilindi');
    } catch { toast.error('Navbatni bekor qilib bo‘lmadi'); }
    finally { setCancellingId(''); }
  };

  if (!appointments.length) return null;
  return <section className="mb-7" aria-label="Olingan navbatlar">
    <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-black text-slate-950">Olingan navbatlar</h2><span className="text-xs font-semibold text-amber-600">{appointments.length} ta faol</span></div>
    <div className="space-y-2.5">{appointments.map((appointment) => {
      const pending = appointment.status === 'PENDING';
      return <article key={appointment.id} className="rounded-[18px] border border-amber-200 bg-white p-3.5 shadow-[0_8px_22px_rgba(245,158,11,0.08)]">
        <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-600"><CalendarDays className="h-5 w-5" /></span><div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2"><div><h3 className="truncate text-sm font-black text-slate-950">{appointment.doctor?.firstName} {appointment.doctor?.lastName}</h3><p className="mt-0.5 truncate text-xs text-slate-500">{appointment.doctor?.clinic?.nameUz}</p></div><span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700">{pending ? 'Tasdiqlash kutilmoqda' : 'Tasdiqlangan'}</span></div>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700"><Clock3 className="h-3.5 w-3.5 text-amber-500" /> {String(appointment.date).slice(0, 10)} · {appointment.startTime}–{appointment.endTime}</p>
          <p className="mt-1 text-xs font-bold text-emerald-700">{Number(appointment.finalPrice ?? appointment.doctor?.price ?? 0).toLocaleString('uz-UZ')} so‘m</p>
          {appointment.extraServices?.length > 0 && <p className="mt-1 text-xs text-slate-500">Qo‘shimcha: {appointment.extraServices.map((service: any) => service.nameUz).join(', ')}</p>}
          {(appointment.doctor?.phone || appointment.doctor?.workLocation || appointment.doctor?.clinic?.address) && <div className="mt-3 space-y-1.5 rounded-xl bg-amber-50 p-2.5 text-xs text-slate-700"><p className="font-bold text-slate-800">Qabul uchun aloqa va manzil</p>{appointment.doctor?.phone && <a href={`tel:${appointment.doctor.phone}`} className="flex items-center gap-1.5 text-primary-700"><Phone className="h-3.5 w-3.5" />{appointment.doctor.phone}</a>}{(appointment.doctor?.workLocation || appointment.doctor?.clinic?.address) && <a href={appointment.doctor.workLocation?.startsWith('http') ? appointment.doctor.workLocation : undefined} target="_blank" rel="noreferrer" className="flex items-start gap-1.5"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-600" /><span>{appointment.doctor.workLocation || appointment.doctor.clinic.address}</span></a>}</div>}
          <button disabled={cancellingId === appointment.id} onClick={() => cancel(appointment)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-red-500 disabled:opacity-50"><X className="h-4 w-4" />{cancellingId === appointment.id ? 'Bekor qilinmoqda...' : 'Bekor qilish'}</button>
        </div></div>
      </article>;
    })}</div>
  </section>;
}
