'use client';

// ChildrenPage — "Farzandlarim": farzandlar serverda saqlanadi (barcha
// qurilmalarda ko'rinadi va navbat olishda tanlanadi).

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { addUserChild, deleteUserChild, getUserChildrenMedical } from '../../../lib/api';

type Lang = 'UZ' | 'RU';
const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const LEGACY_KEY = (userId: string) => `children_${userId}`;
const TONES = ['bg-primary-400 text-[#1e1e1e]', 'bg-[#1e1e1e] text-primary-400', 'bg-white text-[#1e1e1e] dark:bg-slate-800 dark:text-white'];

function ageOf(birthDate?: string) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age -= 1;
  return Math.max(age, 0);
}

const emptyForm = { firstName: '', lastName: '', fatherName: '', pnfl: '', birthDate: '' };

export default function ChildrenPage({ user, lang, onBack }: { user: any; lang: Lang; onBack: () => void }) {
  const [kids, setKids] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const { data } = await getUserChildrenMedical(user.id);
      const items = Array.isArray(data?.items) ? data.items : [];
      setKids(items);
      setShowForm(items.length === 0);
      return items;
    } catch {
      setKids([]);
      return null;
    } finally { setLoading(false); }
  }, [user.id]);

  // Avval faqat telefonda saqlangan farzandlarni bir marta serverga ko'chiramiz.
  useEffect(() => {
    (async () => {
      const items = await load();
      if (!items) return;
      try {
        const raw = localStorage.getItem(LEGACY_KEY(user.id));
        const legacy: any[] = raw ? JSON.parse(raw) : [];
        if (!legacy.length) return;
        for (const c of legacy) {
          if (!c?.firstName || !c?.lastName) continue;
          if (items.some((k: any) => k.firstName === c.firstName && k.lastName === c.lastName)) continue;
          await addUserChild(user.id, {
            firstName: c.firstName, lastName: c.lastName,
            ...(c.fatherName ? { fatherName: c.fatherName } : {}),
            ...(/^\d{14}$/.test(c.pnfl || '') ? { pnfl: c.pnfl } : {}),
            ...(/^\d{4}-\d{2}-\d{2}$/.test(c.birthDate || '') ? { birthDate: c.birthDate } : {}),
          }).catch(() => undefined);
        }
        localStorage.removeItem(LEGACY_KEY(user.id));
        await load();
      } catch { /* ignore */ }
    })();
  }, [load, user.id]);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!form.firstName.trim()) e.firstName = tr(lang, 'Ismini kiriting', 'Введите имя');
    if (!form.lastName.trim()) e.lastName = tr(lang, 'Familiyasini kiriting', 'Введите фамилию');
    if (form.pnfl && form.pnfl.length !== 14) e.pnfl = tr(lang, 'JSHSHIR 14 ta raqam', 'ПИНФЛ — 14 цифр');
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await addUserChild(user.id, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        ...(form.fatherName.trim() ? { fatherName: form.fatherName.trim() } : {}),
        ...(form.pnfl ? { pnfl: form.pnfl } : {}),
        ...(form.birthDate ? { birthDate: form.birthDate } : {}),
      });
      toast.success(tr(lang, "Farzand qo'shildi", 'Ребёнок добавлен'), { id: 'kid' });
      setForm(emptyForm);
      setShowForm(false);
      await load();
    } catch (error: any) {
      const m = error?.response?.data?.message;
      toast.error(Array.isArray(m) ? m[0] : m || tr(lang, "Saqlab bo'lmadi", 'Не удалось сохранить'), { id: 'kid' });
    } finally { setSaving(false); }
  };

  const remove = async (kid: any) => {
    if (!window.confirm(tr(lang, `${kid.firstName} o'chirilsinmi?`, `Удалить ${kid.firstName}?`))) return;
    try { await deleteUserChild(user.id, kid.id); await load(); }
    catch { toast.error(tr(lang, "O'chirib bo'lmadi", 'Не удалось удалить'), { id: 'kid' }); }
  };

  const field = (key: keyof typeof form, label: string, props: any = {}) => (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-[#66665f] dark:text-slate-400">{label}</span>
      <input
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: key === 'pnfl' ? e.target.value.replace(/\D/g, '').slice(0, 14) : e.target.value }))}
        className={`h-12 w-full rounded-[14px_14px_14px_4px] border-[1.5px] bg-white px-3.5 text-[16px] outline-none focus:border-[#1e1e1e] dark:bg-slate-900 ${errors[key] ? 'border-[#e5484d]' : 'border-[#ebeae5] dark:border-slate-700'}`}
        {...props}
      />
      {errors[key] && <span className="mt-1 block text-xs text-[#c62828]">{errors[key]}</span>}
    </label>
  );

  return (
    <section className="mx-auto max-w-md px-5 pb-8 pt-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label={tr(lang, 'Orqaga', 'Назад')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1] dark:bg-slate-900"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">{tr(lang, 'Farzandlarim', 'Мои дети')}</h1>
      </div>

      <div className="mt-5 space-y-2.5">
        {loading && [0, 1].map((i) => <div key={i} className="h-[72px] animate-pulse rounded-[20px] bg-[#f4f4f1] dark:bg-slate-900" />)}
        {kids.map((kid, i) => {
          const age = ageOf(kid.birthDate);
          return (
            <div key={kid.id} className="flex items-center gap-3 rounded-[20px_20px_20px_6px] bg-[#f4f4f1] p-3 dark:bg-slate-900">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[16px_16px_16px_4px] text-lg font-bold ${TONES[i % TONES.length]}`}>{kid.firstName?.[0]}</span>
              <span className="min-w-0 flex-1">
                <b className="block truncate font-semibold">{kid.firstName} {kid.lastName}</b>
                <span className="text-[13px] text-[#66665f] dark:text-slate-400">{[age !== null ? `${age} ${tr(lang, 'yosh', 'лет')}` : '', kid.pnfl ? `JSHSHIR ${kid.pnfl.slice(0, 4)}…${kid.pnfl.slice(-3)}` : ''].filter(Boolean).join(' · ') || tr(lang, "Ma'lumot to'ldirilmagan", 'Данные не заполнены')}</span>
              </span>
              <button type="button" onClick={() => void remove(kid)} aria-label={tr(lang, "O'chirish", 'Удалить')} className="grid h-10 w-10 place-items-center rounded-[12px] bg-white text-[#66665f] dark:bg-slate-800"><Trash2 className="h-4 w-4" /></button>
            </div>
          );
        })}
      </div>

      {showForm ? (
        <div className="mt-5 space-y-3 rounded-[22px_22px_22px_6px] border border-[#ebeae5] p-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold">{tr(lang, "Farzand qo'shish", 'Добавить ребёнка')}</h2>
          {field('firstName', tr(lang, 'Ismi', 'Имя'))}
          {field('lastName', tr(lang, 'Familiyasi', 'Фамилия'))}
          {field('fatherName', tr(lang, 'Otasining ismi (ixtiyoriy)', 'Отчество (необязательно)'))}
          {field('birthDate', tr(lang, "Tug'ilgan sana", 'Дата рождения'), { type: 'date', max: new Date().toISOString().slice(0, 10) })}
          {field('pnfl', tr(lang, 'JSHSHIR (ixtiyoriy)', 'ПИНФЛ (необязательно)'), { inputMode: 'numeric', placeholder: '14 ta raqam' })}
          <div className="flex gap-2 pt-1">
            {kids.length > 0 && <button type="button" onClick={() => setShowForm(false)} className="h-12 flex-1 rounded-[14px_14px_14px_4px] bg-[#f4f4f1] font-semibold dark:bg-slate-900">{tr(lang, 'Bekor', 'Отмена')}</button>}
            <button type="button" disabled={saving} onClick={() => void submit()} className="h-12 flex-[2] rounded-[14px_14px_14px_4px] bg-[#1e1e1e] font-semibold text-white disabled:opacity-60 dark:bg-primary-400 dark:text-[#1e1e1e]">{saving ? tr(lang, 'Saqlanmoqda…', 'Сохранение…') : tr(lang, 'Saqlash', 'Сохранить')}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setShowForm(true)} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] border-[1.5px] border-dashed border-[#cfcfc8] font-semibold text-[#66665f] dark:border-slate-700"><Plus className="h-[18px] w-[18px]" />{tr(lang, "Farzand qo'shish", 'Добавить ребёнка')}</button>
      )}
    </section>
  );
}
