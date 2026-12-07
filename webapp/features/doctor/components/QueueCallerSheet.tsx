import { useCallback, useEffect, useState } from 'react';
import { Megaphone, RotateCcw, X, ChevronRight, QrCode, Copy, Printer, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { callDoctorQueueNumber, callNextDoctorAppointment, getDoctorQueueFollow, getDoctorQueueState, resetDoctorQueue } from '../../../lib/api';

type Booked = { number: number; appointmentId: string; name: string; time: string; status: string; telegram: boolean };
type QueueState = { date: string; max: number; current: number; next: number | null; called: number[]; booked: Booked[]; groupLinked: boolean; followUrl?: string; watchers?: number };
type FollowInfo = { url: string; svg: string; doctorName: string; room: string | null };

/** Chaqiruv natijasini qisqa xabar bilan ko'rsatadi (panelning boshqa joylarida ham ishlatiladi). */
export function reportQueueCall(data: any) {
  const no = data?.queueNumber ? `№${data.queueNumber}` : 'Navbat';
  const sent = data?.sent || {};
  const parts = [sent.group && 'guruhga', sent.recipients ? `${sent.recipients} kishiga bot orqali` : ''].filter(Boolean);
  if (parts.length) toast.success(`${no} chaqirildi — ${parts.join(' va ')} xabar ketdi`);
  else if (!sent.groupLinked) toast(`${no} chaqirildi. Telegram guruh ulanmagan va botda kuzatuvchi yo‘q`, { icon: '⚠️' });
  else toast(`${no} chaqirildi, lekin guruhga xabar yuborilmadi`, { icon: '⚠️' });
}

/**
 * Elektron navbat: 1–100 raqamlar. Tepada "Keyingi navbat" (oxirgi chaqirilgan + 1),
 * pastda istalgan raqamni tanlab chaqirish. Har chaqiruvda bot guruhga va shu raqamdagi bemorga yozadi.
 */
export default function QueueCallerSheet({ doctorId, open, onClose, onCalled }: { doctorId: string; open: boolean; onClose: () => void; onCalled?: () => void }) {
  const [state, setState] = useState<QueueState | null>(null);
  const [busy, setBusy] = useState<number | 'next' | 'reset' | null>(null);
  const [follow, setFollow] = useState<FollowInfo | null>(null);

  const showFollow = async () => {
    if (follow) { setFollow(null); return; }
    try { const { data } = await getDoctorQueueFollow(doctorId); setFollow(data); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'QR kodni olib bo‘lmadi'); }
  };

  const copyFollow = async () => {
    if (!follow) return;
    try { await navigator.clipboard.writeText(follow.url); toast.success('Havola nusxalandi'); }
    catch { toast.error('Nusxalab bo‘lmadi'); }
  };

  const printFollow = () => {
    if (!follow) return;
    const w = window.open('', '_blank');
    if (!w) { toast.error('Chop etish oynasi ochilmadi. Havolani nusxalang'); return; }
    const esc = (v: string) => v.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Jonli navbat</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px;color:#1e1e1e}h1{font-size:34px;margin:0}h2{font-size:22px;font-weight:500;margin:8px 0 24px}.qr{width:340px;margin:0 auto}p{font-size:18px;line-height:1.5}</style></head><body><h1>Jonli navbat</h1><h2>${esc(follow.doctorName)}${follow.room ? ` · ${esc(follow.room)}-xona` : ''}</h2><div class="qr">${follow.svg}</div><p>Telefon kamerasi bilan skanerlang va qo‘lingizdagi navbat raqamini botga yozing.<br>Navbatingiz yaqinlashganda Telegram orqali xabar keladi.</p><p style="font-size:14px;color:#777">${esc(follow.url)}</p></body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const load = useCallback(async () => {
    try { const { data } = await getDoctorQueueState(doctorId); setState(data); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Navbat holatini olib bo‘lmadi'); }
  }, [doctorId]);

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => clearInterval(timer);
  }, [open, load]);

  const afterCall = (data: any) => {
    reportQueueCall(data);
    if (data?.state) setState(data.state);
    onCalled?.();
  };

  const callNumber = async (n: number) => {
    if (busy) return;
    if (state?.called.includes(n) && !confirm(`№${n} avval chaqirilgan. Qayta chaqirilsinmi?`)) return;
    setBusy(n);
    try { const { data } = await callDoctorQueueNumber(doctorId, n); afterCall(data); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Chaqirib bo‘lmadi'); }
    finally { setBusy(null); }
  };

  const callNext = async () => {
    if (busy) return;
    setBusy('next');
    try { const { data } = await callNextDoctorAppointment(doctorId); afterCall(data); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Keyingi navbatni chaqirib bo‘lmadi'); }
    finally { setBusy(null); }
  };

  const reset = async () => {
    if (busy || !confirm('Bugungi tartib 1 dan boshlansinmi? Chaqirilganlar belgisi tozalanadi.')) return;
    setBusy('reset');
    try { const { data } = await resetDoctorQueue(doctorId); setState(data); toast.success('Tartib 1 dan boshlandi'); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Xatolik'); }
    finally { setBusy(null); }
  };

  if (!open) return null;

  const max = state?.max ?? 100;
  const called = new Set(state?.called ?? []);
  const bookedBy = new Map((state?.booked ?? []).map((b) => [b.number, b]));
  const nextBooked = state?.next ? bookedBy.get(state.next) : undefined;
  const currentBooked = state?.current ? bookedBy.get(state.current) : undefined;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label="Online navbat" onClick={(e) => e.stopPropagation()} className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]">
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-lg font-bold text-[#1e1e1e]">Online navbat</h2>
          <button type="button" onClick={onClose} aria-label="Yopish" className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#f4f4f1]"><X className="h-5 w-5" /></button>
        </div>

        <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {/* Hozirgi va keyingi navbat */}
          <div className="rounded-[22px_22px_22px_6px] bg-[#1e1e1e] p-4 text-white">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs text-white/60">Hozirgi navbat</p>
                <p className="text-[40px] font-bold leading-none tabular-nums">{state?.current ? `№${state.current}` : '—'}</p>
                {currentBooked && <p className="mt-1 text-xs text-white/70">{currentBooked.name} · {currentBooked.time}</p>}
              </div>
              <button type="button" onClick={() => void reset()} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white/80 disabled:opacity-50"><RotateCcw className="h-3.5 w-3.5" /> Boshidan</button>
            </div>
            <button
              type="button"
              disabled={!!busy || !state?.next}
              onClick={() => void callNext()}
              className="mt-4 flex h-14 w-full items-center justify-between rounded-2xl bg-primary-400 px-4 text-[#1e1e1e] disabled:opacity-60"
            >
              <span className="flex items-center gap-2 text-base font-bold"><Megaphone className="h-5 w-5" /> {busy === 'next' ? 'Chaqirilmoqda…' : state?.next ? `Keyingi navbat — №${state.next}` : `${max} ta navbat tugadi`}</span>
              {nextBooked ? <span className="truncate text-xs font-semibold opacity-70">{nextBooked.name}</span> : <ChevronRight className="h-5 w-5" />}
            </button>
          </div>

          {state && !state.groupLinked && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Telegram guruh ulanmagan. Ulash: Sozlamalar → Navbat guruhi.</p>
          )}

          {/* Jonli navbat: hamma uchun — bot orqali kuzatish */}
          <div className="mt-3 rounded-2xl border border-[#e8e8e3] p-3">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f4f4f1]"><Users className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#1e1e1e]">Har chaqiruv hammaga boradi</p>
                <p className="text-[11px] leading-snug text-[#66665f]">Guruhga, bugun yozilgan barcha bemorlarga (bot, ilova, klinika — farqi yo‘q) va QR orqali ulanganlarga{state?.watchers ? ` · QR orqali: ${state.watchers} kishi` : ''}.</p>
              </div>
              <button type="button" onClick={() => void showFollow()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#f4f4f1] px-3 text-xs font-semibold"><QrCode className="h-4 w-4" /> QR</button>
            </div>
            {follow && (
              <div className="mt-3 flex flex-col items-center gap-2 border-t border-[#e8e8e3] pt-3 text-center">
                <img src={`data:image/svg+xml;utf8,${encodeURIComponent(follow.svg)}`} alt="Jonli navbat QR kodi" className="h-44 w-44" />
                <p className="text-[11px] text-[#66665f]">Klinikada navbat olganlar skanerlaydi va qo‘lidagi raqamni botga yozadi — navbati yaqinlashganda ogohlantiriladi.</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void copyFollow()} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#f4f4f1] px-3 text-xs font-semibold"><Copy className="h-3.5 w-3.5" /> Havolani nusxalash</button>
                  <button type="button" onClick={printFollow} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1e1e1e] px-3 text-xs font-semibold text-white"><Printer className="h-3.5 w-3.5" /> Chop etish</button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#66665f]">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-primary-400" /> Hozirgi</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Bemor yozilgan</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#d9d9d4]" /> Chaqirilgan</span>
          </div>

          {/* 1–100 raqamlar */}
          <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
              const isCurrent = state?.current === n;
              const isCalled = called.has(n);
              const b = bookedBy.get(n);
              const cls = isCurrent
                ? 'bg-primary-400 text-[#1e1e1e] font-bold'
                : isCalled
                  ? 'bg-[#f4f4f1] text-[#a3a39c]'
                  : b
                    ? 'bg-sky-50 text-sky-800 ring-1 ring-sky-200 font-semibold'
                    : 'bg-white text-[#1e1e1e] ring-1 ring-[#e8e8e3]';
              return (
                <button
                  key={n}
                  type="button"
                  disabled={!!busy}
                  onClick={() => void callNumber(n)}
                  title={b ? `${b.name} · ${b.time}` : `№${n}`}
                  className={`relative h-12 rounded-xl text-[15px] tabular-nums transition active:scale-95 disabled:opacity-60 ${cls}`}
                >
                  {busy === n ? '…' : n}
                  {b?.telegram && !isCalled && !isCurrent && <i className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sky-500" />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-[#a3a39c]">Raqamni bossangiz — “Hozir qabulda: №…” xabari guruhga va kutayotgan hammaga boradi. Navbati kelgan bemorga “Navbatingiz keldi”, 1–2 kishi qolganlarga “tez orada” deb alohida ovozli xabar ketadi.</p>
        </div>
      </div>
    </div>
  );
}
