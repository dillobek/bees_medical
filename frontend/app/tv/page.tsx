'use client';

import { useEffect, useState } from 'react';
import { saveTvPath, savedTvPath, useWakeLock } from './_lib/hooks';
import { Backdrop, TopBar } from './_lib/ui';

type Pair = { code: string; secret: string; expiresIn: number };

/**
 * tv.bees.uz — televizor birinchi ochilganda: 6 xonali kod.
 * Shifokor (yoki klinika) panelida shu kod kiritilgach, televizor o'z ekraniga o'tadi va uni eslab qoladi.
 */
export default function TvPairPage() {
  const [pair, setPair] = useState<Pair | null>(null);
  const [error, setError] = useState('');
  useWakeLock();

  useEffect(() => {
    const saved = savedTvPath();
    if (saved && /^\/[dc]\/[0-9a-f]{40}$/.test(saved)) {
      window.location.replace(saved);
      return;
    }

    let stopped = false;
    let poll: ReturnType<typeof setTimeout> | null = null;

    const start = async () => {
      try {
        const r = await fetch('/api/tv/pair/start', { method: 'POST', cache: 'no-store' });
        if (!r.ok) throw new Error();
        const data: Pair = await r.json();
        if (stopped) return;
        setPair(data);
        setError('');
        wait(data);
      } catch {
        setError('Server bilan aloqa yo‘q. Qayta urinilmoqda…');
        poll = setTimeout(start, 5000);
      }
    };

    const wait = (data: Pair) => {
      poll = setTimeout(async () => {
        try {
          const r = await fetch(`/api/tv/pair/status?secret=${data.secret}`, { cache: 'no-store' });
          const s = await r.json();
          if (s.status === 'paired' && s.path) {
            saveTvPath(s.path);
            window.location.replace(s.path);
            return;
          }
          if (s.status === 'expired') return void start();
        } catch {
          /* internet yo'q — davom etamiz */
        }
        if (!stopped) wait(data);
      }, 3000);
    };

    void start();
    return () => {
      stopped = true;
      if (poll) clearTimeout(poll);
    };
  }, []);

  const code = pair ? `${pair.code.slice(0, 3)} ${pair.code.slice(3)}` : '··· ···';

  return (
    <>
      <Backdrop />
      <div className="tv-layer">
        <TopBar name="Bee's Medical TV" />
        <section className="tv-pair">
          <div>
            <h1>Televizorni ulang</h1>
            <p>Bu ekranda navbat raqamlari jonli ko‘rsatiladi va ovozli e’lon qilinadi.</p>
            <ol>
              <li>Shifokor paneli → Sozlamalar → “Eshik tepasidagi televizor”</li>
              <li>Yoki klinika paneli → “Zal tablosi” (barcha shifokorlar)</li>
              <li>O‘ngdagi kodni kiriting — ekran o‘zi ochiladi</li>
            </ol>
          </div>
          <div className="tv-code">
            <small>Ulash kodi</small>
            <b>{code}</b>
            <span>{error || 'Kod 10 daqiqa amal qiladi, keyin yangilanadi'}</span>
          </div>
        </section>
      </div>
    </>
  );
}
