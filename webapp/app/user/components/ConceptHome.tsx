'use client';

// ─────────────────────────────────────────────────────────────────────────
// ConceptHome — the actual "/user" home screen (rendered by UserMenu's
// default view branch). Three blocks, top to bottom: the Bee's Plus
// promo card, upcoming appointments, a 3-column services grid, then a
// doctors grid pulled from the public doctors list.
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { Beaker, BellRing, CalendarCheck2, ChevronRight, Crown, FileText, MessageCircle, MessagesSquare, Stethoscope } from 'lucide-react';
import { getPublicDoctors } from '../../../lib/api';
import HomeAppointments from './HomeAppointments';

const services = [
  ['paidchat', MessageCircle, 'Shaxsiy chat', 'Личные чаты', 'gold'],
  ['doctors', CalendarCheck2, 'Navbat olish', 'Запись на приём', 'gold'],
  ['diagnoses', Beaker, 'Tahlillar', 'Анализы', 'blue'],
  ['diagnoses', FileText, 'Retseptlar', 'Рецепты', 'blue'],
  ['appointments', BellRing, 'Dori eslatmalar', 'Напоминания', 'gold'],
  ['support', MessagesSquare, 'Savol-javob', 'Вопросы и ответы', 'blue'],
] as const;

interface ConceptHomeProps {
  user: any;
  lang: 'UZ' | 'RU';
  onNavigate: (view: string) => void;
  onDoctorSelect: (doctor: any) => void;
  refreshTrigger?: number;
}

export default function ConceptHome({ user, lang, onNavigate, onDoctorSelect, refreshTrigger = 0 }: ConceptHomeProps) {
  const [doctors, setDoctors] = useState<any[]>([]);

  useEffect(() => {
    getPublicDoctors()
      .then(({ data }) => setDoctors((data || []).filter((doctor: any) => doctor.isActive !== false)))
      .catch(() => setDoctors([]));
  }, []);

  return (
    <main className="mx-auto max-w-md bg-white px-5 pb-7 pt-4 dark:bg-slate-950">
      <BeesPlusPromo lang={lang} onClick={() => onNavigate('beesplus')} />

      <HomeAppointments user={user} refreshTrigger={refreshTrigger} />

      <Title title={lang === 'RU' ? 'Услуги' : 'Xizmatlar'} all={lang === 'RU' ? 'Все' : 'Barchasi'} onClick={() => onNavigate('services')} />
      <section className="mb-8 grid grid-cols-3 gap-3">
        {services.map(([view, Icon, uzTitle, ruTitle, tone]) => (
          <button
            key={view + uzTitle}
            onClick={() => onNavigate(view)}
            className="group flex min-h-[126px] flex-col items-center justify-center rounded-[22px] border border-slate-100 bg-[#fbfcfe] px-2 py-4 text-center shadow-[0_5px_18px_rgba(15,23,42,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:bg-white hover:shadow-[0_10px_26px_rgba(15,23,42,0.09)] active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900"
          >
            <span className={`mb-3 flex h-12 w-12 items-center justify-center rounded-full ${tone === 'gold' ? 'bg-[#fff7df] text-[#d99400] dark:bg-primary-400/10' : 'bg-[#edf4fb] text-[#6783a4] dark:bg-slate-800 dark:text-slate-300'}`}>
              <Icon className="h-6 w-6 stroke-[1.7]" />
            </span>
            <b className="block text-[13px] leading-[18px] text-slate-900 dark:text-white">{lang === 'RU' ? ruTitle : uzTitle}</b>
          </button>
        ))}
      </section>

      <Title title={lang === 'RU' ? 'Врачи' : 'Shifokorlar'} all={lang === 'RU' ? 'Все' : 'Barchasi'} onClick={() => onNavigate('doctors')} />
      <section className="grid grid-cols-2 gap-3">
        {doctors.map((doctor) => {
          const photo = doctor.photoUrl || doctor.photo;
          return (
            <button
              key={doctor.id}
              onClick={() => onDoctorSelect(doctor)}
              className="group min-w-0 overflow-hidden rounded-[20px] border border-slate-100 bg-[#fbfcfe] p-2.5 text-left shadow-[0_5px_18px_rgba(15,23,42,.045)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:bg-white hover:shadow-[0_10px_26px_rgba(15,23,42,.09)] active:scale-[.98] dark:border-slate-800 dark:bg-slate-900"
            >
              <span className="grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-[13px] bg-primary-50">
                {photo ? (
                  <img src={photo} alt={`${doctor.firstName} ${doctor.lastName || ''}`} className="h-full w-full object-cover" />
                ) : (
                  <Stethoscope className="h-9 w-9 text-primary-600" />
                )}
              </span>
              <b className="mt-2.5 block truncate text-[13px] leading-5 text-slate-950 dark:text-white">{doctor.firstName} {doctor.lastName}</b>
              <span className="block truncate text-[10px] font-semibold text-[#b77a00]">{lang === 'RU' ? (doctor.specialty?.nameRu || doctor.specialty?.nameUz || 'Специалист') : (doctor.specialty?.nameUz || 'Mutaxassis')}</span>
              <span className="mt-1 block truncate text-[10px] text-slate-500">{lang === 'RU' ? (doctor.clinic?.nameRu || doctor.clinic?.nameUz || 'Клиника') : (doctor.clinic?.nameUz || 'Klinika')}</span>
            </button>
          );
        })}
        {!doctors.length && (
          <div className="col-span-2 rounded-[18px] border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
            {lang === 'RU' ? 'Врачи не найдены' : 'Shifokorlar topilmadi'}
          </div>
        )}
      </section>
    </main>
  );
}

function BeesPlusPromo({ lang, onClick }: { lang: 'UZ' | 'RU'; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="relative mb-7 w-full overflow-hidden rounded-[26px] bg-[linear-gradient(128deg,#fff9e9_0%,#ffe5a1_48%,#efaf00_100%)] p-5 text-left text-ink-950 shadow-[0_14px_30px_rgba(232,170,0,0.20)] transition active:scale-[.99]"
    >
      <span aria-hidden="true" className="absolute -right-7 -top-9 h-36 w-36 rounded-[38px] border border-white/45 bg-white/15 rotate-45" />
      <span aria-hidden="true" className="absolute -bottom-12 right-12 h-28 w-28 rounded-[30px] bg-white/15 rotate-45" />
      <span className="relative flex items-center gap-4">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[22px] bg-white/90 text-[#b77a00] shadow-[0_8px_18px_rgba(111,74,0,0.13)]">
          <Crown className="h-8 w-8 stroke-[1.8]" />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[24px] tracking-[-0.03em]">Bee&apos;s <span className="text-[#ba7c00]">Plus</span></b>
          <span className="mt-1 block max-w-[200px] text-xs leading-5 text-ink-800/75">{lang === 'RU' ? 'Семейная медицинская подписка и поддержка' : 'Oilaviy tibbiy obuna va maxsus yordam'}</span>
        </span>
        <ChevronRight className="relative h-6 w-6 shrink-0" />
      </span>
    </button>
  );
}

function Title({ title, all = 'Barchasi', onClick }: { title: string; all?: string; onClick?: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[21px] font-bold tracking-[-0.025em]">{title}</h2>
      {onClick && (
        <button onClick={onClick} className="flex items-center gap-0.5 text-[13px] font-medium text-slate-500 transition hover:text-primary-600">
          {all} <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
