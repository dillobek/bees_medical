import { useState, useEffect, useCallback } from 'react';
import { CalendarDays, XCircle, ChevronLeft, MapPin, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import { getUserAppointments, cancelUserAppointment } from '../../../lib/api';

interface AppointmentsListProps {
  user: any;
  lang: 'UZ' | 'RU';
  refreshTrigger?: number;
  onBack?: () => void;
}

export default function AppointmentsList({ user, lang, refreshTrigger, onBack }: AppointmentsListProps) {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getUserAppointments(user.id);
      
      // Sort by createdAt descending (newest first - last booked appointment on top)
      const sorted = data.sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA; // Newest first
      });
      
      setList(sorted);
    } catch {
      // Silently handle error
    }
    setLoading(false);
  }, [user.id]);

  useEffect(() => {
    load();
  }, [load, refreshTrigger]);

  const cancel = async (appId: string) => {
    if (!confirm(lang === 'UZ' ? 'Bekor qilinsinmi?' : 'Отменить?')) return;
    
    try {
      await cancelUserAppointment(user.id, appId);
      toast.success(lang === 'UZ' ? 'Bekor qilindi' : 'Отменено');
      load();
    } catch {
      toast.error('Xatolik');
    }
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { color: string; label: string }> = {
      PENDING: { 
        color: 'bg-yellow-100 text-yellow-700', 
        label: lang === 'UZ' ? 'Kutilmoqda' : 'Ожидание' 
      },
      ACCEPTED: { 
        color: 'bg-blue-100 text-blue-700', 
        label: lang === 'UZ' ? 'Qabul qilindi' : 'Принят' 
      },
      COMPLETED: { 
        color: 'bg-green-100 text-green-700', 
        label: lang === 'UZ' ? 'Tugallandi' : 'Завершён' 
      },
      CANCELLED: { 
        color: 'bg-red-100 text-red-700', 
        label: lang === 'UZ' ? 'Bekor qilingan' : 'Отменён' 
      },
      NO_SHOW: {
        color: 'bg-orange-100 text-orange-700',
        label: lang === 'UZ' ? 'Kelmadi' : 'Не пришёл'
      },
    };
    
    const badge = statusMap[status] || statusMap.PENDING;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return dateStr;
      
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    } catch {
      return dateStr;
    }
  };

  const formatTime = (timeStr: string) => {
    if (!timeStr) return '';
    // If time is already in HH:MM format, return as is
    if (timeStr.includes(':')) return timeStr;
    
    try {
      // If it's a full datetime, extract time
      const date = new Date(timeStr);
      if (isNaN(date.getTime())) return timeStr;
      
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return `${hours}:${minutes}`;
    } catch {
      return timeStr;
    }
  };

  if (loading) {
    return <p className="text-center text-gray-400 py-8">...</p>;
  }

  return (
    <div className='mx-auto sm:px-0 md:px-[50px] lg:px-[150px] xl:px-[250px] '>
      {onBack && (
        <button
          onClick={onBack}
          className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[17px] font-medium text-[#f7b500] transition active:bg-[#fff7df]"
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
          <span className="text-sm font-medium">
            {lang === 'UZ' ? 'Orqaga' : 'Назад'}
          </span>
        </button>
      )}
      
      <h2 className="text-base md:text-xl font-bold mb-4 flex items-center gap-2">
        <CalendarDays className="w-5 h-5 md:w-6 md:h-6 text-amber-500" />
        {lang === 'UZ' ? 'Navbatlarim' : 'Мои записи'}
      </h2>
      <div className="space-y-3">
        {list.map((appointment: any) => (
          <div key={appointment.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_4px_14px_rgba(15,23,42,0.04)] md:p-4 dark:border-[#2c3b55] dark:bg-[#121c2e] dark:shadow-none">
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <div className="font-bold text-gray-800 text-sm md:text-base">
                  {appointment.doctor?.firstName} {appointment.doctor?.lastName}
                </div>
                <div className="mt-1 text-xs text-gray-500 dark:text-[#aab8cc] md:text-sm">
                  {formatDate(appointment.date)} | {formatTime(appointment.startTime)} - {formatTime(appointment.endTime)}
                </div>
                <div className="text-xs md:text-sm text-green-600 font-medium mt-1">
                  {(appointment.finalPrice ?? appointment.doctor?.price ?? 0).toLocaleString()} {lang === 'UZ' ? "so'm" : 'сум'}
                </div>
                {appointment.extraServices?.length > 0 && (
                  <div className="mt-2 rounded-xl bg-amber-50 px-2.5 py-2 text-xs text-amber-900 dark:bg-[#3b2d0b] dark:text-[#ffe2a0]">
                    <b>{lang === 'UZ' ? 'Qo‘shimcha xizmatlar:' : 'Дополнительные услуги:'}</b>{' '}
                    {appointment.extraServices.map((service: any) => lang === 'UZ' ? service.nameUz : (service.nameRu || service.nameUz)).join(', ')}
                  </div>
                )}
              </div>
              {getStatusBadge(appointment.status)}
            </div>
            
            {/* Diagnosis display for completed appointments */}
            {appointment.status === 'COMPLETED' && appointment.diagnosis && (
              <div className="mt-3 space-y-1 rounded-xl border border-green-200 bg-green-50 p-3 text-xs dark:border-emerald-900 dark:bg-[#102d29] md:text-sm">
                <p className="text-green-800 dark:text-emerald-200">
                  <strong>{lang === 'UZ' ? 'Tashxis:' : 'Диагноз:'}</strong> {appointment.diagnosis.description}
                </p>
                {appointment.diagnosis.prescription && (
                  <p className="text-green-700 dark:text-emerald-300">
                    <strong>{lang === 'UZ' ? 'Dorilar:' : 'Рецепт:'}</strong> {appointment.diagnosis.prescription}
                  </p>
                )}

              {(appointment.doctor?.phone || appointment.doctor?.workLocation || appointment.doctor?.clinic?.address) && (
                <div className="mt-3 space-y-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs text-slate-700 dark:border-[#6b5315] dark:bg-[#32260d] dark:text-[#f6dc9b] md:text-sm">
                  <p className="font-semibold text-slate-800 dark:text-[#fff2c9]">{lang === 'UZ' ? 'Qabul uchun aloqa va manzil' : 'Контакты и адрес приёма'}</p>
                  {appointment.doctor?.phone && <a href={`tel:${appointment.doctor.phone}`} className="flex items-center gap-2 text-primary-700"><Phone className="h-4 w-4" />{appointment.doctor.phone}</a>}
                  {(appointment.doctor?.workLocation || appointment.doctor?.clinic?.address) && <a href={appointment.doctor.workLocation?.startsWith('http') ? appointment.doctor.workLocation : undefined} target="_blank" rel="noreferrer" className="flex items-start gap-2 text-slate-700"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" /><span>{appointment.doctor.workLocation || appointment.doctor.clinic.address}</span></a>}
                </div>
              )}
              </div>
            )}
            
            {/* Cancel button for pending appointments */}
            {appointment.status === 'PENDING' && (
              <button 
                onClick={() => cancel(appointment.id)} 
                className="mt-3 text-xs md:text-sm text-red-500 hover:text-red-700 flex items-center gap-1"
              >
                <XCircle className="w-3 h-3 md:w-4 md:h-4" /> 
                {lang === 'UZ' ? 'Bekor qilish' : 'Отменить'}
              </button>
            )}
          </div>
        ))}
        
        {list.length === 0 && (
          <p className="text-gray-400 text-center py-8 text-sm md:text-base">
            {lang === 'UZ' ? 'Navbatlar topilmadi' : 'Записей нет'}
          </p>
        )}
      </div>
    </div>
  );
}
