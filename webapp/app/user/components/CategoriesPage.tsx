'use client';

// CategoriesPage — barcha mutaxassisliklar (Asosiy sahifadagi "Barchasi").
// Mutaxassisliklar faol shifokorlar ro'yxatidan yig'iladi; bosilganda
// shifokorlar sahifasi shu mutaxassislik bo'yicha saralangan holda ochiladi.

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Search } from 'lucide-react';
import { getPublicDoctors } from '../../../lib/api';

type Lang = 'UZ' | 'RU';
const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);

export function useSpecialties(lang: Lang) {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    getPublicDoctors()
      .then(({ data }) => setDoctors((data || []).filter((d: any) => d.isActive !== false)))
      .catch(() => setDoctors([]))
      .finally(() => setLoading(false));
  }, []);
  const specialties = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    doctors.forEach((doctor) => {
      const s = doctor.specialty;
      const id = s?.id || doctor.specialtyId;
      if (!id || !s) return;
      const name = lang === 'RU' ? s.nameRu || s.nameUz : s.nameUz;
      const item = map.get(id) || { id, name, count: 0 };
      item.count += 1;
      map.set(id, item);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [doctors, lang]);
  return { doctors, specialties, loading };
}

export function SpecialtyMark({ index, className = 'h-9 w-9' }: { index: number; className?: string }) {
  const honey = index % 4 === 0 || index % 4 === 3;
  return <span aria-hidden className={`${className} shrink-0 ${honey ? 'bg-primary-400' : 'bg-[#1e1e1e] dark:bg-slate-100'}`} style={{ borderRadius: index % 2 ? '0 15px 15px 15px' : '15px 15px 15px 0' }} />;
}

export default function CategoriesPage({ lang, onBack, onSelect }: { lang: Lang; onBack: () => void; onSelect: (id: string) => void }) {
  const { specialties, loading } = useSpecialties(lang);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const visible = specialties.filter((s) => !q || s.name.toLowerCase().includes(q));

  return (
    <main className="mx-auto max-w-md px-5 pb-8 pt-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label={tr(lang, 'Orqaga', 'Назад')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1] dark:bg-slate-900"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">{tr(lang, 'Mutaxassisliklar', 'Специальности')}</h1>
      </div>

      <label className="mt-4 flex h-12 items-center gap-2.5 rounded-[16px_16px_16px_5px] bg-[#f4f4f1] px-3.5 text-[#66665f] dark:bg-slate-900">
        <Search className="h-[18px] w-[18px]" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr(lang, 'Mutaxassislikni qidiring', 'Поиск специальности')} className="min-w-0 flex-1 bg-transparent text-[15px] text-[#1e1e1e] outline-none placeholder:text-[#66665f] dark:text-white" />
      </label>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {loading && [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-[18px] bg-[#f4f4f1] dark:bg-slate-900" />)}
        {visible.map((s, i) => (
          <button key={s.id} type="button" onClick={() => onSelect(s.id)} className="flex min-h-[72px] items-center gap-3 rounded-[18px_18px_18px_5px] bg-[#f4f4f1] px-3 py-2.5 text-left active:scale-[.98] dark:bg-slate-900">
            <SpecialtyMark index={i} className="h-[30px] w-[30px]" />
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[15px] font-semibold leading-tight">{s.name}</b>
              <span className="block text-xs text-[#66665f] dark:text-slate-400">{s.count} {tr(lang, 'shifokor', 'врач.')}</span>
            </span>
          </button>
        ))}
      </div>
      {!loading && !visible.length && <p className="mt-10 text-center text-sm text-[#66665f]">{tr(lang, 'Hech narsa topilmadi', 'Ничего не найдено')}</p>}
    </main>
  );
}
