'use client';

import { useState, useEffect } from 'react';
import { ChevronLeft, Baby, Plus, Trash2, User, CreditCard, Phone, Hash, ChevronDown, ChevronUp } from 'lucide-react';
import { getUserChildrenMedical } from '../../../lib/api';

interface Child {
  id: string;
  firstName: string;
  lastName: string;
  fatherName: string;
  pnfl: string;
  birthDate?: string;
  clinic?: { nameUz?: string; nameRu?: string };
  plan?: { nameUz?: string; nameRu?: string };
  requestStatus?: string;
  medicalCheckPassed?: boolean | null;
  medicalCheckAt?: string;
  medicalComment?: string;
  height?: number;
  weight?: number;
  bodyMassIndex?: number;
  bloodTest?: string;
  bloodBiochemicalTest?: string;
  rw?: string;
  hiv?: string;
  hepatitis?: string;
  dentalCondition?: string;
  diseaseHistory?: string;
}

interface ChildrenPageProps {
  user: any;
  lang: 'UZ' | 'RU';
  onBack: () => void;
}

const CHILDREN_KEY = (userId: string) => `children_${userId}`;

const t = (lang: 'UZ' | 'RU', uz: string, ru: string) => (lang === 'UZ' ? uz : ru);

export default function ChildrenPage({ user, lang, onBack }: ChildrenPageProps) {
  const [children, setChildren] = useState<Child[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiLoaded, setApiLoaded] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    fatherName: '',
    pnfl: '',
    birthDate: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const { data } = await getUserChildrenMedical(user.id);
        if (!cancelled) {
          setChildren(Array.isArray(data?.items) ? data.items : []);
          setApiLoaded(true);
        }
      } catch {
        try {
          const raw = localStorage.getItem(CHILDREN_KEY(user.id));
          if (raw && !cancelled) setChildren(JSON.parse(raw));
        } catch {}
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [user.id]);

  const save = (updated: Child[]) => {
    setChildren(updated);
    localStorage.setItem(CHILDREN_KEY(user.id), JSON.stringify(updated));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.firstName.trim()) e.firstName = t(lang, 'Ism kiritilmagan', 'Имя не введено');
    if (!form.lastName.trim()) e.lastName = t(lang, 'Familiya kiritilmagan', 'Фамилия не введена');
    if (!form.fatherName.trim()) e.fatherName = t(lang, "Otasining ismi kiritilmagan", 'Отчество не введено');
    if (!form.pnfl.trim() || form.pnfl.length !== 14)
      e.pnfl = t(lang, "PNFL 14 ta raqamdan iborat bo'lishi kerak", 'ПНФЛ должен состоять из 14 цифр');
    return e;
  };

  const addChild = () => {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }

    const child: Child = {
      id: Date.now().toString(),
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      fatherName: form.fatherName.trim(),
      pnfl: form.pnfl.trim(),
      birthDate: form.birthDate,
    };
    save([...children, child]);
    setForm({ firstName: '', lastName: '', fatherName: '', pnfl: '', birthDate: '' });
    setErrors({});
    setShowForm(false);
  };

  const removeChild = (id: string) => {
    if (!confirm(t(lang, "O'chirilsinmi?", 'Удалить?'))) return;
    save(children.filter(c => c.id !== id));
  };

  const handlePnfl = (val: string) => {
    const v = val.replace(/\D/g, '').slice(0, 14);
    setForm(f => ({ ...f, pnfl: v }));
  };

  return (
    <div className="mx-auto sm:px-0 md:px-[50px] lg:px-[150px] xl:px-[250px]">
      {/* Header */}
      <button
        onClick={onBack}
        className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[17px] font-medium text-[#f7b500] transition active:bg-[#fff7df]"
      >
        <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
        <span className="text-sm font-medium">{t(lang, 'Orqaga', 'Назад')}</span>
      </button>

      <div className="flex items-center justify-between mb-5">
        <h2 className="text-base md:text-xl font-bold flex items-center gap-2">
          <Baby className="w-5 h-5 md:w-6 md:h-6 text-pink-500" />
          {t(lang, 'Farzandlarim', 'Мои дети')}
        </h2>
        <button
          onClick={() => { setShowForm(true); setErrors({}); }}
          className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs md:text-sm font-semibold px-3 py-2 rounded-xl transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {t(lang, "Qo'shish", 'Добавить')}
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div className="bg-white rounded-2xl border border-blue-100 p-4 md:p-5 mb-4 shadow-sm">
          <h3 className="font-bold text-gray-800 text-sm md:text-base mb-4">
            {t(lang, "Yangi farzand ma'lumotlari", 'Данные нового ребёнка')}
          </h3>

          <div className="space-y-3">
            {/* Last name */}
            <div>
              <label className="block text-xs text-gray-500 mb-1">{t(lang, 'Familiya', 'Фамилия')}</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={form.lastName}
                  onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))}
                  placeholder={t(lang, 'Familiya', 'Фамилия')}
                  className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm outline-none transition ${errors.lastName ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white'}`}
                />
              </div>
              {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName}</p>}
            </div>

            {/* First name */}
            <div>
              <label className="block text-xs text-gray-500 mb-1">{t(lang, 'Ism', 'Имя')}</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={form.firstName}
                  onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))}
                  placeholder={t(lang, 'Ism', 'Имя')}
                  className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm outline-none transition ${errors.firstName ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white'}`}
                />
              </div>
              {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName}</p>}
            </div>

            {/* Father name */}
            <div>
              <label className="block text-xs text-gray-500 mb-1">{t(lang, "Otasining ismi", 'Отчество')}</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={form.fatherName}
                  onChange={e => setForm(f => ({ ...f, fatherName: e.target.value }))}
                  placeholder={t(lang, "Otasining ismi", 'Отчество')}
                  className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm outline-none transition ${errors.fatherName ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white'}`}
                />
              </div>
              {errors.fatherName && <p className="text-red-500 text-xs mt-1">{errors.fatherName}</p>}
            </div>

            {/* PNFL */}
            <div>
              <label className="block text-xs text-gray-500 mb-1">ПНФЛ / PNFL</label>
              <div className="relative">
                <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={form.pnfl}
                  onChange={e => handlePnfl(e.target.value)}
                  placeholder="14 ta raqam"
                  inputMode="numeric"
                  minLength={14}
                  maxLength={14}
                  pattern="[0-9]{14}"
                  className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm outline-none transition font-mono tracking-wider ${errors.pnfl ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white'}`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                  {form.pnfl.length}/14
                </span>
              </div>
              {errors.pnfl && <p className="text-red-500 text-xs mt-1">{errors.pnfl}</p>}
            </div>

            {/* Birth date (optional) */}
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                {t(lang, "Tug'ilgan sana (ixtiyoriy)", 'Дата рождения (необязательно)')}
              </label>
              <input
                type="date"
                value={form.birthDate}
                onChange={e => setForm(f => ({ ...f, birthDate: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white text-sm outline-none transition"
              />
            </div>
          </div>

          <div className="flex gap-3 mt-4">
            <button
              onClick={() => { setShowForm(false); setErrors({}); }}
              className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-600 hover:bg-gray-50 transition text-sm font-medium"
            >
              {t(lang, 'Bekor qilish', 'Отмена')}
            </button>
            <button
              onClick={addChild}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition text-sm font-semibold shadow-sm"
            >
              {t(lang, "Saqlash", 'Сохранить')}
            </button>
          </div>
        </div>
      )}

      {/* Children list */}
      <div className="space-y-3">
        {children.map((child) => (
          <div key={child.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <button
              className="w-full flex items-center justify-between p-4 text-left"
              onClick={() => setExpandedId(expandedId === child.id ? null : child.id)}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-pink-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Baby className="w-5 h-5 text-pink-500" />
                </div>
                <div>
                  <div className="font-bold text-gray-800 text-sm md:text-base">
                    {child.lastName} {child.firstName}
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">{child.fatherName}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={(e) => { e.stopPropagation(); removeChild(child.id); }}
                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                {expandedId === child.id
                  ? <ChevronUp className="w-4 h-4 text-gray-400" />
                  : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </div>
            </button>

            {expandedId === child.id && (
              <div className="px-4 pb-4 space-y-2 border-t border-gray-50 pt-3">
                {child.clinic && (
                  <div className="text-sm text-gray-600">
                    <span className="text-gray-400 text-xs">Klinika:</span>{' '}
                    <span className="font-medium">{child.clinic.nameUz || child.clinic.nameRu}</span>
                  </div>
                )}
                {child.plan && (
                  <div className="text-sm text-gray-600">
                    <span className="text-gray-400 text-xs">Paket:</span>{' '}
                    <span className="font-medium">{child.plan.nameUz || child.plan.nameRu}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Hash className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                  <span className="text-gray-400 text-xs">PNFL:</span>
                  <span className="font-mono font-medium">{child.pnfl}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1 text-xs">
                  <span className={`rounded-full px-2.5 py-1 font-semibold ${
                    child.medicalCheckPassed === true
                      ? 'bg-emerald-100 text-emerald-700'
                      : child.medicalCheckPassed === false
                      ? 'bg-red-100 text-red-700'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {child.medicalCheckPassed === true
                      ? t(lang, "Ko'rikdan o'tdi", 'Осмотр пройден')
                      : child.medicalCheckPassed === false
                      ? t(lang, "Ko'rikdan o'tmadi", 'Осмотр не пройден')
                      : t(lang, "Ko'rik kutilmoqda", 'Ожидает осмотра')}
                  </span>
                  {child.medicalCheckAt && (
                    <span className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-600">
                      {new Date(child.medicalCheckAt).toLocaleString()}
                    </span>
                  )}
                </div>
                {(child.height || child.weight || child.bodyMassIndex) && (
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
                    <div className="rounded-xl bg-gray-50 p-2"><p className="text-gray-400">Bo'y</p><p className="font-bold">{child.height || '-'}</p></div>
                    <div className="rounded-xl bg-gray-50 p-2"><p className="text-gray-400">Vazn</p><p className="font-bold">{child.weight || '-'}</p></div>
                    <div className="rounded-xl bg-gray-50 p-2"><p className="text-gray-400">BMI</p><p className="font-bold">{child.bodyMassIndex || '-'}</p></div>
                  </div>
                )}
                {[
                  ['Qon tahlili', child.bloodTest],
                  ['Biokimyo', child.bloodBiochemicalTest],
                  ['RW', child.rw],
                  ['HIV', child.hiv],
                  ['Gepatit', child.hepatitis],
                  ['Tish holati', child.dentalCondition],
                  ['Kasallik tarixi', child.diseaseHistory],
                  ['Izoh', child.medicalComment],
                ].filter(([, value]) => value).map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-blue-50 p-2 text-xs text-blue-900">
                    <span className="font-bold">{label}:</span> {value}
                  </div>
                ))}
                {child.birthDate && (
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <span className="text-gray-400 text-xs">{t(lang, "Tug'ilgan sana:", 'Дата рождения:')} </span>
                    <span className="font-medium">{child.birthDate}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {children.length === 0 && !showForm && (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-pink-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
              <Baby className="w-8 h-8 text-pink-300" />
            </div>
            <p className="text-gray-400 text-sm">
              {loading
                ? t(lang, "Farzandlar yuklanmoqda...", 'Дети загружаются...')
                : apiLoaded
                ? t(lang, "Farzandlar tahlili topilmadi", 'Анализы детей не найдены')
                : t(lang, "Farzandlar qo'shilmagan", 'Дети не добавлены')}
            </p>
            <button
              onClick={() => setShowForm(true)}
              className="mt-3 text-blue-600 text-sm font-medium hover:text-blue-800"
            >
              {t(lang, "+ Farzand qo'shish", '+ Добавить ребёнка')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
