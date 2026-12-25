'use client';

// AppointmentsList — "Navbatlar" tabi: kelgusi va o'tgan navbatlar,
// shifokor bilan aloqa (qo'ng'iroq, xarita), to'lov holati va bekor qilish.

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ChevronDown, CreditCard, FileText, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cancelUserAppointment, getUserAppointments } from '../../../lib/api';
import { payWithClickCard } from '../../../components/ClickCardPay';
import DoctorAvatar from '../../../components/DoctorAvatar';
import DoctorContacts from '../../../components/DoctorContacts';

type Lang = 'UZ' | 'RU';
const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const MONTHS_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

const STATUS: Record<string, { uz: string; ru: string; cls: string }> = {
  PAYMENT_PENDING: { uz: "To'lov kutilmoqda", ru: 'Ожидает оплаты', cls: 'bg-[#fff6cc] text-[#4a3c00]' },
  PENDING: { uz: 'Tasdiqlash kutilmoqda', ru: 'Ожидает подтверждения', cls: 'bg-[#fff6cc] text-[#4a3c00]' },
  ACCEPTED: { uz: 'Tasdiqlangan', ru: 'Подтверждена', cls: 'bg-[#1e1e1e] text-primary-400' },
  COMPLETED: { uz: 'Yakunlangan', ru: 'Завершена', cls: 'bg-[#e7f6ec] text-[#1f7a46]' },
  CANCELLED: { uz: 'Bekor qilingan', ru: 'Отменена', cls: 'bg-[#f4f4f1] text-[#66665f]' },
  NO_SHOW: { uz: 'Kelinmagan', ru: 'Неявка', cls: 'bg-[#fdecec] text-[#b42318]' },
};

function dateLabel(value: string, lang: Lang) {
  const key = String(value).slice(0, 10);
  const d = new Date(`${key}T12:00:00Z`);
  const today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 29 * 3600 * 1000).toISOString().slice(0, 10);
  if (key === today) return tr(lang, 'Bugun', 'Сегодня');
  if (key === tomorrow) return tr(lang, 'Ertaga', 'Завтра');
  return lang === 'RU' ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : `${d.getUTCDate()}-${MONTHS_UZ[d.getUTCMonth()]}`;
}

function payLabel(a: any, lang: Lang) {
  if (a.paymentStatus === 'PAID') return { text: `${a.paymentMethod === 'BECOIN' ? 'BeCoin' : 'Click'} · ${tr(lang, "to'langan", 'оплачено')}`, cls: 'text-[#1f7a46]' };
  if (a.paymentStatus === 'REFUNDED') return { text: tr(lang, 'BeCoin hamyoniga qaytarilgan', 'Возвращено на BeCoin'), cls: 'text-[#66665f]' };
  if (a.paymentMethod === 'CLICK') return { text: tr(lang, "Click to'lovi kutilmoqda", 'Ожидается оплата Click'), cls: 'text-[#b88f00]' };
  return { text: tr(lang, "Borganda to'lanadi", 'Оплата в клинике'), cls: 'text-[#66665f] dark:text-slate-400' };
}

export default function AppointmentsList({ user, lang, refreshTrigger = 0 }: { user: any; lang: Lang; refreshTrigger?: number; onBack?: () => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [openId, setOpenId] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await getUserAppointments(user.id);
      setItems(Array.isArray(data) ? data : []);
    } catch { setItems([]); }
    finally { setLoading(false); }
  }, [user.id]);

  useEffect(() => { void load(); }, [load, refreshTrigger]);

  const upcoming = items.filter((a) => ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(a.status))
    .sort((a, b) => `${String(a.date).slice(0, 10)} ${a.startTime}`.localeCompare(`${String(b.date).slice(0, 10)} ${b.startTime}`));
  const past = items.filter((a) => !['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(a.status));
  const list = tab === 'upcoming' ? upcoming : past;

  useEffect(() => { if (!openId && upcoming[0]) setOpenId(upcoming[0].id); }, [upcoming.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = async (a: any) => {
    const paid = a.paymentStatus === 'PAID';
    if (!window.confirm(paid ? tr(lang, "Navbat bekor qilinsinmi? To'langan summa BeCoin hamyoningizga qaytadi.", 'Отменить запись? Оплата вернётся на BeCoin.') : tr(lang, 'Navbat bekor qilinsinmi?', 'Отменить запись?'))) return;
    setBusyId(a.id);
    try {
      await cancelUserAppointment(user.id, a.id);
      toast.success(paid ? tr(lang, 'Bekor qilindi, pul hamyonga qaytdi', 'Отменено, деньги на кошельке') : tr(lang, 'Navbat bekor qilindi', 'Запись отменена'), { id: 'ap' });
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || tr(lang, "Bekor qilib bo'lmadi", 'Не удалось отменить'), { id: 'ap' });
    } finally { setBusyId(''); }
  };

  // Ilova ichida karta bilan to'lov (Click saytiga o'tmasdan).
  const payClick = async (a: any) => {
    setBusyId(a.id);
    try {
      const doctor = a.doctor || {};
      const paid = await payWithClickCard({
        target: 'appointment', id: a.id,
        amount: Number(a.finalPrice || a.basePrice || doctor.price || 0),
        title: [doctor.firstName, doctor.lastName].filter(Boolean).join(' ') || tr(lang, "Qabul uchun to'lov", 'Оплата приёма'),
      });
      if (paid) {
        toast.success(tr(lang, "To'landi", 'Оплачено'), { id: 'ap' });
        await load();
      }
    } finally { setBusyId(''); }
  };

  return (
    <section className="mx-auto max-w-md px-5 pb-6 pt-4">
      <h1 className="text-[30px] font-bold tracking-[-0.03em]">{tr(lang, 'Navbatlarim', 'Мои записи')}</h1>
      <div role="tablist" className="mt-4 grid grid-cols-2 rounded-[16px] bg-[#f4f4f1] p-1 dark:bg-slate-900">
        {([['upcoming', tr(lang, 'Kelgusi', 'Предстоящие'), upcoming.length], ['past', tr(lang, "O'tgan", 'Прошедшие'), past.length]] as const).map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`h-[42px] rounded-[12px] text-sm font-semibold ${tab === key ? 'bg-[#1e1e1e] text-white dark:bg-white dark:text-[#1e1e1e]' : 'text-[#66665f] dark:text-slate-400'}`}>{label}{count ? ` · ${count}` : ''}</button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {loading && [0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-[22px] bg-[#f4f4f1] dark:bg-slate-900" />)}
        {!loading && list.map((a, i) => {
          const st = STATUS[a.status] || STATUS.PENDING;
          const pl = payLabel(a, lang);
          const open = openId === a.id;
          const active = ['PENDING', 'ACCEPTED', 'PAYMENT_PENDING'].includes(a.status);
          const doctor = a.doctor || {};
          return (
            <article key={a.id} className={`overflow-hidden rounded-[22px_22px_22px_6px] ${active ? 'bg-[#f4f4f1] dark:bg-slate-900' : 'border border-[#ebeae5] dark:border-slate-800'}`}>
              <button type="button" onClick={() => setOpenId(open ? '' : a.id)} className="flex w-full items-center gap-3 p-3.5 text-left">
                <DoctorAvatar doctor={doctor} index={i} className="h-12 w-12" text="text-base" />
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-semibold">{doctor.lastName} {doctor.firstName}</b>
                  <span className="block truncate text-[13px] text-[#66665f] dark:text-slate-400">{doctor.specialty?.nameUz || doctor.clinic?.nameUz}</span>
                </span>
                <span className="text-right">
                  <b className="block text-[15px] font-bold tabular-nums">{a.startTime}</b>
                  <span className="text-xs text-[#66665f] dark:text-slate-400">{dateLabel(a.date, lang)}</span>
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-[#9c9c94] transition ${open ? 'rotate-180' : ''}`} />
              </button>
              <div className="flex flex-wrap items-center gap-2 px-3.5 pb-3.5">
                <span className={`rounded-[8px_8px_8px_2px] px-2 py-1 text-xs font-semibold ${st.cls}`}>{lang === 'RU' ? st.ru : st.uz}</span>
                <span className={`text-xs font-medium ${pl.cls}`}>{pl.text}</span>
                <span className="ml-auto text-sm font-semibold">{Number(a.paidAmount || a.finalPrice || a.basePrice || doctor.price || 0) ? `${Number(a.paidAmount || a.finalPrice || a.basePrice || doctor.price).toLocaleString('ru-RU')} ${tr(lang, "so'm", 'сум')}` : ''}</span>
              </div>
              {open && (
                <div className="space-y-3 border-t border-[#e4e3dd] p-3.5 dark:border-slate-800">
                  {a.patientName && <p className="text-[13px] text-[#66665f] dark:text-slate-400">{tr(lang, 'Bemor', 'Пациент')}: <b className="font-semibold text-[#1e1e1e] dark:text-white">{a.patientName}</b></p>}
                  <DoctorContacts doctor={doctor} clinic={doctor.clinic} lang={lang} />
                  {a.diagnosis && (
                    <div className="rounded-[16px_16px_16px_4px] bg-white p-3.5 text-sm dark:bg-slate-800">
                      <p className="flex items-center gap-1.5 font-semibold"><FileText className="h-4 w-4" />{tr(lang, 'Tashxis', 'Диагноз')}</p>
                      <p className="mt-1 text-[#3d3d38] dark:text-slate-300">{a.diagnosis.description}</p>
                      {a.diagnosis.prescription && <p className="mt-2 text-[#3d3d38] dark:text-slate-300"><b>{tr(lang, 'Retsept', 'Рецепт')}:</b> {a.diagnosis.prescription}</p>}
                    </div>
                  )}
                  {active && (
                    <div className="flex gap-2">
                      {a.paymentMethod === 'CLICK' && a.paymentStatus === 'UNPAID' && (
                        <button type="button" disabled={busyId === a.id} onClick={() => void payClick(a)} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[14px_14px_14px_4px] bg-[#0f6fff] text-sm font-semibold text-white disabled:opacity-50"><CreditCard className="h-4 w-4" />{tr(lang, "Click bilan to'lash", 'Оплатить Click')}</button>
                      )}
                      <button type="button" disabled={busyId === a.id} onClick={() => void cancel(a)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px_14px_14px_4px] bg-white text-sm font-semibold text-[#c62828] disabled:opacity-50 dark:bg-slate-800"><X className="h-4 w-4" />{tr(lang, 'Bekor qilish', 'Отменить')}</button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
        {!loading && !list.length && (
          <div className="flex flex-col items-center rounded-[22px] bg-[#f4f4f1] px-6 py-10 text-center dark:bg-slate-900">
            <CalendarDays className="h-8 w-8 text-[#9c9c94]" />
            <b className="mt-3 font-semibold">{tab === 'upcoming' ? tr(lang, "Kelgusi navbat yo'q", 'Нет предстоящих записей') : tr(lang, "O'tgan navbatlar yo'q", 'Нет прошедших записей')}</b>
          </div>
        )}
      </div>
    </section>
  );
}
