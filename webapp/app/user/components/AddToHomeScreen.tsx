'use client';

/**
 * "Telefon ekraniga qo'shish" — Telegram Mini App yorlig'ini telefonning bosh ekraniga qo'yadi
 * (Bot API 8.0: WebApp.addToHomeScreen / checkHomeScreenStatus / homeScreenAdded).
 * Yorliq bosilganda webapp Telegram ichida, to'g'ridan-to'g'ri ochiladi — botni qidirish shart emas.
 * Qo'llab-quvvatlanmaydigan qurilma yoki eski Telegram'da hech narsa ko'rsatilmaydi.
 */

import { useCallback, useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';

type Lang = 'UZ' | 'RU';
/** unsupported — imkoniyat yo'q · unknown — holati noma'lum · missed — hali qo'shilmagan · added — qo'shilgan */
export type HomeScreenStatus = 'loading' | 'unsupported' | 'unknown' | 'missed' | 'added';

const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const SNOOZE_KEY = 'bees.homeScreen.snoozedUntil';
const SNOOZE_DAYS = 7;

function getTg(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).Telegram?.WebApp || null;
}

function isSupported(tg: any) {
  if (!tg || typeof tg.addToHomeScreen !== 'function' || typeof tg.checkHomeScreenStatus !== 'function') return false;
  // Telegram'dan tashqarida (oddiy brauzerda) platforma "unknown" bo'ladi
  if (!tg.platform || tg.platform === 'unknown') return false;
  return typeof tg.isVersionAtLeast === 'function' ? tg.isVersionAtLeast('8.0') : true;
}

export function useHomeScreen() {
  const [status, setStatus] = useState<HomeScreenStatus>('loading');

  useEffect(() => {
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tg: any = null;
    const onAdded = () => alive && setStatus('added');
    const onChecked = (event: { status?: HomeScreenStatus }) => {
      if (alive && event?.status) setStatus(event.status);
    };

    // Telegram SDK skripti sahifadan keyin yuklanadi — biroz kutib turamiz
    const init = () => {
      tg = getTg();
      if (!tg) {
        if (tries++ < 20) timer = setTimeout(init, 250);
        else if (alive) setStatus('unsupported');
        return;
      }
      if (!isSupported(tg)) {
        setStatus('unsupported');
        return;
      }
      tg.onEvent?.('homeScreenAdded', onAdded);
      tg.onEvent?.('homeScreenChecked', onChecked);
      try {
        tg.checkHomeScreenStatus((value: HomeScreenStatus) => alive && value && setStatus(value));
      } catch {
        setStatus('unknown');
      }
      // Ba'zi ilovalar javob qaytarmaydi — 1,5 soniyadan keyin tugmani baribir ko'rsatamiz
      timer = setTimeout(() => alive && setStatus((s) => (s === 'loading' ? 'unknown' : s)), 1500);
    };
    init();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      tg?.offEvent?.('homeScreenAdded', onAdded);
      tg?.offEvent?.('homeScreenChecked', onChecked);
    };
  }, []);

  const add = useCallback(() => {
    const tg = getTg();
    if (!tg || !isSupported(tg)) return false;
    try {
      tg.HapticFeedback?.impactOccurred?.('light');
      tg.addToHomeScreen();
      return true;
    } catch {
      return false;
    }
  }, []);

  const canAdd = status === 'missed' || status === 'unknown';
  return { status, canAdd, add };
}

function readSnooze() {
  try {
    return Number(window.localStorage.getItem(SNOOZE_KEY) || 0);
  } catch {
    return 0;
  }
}

function writeSnooze(until: number) {
  try {
    window.localStorage.setItem(SNOOZE_KEY, String(until));
  } catch {
    /* brauzer xotirasi yopiq bo'lsa — faqat shu ochilishda yashiramiz */
  }
}

/** Bosh sahifadagi kartochka: qo'shilmagan bo'lsa ko'rinadi, "Keyinroq" bosilsa 7 kun yashirinadi. */
export default function AddToHomeScreenCard({ lang, className = '' }: { lang: Lang; className?: string }) {
  const { canAdd, add } = useHomeScreen();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setHidden(readSnooze() > Date.now());
  }, []);

  if (hidden || !canAdd) return null;

  const snooze = () => {
    writeSnooze(Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000);
    setHidden(true);
  };

  return (
    <section
      className={`relative flex items-center gap-3 rounded-[22px_22px_22px_6px] bg-[#1e1e1e] p-3.5 pr-10 text-white ${className}`}
      aria-label={tr(lang, "Telefon ekraniga qo'shish", 'Добавить на экран телефона')}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px_14px_14px_4px] bg-primary-400 text-[#1e1e1e]">
        <Smartphone className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15px] font-semibold leading-snug">
          {tr(lang, "Bee's Medical'ni telefon ekraniga qo'shing", "Добавьте Bee's Medical на экран телефона")}
        </b>
        <span className="mt-0.5 block text-[13px] leading-snug text-[#c9c9c2]">
          {tr(lang, 'Botni qidirmasdan bir bosishda oching', 'Открывайте в одно касание, без поиска бота')}
        </span>
        <button
          type="button"
          onClick={add}
          className="mt-2.5 inline-flex h-9 items-center rounded-[12px_12px_12px_3px] bg-primary-400 px-3.5 text-sm font-semibold text-[#1e1e1e] active:scale-[.98]"
        >
          {tr(lang, "Qo'shish", 'Добавить')}
        </button>
      </span>
      <button
        type="button"
        onClick={snooze}
        aria-label={tr(lang, 'Keyinroq', 'Позже')}
        className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-[#9c9c94] active:bg-white/10"
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}
