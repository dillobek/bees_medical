'use client';

import { useState } from 'react';
import { ArrowLeftRight, Bell, ChevronRight, Coins, FileText, Globe2, Headphones, LogOut, MessageCircle, Phone, Stethoscope, Sun, User } from 'lucide-react';
import toast from 'react-hot-toast';

interface ProfilePageProps {
  user: any;
  lang: 'UZ' | 'RU';
  beesPlusActive: boolean;
  onLogout: () => void;
  onNavigate?: (view: string) => void;
  onLanguageChange: (language: 'UZ' | 'RU') => Promise<void>;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  linkedDoctor?: any;
  onOpenDoctorPanel?: () => void;
}

export default function ProfilePage({ user, lang, beesPlusActive, onLogout, onNavigate, onLanguageChange, theme, onThemeChange, linkedDoctor, onOpenDoctorPanel }: ProfilePageProps) {
  const [saving, setSaving] = useState(false);
  const [push, setPush] = useState(true);
  const [chat, setChat] = useState(true);
  const [news, setNews] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const text = lang === 'RU' ? {
    account: 'УЧЁТНАЯ ЗАПИСЬ', settings: 'НАСТРОЙКИ', notifications: 'УВЕДОМЛЕНИЯ', more: 'ЕЩЁ',
    myDetails: 'Мои данные', fullName: 'Ф.И.О.', phone: 'Телефон', notEntered: 'Не указано', language: 'Язык',
    wallet: 'Мой кошелёк BeCoin', chats: 'Мои личные чаты', analyses: 'Сохранённые анализы', prescriptions: 'Мои рецепты',
    languageTitle: 'Язык', uzbek: 'Узбекский', russian: 'Русский', theme: 'Оформление', light: 'Светлое', dark: 'Тёмное',
    push: 'Push-уведомления', chatMessages: 'Сообщения чата', promotions: 'Акции и новости', support: "Поддержка Bee's Plus",
    subscriptionNeeded: 'Поддержка доступна с активной подпиской', logout: 'Выйти', languageChanged: 'Язык изменён', languageFailed: 'Не удалось изменить язык',
  } : {
    account: 'HISOB', settings: 'SOZLAMALAR', notifications: 'BILDIRISHNOMALAR', more: 'QO‘SHIMCHA',
    myDetails: "Mening ma'lumotlarim", fullName: 'F.I.Sh.', phone: 'Telefon', notEntered: 'Kiritilmagan', language: 'Til',
    wallet: 'BeCoin hamyonim', chats: 'Shaxsiy chatlarim', analyses: 'Saqlangan tahlillar', prescriptions: 'Retseptlarim',
    languageTitle: 'Til', uzbek: "O‘zbekcha", russian: 'Русский', theme: 'Ko‘rinish', light: 'Yorug‘', dark: 'Tungi',
    push: 'Push bildirishnomalar', chatMessages: 'Chat xabarlari', promotions: 'Aksiya va yangiliklar', support: "Bee's Plus yordam markazi",
    subscriptionNeeded: 'Yordam faol obuna bilan ochiladi', logout: 'Chiqish', languageChanged: "Til o‘zgartirildi", languageFailed: "Tilni o‘zgartirib bo‘lmadi",
  };

  const changeLanguage = async () => {
    setSaving(true);
    try { await onLanguageChange(lang === 'UZ' ? 'RU' : 'UZ'); toast.success(text.languageChanged); }
    catch { toast.error(text.languageFailed); }
    finally { setSaving(false); }
  };

  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Bee’s foydalanuvchisi';
  const initials = name.split(' ').map((part: string) => part[0]).join('').slice(0, 2);
  const profilePhoto = user.telegramPhotoUrl || user.photoUrl || user.photo;

  return (
    <main className="-mx-4 -mb-4 min-h-[calc(var(--tg-viewport-height,100dvh)-9rem)] space-y-5 bg-[#f2f2f7] px-4 pb-7 pt-5 dark:bg-slate-950">
      <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-slate-800">
        <button type="button" onClick={() => setDetailsOpen((value) => !value)} className="flex w-full items-center gap-3 p-4 text-left active:bg-slate-50 dark:active:bg-slate-700">
          <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-gold-gradient text-base font-black text-ink-950">
            {profilePhoto ? <img src={profilePhoto} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : initials}
          </span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[17px]">{name}</b><span className="mt-0.5 block text-sm text-slate-500">{user.phone || text.notEntered}</span></span>
          <ChevronRight className={`h-5 w-5 text-slate-300 transition-transform ${detailsOpen ? 'rotate-90' : ''}`} />
        </button>
        {detailsOpen && <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-700"><InfoRow icon={User} label={text.fullName} value={name} /><InfoRow icon={Phone} label={text.phone} value={user.phone || text.notEntered} /><InfoRow icon={Globe2} label={text.language} value={lang === 'UZ' ? text.uzbek : text.russian} /></div>}
      </section>

      {linkedDoctor && onOpenDoctorPanel && (
        <button type="button" onClick={onOpenDoctorPanel} className="flex w-full items-center gap-3 rounded-[22px_22px_22px_6px] bg-[#1e1e1e] p-4 text-left text-white active:scale-[.99]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px_16px_16px_4px] bg-primary-400 text-[#1e1e1e]"><Stethoscope className="h-6 w-6" /></span>
          <span className="min-w-0 flex-1">
            <b className="block text-[16px] font-semibold">{lang === 'RU' ? 'Перейти в панель врача' : "Shifokor paneliga o'tish"}</b>
            <span className="block truncate text-[13px] text-[#bdbdb6]">{[linkedDoctor.specialty?.nameUz, linkedDoctor.clinic?.nameUz].filter(Boolean).join(' · ') || (lang === 'RU' ? 'Ваш кабинет врача' : 'Shifokor kabinetingiz')}</span>
          </span>
          <ArrowLeftRight className="h-5 w-5 text-primary-400" />
        </button>
      )}

      <SettingsGroup title={text.account}>
        <SettingsRow icon={Coins} color="amber" label={text.wallet} onClick={() => onNavigate?.('becoin')} />
        <SettingsRow icon={MessageCircle} color="green" label={text.chats} onClick={() => onNavigate?.('paidchat')} />
        <SettingsRow icon={FileText} color="blue" label={text.analyses} onClick={() => onNavigate?.('diagnoses')} />
        <SettingsRow icon={Stethoscope} color="red" label={text.prescriptions} onClick={() => onNavigate?.('diagnoses')} />
      </SettingsGroup>

      <SettingsGroup title={text.settings}>
        <SettingsRow icon={Globe2} color="blue" label={text.languageTitle} value={lang === 'UZ' ? text.uzbek : text.russian} disabled={saving} onClick={changeLanguage} />
        <div className="flex min-h-[52px] items-center gap-3 px-4"><IconTile icon={Sun} color="gray" /><span className="flex-1 text-[16px]">{text.theme}</span><div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-700"><button onClick={() => onThemeChange('light')} aria-pressed={theme === 'light'} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${theme === 'light' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white' : 'text-slate-500'}`}>{text.light}</button><button onClick={() => onThemeChange('dark')} aria-pressed={theme === 'dark'} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${theme === 'dark' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white' : 'text-slate-500'}`}>{text.dark}</button></div></div>
      </SettingsGroup>

      <SettingsGroup title={text.notifications}>
        <Toggle icon={Bell} color="red" label={text.push} value={push} onChange={setPush} />
        <Toggle icon={MessageCircle} color="green" label={text.chatMessages} value={chat} onChange={setChat} />
        <Toggle icon={Bell} color="amber" label={text.promotions} value={news} onChange={setNews} />
      </SettingsGroup>

      <SettingsGroup title={text.more}>
        {beesPlusActive ? <SettingsRow icon={Headphones} color="purple" label={text.support} onClick={() => onNavigate?.('support')} /> : <SettingsRow icon={Headphones} color="gray" label={text.subscriptionNeeded} muted />}
        <button type="button" onClick={onLogout} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-red-500 active:bg-red-50 dark:active:bg-red-950/20"><IconTile icon={LogOut} color="red" /><span className="text-[16px]">{text.logout}</span></button>
      </SettingsGroup>
    </main>
  );
}

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) { return <section><h2 className="mb-1.5 px-4 text-[11px] font-semibold tracking-[0.04em] text-slate-500">{title}</h2><div className="overflow-hidden rounded-[15px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-slate-800">{children}</div></section>; }
const tileColors: Record<string, string> = { amber: 'bg-amber-500', green: 'bg-emerald-500', blue: 'bg-blue-500', red: 'bg-rose-500', purple: 'bg-violet-500', gray: 'bg-slate-400' };
function IconTile({ icon: Icon, color }: { icon: any; color: string }) { return <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-white ${tileColors[color] || tileColors.gray}`}><Icon className="h-4 w-4 stroke-[2]" /></span>; }
function SettingsRow({ icon, color, label, value, onClick, disabled = false, muted = false }: { icon: any; color: string; label: string; value?: string; onClick?: () => void; disabled?: boolean; muted?: boolean }) { const content = <><IconTile icon={icon} color={color} /><span className={`min-w-0 flex-1 truncate text-[16px] ${muted ? 'text-slate-400' : ''}`}>{label}</span>{value && <span className="max-w-[34%] truncate text-sm text-slate-400">{value}</span>}{onClick && <ChevronRight className="h-5 w-5 text-slate-300" />}</>; return onClick ? <button type="button" disabled={disabled} onClick={onClick} className="flex min-h-[52px] w-full items-center gap-3 border-b border-slate-100 px-4 text-left last:border-b-0 disabled:opacity-50 active:bg-slate-50 dark:border-slate-700 dark:active:bg-slate-700">{content}</button> : <div className="flex min-h-[52px] items-center gap-3 border-b border-slate-100 px-4 last:border-b-0 dark:border-slate-700">{content}</div>; }
function InfoRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) { return <div className="flex min-h-8 items-center gap-2 text-sm"><Icon className="h-4 w-4 text-slate-400" /><span className="text-slate-500">{label}</span><b className="ml-auto max-w-[60%] truncate text-right font-medium">{value}</b></div>; }
function Toggle({ icon, color, label, value, onChange }: { icon: any; color: string; label: string; value: boolean; onChange: (value: boolean) => void }) { return <button type="button" onClick={() => onChange(!value)} className="flex min-h-[52px] w-full items-center gap-3 border-b border-slate-100 px-4 text-left last:border-b-0 active:bg-slate-50 dark:border-slate-700 dark:active:bg-slate-700"><IconTile icon={icon} color={color} /><span className="flex-1 text-[16px]">{label}</span><span className={`relative h-[31px] w-[51px] rounded-full transition-colors ${value ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}><span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-transform ${value ? 'translate-x-[22px]' : 'translate-x-[2px]'}`} /></span></button>; }
