'use client';

// ─────────────────────────────────────────────────────────────────────────
// BookingFlow — navbat olish oqimi.
//   (hudud → klinika → mutaxassislik → shifokor) → shifokor va vaqt →
//   tasdiqlash → tayyor.
// Shifokorlar ro'yxati/bosh sahifadan shifokor tanlab kelinsa, to'g'ridan-
// to'g'ri "shifokor va vaqt" ekrani ochiladi.
// API faqat doctorId, date, startTime, endTime, patientName qabul qiladi
// (forbidNonWhitelisted) — shuning uchun boshqa maydon yuborilmaydi.
// ─────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, Building2, Check, ChevronLeft, ChevronRight, Clock, DoorOpen, MapPin, Stethoscope } from 'lucide-react';
import toast from 'react-hot-toast';
import { createAppointment, getClinicSpecialties, getClinicsByRegion, getDoctorSlots, getDoctorsByClinicAndSpecialty, getPublicRegions } from '../../../lib/api';

type Lang = 'UZ' | 'RU';
type Step = 'region' | 'clinic' | 'specialty' | 'doctor' | 'slot' | 'confirm' | 'done';
type Who = 'SELF' | 'CHILD' | 'OTHER';

interface BookingFlowProps {
  user: any;
  lang: Lang;
  onBack: () => void;
  onDone?: () => void;
  initialSelection?: { clinic: any; specialty?: any; doctor?: any } | null;
}

const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const WEEK_UZ = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
const WEEK_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const MONTHS_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

function getTg(): any {
  return typeof window !== 'undefined' ? (window as any).Telegram?.WebApp || null : null;
}

function tashkentNow() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tashkent' }));
}

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toMinutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function longDate(key: string, lang: Lang) {
  const d = new Date(`${key}T12:00:00`);
  if (lang === 'RU') return d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const days = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
  return `${days[d.getDay()]}, ${d.getDate()}-${MONTHS_UZ[d.getMonth()]}`;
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
  const [date, setDate] = useState(dateKey(tashkentNow()));
  const [slots, setSlots] = useState<{ startTime: string; endTime: string }[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slot, setSlot] = useState<{ startTime: string; endTime: string } | null>(null);
  const [who, setWho] = useState<Who>('SELF');
  const [patientName, setPatientName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const nm = (item: any) => (lang === 'RU' ? item?.nameRu || item?.nameUz : item?.nameUz) || item?.name || '';
  const doctorName = doctor ? `${doctor.lastName || ''} ${doctor.firstName || ''}`.trim() : '';
  const selfName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();

  const days = useMemo(() => {
    const start = tashkentNow();
    return Array.from({ length: 14 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, []);

  // Boshlang'ich holat: shifokor tanlab kelingan bo'lsa — darhol vaqt tanlash.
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
      setListLoading(true);
      getClinicSpecialties(initialSelection.clinic.id).then(({ data }) => setSpecialties(data || [])).catch(() => setSpecialties([])).finally(() => setListLoading(false));
      setStep('specialty');
      return;
    }
    getPublicRegions().then(({ data }) => setRegions(data || [])).catch(() => setRegions([])).finally(() => setListLoading(false));
  }, [initialSelection]);

  const loadSlots = useCallback(async (key: string) => {
    if (!doctor?.id) return;
    setDate(key);
    setSlot(null);
    setSlotsLoading(true);
    try {
      const { data } = await getDoctorSlots(doctor.id, key);
      let list = (Array.isArray(data) ? data : []).filter((s: any) => s.available !== false)
        .map((s: any) => (typeof s === 'string' ? { startTime: s.split('-')[0].trim(), endTime: s.split('-')[1]?.trim() } : { startTime: s.startTime, endTime: s.endTime }));
      if (key === dateKey(tashkentNow())) {
        const now = tashkentNow();
        const earliest = now.getHours() * 60 + now.getMinutes() + 60;
        list = list.filter((s) => toMinutes(s.startTime) >= earliest);
      }
      setSlots(list);
    } catch { setSlots([]); }
    finally { setSlotsLoading(false); }
  }, [doctor?.id]);

  useEffect(() => { if (step === 'slot' && doctor?.id) void loadSlots(date); }, [step, doctor?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const pickDoctor = (d: any) => { setDoctor(d); setSlot(null); setStep('slot'); };

  const submit = async () => {
    if (!doctor || !slot) return;
    const name = who === 'SELF' ? selfName : patientName.trim();
    if (who !== 'SELF' && name.length < 3) { toast.error(tr(lang, 'Bemorning ism-familiyasini kiriting', 'Введите Ф.И.О. пациента')); return; }
    setSubmitting(true);
    try {
      await createAppointment({ doctorId: doctor.id, date, startTime: slot.startTime, endTime: slot.endTime, userId: user.id, ...(name ? { patientName: name } : {}) });
      getTg()?.HapticFeedback?.notificationOccurred?.('success');
      setStep('done');
    } catch (error: any) {
      const message = error?.response?.data?.message;
      toast.error(Array.isArray(message) ? message[0] : message || tr(lang, "Navbat olib bo'lmadi", 'Не удалось записаться'));
      if (error?.response?.status === 409) { setStep('slot'); void loadSlots(date); }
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
      <div className="mx-auto flex min-h-[calc(var(--tg-viewport-height,100dvh)-7rem)] max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
        <span className="grid h-28 w-28 place-items-center rounded-[56px_56px_56px_0] bg-primary-400"><Check className="h-[52px] w-[52px] stroke-[2.4] text-[#1e1e1e]" /></span>
        <div>
          <h2 className="text-[28px] font-bold tracking-[-0.03em]">{tr(lang, 'Navbat olindi!', 'Вы записаны!')}</h2>
          <p className="mt-2 text-[#66665f] dark:text-slate-400">{doctorName} · {longDate(date, lang)}, {slot.startTime}</p>
          <p className="mt-1 text-sm text-[#66665f] dark:text-slate-400">{tr(lang, "Shifokor tasdiqlagach, holat \"Navbatlar\" bo'limida yangilanadi.", 'После подтверждения врачом статус обновится в разделе «Записи».')}</p>
        </div>
        <div className="w-full space-y-2.5">
          <button type="button" onClick={() => (onDone ? onDone() : onBack())} className="h-14 w-full rounded-[18px_18px_18px_5px] bg-[#1e1e1e] font-semibold text-white dark:bg-primary-400 dark:text-[#1e1e1e]">{tr(lang, 'Navbatlarimni ko‘rish', 'Мои записи')}</button>
          <button type="button" onClick={onBack} className="h-12 w-full rounded-[16px_16px_16px_4px] bg-[#f4f4f1] font-semibold dark:bg-slate-900">{tr(lang, 'Orqaga', 'Назад')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-5 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={goBack} aria-label={tr(lang, 'Orqaga', 'Назад')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1] active:scale-95 dark:bg-slate-900"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="min-w-0 flex-1 truncate text-[24px] font-bold tracking-[-0.02em]">
          {step === 'slot' ? tr(lang, 'Vaqtni tanlang', 'Выберите время') : step === 'confirm' ? tr(lang, 'Tasdiqlash', 'Подтверждение') : pickerTitle[step]}
        </h1>
      </div>

      {/* ── Tanlash ro'yxatlari ── */}
      {['region', 'clinic', 'specialty', 'doctor'].includes(step) && (
        <div className="mt-5 space-y-2">
          {listLoading && [0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-[18px] bg-[#f4f4f1] dark:bg-slate-900" />)}
          {!listLoading && step === 'region' && regions.map((r) => <PickRow key={r.id} icon={MapPin} title={nm(r)} onClick={() => void pickRegion(r)} />)}
          {!listLoading && step === 'clinic' && clinics.map((c) => <PickRow key={c.id} icon={Building2} title={nm(c)} sub={c.address} onClick={() => void pickClinic(c)} />)}
          {!listLoading && step === 'specialty' && specialties.map((s) => <PickRow key={s.id} icon={Award} title={nm(s)} onClick={() => void pickSpecialty(s)} />)}
          {!listLoading && step === 'doctor' && doctors.map((d, i) => (
            <button key={d.id} type="button" onClick={() => pickDoctor(d)} className="flex w-full items-center gap-3 rounded-[20px_20px_20px_6px] bg-[#f4f4f1] p-3 text-left active:scale-[.99] dark:bg-slate-900">
              <Avatar doctor={d} index={i} size="h-14 w-14" />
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

      {/* ── Shifokor va vaqt ── */}
      {step === 'slot' && doctor && (
        <>
          <section className="relative mt-5 overflow-hidden rounded-[26px_26px_26px_8px] bg-[#1e1e1e] p-4 text-white">
            <span aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-[64px_64px_64px_0] bg-primary-400/90" />
            <div className="relative flex items-center gap-3.5">
              <Avatar doctor={doctor} index={0} size="h-16 w-16" />
              <div className="min-w-0 flex-1">
                <b className="block truncate text-lg font-bold leading-tight">{doctorName}</b>
                <span className="block truncate text-sm text-[#d6d6cf]">{nm(specialty || doctor.specialty)}</span>
              </div>
            </div>
            <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
              <Stat value={`${doctor.experienceYears || 0}+`} label={tr(lang, 'yil tajriba', 'лет опыта')} />
              <Stat value={`${doctor.avgServiceMin || 30}`} label={tr(lang, 'daqiqa', 'минут')} />
              <Stat value={doctor.price ? money(doctor.price) : '—'} label={tr(lang, "so'm", 'сум')} />
            </div>
            {(clinic?.nameUz || doctor.clinic?.nameUz || doctor.room) && (
              <p className="relative mt-3 flex items-center gap-1.5 text-[13px] text-[#d6d6cf]">
                <MapPin className="h-3.5 w-3.5" />{[nm(clinic || doctor.clinic), doctor.room ? `${doctor.room}-${tr(lang, 'xona', 'каб.')}` : ''].filter(Boolean).join(' · ')}
              </p>
            )}
          </section>

          <h2 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, 'Sana', 'Дата')}</h2>
          <div className="bm-scroll-x -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {days.map((d, i) => {
              const key = dateKey(d);
              const on = key === date;
              return (
                <button key={key} type="button" onClick={() => void loadSlots(key)} aria-pressed={on} className={`flex w-[58px] shrink-0 flex-col items-center gap-0.5 rounded-[16px_16px_16px_4px] py-2.5 transition ${on ? 'bg-[#1e1e1e] text-white dark:bg-primary-400 dark:text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>
                  <span className={`text-xs font-medium ${on ? 'text-primary-400 dark:text-[#1e1e1e]' : 'text-[#66665f] dark:text-slate-400'}`}>{i === 0 ? tr(lang, 'Bugun', 'Сег.') : (lang === 'RU' ? WEEK_RU : WEEK_UZ)[d.getDay()]}</span>
                  <span className="text-xl font-bold">{d.getDate()}</span>
                </button>
              );
            })}
          </div>

          <h2 className="mb-2.5 mt-6 flex items-baseline justify-between text-lg font-semibold">
            {tr(lang, "Bo'sh vaqtlar", 'Свободное время')}
            <span className="text-[13px] font-normal text-[#66665f] dark:text-slate-400">{longDate(date, lang)}</span>
          </h2>
          {slotsLoading ? (
            <div className="grid grid-cols-4 gap-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-12 animate-pulse rounded-[14px] bg-[#f4f4f1] dark:bg-slate-900" />)}</div>
          ) : slots.length ? (
            <div className="grid grid-cols-4 gap-2">
              {slots.map((s) => {
                const on = slot?.startTime === s.startTime;
                return (
                  <button key={s.startTime} type="button" onClick={() => { setSlot(s); getTg()?.HapticFeedback?.selectionChanged?.(); }} aria-pressed={on} className={`h-12 rounded-[14px_14px_14px_4px] text-[15px] font-semibold tabular-nums transition ${on ? 'bg-primary-400 text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>{s.startTime}</button>
                );
              })}
            </div>
          ) : (
            <p className="rounded-[18px] bg-[#f4f4f1] px-5 py-8 text-center text-sm text-[#66665f] dark:bg-slate-900 dark:text-slate-400">{tr(lang, "Bu kunga bo'sh vaqt yo'q. Boshqa kunni tanlang.", 'На этот день нет свободного времени. Выберите другой день.')}</p>
          )}
          {date === dateKey(tashkentNow()) && slots.length > 0 && <p className="mt-2 text-xs text-[#66665f]">{tr(lang, 'Bugun uchun kamida 1 soatdan keyingi vaqtlar ko‘rsatiladi.', 'На сегодня показано время не ранее чем через час.')}</p>}

          <BottomBar>
            <button type="button" disabled={!slot} onClick={() => setStep('confirm')} className="flex h-14 w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] bg-primary-400 text-[17px] font-semibold text-[#1e1e1e] transition active:scale-[.98] disabled:opacity-40">
              {slot ? `${tr(lang, 'Davom etish', 'Продолжить')} · ${slot.startTime}` : tr(lang, 'Vaqtni tanlang', 'Выберите время')}
              {slot && <ArrowRight className="h-[18px] w-[18px]" />}
            </button>
          </BottomBar>
        </>
      )}

      {/* ── Tasdiqlash ── */}
      {step === 'confirm' && doctor && slot && (
        <>
          <section className="mt-5 rounded-[24px_24px_24px_6px] bg-primary-400 p-5 text-[#1e1e1e]">
            <p className="text-sm font-semibold text-[#4a3c00]">{longDate(date, lang)}</p>
            <p className="mt-1 text-[40px] font-bold leading-none tracking-[-0.03em] tabular-nums">{slot.startTime}<span className="text-xl font-semibold text-[#4a3c00]"> – {slot.endTime}</span></p>
            <div className="mt-4 flex items-center gap-3 rounded-[16px_16px_16px_4px] bg-white/55 p-3">
              <Avatar doctor={doctor} index={1} size="h-11 w-11" />
              <span className="min-w-0"><b className="block truncate font-semibold">{doctorName}</b><span className="block truncate text-[13px] text-[#3d3a2c]">{nm(specialty || doctor.specialty)}</span></span>
            </div>
          </section>

          <div className="mt-4 overflow-hidden rounded-[20px_20px_20px_6px] bg-[#f4f4f1] dark:bg-slate-900">
            <InfoRow icon={Building2} label={tr(lang, 'Klinika', 'Клиника')} value={nm(clinic || doctor.clinic) || '—'} />
            {doctor.room && <InfoRow icon={DoorOpen} label={tr(lang, 'Xona', 'Кабинет')} value={String(doctor.room)} />}
            <InfoRow icon={Clock} label={tr(lang, 'Davomiyligi', 'Длительность')} value={`${doctor.avgServiceMin || 30} ${tr(lang, 'daqiqa', 'мин')}`} />
            <InfoRow icon={Stethoscope} label={tr(lang, 'Qabul narxi', 'Стоимость')} value={doctor.price ? `${money(doctor.price)} ${tr(lang, "so'm", 'сум')}` : tr(lang, 'Klinikada aniqlanadi', 'Уточняется в клинике')} strong />
          </div>

          <h2 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, 'Kim uchun?', 'Для кого?')}</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {([['SELF', tr(lang, "O'zim", 'Себе')], ['CHILD', tr(lang, 'Farzandim', 'Ребёнку')], ['OTHER', tr(lang, 'Boshqa', 'Другому')]] as const).map(([key, label]) => (
              <button key={key} type="button" role="radio" aria-checked={who === key} onClick={() => setWho(key)} className={`h-12 rounded-[14px_14px_14px_4px] text-[15px] font-semibold ${who === key ? 'bg-[#1e1e1e] text-white dark:bg-primary-400 dark:text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>{label}</button>
            ))}
          </div>
          {who !== 'SELF' && (
            <label className="mt-3 block">
              <span className="mb-1.5 block text-[13px] font-medium text-[#66665f]">{tr(lang, 'Bemorning ism-familiyasi', 'Ф.И.О. пациента')}</span>
              <input value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder={tr(lang, 'Masalan: Ali Karimov', 'Например: Али Каримов')} className="h-12 w-full rounded-[14px_14px_14px_4px] border-[1.5px] border-[#ebeae5] bg-white px-3.5 text-[16px] outline-none focus:border-[#1e1e1e] dark:border-slate-700 dark:bg-slate-900" />
            </label>
          )}
          <p className="mt-4 text-[13px] text-[#66665f] dark:text-slate-400">{tr(lang, "To'lov qabulga borganingizda klinikada amalga oshiriladi.", 'Оплата производится в клинике во время приёма.')}</p>

          <BottomBar>
            <button type="button" disabled={submitting} onClick={() => void submit()} className="flex h-14 w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] bg-[#1e1e1e] text-[17px] font-semibold text-white transition active:scale-[.98] disabled:opacity-60 dark:bg-primary-400 dark:text-[#1e1e1e]">
              <Check className="h-5 w-5 text-primary-400 dark:text-[#1e1e1e]" />
              {submitting ? tr(lang, 'Yuborilmoqda…', 'Отправка…') : tr(lang, 'Navbatni tasdiqlash', 'Подтвердить запись')}
            </button>
          </BottomBar>
        </>
      )}
    </div>
  );
}

const TONES = ['bg-primary-400 text-[#1e1e1e]', 'bg-[#1e1e1e] text-primary-400', 'bg-white text-[#1e1e1e]'];

function Avatar({ doctor, index, size }: { doctor: any; index: number; size: string }) {
  const photo = doctor?.photoUrl || doctor?.photo;
  const initials = `${doctor?.firstName?.[0] || ''}${doctor?.lastName?.[0] || ''}`;
  return (
    <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-[18px_18px_18px_5px] text-lg font-bold ${TONES[index % TONES.length]}`}>
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials || <Stethoscope className="h-6 w-6" />}
    </span>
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

function InfoRow({ icon: Icon, label, value, strong }: { icon: any; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex min-h-[54px] items-center gap-3 border-t border-[#e4e3dd] px-3.5 first:border-t-0 dark:border-slate-800">
      <Icon className="h-[18px] w-[18px] text-[#66665f]" />
      <span className="flex-1 text-[15px] text-[#66665f] dark:text-slate-400">{label}</span>
      <span className={`text-right text-[15px] ${strong ? 'font-bold' : 'font-medium'}`}>{value}</span>
    </div>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#ebeae5] bg-white/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}
