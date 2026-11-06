'use client';

// ─────────────────────────────────────────────────────────────────────────
// DoctorsDirectory — search + filter (specialty/clinic/region) list of
// doctors, used both as the standalone "Shifokorlar" tab and, scoped to a
// single clinic, inside a clinic's own mini-app (?clinicId=...).
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Building2, ChevronRight, MapPin, Search, Stethoscope } from 'lucide-react';
import { getClinicWebappOverview, getPublicDoctors, getPublicRegions } from '../../../lib/api';

type FilterOption = { id: string; label: string };

export default function DoctorsDirectory({ lang, onBook, filtersOpen: controlledFiltersOpen, onFiltersOpenChange, searchFocusSignal = 0, initialSpecialtyId }: {
  lang: 'UZ' | 'RU';
  initialSpecialtyId?: string;
  onBook: (doctor: any) => void;
  filtersOpen?: boolean;
  onFiltersOpenChange?: (open: boolean) => void;
  searchFocusSignal?: number;
}) {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [query, setQuery] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('query') || '');
  const [specialtyId, setSpecialtyId] = useState(() => initialSpecialtyId || (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('specialtyId') || ''));
  const [clinicId, setClinicId] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('clinicId') || '');
  const scopedClinicId = typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('clinicId') || '';
  const [regionId, setRegionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [localFiltersOpen, setLocalFiltersOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filtersOpen = controlledFiltersOpen ?? localFiltersOpen;
  const setFiltersOpen = onFiltersOpenChange ?? setLocalFiltersOpen;

  useEffect(() => {
    if (searchFocusSignal > 0) searchInputRef.current?.focus();
  }, [searchFocusSignal]);

  useEffect(() => {
    const initData = (window as any).Telegram?.WebApp?.initData || '';
    // Har biri alohida: viloyatlar yuklanmasa ham shifokorlar ko'rinishi kerak.
    const doctorRequest = scopedClinicId && initData
      ? getClinicWebappOverview(scopedClinicId, initData).then((r) => r.data?.doctors || [])
      : getPublicDoctors().then((r) => r.data || []);
    const regionRequest = scopedClinicId && initData ? Promise.resolve([]) : getPublicRegions().then((r) => r.data || []);
    Promise.allSettled([doctorRequest, regionRequest])
      .then(([doctorResult, regionResult]) => {
        setDoctors(doctorResult.status === 'fulfilled' ? doctorResult.value : []);
        setRegions(regionResult.status === 'fulfilled' ? regionResult.value : []);
      })
      .finally(() => setLoading(false));
  }, [scopedClinicId]);

  const regionNames = useMemo(
    () => new Map(regions.map((region) => [region.id, lang === 'UZ' ? region.nameUz : region.nameRu || region.nameUz])),
    [lang, regions],
  );

  const specialties = useMemo<FilterOption[]>(() => {
    const values = new Map<string, string>();
    doctors.forEach((doctor) => {
      if (doctor.specialty?.id) values.set(doctor.specialty.id, lang === 'UZ' ? doctor.specialty.nameUz : doctor.specialty.nameRu || doctor.specialty.nameUz);
    });
    return Array.from(values.entries()).map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [doctors, lang]);

  const clinics = useMemo<FilterOption[]>(() => {
    const values = new Map<string, string>();
    doctors.forEach((doctor) => {
      if (doctor.clinic?.id && (!regionId || doctor.clinic.regionId === regionId)) {
        values.set(doctor.clinic.id, lang === 'UZ' ? doctor.clinic.nameUz : doctor.clinic.nameRu || doctor.clinic.nameUz);
      }
    });
    return Array.from(values.entries()).map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [doctors, lang, regionId]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return doctors.filter((doctor) => {
      const searchable = `${doctor.firstName} ${doctor.lastName} ${doctor.specialty?.nameUz || ''} ${doctor.specialty?.nameRu || ''} ${doctor.clinic?.nameUz || ''} ${doctor.clinic?.nameRu || ''}`.toLowerCase();
      return (!normalizedQuery || searchable.includes(normalizedQuery))
        && (!specialtyId || doctor.specialtyId === specialtyId || doctor.specialty?.id === specialtyId)
        && (!(scopedClinicId || clinicId) || doctor.clinicId === (scopedClinicId || clinicId) || doctor.clinic?.id === (scopedClinicId || clinicId))
        && (!regionId || doctor.clinic?.regionId === regionId);
    });
  }, [clinicId, doctors, query, regionId, scopedClinicId, specialtyId]);

  const clearFilters = () => {
    setQuery('');
    setSpecialtyId('');
    setClinicId(scopedClinicId);
    setRegionId('');
  };

  return (
    <div className="mx-auto max-w-3xl">
      <section className="mb-5 rounded-[20px] border border-[#e8e9ed] bg-[#f8f8fa] p-3 dark:border-[#2c3b55] dark:bg-[#121c2e]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-12 w-full rounded-[15px] border border-[#e1e3e8] bg-white pl-11 pr-4 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#f7b500] focus:ring-4 focus:ring-[#fff7df] dark:border-[#33445f] dark:bg-[#1a2740] dark:text-white dark:placeholder:text-[#8ea0ba] dark:focus:ring-[#f7b500]/15"
            placeholder={lang === 'UZ' ? 'Shifokor yoki klinikani qidiring' : 'Поиск врача или клиники'}
          />
        </div>

        {filtersOpen && (
          <div className="mt-3 grid gap-2 border-t border-[#e5e7eb] pt-3 dark:border-[#2c3b55] sm:grid-cols-3">
            <FilterSelect value={specialtyId} onChange={setSpecialtyId} label={lang === 'UZ' ? 'Mutaxassislik' : 'Специальность'} options={specialties} />
            <FilterSelect value={clinicId} onChange={setClinicId} label={lang === 'UZ' ? 'Klinika' : 'Клиника'} options={clinics} />
            <FilterSelect value={regionId} onChange={(value) => { setRegionId(value); setClinicId(''); }} label={lang === 'UZ' ? 'Viloyat' : 'Регион'} options={regions.map((region) => ({ id: region.id, label: lang === 'UZ' ? region.nameUz : region.nameRu || region.nameUz }))} />
          </div>
        )}
      </section>

      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-600">{loading ? 'Yuklanmoqda...' : `${filtered.length} ta shifokor`}</p>
        {(query || specialtyId || clinicId || regionId) ? (
          <button onClick={clearFilters} className="text-xs font-bold text-primary-700 transition hover:text-primary-800">Tozalash</button>
        ) : null}
      </div>

      <div className="space-y-3">
        {filtered.map((doctor) => {
          const specialty = lang === 'UZ' ? doctor.specialty?.nameUz : doctor.specialty?.nameRu || doctor.specialty?.nameUz;
          const clinic = lang === 'UZ' ? doctor.clinic?.nameUz : doctor.clinic?.nameRu || doctor.clinic?.nameUz;
          const photo = doctor.photoUrl || doctor.photo;
          return (
      <button
              key={doctor.id}
              onClick={() => onBook(doctor)}
              className="group w-full overflow-hidden rounded-[22px] border border-slate-200 bg-white p-3.5 text-left shadow-[0_8px_24px_rgba(15,23,42,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-premium-lg active:scale-[0.99] dark:border-[#2c3b55] dark:bg-[#121c2e]"
            >
              <div className="flex items-center gap-3.5">
                <div className="grid h-[76px] w-[76px] shrink-0 place-items-center overflow-hidden rounded-[18px] bg-primary-50 ring-1 ring-primary-100">
                  {photo ? <img src={photo} alt={`${doctor.firstName} ${doctor.lastName}`} className="h-full w-full object-cover" /> : <Stethoscope className="h-8 w-8 text-primary-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[17px] font-black text-slate-950">{doctor.firstName} {doctor.lastName}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-primary-700 dark:text-[#ffd15c]"><Award className="h-3.5 w-3.5" /> {specialty || 'Mutaxassis'}</p>
                  <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-[#aab8cc]"><Building2 className="h-3.5 w-3.5" /> {clinic || 'Klinika'}{doctor.clinic?.regionId && regionNames.get(doctor.clinic.regionId) ? ` · ${regionNames.get(doctor.clinic.regionId)}` : ''}</p>
                  <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-[#aab8cc]">
                    <span>{doctor.experienceYears || 0}+ yil tajriba</span>
                    <span className="font-black text-slate-950">{doctor.price?.toLocaleString()} so‘m</span>
                  </div>
                </div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold-gradient text-ink-950 shadow-glow transition group-hover:shadow-glow-lg"><ChevronRight className="h-5 w-5" /></span>
              </div>
            </button>
          );
        })}
      </div>

      {!loading && filtered.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-primary-300 bg-primary-50/60 px-5 py-12 text-center">
          <MapPin className="mx-auto h-8 w-8 text-primary-500" />
          <p className="mt-3 font-bold text-slate-900">Shifokor topilmadi</p>
          <p className="mt-1 text-sm text-slate-500">Filterlarni o‘zgartirib qayta urinib ko‘ring.</p>
        </div>
      ) : null}
    </div>
  );
}

function FilterSelect({ value, onChange, label, options }: { value: string; onChange: (value: string) => void; label: string; options: FilterOption[] }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} className="h-11 min-w-0 rounded-[13px] border border-[#e1e3e8] bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-[#f7b500] dark:border-[#33445f] dark:bg-[#1a2740] dark:text-[#dce5f2]">
      <option value="">{label}</option>
      {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select>
  );
}
