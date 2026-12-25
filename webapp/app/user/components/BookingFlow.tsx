'use client';

// ─────────────────────────────────────────────────────────────────────────
// BookingFlow — navbat olish (soddalashtirilgan):
//   [hudud → klinika → mutaxassislik → shifokor] → shifokor + kun + vaqt →
//   kim uchun + to'lov → tayyor.
// Qoidalar (API ham tekshiradi):
//   • faqat bugun yoki ertaga;
//   • to'lov: borganda to'lash / Click / BeCoin;
//   • 2 marta kelinmasa "borganda to'lash" yopiladi.
// ─────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Award, Building2, Check, ChevronLeft, ChevronRight, Clock, Coins, CreditCard, MapPin, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  createAppointment, getBookingPolicy, getClinicSpecialties, getClinicsByRegion,
  getDoctorSlots, getDoctorsByClinicAndSpecialty, getMyBeCoinWallet, getPublicRegions, getUserChildrenMedical,
} from '../../../lib/api';
import DoctorAvatar from '../../../components/DoctorAvatar';
import DoctorContacts from '../../../components/DoctorContacts';
import { payWithClickCard } from '../../../components/ClickCardPay';

type Lang = 'UZ' | 'RU';
type Step = 'region' | 'clinic' | 'specialty' | 'doctor' | 'slot' | 'confirm' | 'done';
type Who = 'SELF' | 'CHILD' | 'OTHER';
type Pay = 'PAY_AT_CLINIC' | 'CLICK' | 'BECOIN';

interface BookingFlowProps {
  user: any;
  lang: Lang;
  onBack: () => void;
  onDone?: () => void;
  initialSelection?: { clinic: any; specialty?: any; doctor?: any } | null;
}

const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const MONTHS_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const DAYS_UZ = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

function getTg(): any {
  return typeof window !== 'undefined' ? (window as any).Telegram?.WebApp || null : null;
}

/** Toshkent vaqti (UTC+5). */
function tashkent(offsetDays = 0) {
  const t = new Date(Date.now() + 5 * 3600 * 1000);
  t.setUTCDate(t.getUTCDate() + offsetDays);
  return { key: t.toISOString().slice(0, 10), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

function toMinutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function dayLabel(key: string, lang: Lang) {
  const d = new Date(`${key}T12:00:00Z`);
  if (lang === 'RU') return d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `${DAYS_UZ[d.getUTCDay()]}, ${d.getUTCDate()}-${MONTHS_UZ[d.getUTCMonth()]}`;
}

function money(n: number) {
  return Number(n || 0).toLocaleString('ru-RU').replace(/\s/g, ' ');
}

export default function BookingFlow({ user, lang, onBack, onDone, initialSelection = null }: BookingFlowProps) {
  const [step, setStep] = useState<Step>('region');
  const [regions, setRegions] = useState<any[]>([]);
  const [clinics, setClinics] = useState<any[]>([]);
  const [specialties, setSpecialties] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [clinic, setClinic] = useState<any>(null);
  const [specialty, setSpecialty] = useState<any>(null);
  const [doctor, setDoctor] = useState<any>(null);
  const [fromDoctor, setFromDoctor] = useState(false);
  const [day, setDay] = useState<0 | 1>(0);
  const [slots, setSlots] = useState<{ startTime: string; endTime: string }[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slot, setSlot] = useState<{ startTime: string; endTime: string } | null>(null);
  const [who, setWho] = useState<Who>('SELF');
  const [kids, setKids] = useState<any[]>([]);
  const [childId, setChildId] = useState('');
  const [patientFirstName, setPatientFirstName] = useState('');
  const [patientLastName, setPatientLastName] = useState('');
  const [policy, setPolicy] = useState<{ canPayAtClinic: boolean; remainingPayAtClinic: number; noShowLimit: number; clickEnabled?: boolean; clickCardEnabled?: boolean }>({ canPayAtClinic: true, remainingPayAtClinic: 2, noShowLimit: 2 });
  const [balance, setBalance] = useState<number | null>(null);
  const [pay, setPay] = useState<Pay>('PAY_AT_CLINIC');
  const [submitting, setSubmitting] = useState(false);
  const [awaitingClick, setAwaitingClick] = useState(false);

  const nm = (item: any) => (lang === 'RU' ? item?.nameRu || item?.nameUz : item?.nameUz) || item?.name || '';
  const doctorName = doctor ? `${doctor.lastName || ''} ${doctor.firstName || ''}`.trim() : '';
  const date = tashkent(day).key;
  const [bioOpen, setBioOpen] = useState(false);
  const doctorBio = String((lang === 'RU' ? doctor?.bioru || doctor?.biouz : doctor?.biouz || doctor?.bioru) || '').trim();
  const price = Number(doctor?.firstVisitPrice || doctor?.price || 0);

  useEffect(() => {
    getBookingPolicy(user.id).then(({ data }) => {
      setPolicy(data);
      if (!data.canPayAtClinic && data.clickCardEnabled) setPay('CLICK');
    }).catch(() => undefined);
    getMyBeCoinWallet(user.id).then(({ data }) => setBalance(Number(data?.balance ?? 0))).catch(() => setBalance(null));
    getUserChildrenMedical(user.id).then(({ data }) => setKids(Array.isArray(data?.items) ? data.items : [])).catch(() => setKids([]));
  }, [user.id]);

  useEffect(() => {
    if (initialSelection?.doctor) {
      setClinic(initialSelection.clinic || initialSelection.doctor.clinic || null);
      setSpecialty(initialSelection.specialty || initialSelection.doctor.specialty || null);
      setDoctor(initialSelection.doctor);
      setFromDoctor(true);
      setStep('slot');
      return;
    }
    if (initialSelection?.clinic) {
      setClinic(initialSelection.clinic);
      getClinicSpecialties(initialSelection.clinic.id).then(({ data }) => setSpecialties(data || [])).catch(() => setSpecialties([])).finally(() => setListLoading(false));
      setStep('specialty');
      return;
    }
    getPublicRegions().then(({ data }) => setRegions(data || [])).catch(() => setRegions([])).finally(() => setListLoading(false));
  }, [initialSelection]);

  const loadSlots = useCallback(async (offset: 0 | 1) => {
    if (!doctor?.id) return;
    setDay(offset);
    setSlot(null);
    setSlotsLoading(true);
    try {
      const { key, minutes } = tashkent(offset);
      const { data } = await getDoctorSlots(doctor.id, key);
      let list = (Array.isArray(data) ? data : []).filter((s: any) => s.available !== false)
        .map((s: any) => (typeof s === 'string' ? { startTime: s.split('-')[0].trim(), endTime: s.split('-')[1]?.trim() } : { startTime: s.startTime, endTime: s.endTime }));
      if (offset === 0) list = list.filter((s) => toMinutes(s.startTime) > minutes + 15);
      setSlots(list);
    } catch { setSlots([]); }
    finally { setSlotsLoading(false); }
  }, [doctor?.id]);

  useEffect(() => { if (step === 'slot' && doctor?.id) void loadSlots(day); }, [step, doctor?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickRegion = async (region: any) => {
    setListLoading(true); setStep('clinic');
    try { const { data } = await getClinicsByRegion(region.id); setClinics(data || []); } catch { setClinics([]); }
    finally { setListLoading(false); }
  };
  const pickClinic = async (c: any) => {
    setClinic(c); setListLoading(true); setStep('specialty');
    try { const { data } = await getClinicSpecialties(c.id); setSpecialties(data || []); } catch { setSpecialties([]); }
    finally { setListLoading(false); }
  };
  const pickSpecialty = async (s: any) => {
    setSpecialty(s); setListLoading(true); setStep('doctor');
    try { const { data } = await getDoctorsByClinicAndSpecialty(clinic.id, s.id); setDoctors(data || []); } catch { setDoctors([]); }
    finally { setListLoading(false); }
  };
  const pickDoctor = (d: any) => { setDoctor(d); setSlot(null); setDay(0); setStep('slot'); };

  const becoinShort = pay === 'BECOIN' && balance !== null && balance < price;

  const submit = async () => {
    if (!doctor || !slot) return;
    if (who === 'CHILD' && !childId) { toast.error(tr(lang, 'Farzandni tanlang', 'Выберите ребёнка'), { id: 'bk' }); return; }
    const firstName = patientFirstName.trim().replace(/\s+/g, ' ');
    const lastName = patientLastName.trim().replace(/\s+/g, ' ');
    if (firstName.length < 2 || lastName.length < 2) { toast.error(tr(lang, 'Bemorning ismi va familiyasini kiriting', 'Введите имя и фамилию пациента'), { id: 'bk' }); return; }
    if (who === 'CHILD') {
      const child = kids.find((item) => item.id === childId);
      if (child && `${firstName} ${lastName}`.toLocaleLowerCase() !== `${child.firstName || ''} ${child.lastName || ''}`.trim().replace(/\s+/g, ' ').toLocaleLowerCase()) {
        toast.error(tr(lang, 'Farzand profilidagi ism-familiyani kiriting', 'Введите имя и фамилию из профиля ребёнка'), { id: 'bk' }); return;
      }
    }
    if (becoinShort) { toast.error(tr(lang, 'BeCoin balansi yetarli emas', 'Недостаточно BeCoin'), { id: 'bk' }); return; }
    setSubmitting(true);
    try {
      const patientName = `${firstName} ${lastName}`;
      const { data } = await createAppointment({
        doctorId: doctor.id, date, startTime: slot.startTime, endTime: slot.endTime,
        paymentMethod: pay, patientRelation: who,
        ...(who === 'CHILD' ? { childId } : {}),
        patientName,
      });
      if (pay === 'CLICK') {
        // Ilova ichida karta bilan to'lov — Click saytiga o'tilmaydi.
        const paid = await payWithClickCard({
          target: 'appointment', id: data.id,
          amount: Number(data.finalPrice || data.basePrice || price),
          title: [doctor.firstName, doctor.lastName].filter(Boolean).join(' ') || tr(lang, "Qabul uchun to'lov", 'Оплата приёма'),
        });
        setAwaitingClick(!paid);
        if (paid) getTg()?.HapticFeedback?.notificationOccurred?.('success');
        setStep('done');
        return;
      }
      getTg()?.HapticFeedback?.notificationOccurred?.('success');
      setStep('done');
    } catch (error: any) {
      const message = error?.response?.data?.message;
      toast.error(Array.isArray(message) ? message[0] : message || tr(lang, "Navbat olib bo'lmadi", 'Не удалось записаться'), { id: 'bk' });
      if (error?.response?.status === 409) { setStep('slot'); void loadSlots(day); }
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = useCallback(() => {
    const prev: Partial<Record<Step, Step>> = { clinic: 'region', specialty: 'clinic', doctor: 'specialty', slot: 'doctor', confirm: 'slot' };
    if (step === 'slot' && fromDoctor) return onBack();
    if (step === 'specialty' && initialSelection?.clinic && !initialSelection?.doctor) return onBack();
    const target = prev[step];
    if (target) setStep(target); else onBack();
  }, [fromDoctor, initialSelection, onBack, step]);

  useEffect(() => {
    const tg = getTg();
    if (!tg?.BackButton || step === 'done') return;
    tg.BackButton.show();
    tg.BackButton.onClick(goBack);
    return () => { tg.BackButton.offClick(goBack); };
  }, [goBack, step]);

  const pickerTitle: Partial<Record<Step, string>> = {
    region: tr(lang, 'Hududni tanlang', 'Выберите регион'),
    clinic: tr(lang, 'Klinikani tanlang', 'Выберите клинику'),
    specialty: tr(lang, 'Mutaxassislik', 'Специальность'),
    doctor: tr(lang, 'Shifokorni tanlang', 'Выберите врача'),
  };

  // ── Tayyor ──
  if (step === 'done' && doctor && slot) {
    return (
      <div className="mx-auto flex min-h-[var(--tg-viewport-height,100dvh)] max-w-md flex-col justify-center gap-5 px-5 py-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="grid h-24 w-24 place-items-center rounded-[48px_48px_48px_0] bg-primary-400"><Check className="h-11 w-11 stroke-[2.4] text-[#1e1e1e]" /></span>
          <div>
            <h2 className="text-[28px] font-bold tracking-[-0.03em]">{awaitingClick ? tr(lang, "To'lov qilinmadi", 'Оплата не проведена') : tr(lang, 'Navbat olindi!', 'Вы записаны!')}</h2>
            <p className="mt-1.5 text-[#66665f] dark:text-slate-400">{doctorName} · {dayLabel(date, lang)}, {slot.startTime}</p>
            {awaitingClick && <p className="mt-1 text-sm text-[#66665f] dark:text-slate-400">{tr(lang, "Navbatlarim bo'limidan 20 daqiqa ichida to'lang, aks holda vaqt bo'shatiladi.", 'Оплатите в «Мои записи» в течение 20 минут, иначе время освободится.')}</p>}
          </div>
        </div>
        <DoctorContacts doctor={doctor} clinic={clinic || doctor.clinic} lang={lang} />
        <div className="space-y-2.5">
          <button type="button" onClick={() => (onDone ? onDone() : onBack())} className="h-14 w-full rounded-[18px_18px_18px_5px] bg-[#1e1e1e] font-semibold text-white dark:bg-primary-400 dark:text-[#1e1e1e]">{tr(lang, 'Navbatlarimni ko‘rish', 'Мои записи')}</button>
          <button type="button" onClick={onBack} className="h-12 w-full rounded-[16px_16px_16px_4px] bg-[#f4f4f1] font-semibold dark:bg-slate-900">{tr(lang, 'Orqaga', 'Назад')}</button>
        </div>
      </div>
    );
  }

  const payOptions: { key: Pay; title: string; note: string; icon: any; disabled: boolean }[] = [
    {
      key: 'PAY_AT_CLINIC', icon: Wallet, title: tr(lang, 'Borganda to‘lash', 'Оплата на месте'),
      note: policy.canPayAtClinic
        ? tr(lang, `Klinikada · ${policy.remainingPayAtClinic}/${policy.noShowLimit} imkoniyat`, `В клинике · осталось ${policy.remainingPayAtClinic}/${policy.noShowLimit}`)
        : tr(lang, '2 marta kelinmagani uchun yopilgan', 'Закрыто: 2 неявки'),
      disabled: !policy.canPayAtClinic,
    },
    { key: 'CLICK', icon: CreditCard, title: 'Click', note: !policy.clickCardEnabled ? tr(lang, 'Tez orada', 'Скоро') : tr(lang, 'Uzcard yoki Humo karta', 'Карта Uzcard или Humo'), disabled: price <= 0 || !policy.clickCardEnabled },
    { key: 'BECOIN', icon: Coins, title: 'BeCoin', note: balance === null ? tr(lang, 'Hamyondan', 'С кошелька') : `${tr(lang, 'Balans', 'Баланс')}: ${money(balance)}`, disabled: price <= 0 || (balance !== null && balance < price) },
  ];

  return (
    <div className="mx-auto max-w-md px-5 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={goBack} aria-label={tr(lang, 'Orqaga', 'Назад')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1] active:scale-95 dark:bg-slate-900"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="min-w-0 flex-1 truncate text-[24px] font-bold tracking-[-0.02em]">
          {step === 'slot' ? tr(lang, 'Navbat olish', 'Запись') : step === 'confirm' ? tr(lang, 'Tasdiqlash', 'Подтверждение') : pickerTitle[step]}
        </h1>
      </div>

      {['region', 'clinic', 'specialty', 'doctor'].includes(step) && (
        <div className="mt-5 space-y-2">
          {listLoading && [0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-[18px] bg-[#f4f4f1] dark:bg-slate-900" />)}
          {!listLoading && step === 'region' && regions.map((r) => <PickRow key={r.id} icon={MapPin} title={nm(r)} onClick={() => void pickRegion(r)} />)}
          {!listLoading && step === 'clinic' && clinics.map((c) => <PickRow key={c.id} icon={Building2} title={nm(c)} sub={c.address} onClick={() => void pickClinic(c)} />)}
          {!listLoading && step === 'specialty' && specialties.map((s) => <PickRow key={s.id} icon={Award} title={nm(s)} onClick={() => void pickSpecialty(s)} />)}
          {!listLoading && step === 'doctor' && doctors.map((d, i) => (
            <button key={d.id} type="button" onClick={() => pickDoctor(d)} className="flex w-full items-center gap-3 rounded-[20px_20px_20px_6px] bg-[#f4f4f1] p-3 text-left active:scale-[.99] dark:bg-slate-900">
              <DoctorAvatar doctor={d} index={i} />
              <span className="min-w-0 flex-1">
                <b className="block truncate font-semibold">{d.lastName} {d.firstName}</b>
                <span className="block truncate text-[13px] text-[#66665f] dark:text-slate-400">{[d.experienceYears ? `${d.experienceYears} ${tr(lang, 'yil tajriba', 'лет опыта')}` : '', d.price ? `${money(d.price)} ${tr(lang, "so'm", 'сум')}` : ''].filter(Boolean).join(' · ')}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#9c9c94]" />
            </button>
          ))}
          {!listLoading && ((step === 'region' && !regions.length) || (step === 'clinic' && !clinics.length) || (step === 'specialty' && !specialties.length) || (step === 'doctor' && !doctors.length)) && (
            <p className="rounded-[20px] bg-[#f4f4f1] px-5 py-10 text-center text-sm text-[#66665f] dark:bg-slate-900">{tr(lang, "Hozircha ro'yxat bo'sh", 'Пока ничего нет')}</p>
          )}
        </div>
      )}

      {/* ── Shifokor + kun + vaqt ── */}
      {step === 'slot' && doctor && (
        <>
          <section className="relative mt-5 overflow-hidden rounded-[26px_26px_26px_8px] bg-[#1e1e1e] p-4 text-white">
            <span aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-[64px_64px_64px_0] bg-primary-400/90" />
            <div className="relative flex items-center gap-3.5">
              <DoctorAvatar doctor={doctor} className="h-16 w-16" />
              <div className="min-w-0 flex-1">
                <b className="block text-lg font-bold leading-tight">{doctorName}</b>
                <span className="block truncate text-sm text-[#d6d6cf]">{nm(specialty || doctor.specialty)}</span>
              </div>
            </div>
            {doctorBio && (
              <div className="relative mt-4 rounded-[16px_16px_16px_4px] bg-white/[.07] p-3.5">
                <span className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-primary-400">{tr(lang, 'Shifokor haqida', 'О враче')}</span>
                <p className={`mt-1.5 whitespace-pre-line break-words text-[14px] leading-[1.45] text-[#e9e9e3] ${bioOpen ? '' : 'line-clamp-4'}`}>{doctorBio}</p>
                {doctorBio.length > 180 && (
                  <button type="button" onClick={() => setBioOpen((v) => !v)} className="mt-1.5 text-[13px] font-semibold text-primary-400">
                    {bioOpen ? tr(lang, 'Yig‘ish', 'Свернуть') : tr(lang, 'To‘liq o‘qish', 'Читать полностью')}
                  </button>
                )}
              </div>
            )}
            <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
              <Stat value={`${doctor.experienceYears || 0}+`} label={tr(lang, 'yil tajriba', 'лет опыта')} />
              <Stat value={`${doctor.avgServiceMin || 30}`} label={tr(lang, 'daqiqa', 'минут')} />
              <Stat value={price ? money(price) : '—'} label={tr(lang, "so'm", 'сум')} />
            </div>
            <div className="relative mt-3">
              <DoctorContacts doctor={doctor} clinic={clinic || doctor.clinic} lang={lang} dark />
            </div>
          </section>

          <div className="mt-6 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={tr(lang, 'Kun', 'День')}>
            {([0, 1] as const).map((offset) => {
              const on = day === offset;
              return (
                <button key={offset} type="button" role="radio" aria-checked={on} onClick={() => void loadSlots(offset)} className={`rounded-[18px_18px_18px_5px] px-4 py-3 text-left transition ${on ? 'bg-[#1e1e1e] text-white dark:bg-primary-400 dark:text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>
                  <b className="block text-lg font-bold">{offset === 0 ? tr(lang, 'Bugun', 'Сегодня') : tr(lang, 'Ertaga', 'Завтра')}</b>
                  <span className={`text-[13px] ${on ? 'text-primary-400 dark:text-[#1e1e1e]' : 'text-[#66665f] dark:text-slate-400'}`}>{dayLabel(tashkent(offset).key, lang)}</span>
                </button>
              );
            })}
          </div>

          <h2 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, "Bo'sh vaqtlar", 'Свободное время')}</h2>
          {slotsLoading ? (
            <div className="grid grid-cols-4 gap-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-12 animate-pulse rounded-[14px] bg-[#f4f4f1] dark:bg-slate-900" />)}</div>
          ) : slots.length ? (
            <div className="grid grid-cols-4 gap-2">
              {slots.map((s) => {
                const on = slot?.startTime === s.startTime;
                return <button key={s.startTime} type="button" aria-pressed={on} onClick={() => { setSlot(s); getTg()?.HapticFeedback?.selectionChanged?.(); }} className={`h-12 rounded-[14px_14px_14px_4px] text-[15px] font-semibold tabular-nums transition ${on ? 'bg-primary-400 text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>{s.startTime}</button>;
              })}
            </div>
          ) : (
            <div className="rounded-[18px] bg-[#f4f4f1] px-5 py-7 text-center text-sm text-[#66665f] dark:bg-slate-900 dark:text-slate-400">
              {day === 0 ? tr(lang, "Bugunga bo'sh vaqt qolmadi.", 'На сегодня свободного времени нет.') : tr(lang, "Ertaga bo'sh vaqt yo'q.", 'На завтра свободного времени нет.')}
              {day === 0 && <button type="button" onClick={() => void loadSlots(1)} className="mt-3 block w-full font-semibold text-[#1e1e1e] underline underline-offset-4 dark:text-white">{tr(lang, "Ertangi vaqtlarni ko'rish", 'Посмотреть завтра')}</button>}
            </div>
          )}

          <BottomBar>
            <button type="button" disabled={!slot} onClick={() => setStep('confirm')} className="flex h-14 w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] bg-primary-400 text-[17px] font-semibold text-[#1e1e1e] transition active:scale-[.98] disabled:opacity-40">
              {slot ? `${tr(lang, 'Davom etish', 'Продолжить')} · ${slot.startTime}` : tr(lang, 'Vaqtni tanlang', 'Выберите время')}
              {slot && <ArrowRight className="h-[18px] w-[18px]" />}
            </button>
          </BottomBar>
        </>
      )}

      {/* ── Kim uchun + to'lov ── */}
      {step === 'confirm' && doctor && slot && (
        <>
          <section className="mt-5 rounded-[24px_24px_24px_6px] bg-primary-400 p-4 text-[#1e1e1e]">
            <div className="flex items-center gap-3">
              <DoctorAvatar doctor={doctor} index={1} className="h-12 w-12" text="text-base" />
              <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{doctorName}</b><span className="block truncate text-[13px] text-[#3d3a2c]">{nm(specialty || doctor.specialty)}</span></span>
            </div>
            <div className="mt-3 flex items-end justify-between">
              <span><span className="block text-sm font-semibold text-[#4a3c00]">{dayLabel(date, lang)}</span><b className="text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums">{slot.startTime}</b></span>
              <span className="text-right"><span className="flex items-center justify-end gap-1 text-[13px] text-[#4a3c00]"><Clock className="h-3.5 w-3.5" />{doctor.avgServiceMin || 30} {tr(lang, 'daq', 'мин')}</span><b className="text-xl font-bold">{price ? `${money(price)} ${tr(lang, "so'm", 'сум')}` : tr(lang, 'Narx klinikada', 'Цена в клинике')}</b></span>
            </div>
          </section>

          <h2 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, 'Kim uchun?', 'Для кого?')}</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {([['SELF', tr(lang, "O'zim", 'Себе')], ['CHILD', tr(lang, 'Farzandim', 'Ребёнку')], ['OTHER', tr(lang, 'Boshqa', 'Другому')]] as const).map(([key, label]) => (
              <button key={key} type="button" role="radio" aria-checked={who === key} onClick={() => setWho(key)} className={`h-12 rounded-[14px_14px_14px_4px] text-[15px] font-semibold ${who === key ? 'bg-[#1e1e1e] text-white dark:bg-primary-400 dark:text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>{label}</button>
            ))}
          </div>
          {who === 'CHILD' && (
            <div className="bm-scroll-x -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
              {kids.map((k) => (
                <button key={k.id} type="button" aria-pressed={childId === k.id} onClick={() => setChildId(k.id)} className={`h-11 shrink-0 rounded-[14px_14px_14px_4px] px-4 text-[15px] font-semibold ${childId === k.id ? 'bg-primary-400 text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>{k.firstName}</button>
              ))}
              {!kids.length && <p className="text-sm text-[#66665f]">{tr(lang, "Profil → Farzandlarim bo'limida farzand qo'shing.", 'Добавьте ребёнка в Профиль → Мои дети.')}</p>}
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <label className="text-sm font-semibold">{tr(lang, 'Ism', 'Имя')}
              <input value={patientFirstName} onChange={(e) => setPatientFirstName(e.target.value)} autoComplete="given-name" maxLength={100} placeholder={tr(lang, 'Ism', 'Имя')} className="mt-1 h-12 w-full rounded-[14px_14px_14px_4px] border-[1.5px] border-[#ebeae5] bg-white px-3.5 text-[16px] outline-none focus:border-[#1e1e1e] dark:border-slate-700 dark:bg-slate-900" />
            </label>
            <label className="text-sm font-semibold">{tr(lang, 'Familiya', 'Фамилия')}
              <input value={patientLastName} onChange={(e) => setPatientLastName(e.target.value)} autoComplete="family-name" maxLength={100} placeholder={tr(lang, 'Familiya', 'Фамилия')} className="mt-1 h-12 w-full rounded-[14px_14px_14px_4px] border-[1.5px] border-[#ebeae5] bg-white px-3.5 text-[16px] outline-none focus:border-[#1e1e1e] dark:border-slate-700 dark:bg-slate-900" />
            </label>
          </div>

          <h2 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, "To'lov usuli", 'Способ оплаты')}</h2>
          <div className="space-y-2" role="radiogroup">
            {payOptions.map(({ key, title, note, icon: Icon, disabled }) => {
              const on = pay === key;
              return (
                <button key={key} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => setPay(key)} className={`flex min-h-[62px] w-full items-center gap-3 rounded-[18px_18px_18px_5px] border-[1.5px] px-3.5 text-left transition disabled:opacity-45 ${on ? 'border-[#1e1e1e] dark:border-primary-400' : 'border-[#ebeae5] dark:border-slate-800'}`}>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px_12px_12px_3px] ${key === 'CLICK' ? 'bg-[#0f6fff] text-white' : key === 'BECOIN' ? 'bg-primary-400 text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-800'}`}><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><b className="block font-semibold">{title}</b><span className="block truncate text-[13px] text-[#66665f] dark:text-slate-400">{note}</span></span>
                  <span className={`h-[22px] w-[22px] shrink-0 rounded-full border-2 ${on ? 'border-[7px] border-[#1e1e1e] dark:border-primary-400' : 'border-[#cfcfc8] dark:border-slate-600'}`} />
                </button>
              );
            })}
          </div>
          {!policy.canPayAtClinic && <p className="mt-2 rounded-[14px] bg-[#fff6cc] px-3.5 py-2.5 text-[13px] text-[#4a3c00]">{tr(lang, "Ikki marta navbatga kelinmagani uchun endi faqat Click yoki BeCoin bilan oldindan to'lash mumkin.", 'Из-за двух неявок теперь доступна только предоплата через Click или BeCoin.')}</p>}

          <BottomBar>
            <button type="button" disabled={submitting} onClick={() => void submit()} className="flex h-14 w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] bg-[#1e1e1e] text-[17px] font-semibold text-white transition active:scale-[.98] disabled:opacity-60 dark:bg-primary-400 dark:text-[#1e1e1e]">
              <Check className="h-5 w-5 text-primary-400 dark:text-[#1e1e1e]" />
              {submitting ? tr(lang, 'Yuborilmoqda…', 'Отправка…') : pay === 'CLICK' ? tr(lang, "Click bilan to'lash", 'Оплатить через Click') : pay === 'BECOIN' ? tr(lang, "BeCoin bilan to'lash", 'Оплатить BeCoin') : tr(lang, 'Navbatni tasdiqlash', 'Подтвердить запись')}
            </button>
          </BottomBar>
        </>
      )}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return <div className="rounded-[14px_14px_14px_4px] bg-white/[.08] px-2 py-2.5"><b className="block text-[17px] font-bold leading-tight">{value}</b><span className="text-[11.5px] text-[#bdbdb6]">{label}</span></div>;
}

function PickRow({ icon: Icon, title, sub, onClick }: { icon: any; title: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 rounded-[18px_18px_18px_5px] bg-[#f4f4f1] px-3.5 py-3 text-left active:scale-[.99] dark:bg-slate-900">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px_12px_12px_3px] bg-white dark:bg-slate-800"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{title}</b>{sub && <span className="block truncate text-[13px] text-[#66665f] dark:text-slate-400">{sub}</span>}</span>
      <ChevronRight className="h-5 w-5 text-[#9c9c94]" />
    </button>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#ebeae5] bg-white/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}
