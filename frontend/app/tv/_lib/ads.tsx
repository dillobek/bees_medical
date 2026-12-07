'use client';

import { useEffect, useRef, useState } from 'react';

export type TvAd = { id: string; url: string; type: 'image' | 'video'; duration: number };

const VIDEO_MAX_MS = 5 * 60_000; // video osilib qolsa ham 5 daqiqadan keyin keyingisiga o'tadi

/**
 * Reklama pleyeri.
 *  - mode="loop": ro'yxatni cheksiz aylantiradi (shifokor eshigi ekrani)
 *  - mode="single": `startIndex` dagi bitta reklamani ko'rsatib, onDone chaqiradi (zal tablosi)
 * Video ovozsiz o'ynaydi — navbat e'lonlari bilan aralashmasin.
 * paused=true (chaqiruv paytida) — video to'xtaydi, taymer qotadi.
 */
export function AdPlayer({
  ads,
  mode = 'loop',
  startIndex = 0,
  paused = false,
  onDone,
}: {
  ads: TvAd[];
  mode?: 'loop' | 'single';
  startIndex?: number;
  paused?: boolean;
  onDone?: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const [cycle, setCycle] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const ad = ads.length ? ads[index % ads.length] : null;

  const next = () => {
    if (mode === 'single') return doneRef.current?.();
    setIndex((i) => (i + 1) % Math.max(ads.length, 1));
    setCycle((c) => c + 1);
  };

  // Ro'yxat o'zgarsa (reklama qo'shildi/o'chirildi) — chegaradan chiqmasin
  useEffect(() => {
    if (index >= ads.length) setIndex(0);
  }, [ads.length, index]);

  // Rasm — belgilangan soniya; video — oxirigacha (xavfsizlik uchun maksimal vaqt)
  useEffect(() => {
    if (!ad || paused) return;
    const ms = ad.type === 'image' ? ad.duration * 1000 : VIDEO_MAX_MS;
    const t = setTimeout(next, ms);
    return () => clearTimeout(t);
  }, [ad?.id, cycle, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) v.pause();
    else void v.play().catch(() => undefined);
  }, [paused, ad?.id, cycle]);

  if (!ad) return null;
  return (
    <div className="tv-ad">
      {ad.type === 'image' ? (
        <img key={`${ad.id}-${cycle}`} src={ad.url} alt="" className="tv-ad__media" onError={next} />
      ) : (
        <video
          key={`${ad.id}-${cycle}`}
          ref={videoRef}
          src={ad.url}
          className="tv-ad__media"
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={next}
          onError={next}
        />
      )}
    </div>
  );
}
