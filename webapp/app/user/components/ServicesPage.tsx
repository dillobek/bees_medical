"use client";

// ServicesPage — "Xizmatlar": Bee's Plus (ajralib turadigan qora-oltin karta),
// so'ng asosiy xizmatlar 2×2 kartalarda va pastda yordam qatori.

import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, Building2, CalendarClock, Check, Crown, Headphones, MessageCircle, ShieldCheck, Stethoscope } from "lucide-react";
import { getUserBeesPlusStatus } from "../../../lib/api";

type Language = "uz" | "ru";

const copy = {
  uz: {
    title: "Xizmatlar",
    subtitle: "Sog‘lig‘ingiz uchun hammasi bir joyda",
    plusBadge: "Premium",
    plusTitle: "Bee’s Plus",
    plusText: "Butun oila uchun tibbiy obuna: shifokor, navbat va yordam — ustuvor tartibda.",
    plusPerks: ["Oilaviy", "Ustuvor navbat", "Shaxsiy yordam"],
    plusCta: "Batafsil",
    plusActive: "Obunangiz faol",
    plusActiveCta: "Boshqarish",
    plusUntil: "gacha",
    subscriptionTitle: "Shifokor obunasi",
    subscriptionText: "Tanlagan shifokoringiz doim yoningizda",
    doctorsTitle: "Shifokorlar",
    doctorsText: "Mutaxassis tanlab, navbat oling",
    chatTitle: "Shaxsiy chat",
    chatText: "Shifokorga yozing, rasm yuboring",
    appointmentsTitle: "Navbatlarim",
    appointmentsText: "Faol va o‘tgan qabullar",
    clinicTitle: "Klinika xizmatlari",
    clinicText: "Shifokorlar, kasallik tarixi va analizlar",
    helpTitle: "Yordam kerakmi?",
    helpText: "Support jamoasiga yozing",
  },
  ru: {
    title: "Сервисы",
    subtitle: "Всё для вашего здоровья в одном месте",
    plusBadge: "Премиум",
    plusTitle: "Bee’s Plus",
    plusText: "Медицинская подписка для всей семьи: врач, запись и поддержка — в приоритете.",
    plusPerks: ["Для семьи", "Приоритетная запись", "Личная поддержка"],
    plusCta: "Подробнее",
    plusActive: "Подписка активна",
    plusActiveCta: "Управлять",
    plusUntil: "до",
    subscriptionTitle: "Подписка на врача",
    subscriptionText: "Ваш врач всегда на связи",
    doctorsTitle: "Врачи",
    doctorsText: "Выберите специалиста и запишитесь",
    chatTitle: "Личный чат",
    chatText: "Пишите врачу, отправляйте фото",
    appointmentsTitle: "Мои записи",
    appointmentsText: "Текущие и прошлые приёмы",
    clinicTitle: "Услуги клиники",
    clinicText: "Врачи, история болезни и анализы",
    helpTitle: "Нужна помощь?",
    helpText: "Напишите в поддержку",
  },
} as const;

const MONTHS_UZ = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const MONTHS_RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
function shortDate(iso: string | null | undefined, lang: Language) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return lang === "ru" ? `${d.getDate()} ${MONTHS_RU[d.getMonth()]}` : `${d.getDate()}-${MONTHS_UZ[d.getMonth()]}`;
}

type Tile = { view: string; icon: typeof Crown; title: string; text: string; tone: string; iconTone: string };

export default function ServicesPage({
  onNavigate,
  clinicMode = false,
  lang = "uz",
  userId,
}: {
  onNavigate: (view: string) => void;
  clinicMode?: boolean;
  lang?: Language;
  userId?: string;
}) {
  const t = copy[lang] ?? copy.uz;
  const [plus, setPlus] = useState<{ active: boolean; endDate?: string | null } | null>(null);

  useEffect(() => {
    if (!userId || clinicMode) return;
    let alive = true;
    getUserBeesPlusStatus(userId)
      .then(({ data }) => alive && setPlus({ active: Boolean(data?.active), endDate: data?.purchase?.endDate }))
      .catch(() => alive && setPlus(null));
    return () => { alive = false; };
  }, [userId, clinicMode]);

  const tiles: Tile[] = clinicMode
    ? [{ view: "clinicportal", icon: Building2, title: t.clinicTitle, text: t.clinicText, tone: "bg-[#1e1e1e] text-white", iconTone: "bg-primary-400 text-[#1e1e1e]" }]
    : [
        { view: "doctors", icon: Stethoscope, title: t.doctorsTitle, text: t.doctorsText, tone: "bg-primary-400 text-[#1e1e1e]", iconTone: "bg-[#1e1e1e] text-primary-400" },
        { view: "doctorsubscription", icon: ShieldCheck, title: t.subscriptionTitle, text: t.subscriptionText, tone: "bg-[#f4f4f1] text-[#1e1e1e] dark:bg-slate-900 dark:text-white", iconTone: "bg-white text-[#1e1e1e] dark:bg-slate-800 dark:text-primary-400" },
        { view: "paidchat", icon: MessageCircle, title: t.chatTitle, text: t.chatText, tone: "bg-[#f4f4f1] text-[#1e1e1e] dark:bg-slate-900 dark:text-white", iconTone: "bg-white text-[#1e1e1e] dark:bg-slate-800 dark:text-primary-400" },
        { view: "appointments", icon: CalendarClock, title: t.appointmentsTitle, text: t.appointmentsText, tone: "bg-[#1e1e1e] text-white dark:bg-slate-800", iconTone: "bg-white/10 text-primary-400" },
      ];

  const active = plus?.active;
  const until = active ? shortDate(plus?.endDate, lang) : "";

  return (
    <section className="mx-auto max-w-md px-5 pb-8 pt-4">
      <header>
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">{t.title}</h1>
        <p className="mt-1 text-[14px] text-[#66665f] dark:text-slate-400">{t.subtitle}</p>
      </header>

      {!clinicMode && (
        <button
          type="button"
          onClick={() => onNavigate("beesplus")}
          aria-label={t.plusTitle}
          className="group relative mt-5 block w-full overflow-hidden rounded-[28px_28px_28px_8px] bg-[#1e1e1e] p-5 dark:ring-1 dark:ring-white/10 text-left text-white transition active:scale-[0.99]"
        >
          {/* Oltin bezak */}
          <span aria-hidden className="absolute -right-12 -top-14 h-[150px] w-[150px] rounded-full bg-primary-400/90" />
          <span aria-hidden className="absolute -right-6 -top-8 h-[150px] w-[150px] rounded-full border-[1.5px] border-primary-400/35" />

          <span className="relative flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px_16px_16px_4px] bg-primary-400 text-[#1e1e1e]">
              <Crown className="h-6 w-6" strokeWidth={2.2} />
            </span>
            <span className="mt-0.5 inline-flex items-center gap-1 rounded-[10px_10px_10px_3px] bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-primary-400">
              {active ? <Check className="h-3.5 w-3.5" /> : null}
              {active ? t.plusActive : t.plusBadge}
            </span>
          </span>

          <span className="relative mt-4 block text-[26px] font-bold leading-none tracking-[-0.03em]">{t.plusTitle}</span>
          <span className="relative mt-2 block max-w-[300px] text-[14px] leading-5 text-[#d6d6cf]">
            {active && until ? `${until} ${t.plusUntil} · ` : ""}
            {t.plusText}
          </span>

          {!active && (
            <span className="relative mt-4 flex flex-wrap gap-1.5">
              {t.plusPerks.map((perk) => (
                <span key={perk} className="rounded-[10px_10px_10px_3px] border border-white/15 px-2.5 py-1 text-[12px] text-[#e9e9e3]">{perk}</span>
              ))}
            </span>
          )}

          <span className="relative mt-5 flex items-center justify-between">
            <span className="text-[15px] font-semibold text-primary-400">{active ? t.plusActiveCta : t.plusCta}</span>
            <span className="grid h-11 w-11 place-items-center rounded-[14px_14px_14px_4px] bg-primary-400 text-[#1e1e1e] transition-transform group-active:translate-x-0.5">
              <ArrowRight className="h-5 w-5" />
            </span>
          </span>
        </button>
      )}

      <div className={`mt-4 grid gap-2.5 ${tiles.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {tiles.map(({ view, icon: Icon, title, text, tone, iconTone }) => (
          <button
            key={view}
            type="button"
            onClick={() => onNavigate(view)}
            aria-label={title}
            className={`group flex min-h-[150px] flex-col justify-between rounded-[22px_22px_22px_6px] p-4 text-left transition active:scale-[0.98] ${tone}`}
          >
            <span className="flex items-start justify-between">
              <span className={`grid h-11 w-11 place-items-center rounded-[14px_14px_14px_4px] ${iconTone}`}>
                <Icon className="h-[22px] w-[22px]" strokeWidth={2} />
              </span>
              <ArrowUpRight className="h-5 w-5 opacity-50 transition-transform group-active:-translate-y-0.5 group-active:translate-x-0.5" />
            </span>
            <span className="mt-4 block">
              <span className="block text-[16px] font-semibold leading-tight tracking-[-0.02em]">{title}</span>
              <span className="mt-1 block text-[12.5px] leading-[1.35] opacity-70">{text}</span>
            </span>
          </button>
        ))}
      </div>

      {!clinicMode && (
        <button
          type="button"
          onClick={() => onNavigate("support")}
          className="mt-4 flex w-full items-center gap-3 rounded-[18px_18px_18px_6px] border-[1.5px] border-[#ebeae5] p-3.5 text-left active:bg-[#f4f4f1] dark:border-slate-800 dark:active:bg-slate-900"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px_12px_12px_3px] bg-[#f4f4f1] dark:bg-slate-900">
            <Headphones className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{t.helpTitle}</span>
            <span className="block text-[13px] text-[#66665f] dark:text-slate-400">{t.helpText}</span>
          </span>
          <ArrowRight className="h-5 w-5 text-[#66665f]" />
        </button>
      )}
    </section>
  );
}
