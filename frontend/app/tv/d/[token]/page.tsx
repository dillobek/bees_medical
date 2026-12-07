'use client';

import { useEffect, useState } from 'react';
import { ConnectionBadge, SoundGate, saveTvPath, useBoardStream, useWakeLock } from '../../_lib/hooks';
import { Backdrop, CallOverlay, Message, TopBar, initials, useCallQueue } from '../../_lib/ui';

type DoctorBoard = {
  kind: 'doctor';
  clinic: { name: string; logoUrl: string | null };
  doctor: { name: string; specialty: string | null; room: string | null; photo: string | null };
  current: number;
  next: number[];
  followQr: string;
};

/** Shifokor eshigi tepasidagi TV: hozirgi navbat, keyingilar, chaqiruv animatsiyasi va ovozi. */
export default function DoctorTvPage({ params }: { params: { token: string } }) {
  const { active, leaving, push } = useCallQueue();
  const [bump, setBump] = useState(0);
  useWakeLock();

  const { board, status } = useBoardStream<DoctorBoard, { board: DoctorBoard; number: number | null }>(`d/${params.token}`, (name, data) => {
    if (name === 'call' && data.number) {
      push({ number: data.number, room: data.board.doctor.room, doctorName: data.board.doctor.name });
      setBump((b) => b + 1);
    }
  });

  // Shu ekran manzilini eslab qolamiz (TV qayta yoqilganda tv.bees.uz o'zi shu yerga olib keladi)
  useEffect(() => {
    if (status === 'live') saveTvPath(`/d/${params.token}`);
    if (status === 'gone') saveTvPath(null);
  }, [status, params.token]);

  if (status === 'gone') {
    return (
      <>
        <Backdrop />
        <div className="tv-layer">
          <TopBar name="Bee's Medical TV" />
          <Message title="Bu ekran uzilgan" text="Shifokor televizorni qayta ulashi kerak. 10 soniyadan keyin ulash kodi chiqadi." />
        </div>
        <Redirect />
      </>
    );
  }

  const d = board?.doctor;
  return (
    <>
      <Backdrop />
      <div className="tv-layer">
        <TopBar name={board?.clinic.name ?? "Bee's Medical"} logoUrl={board?.clinic.logoUrl} />
        {board && d ? (
          <main className="tv-doctor">
            <section className="tv-now">
              <div className="tv-now__label">
                <i /> Hozir qabulda
              </div>
              {board.current > 0 ? (
                <div key={`${board.current}-${bump}`} className={`tv-now__number${bump ? ' is-new' : ''}`}>
                  <small>№</small>
                  {board.current}
                </div>
              ) : (
                <div className="tv-now__idle">Qabul hali boshlanmadi</div>
              )}
              {board.next.length > 0 && (
                <div className="tv-next">
                  Keyingi:
                  {board.next.map((n) => (
                    <b key={n}>{n}</b>
                  ))}
                </div>
              )}
            </section>

            <aside className="tv-side">
              <div className="tv-card tv-doc">
                {d.photo ? <img className="tv-doc__photo" src={d.photo} alt="" /> : <div className="tv-doc__initials">{initials(d.name)}</div>}
                <div>
                  <div className="tv-doc__name">{d.name}</div>
                  {d.specialty && <div className="tv-doc__spec">{d.specialty}</div>}
                </div>
                {d.room && (
                  <div className="tv-doc__room">
                    <b>{d.room}</b>-xona
                  </div>
                )}
              </div>
              <div className="tv-card tv-follow">
                <div className="tv-follow__qr" dangerouslySetInnerHTML={{ __html: board.followQr }} />
                <div className="tv-follow__text">
                  <b>Navbatingizni telefonda kuzating</b>
                  <span>Kamera bilan skanerlang va navbat raqamingizni botga yozing — navbatingiz yaqinlashganda Telegramga xabar keladi.</span>
                </div>
              </div>
            </aside>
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

function Redirect() {
  useEffect(() => {
    const t = setTimeout(() => window.location.replace('/'), 10_000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
