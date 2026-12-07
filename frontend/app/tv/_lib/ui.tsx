'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { announce } from './sound';
import { formatClock, formatDate, useClock } from './hooks';

export function Backdrop() {
  return (
    <>
      <div className="tv-bg" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="tv-hex" aria-hidden />
    </>
  );
}

export function TopBar({ name, logoUrl }: { name: string; logoUrl?: string | null }) {
  const now = useClock();
  return (
    <header className="tv-top">
      <div className="tv-brand">
        {logoUrl ? <img src={logoUrl} alt="" /> : <span className="tv-brand__dot">🐝</span>}
        {name}
      </div>
      <div className="tv-clock">
        <b>{formatClock(now)}</b>
        <span>{formatDate(now)}</span>
      </div>
    </header>
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export type CallInfo = { id: number; number: number; room?: string | null; doctorName?: string | null };

const CALL_MS = 10_000;

/**
 * Chaqiruvlar navbati: har biri ~10 soniya to'liq ekranda ko'rsatiladi va ovozli e'lon qilinadi.
 * Ketma-ket bir nechta chaqiruv kelsa — tartib bilan.
 */
export function useCallQueue() {
  const [queue, setQueue] = useState<CallInfo[]>([]);
  const [leaving, setLeaving] = useState(false);
  const seq = useRef(0);
  const active = queue[0] ?? null;

  const push = useCallback((call: Omit<CallInfo, 'id'>) => {
    seq.current += 1;
    setQueue((q) => [...q.filter((c) => !(c.number === call.number && c.doctorName === call.doctorName)), { ...call, id: seq.current }].slice(-6));
  }, []);

  useEffect(() => {
    if (!active) return;
    setLeaving(false);
    void announce(active.number);
    const leave = setTimeout(() => setLeaving(true), CALL_MS - 600);
    const next = setTimeout(() => setQueue((q) => q.slice(1)), CALL_MS);
    return () => {
      clearTimeout(leave);
      clearTimeout(next);
    };
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return { active, leaving, push };
}

export function CallOverlay({ call, leaving }: { call: CallInfo | null; leaving: boolean }) {
  if (!call) return null;
  return (
    <div key={call.id} className={`tv-call${leaving ? ' is-leaving' : ''}`} role="alert" aria-live="assertive">
      <div className="tv-call__rings" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className="tv-call__body">
        <div className="tv-call__label">Navbat</div>
        <div className="tv-call__number">
          <small>№</small>
          {call.number}
        </div>
        <div className="tv-call__where">
          <span>{call.room ? `${call.room}-xonaga kiring` : 'Iltimos, kiring'}</span>
        </div>
        {call.doctorName && <div className="tv-call__doctor">{call.doctorName}</div>}
      </div>
    </div>
  );
}

export function Message({ title, text }: { title: string; text?: string }) {
  return (
    <div className="tv-message">
      <div>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
    </div>
  );
}
