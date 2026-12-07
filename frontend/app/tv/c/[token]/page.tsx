'use client';

import { useEffect, useMemo, useState } from 'react';
import { ConnectionBadge, SoundGate, saveTvPath, useBoardStream, useWakeLock } from '../../_lib/hooks';
import { Backdrop, CallOverlay, Message, TopBar, initials, useCallQueue } from '../../_lib/ui';

type Row = { key: string; name: string; specialty: string | null; room: string | null; photo: string | null; current: number };
type ClinicBoard = { kind: 'clinic'; clinic: { name: string; logoUrl: string | null }; doctors: Row[] };
type ClinicEvent = { board: ClinicBoard; number: number | null; doctor: { key: string; name: string; room: string | null } | null };

const PAGE_MS = 12_000;

/** Klinika zali tablosi: barcha shifokorlar va hozirgi raqamlari. Shifokor ko'p bo'lsa — sahifalab aylanadi. */
export default function ClinicTvPage({ params }: { params: { token: string } }) {
  const { active, leaving, push } = useCallQueue();
  const [hot, setHot] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  useWakeLock();

  const { board, status } = useBoardStream<ClinicBoard, ClinicEvent>(`c/${params.token}`, (name, data) => {
    if (name !== 'call' || !data.number || !data.doctor) return;
    push({ number: data.number, room: data.doctor.room, doctorName: data.doctor.name });
    setHot(data.doctor.key);
    // Chaqirilgan shifokor turgan sahifaga o'tamiz
    const idx = data.board.doctors.findIndex((d) => d.key === data.doctor!.key);
    if (idx >= 0) setPage(Math.floor(idx / perPageFor(data.board.doctors.length)));
  });

  useEffect(() => {
    if (status === 'live') saveTvPath(`/c/${params.token}`);
    if (status === 'gone') saveTvPath(null);
  }, [status, params.token]);

  useEffect(() => {
    if (!hot) return;
    const t = setTimeout(() => setHot(null), 12_000);
    return () => clearTimeout(t);
  }, [hot]);

  const doctors = board?.doctors ?? [];
  const perPage = perPageFor(doctors.length);
  const pages = Math.max(1, Math.ceil(doctors.length / perPage));

  useEffect(() => {
    if (pages <= 1) return setPage(0);
    const t = setInterval(() => setPage((p) => (p + 1) % pages), PAGE_MS);
    return () => clearInterval(t);
  }, [pages, hot]);

  const { cols, rows } = useMemo(() => layoutFor(Math.min(doctors.length, perPage)), [doctors.length, perPage]);
  const visible = doctors.slice((page % pages) * perPage, (page % pages) * perPage + perPage);

  if (status === 'gone') {
    return (
      <>
        <Backdrop />
        <div className="tv-layer">
          <TopBar name="Bee's Medical TV" />
          <Message title="Bu ekran uzilgan" text="Klinika paneli orqali qayta ulang. 10 soniyadan keyin ulash kodi chiqadi." />
        </div>
        <Redirect />
      </>
    );
  }

  return (
    <>
      <Backdrop />
      <div className="tv-layer">
        <TopBar name={board?.clinic.name ?? "Bee's Medical"} logoUrl={board?.clinic.logoUrl} />
        {board ? (
          <main className="tv-board">
            <div className="tv-board__title">
              <h1>Jonli navbat</h1>
              <span>Raqamingiz chiqqanda ko‘rsatilgan xonaga kiring</span>
            </div>
            {doctors.length === 0 ? (
              <Message title="Faol shifokorlar yo‘q" />
            ) : (
              <div key={page} className="tv-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
                {visible.map((d) => (
                  <div key={d.key} className={`tv-tile${hot === d.key ? ' is-hot' : ''}`}>
                    {d.photo ? <img className="tv-tile__photo" src={d.photo} alt="" /> : <div className="tv-tile__initials">{initials(d.name)}</div>}
                    <div style={{ minWidth: 0 }}>
                      <div className="tv-tile__name">{d.name}</div>
                      {d.specialty && <div className="tv-tile__meta">{d.specialty}</div>}
                      {d.room && <span className="tv-tile__room">{d.room}-xona</span>}
                    </div>
                    <div className="tv-tile__num">
                      <small>Hozir</small>
                      {d.current > 0 ? <b>№{d.current}</b> : <b className="is-idle">—</b>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {pages > 1 && (
              <div className="tv-dots">
                {Array.from({ length: pages }, (_, i) => (
                  <i key={i} className={i === page % pages ? 'on' : ''} />
                ))}
              </div>
            )}
          </main>
        ) : (
          <Message title="Yuklanmoqda…" />
        )}
      </div>
      <CallOverlay call={active} leaving={leaving} />
      <SoundGate />
      <ConnectionBadge status={status} />
    </>
  );
}

function perPageFor(count: number) {
  return count <= 9 ? 9 : 12;
}

function layoutFor(n: number) {
  if (n <= 1) return { cols: 1, rows: 1 };
  if (n <= 2) return { cols: 2, rows: 1 };
  if (n <= 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  if (n <= 9) return { cols: 3, rows: 3 };
  return { cols: 3, rows: 4 };
}

function Redirect() {
  useEffect(() => {
    const t = setTimeout(() => window.location.replace('/'), 10_000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
