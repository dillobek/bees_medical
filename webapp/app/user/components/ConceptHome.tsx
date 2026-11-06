'use client';

// ─────────────────────────────────────────────────────────────────────────
// ConceptHome — "/user" bosh sahifasi (UserMenu default view).
// Yuqoridan pastga: salomlashuv + bildirishnoma, qidiruv, eng yaqin navbat
// kartasi, tezkor xizmatlar, oltin Bee's Plus kartasi, gorizontal suriladigan
// mutaxassisliklar va shifokorlar karuseli. Ma'lumotlar real API'dan olinadi.
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Bell, CalendarPlus, ChevronRight, Coins, FileText, FlaskConical, Grid2X2, Headphones, MapPin,
  MessageCircle, Search, Stethoscope, Users,
} from 'lucide-react';
import { getPublicDoctors, getUserAppointments } from '../../../lib/api';
import { formatDayMonth } from '../../../lib/uzDate';

type Lang = 'UZ' | 'RU';

interface ConceptHomeProps {
  user: any;
  lang: Lang;
  onNavigate: (view: string) => void;
  onDoctorSelect: (doctor: any) => void;
  onSpecialtySelect: (specialtyId: string) => void;
  onOpenNotifications: () => void;
  onOpenDoctorPanel?: () => void;
  hasUnread: boolean;
  beesPlusActive: boolean;
  refreshTrigger?: number;
}

const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const PETAL_A = '15px 15px 15px 0';
const PETAL_B = '0 15px 15px 15px';

const QUICK = [
  { view: 'doctors', icon: CalendarPlus, uz: 'Navbat olish', ru: 'Запись', hot: true },
  { view: 'paidchat', icon: MessageCircle, uz: 'Shifokorga savol', ru: 'Вопрос врачу' },
  { view: 'diagnoses', icon: FlaskConical, uz: 'Tahlillar', ru: 'Анализы' },
  { view: 'diagnoses', icon: FileText, uz: 'Retseptlar', ru: 'Рецепты' },
  { view: 'children', icon: Users, uz: 'Farzandlar', ru: 'Дети' },
  { view: 'becoin', icon: Coins, uz: 'BeCoin', ru: 'BeCoin' },
  { view: 'support', icon: Headphones, uz: 'Yordam', ru: 'Помощь' },
  { view: 'services', icon: Grid2X2, uz: 'Barchasi', ru: 'Все услуги' },
] as const;

function appointmentStart(a: any) {
  const day = String(a.date || '').slice(0, 10);
  return new Date(`${day}T${a.startTime || '00:00'}:00`);
}

function dayLabel(date: Date, lang: Lang) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(date); that.setHours(0, 0, 0, 0);
  const diff = Math.round((that.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return tr(lang, 'Bugun', 'Сегодня');
  if (diff === 1) return tr(lang, 'Ertaga', 'Завтра');
  return formatDayMonth(date, lang);
}

export default function ConceptHome({
  user, lang, onNavigate, onDoctorSelect, onSpecialtySelect, onOpenNotifications, onOpenDoctorPanel,
  hasUnread, beesPlusActive, refreshTrigger = 0,
}: ConceptHomeProps) {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [next, setNext] = useState<any>(null);

  useEffect(() => {
    getPublicDoctors()
      .then(({ data }) => setDoctors((data || []).filter((doctor: any) => doctor.isActive !== false)))
      .catch(() => setDoctors([]));
  }, []);

  useEffect(() => {
    getUserAppointments(user.id)
      .then(({ data }) => {
        const now = Date.now() - 60 * 60 * 1000;
        const upcoming = (data || [])
          .filter((a: any) => ['PENDING', 'ACCEPTED'].includes(a.status) && appointmentStart(a).getTime() >= now)
          .sort((a: any, b: any) => appointmentStart(a).getTime() - appointmentStart(b).getTime());
        setNext(upcoming[0] || null);
      })
      .catch(() => setNext(null));
  }, [user.id, refreshTrigger]);

  const specialties = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    doctors.forEach((doctor) => {
      const s = doctor.specialty;
      if (!s?.id) return;
      const name = lang === 'RU' ? s.nameRu || s.nameUz : s.nameUz;
      const item = map.get(s.id) || { id: s.id, name, count: 0 };
      item.count += 1;
      map.set(s.id, item);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [doctors, lang]);

  const firstName = user.firstName || tr(lang, 'Mehmon', 'Гость');
  const photo = user.telegramPhotoUrl || user.photoUrl || user.photo;
  const hour = new Date().getHours();
  const greeting = hour < 11 ? tr(lang, 'Xayrli tong,', 'Доброе утро,') : hour < 18 ? tr(lang, 'Xayrli kun,', 'Добрый день,') : tr(lang, 'Xayrli kech,', 'Добрый вечер,');

  return (
    <main className="mx-auto max-w-md px-5 pb-8 pt-4">
      {/* Salomlashuv */}
      <header className="flex items-center gap-3">
        <button type="button" onClick={() => onNavigate('profile')} className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[22px_22px_22px_6px] bg-primary-400 font-bold text-[#1e1e1e]" aria-label={tr(lang, 'Profil', 'Профиль')}>
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : firstName.charAt(0)}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-[#66665f] dark:text-slate-400">{greeting}</p>
          <p className="truncate text-xl font-semibold leading-tight tracking-[-0.02em]">{firstName}</p>
        </div>
        {onOpenDoctorPanel && (
          <button type="button" onClick={onOpenDoctorPanel} aria-label={tr(lang, 'Shifokor paneli', 'Панель врача')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#1e1e1e] text-primary-400 active:scale-95">
            <Stethoscope className="h-5 w-5" />
          </button>
        )}
        <button type="button" onClick={onOpenNotifications} aria-label={tr(lang, 'Bildirishnomalar', 'Уведомления')} className="relative grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1] active:scale-95 dark:bg-slate-900">
          <Bell className="h-5 w-5" />
          {hasUnread && <span className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[#e5484d] ring-2 ring-[#f4f4f1] dark:ring-slate-900" />}
        </button>
      </header>

      {/* Qidiruv */}
      <button type="button" onClick={() => onNavigate('doctors')} className="mt-5 flex h-[52px] w-full items-center gap-2.5 rounded-[18px_18px_18px_6px] bg-[#f4f4f1] px-4 text-left text-[15px] text-[#66665f] dark:bg-slate-900 dark:text-slate-400">
        <Search className="h-5 w-5" />
        {tr(lang, 'Shifokor, mutaxassislik yoki klinika', 'Врач, специальность или клиника')}
      </button>

      {/* Eng yaqin navbat */}
      {next ? (
        <button type="button" onClick={() => onNavigate('appointments')} className="relative mt-5 block w-full overflow-hidden rounded-[28px_28px_28px_8px] bg-[#1e1e1e] p-5 text-left text-white">
          <span aria-hidden className="absolute -right-8 -top-8 h-[130px] w-[130px] rounded-[65px_65px_65px_0] bg-primary-400" />
          <span className="relative flex flex-col gap-3.5">
            <span className="w-fit rounded-[10px_10px_10px_3px] bg-white/10 px-2.5 py-1 text-[13px] font-semibold">
              {next.status === 'ACCEPTED' ? tr(lang, 'Navbat tasdiqlangan', 'Запись подтверждена') : tr(lang, 'Tasdiqlash kutilmoqda', 'Ожидает подтверждения')}
            </span>
            <span>
              <span className="block text-[30px] font-bold leading-none tracking-[-0.03em]">{dayLabel(appointmentStart(next), lang)}, {next.startTime}</span>
              <span className="mt-1.5 block text-[15px] text-[#d6d6cf]">
                {[next.doctor?.firstName, next.doctor?.lastName].filter(Boolean).join(' ')}
                {next.doctor?.specialty?.nameUz ? ` · ${lang === 'RU' ? next.doctor.specialty.nameRu || next.doctor.specialty.nameUz : next.doctor.specialty.nameUz}` : ''}
              </span>
            </span>
            {(next.doctor?.clinic?.nameUz || next.doctor?.room) && (
              <span className="flex items-center gap-2 text-sm text-[#d6d6cf]">
                <MapPin className="h-4 w-4" />
                {[next.doctor?.clinic?.nameUz, next.doctor?.room ? `${next.doctor.room}-xona` : ''].filter(Boolean).join(' · ')}
              </span>
            )}
          </span>
        </button>
      ) : (
        <button type="button" onClick={() => onNavigate('doctors')} className="mt-5 flex w-full items-center gap-4 rounded-[28px_28px_28px_8px] bg-[#1e1e1e] p-5 text-left text-white">
          <span className="min-w-0 flex-1">
            <span className="block text-[22px] font-bold leading-tight tracking-[-0.02em]">{tr(lang, 'Shifokorga yoziling', 'Запишитесь к врачу')}</span>
            <span className="mt-1 block text-sm text-[#d6d6cf]">{tr(lang, 'Qulay vaqtni tanlang — 1 daqiqada', 'Выберите удобное время за минуту')}</span>
          </span>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px_16px_16px_4px] bg-primary-400 text-[#1e1e1e]"><ArrowRight className="h-5 w-5" /></span>
        </button>
      )}

      {/* Tezkor xizmatlar */}
      <section className="mt-6 grid grid-cols-4 gap-x-2 gap-y-4">
        {QUICK.map((item) => {
          const Icon = item.icon;
          const hot = 'hot' in item && item.hot;
          return (
            <button key={item.uz} type="button" onClick={() => onNavigate(item.view)} className="flex flex-col items-center gap-2 text-center text-[12.5px] font-medium leading-tight active:scale-95">
              <span className={`grid h-[60px] w-[60px] place-items-center rounded-[20px_20px_20px_6px] ${hot ? 'bg-primary-400 text-[#1e1e1e]' : 'bg-[#f4f4f1] dark:bg-slate-900'}`}>
                <Icon className="h-6 w-6 stroke-[1.9]" />
              </span>
              {tr(lang, item.uz, item.ru)}
            </button>
          );
        })}
      </section>

      {/* Bee's Plus */}
      <button type="button" onClick={() => onNavigate('beesplus')} className="bm-gold relative mt-6 block w-full overflow-hidden rounded-[28px_28px_28px_8px] p-[18px] text-left text-[#1e1e1e] shadow-[0_22px_44px_-22px_rgba(201,150,0,.85)]">
        <span aria-hidden className="absolute -bottom-[60px] -right-[46px] h-[190px] w-[190px] rounded-[95px_95px_95px_0] bg-[#1e1e1e]/90" />
        <span aria-hidden className="bm-gold-flat absolute bottom-4 right-7 h-[58px] w-[58px] rounded-[29px_29px_29px_0]" />
        <span aria-hidden className="bm-sheen" />
        <span className="relative block max-w-[230px]">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-[10px_10px_10px_3px] bg-[#1e1e1e] px-2.5 text-xs font-bold tracking-[.08em] text-primary-400">
            <HexIcon className="h-3 w-3" />BEE&apos;S PLUS{beesPlusActive ? ` · ${tr(lang, 'FAOL', 'АКТИВЕН')}` : ''}
          </span>
          <span className="mt-3.5 block text-2xl font-bold leading-[1.08] tracking-[-0.03em]">{tr(lang, 'Butun oila uchun tibbiy obuna', 'Медицинская подписка для всей семьи')}</span>
          <span className="mt-1.5 block text-sm text-[#3d3400]">{tr(lang, "Sug'urtaga o'xshash himoya · har oy", 'Защита как страховка · ежемесячно')}</span>
          {!beesPlusActive && (
            <span className="mt-4 flex items-baseline gap-1.5"><b className="text-[22px] font-bold tracking-[-0.02em]">350 000</b><span className="text-[13px] text-[#3d3400]">{tr(lang, "so'm / oy · kishi", 'сум / мес · чел.')}</span></span>
          )}
          <span className="mt-3.5 inline-flex h-11 items-center gap-1.5 rounded-[14px_14px_14px_4px] bg-[#1e1e1e] px-4 text-[15px] font-semibold text-white">
            {beesPlusActive ? tr(lang, 'Obunamni ochish', 'Моя подписка') : tr(lang, "Obuna bo'lish", 'Подписаться')}
            <ArrowRight className="h-4 w-4" />
          </span>
        </span>
      </button>

      {/* Mutaxassisliklar — gorizontal surish */}
      {specialties.length > 0 && (
        <section className="mt-7">
          <SectionTitle title={tr(lang, 'Mutaxassisliklar', 'Специальности')} all={tr(lang, 'Barchasi', 'Все')} onAll={() => onNavigate('categories')} />
          <div className="bm-scroll-x -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [scroll-padding:0_20px]">
            {specialties.map((s, i) => (
              <button key={s.id} type="button" onClick={() => onSpecialtySelect(s.id)} className="flex w-[112px] shrink-0 flex-col gap-3 rounded-[20px_20px_20px_6px] bg-[#f4f4f1] px-3 py-3.5 text-left active:scale-[.97] dark:bg-slate-900">
                <span aria-hidden className={`h-9 w-9 ${(i % 4 === 0 || i % 4 === 3) ? 'bg-primary-400' : 'bg-[#1e1e1e] dark:bg-slate-100'}`} style={{ borderRadius: i % 2 ? PETAL_B : PETAL_A }} />
                <span className="min-w-0">
                  <b className="block truncate text-[15px] font-semibold leading-tight">{s.name}</b>
                  <span className="mt-0.5 block text-xs text-[#66665f] dark:text-slate-400">{s.count} {tr(lang, 'shifokor', 'врач.')}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Shifokorlar */}
      <section className="mt-7">
        <SectionTitle title={tr(lang, 'Shifokorlar', 'Врачи')} all={tr(lang, 'Barchasi', 'Все')} onAll={() => onNavigate('doctors')} />
        {doctors.length ? (
          <div className="bm-scroll-x -mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scroll-padding:0_20px]">
            {doctors.slice(0, 12).map((doctor, i) => {
              const photoUrl = doctor.photoUrl || doctor.photo;
              const initials = `${doctor.firstName?.[0] || ''}${doctor.lastName?.[0] || ''}`;
              const tone = ['bg-primary-400 text-[#1e1e1e]', 'bg-[#1e1e1e] text-primary-400', 'bg-white text-[#1e1e1e] dark:bg-slate-800 dark:text-white'][i % 3];
              return (
                <button key={doctor.id} type="button" onClick={() => onDoctorSelect(doctor)} className="w-[148px] shrink-0 rounded-[22px_22px_22px_6px] bg-[#f4f4f1] p-3 text-left active:scale-[.98] dark:bg-slate-900">
                  <span className={`grid h-[104px] w-full place-items-center overflow-hidden rounded-[16px_16px_16px_4px] text-3xl font-bold ${tone}`}>
                    {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : initials || <Stethoscope className="h-8 w-8" />}
                  </span>
                  <b className="mt-2.5 block truncate text-[15px] font-semibold leading-tight">{doctor.lastName} {doctor.firstName}</b>
                  <span className="block truncate text-[13px] text-[#66665f] dark:text-slate-400">{lang === 'RU' ? doctor.specialty?.nameRu || doctor.specialty?.nameUz : doctor.specialty?.nameUz}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-[20px] border border-dashed border-[#ebeae5] py-10 text-center text-sm text-[#66665f] dark:border-slate-800">{tr(lang, 'Shifokorlar topilmadi', 'Врачи не найдены')}</div>
        )}
      </section>
    </main>
  );
}

function SectionTitle({ title, all, onAll }: { title: string; all: string; onAll: () => void }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-xl font-semibold tracking-[-0.02em]">{title}</h2>
      <button type="button" onClick={onAll} className="flex items-center text-sm text-[#66665f] dark:text-slate-400">{all}<ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}

export function HexIcon({ className = '' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}><path d="M12 2l8.7 5v10L12 22l-8.7-5V7z" /></svg>;
}
