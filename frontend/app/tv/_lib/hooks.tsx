'use client';

import { useEffect, useRef, useState } from 'react';
import { soundReady, unlockSound } from './sound';

export const SAVED_PATH_KEY = 'bees_tv_path';

export function saveTvPath(path: string | null) {
  try {
    if (path) localStorage.setItem(SAVED_PATH_KEY, path);
    else localStorage.removeItem(SAVED_PATH_KEY);
  } catch {
    /* localStorage yopiq bo'lishi mumkin */
  }
}

export function savedTvPath(): string | null {
  try {
    return localStorage.getItem(SAVED_PATH_KEY);
  } catch {
    return null;
  }
}

export type StreamStatus = 'connecting' | 'live' | 'offline' | 'gone';

/**
 * TV ekran oqimi (SSE): `snapshot` — to'liq holat, `call`/`reset` — hodisa.
 * Internet uzilsa EventSource o'zi qayta ulanadi; ekran o'chirilgan (token eskirgan) bo'lsa — 'gone'.
 */
export function useBoardStream<B, E extends { board: B }>(
  path: string,
  onEvent: (name: 'call' | 'reset', data: E) => void,
) {
  const [board, setBoard] = useState<B | null>(null);
  const [status, setStatus] = useState<StreamStatus>('connecting');
  const handler = useRef(onEvent);
  handler.current = onEvent;

  useEffect(() => {
    let source: EventSource | null = null;
    let stopped = false;
    let checkTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      source = new EventSource(`/api/tv/${path}/stream`);
      source.addEventListener('snapshot', (e) => {
        setBoard(JSON.parse((e as MessageEvent).data));
        setStatus('live');
      });
      for (const name of ['call', 'reset'] as const) {
        source.addEventListener(name, (e) => {
          const data = JSON.parse((e as MessageEvent).data) as E;
          setBoard(data.board);
          handler.current(name, data);
        });
      }
      source.onopen = () => setStatus('live');
      source.onerror = () => {
        setStatus('offline');
        // Ekran o'chirilganmi yoki shunchaki internet yo'qmi — tekshiramiz
        if (checkTimer) return;
        checkTimer = setTimeout(async () => {
          checkTimer = null;
          try {
            const r = await fetch(`/api/tv/${path}`, { cache: 'no-store' });
            if (r.status === 404 && !stopped) {
              source?.close();
              setStatus('gone');
            }
          } catch {
            /* internet yo'q — EventSource o'zi qayta urinadi */
          }
        }, 2000);
      };
    };
    connect();

    // Har 15 daqiqada yangidan ulanish (zaif TV brauzerlarida osilib qolmaslik uchun)
    const refresh = setInterval(() => {
      source?.close();
      connect();
    }, 15 * 60_000);

    return () => {
      stopped = true;
      clearInterval(refresh);
      if (checkTimer) clearTimeout(checkTimer);
      source?.close();
    };
  }, [path]);

  return { board, status };
}

/**
 * Ekran o'chib qolmasin:
 *  1) Wake Lock API (zamonaviy brauzerlar) — sahifa qayta ko'rinsa yana so'raladi;
 *  2) zaxira: Wake Lock yo'q/rad etilsa — ko'rinmas kichik video tsiklda o'ynaydi
 *     (ko'p TV brauzerlari video o'ynayotganda uxlamaydi).
 * Diqqat: televizorning o'z "uyqu taymeri" / "avto o'chish" sozlamasini bu to'xtata olmaydi.
 */
export function useWakeLock() {
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    let lock: any = null;
    const request = async () => {
      try {
        const api = (navigator as any).wakeLock;
        if (!api) throw new Error('unsupported');
        lock = await api.request('screen');
      } catch {
        setFallback(true);
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && request();
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release?.().catch(() => undefined);
    };
  }, []);
  return fallback;
}

/** Ekranni uyg'oq ushlaydi (Wake Lock + zaxira video). Har bir TV sahifasida bir marta qo'yiladi. */
export function KeepAwake() {
  const fallback = useWakeLock();
  if (!fallback) return null;
  return <video className="tv-keepawake" src="/tv/keepawake.mp4" autoPlay muted loop playsInline aria-hidden />;
}

export function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function formatClock(d: Date | null) {
  if (!d) return '';
  return d.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent' });
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const DAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

export function formatDate(d: Date | null) {
  if (!d) return '';
  const t = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Tashkent' }));
  return `${DAYS[t.getDay()]}, ${t.getDate()}-${MONTHS[t.getMonth()]}`;
}

/**
 * Ovozni yoqish: brauzerlar bir marta bosilmaguncha ovozni bloklaydi.
 * Pultdagi istalgan tugma (OK) yoki ekranga bosish — ovoz ochiladi va to'liq ekranga o'tadi.
 */
export function SoundGate() {
  const [ready, setReady] = useState(true);

  useEffect(() => {
    const check = () => setReady(soundReady());
    void unlockSound().then(check); // kiosk-brauzerda o'zi ochiladi
    const onInteract = async () => {
      await unlockSound();
      check();
      try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      } catch {
        /* to'liq ekran ruxsat etilmadi */
      }
    };
    window.addEventListener('keydown', onInteract);
    window.addEventListener('pointerdown', onInteract);
    const t = setInterval(check, 3000);
    return () => {
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('pointerdown', onInteract);
      clearInterval(t);
    };
  }, []);

  if (ready) return null;
  return (
    <div className="tv-soundgate">
      <span className="tv-soundgate__icon">🔊</span>
      Ovozni yoqish uchun pultdagi <b>OK</b> tugmasini bosing
    </div>
  );
}

export function ConnectionBadge({ status }: { status: StreamStatus }) {
  if (status === 'live') return null;
  return <div className="tv-offline">{status === 'connecting' ? 'Ulanmoqda…' : 'Internet aloqasi tiklanmoqda…'}</div>;
}
