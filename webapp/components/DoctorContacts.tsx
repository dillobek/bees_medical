'use client';

import { MapPin, Navigation, Phone } from 'lucide-react';

type Lang = 'UZ' | 'RU';
const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);

function openExternal(url: string) {
  const tg = typeof window !== 'undefined' ? (window as any).Telegram?.WebApp : null;
  if (tg?.openLink) tg.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** Bemor shifokorni topib borishi va qo'ng'iroq qilishi uchun aloqa bloki. */
export default function DoctorContacts({ doctor, clinic, lang, dark = false }: { doctor: any; clinic?: any; lang: Lang; dark?: boolean }) {
  const c = clinic || doctor?.clinic || {};
  const address = c.address;
  const loc = String(doctor?.workLocation || '');
  const mapUrl = (/^https?:\/\//i.test(loc) ? loc : '') || (address ? `https://yandex.uz/maps/?text=${encodeURIComponent(`${address}`)}` : '');
  const phones = [
    doctor?.phone ? { label: tr(lang, 'Shifokor', 'Врач'), value: doctor.phone } : null,
    c.phone && c.phone !== doctor?.phone ? { label: tr(lang, 'Klinika', 'Клиника'), value: c.phone } : null,
  ].filter(Boolean) as { label: string; value: string }[];
  if (!phones.length && !address && !mapUrl) return null;

  const box = dark ? 'bg-white/[.08] text-white' : 'bg-[#f4f4f1] text-[#1e1e1e] dark:bg-slate-900 dark:text-white';
  const sub = dark ? 'text-[#bdbdb6]' : 'text-[#66665f] dark:text-slate-400';
  return (
    <div className="space-y-2">
      {(address || c.nameUz) && (
        <div className={`flex items-start gap-3 rounded-[16px_16px_16px_4px] px-3.5 py-3 ${box}`}>
          <MapPin className="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary-400" />
          <span className="min-w-0 flex-1 text-[14px] leading-snug">
            <b className="block font-semibold">{[c.nameUz, doctor?.room ? `${doctor.room}-${tr(lang, 'xona', 'каб.')}` : ''].filter(Boolean).join(' · ')}</b>
            {address && <span className={sub}>{address}</span>}
          </span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {phones.slice(0, 1).map((p) => (
          <a key={p.value} href={`tel:${p.value.replace(/[^\d+]/g, '')}`} className="flex h-12 items-center justify-center gap-2 rounded-[14px_14px_14px_4px] bg-primary-400 text-[15px] font-semibold text-[#1e1e1e] active:scale-[.98]">
            <Phone className="h-[18px] w-[18px]" />{tr(lang, "Qo'ng'iroq", 'Позвонить')}
          </a>
        ))}
        {mapUrl && (
          <button type="button" onClick={() => openExternal(mapUrl)} className={`flex h-12 items-center justify-center gap-2 rounded-[14px_14px_14px_4px] text-[15px] font-semibold active:scale-[.98] ${phones.length ? '' : 'col-span-2'} ${dark ? 'bg-white text-[#1e1e1e]' : 'bg-[#1e1e1e] text-white dark:bg-white dark:text-[#1e1e1e]'}`}>
            <Navigation className="h-[18px] w-[18px]" />{tr(lang, 'Xaritada', 'На карте')}
          </button>
        )}
      </div>
      {phones.length > 0 && (
        <p className={`flex flex-wrap justify-center gap-x-3 gap-y-1 text-center text-[13px] ${sub}`}>
          {phones.map((p) => <a key={p.value} href={`tel:${p.value.replace(/[^\d+]/g, '')}`} className="whitespace-nowrap font-medium underline-offset-2 hover:underline">{p.label}: {p.value}</a>)}
        </p>
      )}
    </div>
  );
}
