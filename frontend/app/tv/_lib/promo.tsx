'use client';

import { useEffect, useState } from 'react';
import { BellRing, CalendarCheck, FlaskConical, MessageCircle, ShieldCheck, type LucideIcon } from 'lucide-react';

type Slide = {
  key: string;
  icon: LucideIcon;
  kicker: string;
  title: string;
  text: string;
  /** 'bot' — rasmiy bot QR, 'follow' — shu shifokorning jonli navbati QR */
  qr: 'bot' | 'follow';
  accent: string;
};

/** Botga tortadigan slaydlar (matnni shu yerda o'zgartirish mumkin). */
const SLIDES: Slide[] = [
  {
    key: 'book',
    icon: CalendarCheck,
    kicker: 'Rasmiy botimiz',
    title: 'Navbatni uydan oling',
    text: 'Shifokorga 1 daqiqada yoziling — navbatda turib qolmang.',
    qr: 'bot',
    accent: '#ffc61a',
  },
  {
    key: 'insurance',
    icon: ShieldCheck,
    kicker: 'Tibbiy sug‘urta',
    title: 'Sug‘urta bilan qabul',
    text: 'Tibbiy sug‘urta xizmatlari haqida botda batafsil bilib oling.',
    qr: 'bot',
    accent: '#34d399',
  },
  {
    key: 'consult',
    icon: MessageCircle,
    kicker: 'Onlayn konsultatsiya',
    title: 'Shifokorga savol bering',
    text: 'Savolingizni botga yozing — javob Telegramingizga keladi.',
    qr: 'bot',
    accent: '#60a5fa',
  },
  {
    key: 'lab',
    icon: FlaskConical,
    kicker: 'Tahlil natijalari',
    title: 'Natijalar telefoningizda',
    text: 'Analiz va hujjatlaringizni botdan istalgan vaqtda oling.',
    qr: 'bot',
    accent: '#c084fc',
  },
  {
    key: 'follow',
    icon: BellRing,
    kicker: 'Jonli navbat',
    title: 'Navbatingizni kuzating',
    text: 'Skanerlang, raqamingizni yozing — navbatingiz yaqinlashganda xabar beramiz.',
    qr: 'follow',
    accent: '#fb923c',
  },
];

const SLIDE_MS = 7000;

/**
 * Shifokor eshigi ekranidagi animatsion reklama: rasmiy botga taklif.
 * Har 7 soniyada slayd almashadi; QR kod doim ko'rinib turadi.
 */
export function PromoCarousel({
  bot,
  followQr,
  compact = false,
  paused = false,
}: {
  bot: { username: string; qr: string };
  followQr: string;
  compact?: boolean;
  paused?: boolean;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % SLIDES.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, paused]);

  const slide = SLIDES[index];
  const Icon = slide.icon;
  const qr = slide.qr === 'bot' ? bot.qr : followQr;

  return (
    <div className={`tv-promo${compact ? ' tv-promo--compact' : ''}`} style={{ ['--promo-accent' as string]: slide.accent }}>
      <div className="tv-promo__glow" aria-hidden />
      <div key={slide.key} className="tv-promo__body">
        <div className="tv-promo__head">
          <span className="tv-promo__icon">
            <Icon strokeWidth={2.2} />
          </span>
          <span className="tv-promo__kicker">{slide.kicker}</span>
        </div>
        <div className="tv-promo__title">{slide.title}</div>
        <div className="tv-promo__text">{slide.text}</div>
      </div>

      <div className="tv-promo__cta">
        <div className="tv-promo__qr" key={`${slide.qr}-qr`}>
          <div dangerouslySetInnerHTML={{ __html: qr }} />
          <i className="tv-promo__scan" aria-hidden />
        </div>
        <div className="tv-promo__how">
          <span className="tv-promo__arrow" aria-hidden>
            ←
          </span>
          <b>Kamera bilan skanerlang</b>
          <span className="tv-promo__bot">
            <TelegramIcon /> @{bot.username}
          </span>
        </div>
      </div>

      <div className="tv-promo__dots">
        {SLIDES.map((s, i) => (
          <i key={s.key} className={i === index ? 'on' : ''}>
            {i === index && !paused && <b style={{ animationDuration: `${SLIDE_MS}ms` }} />}
          </i>
        ))}
      </div>
    </div>
  );
}

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden>
      <path
        fill="currentColor"
        d="M21.94 4.3 18.7 19.6c-.24 1.07-.88 1.34-1.78.83l-4.93-3.63-2.38 2.29c-.26.26-.48.48-.99.48l.35-5.02 9.14-8.26c.4-.35-.09-.55-.62-.2L6.2 13.2l-4.87-1.52c-1.06-.33-1.08-1.06.22-1.57L20.6 2.77c.88-.32 1.65.21 1.34 1.53Z"
      />
    </svg>
  );
}
