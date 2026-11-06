"use client";

import { Building2, CalendarClock, ChevronRight, Crown, MessageCircle, ShieldCheck, Stethoscope } from "lucide-react";

type Language = "uz" | "ru";

type ServiceItem = {
  view: string;
  icon: typeof Crown;
  title: string;
  text: string;
  tone: string;
};

const copy = {
  uz: {
    featured: "Asosiy xizmat",
    plusTitle: "Bee’s Plus",
    plusText: "Oilaviy tibbiy obuna va maxsus yordam",
    subscriptionTitle: "Shifokorlar obunasi",
    subscriptionText: "Tanlagan shifokoringiz bilan doimiy aloqa",
    doctorsTitle: "Shifokorlar",
    doctorsText: "Mutaxassisni tanlang va navbat oling",
    chatTitle: "Shaxsiy chat",
    chatText: "Shifokoringiz bilan xavfsiz onlayn suhbat",
    appointmentsTitle: "Navbatlarim",
    appointmentsText: "Faol va oldingi qabullaringiz",
    clinicTitle: "Klinika xizmatlari",
    clinicText: "Shifokorlar, kasallik tarixi va analizlar",
  },
  ru: {
    featured: "Основной сервис",
    plusTitle: "Bee’s Plus",
    plusText: "Семейская медицинская подписка и особая поддержка",
    subscriptionTitle: "Подписка на врачей",
    subscriptionText: "Постоянная связь с выбранным врачом",
    doctorsTitle: "Врачи",
    doctorsText: "Выберите специалиста и запишитесь на приём",
    chatTitle: "Личный чат",
    chatText: "Безопасное онлайн-общение с вашим врачом",
    appointmentsTitle: "Мои записи",
    appointmentsText: "Текущие и прошлые приёмы",
    clinicTitle: "Услуги клиники",
    clinicText: "Врачи, история болезни и анализы",
  },
} as const;

export default function ServicesPage({ onNavigate, clinicMode = false, lang = "uz" }: { onNavigate: (view: string) => void; clinicMode?: boolean; lang?: Language }) {
  const t = copy[lang] ?? copy.uz;
  const items: ServiceItem[] = clinicMode
    ? [{ view: "clinicportal", icon: Building2, title: t.clinicTitle, text: t.clinicText, tone: "bg-violet-50 text-violet-600" }]
    : [
        { view: "doctorsubscription", icon: ShieldCheck, title: t.subscriptionTitle, text: t.subscriptionText, tone: "bg-sky-50 text-sky-600" },
        { view: "doctors", icon: Stethoscope, title: t.doctorsTitle, text: t.doctorsText, tone: "bg-emerald-50 text-emerald-600" },
        { view: "paidchat", icon: MessageCircle, title: t.chatTitle, text: t.chatText, tone: "bg-indigo-50 text-indigo-600" },
        { view: "appointments", icon: CalendarClock, title: t.appointmentsTitle, text: t.appointmentsText, tone: "bg-rose-50 text-rose-600" },
      ];

  return (
    <section className="mx-auto max-w-xl pb-3">
      {!clinicMode && (
        <button
          onClick={() => onNavigate("beesplus")}
          className="group relative mt-1 w-full overflow-hidden rounded-[26px] bg-gradient-to-br from-[#fff8dd] via-[#ffe7a0] to-[#f2b400] p-5 text-left shadow-[0_12px_30px_rgba(224,163,0,0.16)] transition active:scale-[0.99]"
          aria-label={t.plusTitle}
        >
          <span className="absolute -right-6 -top-9 h-36 w-36 rounded-full bg-white/20 blur-2xl" />
          <span className="absolute bottom-0 right-16 h-20 w-20 rounded-full bg-amber-50/35 blur-xl" />
          <span className="relative text-[13px] font-semibold text-[#735623]">{t.featured}</span>
          <span className="relative mt-3 flex items-center gap-3">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-white/90 text-amber-700 shadow-sm"><Crown className="h-7 w-7" strokeWidth={2.2} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[20px] font-bold tracking-[-0.03em] text-[#201805]">{t.plusTitle}</span>
              <span className="mt-1 block max-w-[270px] text-[14px] leading-5 text-[#443314]">{t.plusText}</span>
            </span>
            <ChevronRight className="h-6 w-6 shrink-0 text-[#3b2a07] transition-transform group-active:translate-x-0.5" />
          </span>
        </button>
      )}

      <div className="mt-4 overflow-hidden rounded-[20px] border border-[#e3e5ea] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-[#2c3b55] dark:bg-[#121c2e]">
        {items.map(({ view, icon: Icon, title, text, tone }, index) => (
          <button
            key={view}
            onClick={() => onNavigate(view)}
            className={`group flex w-full items-center gap-3 px-4 py-4 text-left transition active:bg-slate-50 dark:active:bg-[#1a2740] ${index !== items.length - 1 ? "border-b border-[#eceef2] dark:border-[#2c3b55]" : ""}`}
            aria-label={title}
          >
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[15px] ${tone}`}><Icon className="h-6 w-6" strokeWidth={2.1} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">{title}</span>
              <span className="mt-0.5 block truncate text-[13px] leading-5 text-slate-500 dark:text-[#aab8cc]">{text}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition-transform group-active:translate-x-0.5" />
          </button>
        ))}
      </div>
    </section>
  );
}
