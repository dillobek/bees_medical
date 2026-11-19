'use client';

// ─────────────────────────────────────────────────────────────────────────
// ProfilePage — Profil tabi: foydalanuvchi kartasi, shifokor paneliga
// o'tish, BeCoin hamyoni, farzandlar, bo'limlar va sozlamalar.
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { ArrowLeftRight, Bell, Check, ChevronRight, FileText, FlaskConical, Globe2, Headphones, LogOut, MessageCircle, Moon, Plus, ShieldCheck, Smartphone } from 'lucide-react';
import { useHomeScreen } from './AddToHomeScreen';
import toast from 'react-hot-toast';
import { getMyBeCoinWallet, getUserChildrenMedical } from '../../../lib/api';

type Lang = 'UZ' | 'RU';

interface ProfilePageProps {
  user: any;
  lang: Lang;
  beesPlusActive: boolean;
  onLogout: () => void;
  onNavigate?: (view: string) => void;
  onLanguageChange: (language: Lang) => Promise<void>;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  linkedDoctor?: any;
  onOpenDoctorPanel?: () => void;
}

const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const KID_TONES = ['bg-primary-400 text-[#1e1e1e]', 'bg-[#f4f4f1] text-[#1e1e1e] dark:bg-slate-800 dark:text-white', 'bg-[#1e1e1e] text-primary-400'];

function ageOf(birthDate?: string) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age -= 1;
  return Math.max(age, 0);
}

export default function ProfilePage({ user, lang, beesPlusActive, onLogout, onNavigate, onLanguageChange, theme, onThemeChange, linkedDoctor, onOpenDoctorPanel }: ProfilePageProps) {
  const [saving, setSaving] = useState(false);
  const [push, setPush] = useState(true);
  const [balance, setBalance] = useState<number | null>(null);
  const [kids, setKids] = useState<any[]>([]);

  useEffect(() => {
    getMyBeCoinWallet(user.id).then(({ data }) => setBalance(Number(data?.balance ?? 0))).catch(() => setBalance(null));
    getUserChildrenMedical(user.id).then(({ data }) => setKids(Array.isArray(data?.items) ? data.items : [])).catch(() => setKids([]));
  }, [user.id]);

  const changeLanguage = async (next: Lang) => {
    if (next === lang) return;
    setSaving(true);
    try { await onLanguageChange(next); toast.success(tr(next, "Til o'zgartirildi", 'Язык изменён')); }
    catch { toast.error(tr(lang, "Tilni o'zgartirib bo'lmadi", 'Не удалось изменить язык')); }
    finally { setSaving(false); }
  };

  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Bee’s foydalanuvchisi';
  const initials = name.split(' ').map((part: string) => part[0]).join('').slice(0, 2).toUpperCase();
  const photo = user.telegramPhotoUrl || user.photoUrl || user.photo;
  const go = (view: string) => onNavigate?.(view);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-[18px] px-5 pb-8 pt-4">
      {/* Foydalanuvchi */}
      <div className="flex items-center gap-3.5">
        <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[22px_22px_22px_6px] bg-[#1e1e1e] text-2xl font-bold text-primary-400">
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : initials}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] font-bold leading-tight tracking-[-0.02em]">{name}</h1>
          <p className="text-sm text-[#66665f] dark:text-slate-400">{user.phone || tr(lang, 'Telefon kiritilmagan', 'Телефон не указан')}</p>
        </div>
      </div>

      {/* Shifokor paneliga o'tish */}
      {linkedDoctor && onOpenDoctorPanel && (
        <button type="button" onClick={onOpenDoctorPanel} className="flex items-center gap-3 rounded-[18px_18px_18px_5px] bg-[#1e1e1e] px-3.5 py-3 text-left text-white active:scale-[.99]">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px_12px_12px_3px] bg-primary-400 text-[#1e1e1e]"><StethoscopeIcon /></span>
          <span className="min-w-0 flex-1">
            <b className="block font-semibold">{tr(lang, "Shifokor paneliga o'tish", 'Перейти в панель врача')}</b>
            <span className="block truncate text-[13px] text-[#c9c9c2]">{[linkedDoctor.specialty?.nameUz, linkedDoctor.clinic?.nameUz].filter(Boolean).join(' · ') || tr(lang, 'Shifokor kabinetingiz', 'Ваш кабинет')}</span>
          </span>
          <ArrowLeftRight className="h-[18px] w-[18px]" />
        </button>
      )}

      {/* BeCoin hamyoni */}
      <button type="button" onClick={() => go('becoin')} className="bm-gold relative overflow-hidden rounded-[26px_26px_26px_8px] p-[18px] text-left text-[#1e1e1e]">
        <span aria-hidden className="absolute -bottom-12 -right-8 h-36 w-36 rounded-[72px_72px_72px_0] bg-white/30" />
        <span className="relative block">
          <span className="block text-sm text-[#3d3a2c]">{tr(lang, 'BeCoin hamyoni', 'Кошелёк BeCoin')}</span>
          <span className="mt-0.5 block text-[32px] font-bold leading-[1.1] tracking-[-0.03em]">
            {balance === null ? '—' : balance.toLocaleString('ru-RU')} <span className="text-base font-medium">BeCoin</span>
          </span>
          <span className="mt-3.5 flex gap-2">
            <span className="inline-flex h-[38px] items-center rounded-[12px_12px_12px_3px] bg-[#1e1e1e] px-3.5 text-sm font-semibold text-white">{tr(lang, "To'ldirish", 'Пополнить')}</span>
            <span className="inline-flex h-[38px] items-center rounded-[12px_12px_12px_3px] bg-white/60 px-3.5 text-sm font-semibold">{tr(lang, 'Tarix', 'История')}</span>
          </span>
        </span>
      </button>

      {/* Farzandlar */}
      <section>
        <h2 className="mb-2.5 text-lg font-semibold">{tr(lang, 'Farzandlarim', 'Мои дети')}</h2>
        <div className="bm-scroll-x -mx-5 flex gap-3.5 overflow-x-auto px-5">
          {kids.map((kid, i) => {
            const age = ageOf(kid.birthDate);
            return (
              <button key={kid.id || i} type="button" onClick={() => go('children')} className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-[13px] font-medium">
                <span className={`grid h-16 w-16 place-items-center rounded-[22px_22px_22px_6px] text-xl font-bold ${KID_TONES[i % KID_TONES.length]}`}>{(kid.firstName || '?').charAt(0)}</span>
                <span className="w-full truncate text-center">{kid.firstName}{age !== null ? `, ${age}` : ''}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => go('children')} className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-[13px] font-medium text-[#66665f] dark:text-slate-400">
            <span className="grid h-16 w-16 place-items-center rounded-[22px_22px_22px_6px] border-[1.5px] border-dashed border-[#cfcfc8] dark:border-slate-700"><Plus className="h-[22px] w-[22px]" /></span>
            {tr(lang, "Qo'shish", 'Добавить')}
          </button>
        </div>
      </section>

      {/* Bo'limlar */}
      <Group>
        <Row icon={FileText} label={tr(lang, 'Tashxis va retseptlar', 'Диагнозы и рецепты')} onClick={() => go('diagnoses')} />
        <Row icon={FlaskConical} label={tr(lang, 'Tahlillar', 'Анализы')} onClick={() => go('diagnoses')} />
        <Row icon={MessageCircle} label={tr(lang, 'Shaxsiy chatlar', 'Личные чаты')} onClick={() => go('paidchat')} />
        <Row icon={ShieldCheck} label="Bee's Plus" value={beesPlusActive ? tr(lang, 'Faol', 'Активен') : tr(lang, 'Faol emas', 'Не активен')} onClick={() => go('beesplus')} />
        <Row icon={Headphones} label={tr(lang, 'Yordam markazi', 'Центр поддержки')} value={beesPlusActive ? undefined : 'Plus'} onClick={() => go(beesPlusActive ? 'support' : 'beesplus')} />
      </Group>

      {/* Sozlamalar */}
      <Group>
        <Row icon={Globe2} label={tr(lang, 'Til', 'Язык')}>
          <Seg options={[['UZ', "O'zb"], ['RU', 'Рус']]} value={lang} disabled={saving} onChange={(v) => void changeLanguage(v as Lang)} />
        </Row>
        <Row icon={Moon} label={tr(lang, "Ko'rinish", 'Тема')}>
          <Seg options={[['light', tr(lang, "Yorug'", 'Светлая')], ['dark', tr(lang, 'Tungi', 'Тёмная')]]} value={theme} onChange={(v) => onThemeChange(v as 'light' | 'dark')} />
        </Row>
        <HomeScreenRow lang={lang} />
        <Row icon={Bell} label={tr(lang, 'Bildirishnomalar', 'Уведомления')}>
          <button type="button" role="switch" aria-checked={push} aria-label={tr(lang, 'Bildirishnomalar', 'Уведомления')} onClick={() => setPush((v) => !v)} className={`relative h-7 w-12 shrink-0 rounded-[14px] transition-colors ${push ? 'bg-[#1e1e1e] dark:bg-primary-400' : 'bg-[#cfcfc8] dark:bg-slate-700'}`}>
            <span className={`absolute left-0 top-[3px] h-[22px] w-[22px] rounded-[11px] transition-transform ${push ? 'translate-x-[23px] bg-primary-400 dark:bg-[#1e1e1e]' : 'translate-x-[3px] bg-white'}`} />
          </button>
        </Row>
      </Group>

      <button type="button" onClick={onLogout} className="flex h-12 items-center justify-center gap-2 font-semibold text-[#c62828]">
        <LogOut className="h-[18px] w-[18px]" />{tr(lang, 'Chiqish', 'Выйти')}
      </button>
    </main>
  );
}

/** Profil sozlamalarida: telefon ekraniga qo'shish (qo'shilgan bo'lsa — belgi). */
function HomeScreenRow({ lang }: { lang: Lang }) {
  const { status, canAdd, add } = useHomeScreen();
  if (status === 'added') {
    return (
      <Row icon={Smartphone} label={tr(lang, 'Telefon ekranida', 'На экране телефона')}>
        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2e7d32] dark:text-emerald-400"><Check className="h-4 w-4" />{tr(lang, "Qo'shilgan", 'Добавлено')}</span>
      </Row>
    );
  }
  if (!canAdd) return null;
  return <Row icon={Smartphone} label={tr(lang, "Telefon ekraniga qo'shish", 'Добавить на экран телефона')} onClick={add} />;
}

function Group({ children }: { children: React.ReactNode }) {
  return <div className="overflow-hidden rounded-[22px_22px_22px_6px] bg-[#f4f4f1] dark:bg-slate-900">{children}</div>;
}

function Row({ icon: Icon, label, value, onClick, children }: { icon: any; label: string; value?: string; onClick?: () => void; children?: React.ReactNode }) {
  const inner = (
    <>
      <i className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px_12px_12px_3px] bg-white not-italic dark:bg-slate-800"><Icon className="h-[18px] w-[18px]" /></i>
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{label}</span>
      {value && <small className="text-[13px] text-[#66665f] dark:text-slate-400">{value}</small>}
      {children}
      {onClick && <ChevronRight className="h-[18px] w-[18px] text-[#9c9c94]" />}
    </>
  );
  const cls = 'flex min-h-[58px] w-full items-center gap-3 border-t border-[#e4e3dd] px-3.5 text-left first:border-t-0 dark:border-slate-800';
  return onClick ? <button type="button" onClick={onClick} className={`${cls} active:bg-black/[.03]`}>{inner}</button> : <div className={cls}>{inner}</div>;
}

function Seg({ options, value, onChange, disabled }: { options: [string, string][]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div role="group" className="flex shrink-0 rounded-[11px] bg-white p-[3px] dark:bg-slate-800">
      {options.map(([key, label]) => (
        <button key={key} type="button" disabled={disabled} aria-pressed={value === key} onClick={() => onChange(key)} className={`h-8 rounded-[8px] px-2.5 text-[13px] font-semibold transition disabled:opacity-60 ${value === key ? 'bg-[#1e1e1e] text-white dark:bg-primary-400 dark:text-[#1e1e1e]' : 'text-[#66665f] dark:text-slate-400'}`}>{label}</button>
      ))}
    </div>
  );
}

function StethoscopeIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3v6a4 4 0 0 0 8 0V3" /><path d="M10 13v2a5 5 0 0 0 10 0v-1" /><circle cx="20" cy="12" r="2" /></svg>;
}
