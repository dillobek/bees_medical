'use client';

// ─────────────────────────────────────────────────────────────────────────
// UserMenu — the patient app's shell after login.
//
// This one component owns navigation for the whole "/user" experience: it
// holds the current screen in `view` and renders one of the sub-pages below
// plus the bottom tab bar. There is no router for these screens on purpose
// (keeps back/forward behavior in sync with Telegram's WebApp BackButton).
//
// Quick map of what's where:
//   - state & effects ............. lines ~30-95   (view, notifications,
//                                    theme, Bee's Plus status, Telegram SDK)
//   - handleNavigate ............... central place that decides what a
//                                    "go to X" request actually does
//                                    (e.g. redirects home->clinic portal
//                                    when inside a clinic mini-app)
//   - per-view render branches ..... one `if (view === '...')` per screen,
//                                    each wrapping its page component with
//                                    the shared page/content classes and
//                                    the bottom nav
//   - default branch ............... the actual home screen (ConceptHome)
//   - BottomNavigation() ........... the 5-tab bar at the bottom
//
// Sub-pages live in this same folder (ConceptHome, BookingFlow,
// ProfilePage, etc.) — this file only decides *which one* is visible.
// ─────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { Bell, Grid2X2, Home, MessageCircle, Search, SlidersHorizontal, Stethoscope, User, X } from 'lucide-react';
import ConceptHome from './ConceptHome';
import BookingFlow from './BookingFlow';
import ProfilePage from './ProfilePage';
import AppointmentsList from './AppointmentsList';
import DiagnosesList from './DiagnosesList';
import ChildrenPage from './ChildrenPage';
import SubscriptionModal from './SubscriptionModal';
import { getActiveDoctorByTelegramId, getClinicDetail, getUserBeesPlusStatus, getUserDiagnoses, getUserNotifications, readUserNotification } from '../../../lib/api';
import BeCoinWallet from './BeCoinWallet';
import SupportCenter from './SupportCenter';
import DoctorsDirectory from './DoctorsDirectory';
import ServicesPage from './ServicesPage';
import PaidChatHub from './PaidChatHub';
import DoctorSubscriptionHub from './DoctorSubscriptionHub';
import ClinicWebappHub from './ClinicWebappHub';

const DoctorWorkspace = dynamic(() => import('../../../features/doctor/DoctorWorkspace'), {
  ssr: false,
  loading: () => <div className="min-h-[var(--tg-viewport-height,100dvh)] bg-[#f2f2f2]" />,
});

type MenuView = 'home' | 'doctors' | 'services' | 'clinicportal' | 'paidchat' | 'doctorsubscription' | 'booking' | 'profile' | 'appointments' | 'diagnoses' | 'children' | 'becoin' | 'support' | 'doctorpanel';

const SEEN_KEY = (userId: string) => `seen_diagnoses_${userId}`;

function getTg(): any {
  if (typeof window !== 'undefined' && (window as any).Telegram?.WebApp) {
    return (window as any).Telegram.WebApp;
  }
  return null;
}

interface UserMenuProps {
  user: any;
  lang: 'UZ' | 'RU';
  onLogout: () => void;
  onLanguageChange: (language: 'UZ' | 'RU') => Promise<void>;
}

export default function UserMenu({ user, lang, onLogout, onLanguageChange }: UserMenuProps) {
  const [view, setView] = useState<MenuView>('home');
  const [returnView, setReturnView] = useState<MenuView>('home');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookingPreset, setBookingPreset] = useState<any>(null);
  const [showSubscription, setShowSubscription] = useState(false);
  const [newDiagnosesCount, setNewDiagnosesCount] = useState(0);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [doctorFiltersOpen, setDoctorFiltersOpen] = useState(false);
  const [doctorSearchFocusSignal, setDoctorSearchFocusSignal] = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [beesPlusActive, setBeesPlusActive] = useState(false);
  const [clinicBrand, setClinicBrand] = useState<any>(null);
  const [clinicId, setClinicId] = useState('');
  const [linkedDoctor, setLinkedDoctor] = useState<any>(null);

  useEffect(() => {
    if (!user.telegramId) {
      setLinkedDoctor(null);
      return;
    }

    let cancelled = false;
    getActiveDoctorByTelegramId(String(user.telegramId))
      .then(({ data }) => {
        if (!cancelled) setLinkedDoctor(data?.doctor || null);
      })
      .catch(() => {
        if (!cancelled) setLinkedDoctor(null);
      });

    return () => { cancelled = true; };
  }, [user.telegramId]);

  const openDoctorPanel = () => setView('doctorpanel');

  // A clinic mini-app is opened as /user?clinicId=... — when present, the
  // "home" tab is replaced by that clinic's own portal instead of Bees'.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('clinicId') || '';
    setClinicId(id);
    if (id) {
      setView('clinicportal');
      getClinicDetail(id).then((r) => setClinicBrand(r.data)).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const requestedView = new URLSearchParams(window.location.search).get('view');
    if (requestedView === 'becoin') setView('becoin');
    if (requestedView === 'doctors') setView('doctors');
  }, []);

  const changeTheme = (next: 'light' | 'dark') => {
    setTheme(next);
    localStorage.setItem('bees-theme', next);
  };

  useEffect(() => {
    const saved = localStorage.getItem('bees-theme');
    if (saved === 'dark') setTheme('dark');
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const loadNotifications = () =>
      getUserNotifications(user.id).then(({ data }) => setNotifications(data || [])).catch(() => undefined);
    void loadNotifications();
    const timer = setInterval(loadNotifications, 30_000);
    return () => clearInterval(timer);
  }, [user.id]);

  useEffect(() => {
    getUserBeesPlusStatus(user.id)
      .then(({ data }) => setBeesPlusActive(Boolean(data?.active)))
      .catch(() => setBeesPlusActive(false));
  }, [user.id, showSubscription]);

  const checkNewDiagnoses = useCallback(async () => {
    try {
      const { data } = await getUserDiagnoses(user.id);
      const seenRaw = localStorage.getItem(SEEN_KEY(user.id));
      const seenIds: string[] = seenRaw ? JSON.parse(seenRaw) : [];
      setNewDiagnosesCount(data.filter((d: any) => !seenIds.includes(d.id)).length);
    } catch {}
  }, [user.id]);

  const markDiagnosesAsSeen = async () => {
    try {
      const { data } = await getUserDiagnoses(user.id);
      localStorage.setItem(SEEN_KEY(user.id), JSON.stringify(data.map((d: any) => d.id)));
      setNewDiagnosesCount(0);
    } catch {}
  };

  useEffect(() => {
    checkNewDiagnoses();
    const interval = setInterval(checkNewDiagnoses, 30_000);
    return () => clearInterval(interval);
  }, [checkNewDiagnoses]);

  const triggerRefresh = () => setRefreshTrigger((prev) => prev + 1);

  // Single funnel for every "go to view X" request from child screens —
  // keeps clinic-mode redirects and per-view side effects (refresh,
  // mark-as-seen) in one place instead of scattered across the app.
  const goBack = useCallback(() => {
    setView(returnView);
    setReturnView(clinicId ? 'clinicportal' : 'home');
  }, [clinicId, returnView]);

  const handleNavigate = (newView: string, rememberCurrent = true) => {
    if (clinicId && (newView === 'home' || newView === 'paidchat' || newView === 'doctorsubscription')) {
      setReturnView('clinicportal');
      setView('clinicportal');
      return;
    }
    if (newView === 'beesplus') {
      setShowSubscription(true);
      return;
    }
    if (newView !== view) setReturnView(rememberCurrent ? view : (clinicId ? 'clinicportal' : 'home'));
    setView(newView as MenuView);
    if (newView !== 'booking') setBookingPreset(null);
    if (newView === 'home' || newView === 'appointments') triggerRefresh();
    if (newView === 'diagnoses') markDiagnosesAsSeen();
  };

  // Sync Telegram's native BackButton with our own view stack.
  useEffect(() => {
    const tg = getTg();
    if (tg && view !== 'home') {
      tg.BackButton.show();
      const handler = () => view === 'doctorpanel' ? setView('profile') : goBack();
      tg.BackButton.onClick(handler);
      return () => {
        tg.BackButton.offClick(handler);
        tg.BackButton.hide();
      };
    }
    if (tg && view === 'home') tg.BackButton.hide();
  }, [goBack, view]);

  useEffect(() => {
    const tg = getTg();
    if (!tg) return;
    tg.ready?.();
    tg.expand?.();
    const updateViewport = () => {
      const height = tg.viewportStableHeight || tg.viewportHeight || window.innerHeight;
      document.documentElement.style.setProperty('--tg-viewport-height', `${height}px`);
    };
    updateViewport();
    tg.onEvent?.('viewportChanged', updateViewport);
    return () => tg.offEvent?.('viewportChanged', updateViewport);
  }, []);

  const pageClass = 'min-h-[var(--tg-viewport-height,100dvh)] overflow-x-hidden bg-white text-slate-950 dark:bg-slate-950 dark:text-slate-100 pb-[calc(5rem+env(safe-area-inset-bottom))]';
  const contentClass = 'animate-telegram-page p-4';

  if (view === 'doctors') return (
    <div className={pageClass}>
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur-xl dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-md items-center px-4 pb-3 pt-4">
          <div className="flex min-w-0 flex-1 items-center"><BrandLogo src={clinicBrand?.logoUrl} alt={clinicBrand?.nameUz} /></div>
          <button type="button" onClick={() => setDoctorSearchFocusSignal((value) => value + 1)} aria-label="Qidirish" className="ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-700 transition active:scale-95 dark:bg-slate-900 dark:text-slate-200"><Search className="h-5 w-5 stroke-[2]" /></button>
          {linkedDoctor && <button type="button" onClick={openDoctorPanel} aria-label="Shifokor boshqaruvi" className="ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-700 transition active:scale-95 dark:bg-slate-900 dark:text-slate-200"><Stethoscope className="h-5 w-5 stroke-[1.8]" /></button>}
          <button type="button" onClick={() => setShowNotifications(true)} aria-label="Bildirishnomalar" className="relative ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-700 transition active:scale-95 dark:bg-slate-900 dark:text-slate-200"><Bell className="h-5 w-5 stroke-[1.8]" />{notifications.some((n) => !n.readAt) && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#f7b500] ring-2 ring-white dark:ring-slate-950" />}</button>
          <button type="button" onClick={() => setDoctorFiltersOpen((value) => !value)} aria-label="Filterlar" aria-pressed={doctorFiltersOpen} className={`ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-95 ${doctorFiltersOpen ? 'bg-[#fff7df] text-[#f7b500]' : 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}><SlidersHorizontal className="h-5 w-5 stroke-[1.8]" /></button>
        </div>
      </header>
      <div className={contentClass}>
        <DoctorsDirectory
          lang={lang}
          filtersOpen={doctorFiltersOpen}
          onFiltersOpenChange={setDoctorFiltersOpen}
          searchFocusSignal={doctorSearchFocusSignal}
          onBook={(doctor) => {
            setBookingPreset({ clinic: doctor.clinic, specialty: doctor.specialty, doctor });
            handleNavigate('booking');
          }}
        />
      </div>
      {showNotifications && <NotificationsSheet notifications={notifications} lang={lang} onClose={() => setShowNotifications(false)} onOpenNotification={async (item) => { if (!item.readAt) { await readUserNotification(user.id, item.id); setNotifications((list) => list.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n))); } }} />}
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'services') return (
    <div className={pageClass}>
      <div className={contentClass}><ServicesPage onNavigate={handleNavigate} clinicMode={Boolean(clinicId)} lang={lang === 'RU' ? 'ru' : 'uz'} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'clinicportal' && clinicId) return (
    <div className={pageClass}>
      <div className={contentClass}>
        <ClinicWebappHub
          clinicId={clinicId}
          onBack={goBack}
          onBook={(doctor) => {
            setBookingPreset({ clinic: doctor.clinic, specialty: doctor.specialty, doctor });
            handleNavigate('booking');
          }}
        />
      </div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'paidchat') return (
    <div className={pageClass}>
      <div className="h-[calc(var(--tg-viewport-height,100dvh)-68px)] overflow-x-hidden overflow-y-auto overscroll-y-contain">
        <PaidChatHub user={user} lang={lang} />
      </div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'doctorsubscription') return (
    <div className={pageClass}>
      <div className={contentClass}><DoctorSubscriptionHub user={user} onBack={goBack} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'doctorpanel') return (
    <DoctorWorkspace telegramOnly onBackToUser={() => setView('profile')} />
  );

  if (view === 'booking') return (
    <div className={pageClass}>
      <div className={contentClass}>
        <BookingFlow
          user={user}
          lang={lang}
          initialSelection={bookingPreset || (clinicBrand ? { clinic: clinicBrand } : null)}
          onBack={() => { setBookingPreset(null); goBack(); triggerRefresh(); }}
        />
      </div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'appointments') return (
    <div className={pageClass}>
      <div className={contentClass}><AppointmentsList user={user} lang={lang} refreshTrigger={refreshTrigger} onBack={goBack} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'diagnoses') return (
    <div className={pageClass}>
      <div className={contentClass}><DiagnosesList user={user} lang={lang} onBack={goBack} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'children') return (
    <div className={pageClass}>
      <div className={contentClass}><ChildrenPage user={user} lang={lang} onBack={goBack} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'profile') return (
    <div className={pageClass}>
      <header className="mx-auto flex max-w-md items-center px-5 pb-3 pt-5">
        <div className="flex flex-1 items-center">
          <BrandLogo src={clinicBrand?.logoUrl} alt={clinicBrand?.nameUz} />
        </div>
        {linkedDoctor && <button type="button" onClick={openDoctorPanel} aria-label="Shifokor boshqaruvi" className="grid h-10 w-10 place-items-center rounded-xl text-slate-700 transition hover:bg-amber-50 dark:text-slate-200 dark:hover:bg-amber-400/10">
          <Stethoscope className="h-5 w-5" />
        </button>}
        <button type="button" onClick={() => setShowNotifications(true)} aria-label="Bildirishnomalar" className="relative grid h-10 w-10 place-items-center">
          <Bell className="h-6 w-6" />
        </button>
      </header>
      <div className={contentClass}>
        <ProfilePage user={user} lang={lang} beesPlusActive={beesPlusActive} theme={theme} onThemeChange={changeTheme} onLogout={onLogout} onNavigate={handleNavigate} onLanguageChange={onLanguageChange} />
      </div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'support') return (
    <div className={pageClass}>
      <div className={contentClass}><SupportCenter user={user} lang={lang} onBack={goBack} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  if (view === 'becoin') return (
    <div className={pageClass}>
      <div className={contentClass}><BeCoinWallet user={user} lang={lang} onBack={goBack} /></div>
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );

  // Default: home screen.
  return (
    <div className={pageClass}>
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur-xl dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-md items-center px-5 pb-3 pt-5">
          <div className="flex flex-1 items-center">
            <BrandLogo src={clinicBrand?.logoUrl} alt={clinicBrand?.nameUz} />
          </div>
          <button type="button" onClick={() => handleNavigate('doctors')} aria-label="Qidirish" className="grid h-10 w-10 place-items-center rounded-full bg-slate-50 text-slate-800 transition active:scale-95 dark:bg-slate-900 dark:text-slate-100">
            <Search className="h-5 w-5 stroke-[2]" />
          </button>
          {linkedDoctor && <button type="button" onClick={openDoctorPanel} aria-label="Shifokor boshqaruvi" className="ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-700 transition active:scale-95 dark:bg-slate-900 dark:text-slate-200">
            <Stethoscope className="h-5 w-5 stroke-[1.8]" />
          </button>}
          <button type="button" onClick={() => setShowNotifications(true)} className="relative ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-700 transition active:scale-95 dark:bg-slate-900 dark:text-slate-200">
            <Bell className="h-5 w-5 stroke-[1.8]" />
            {notifications.some((n) => !n.readAt) && (
              <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-primary-400 ring-2 ring-white dark:ring-slate-950" />
            )}
          </button>
        </div>
      </header>

      <ConceptHome
        user={user}
        lang={lang}
        onNavigate={handleNavigate}
        onDoctorSelect={(doctor) => { setBookingPreset({ clinic: doctor.clinic, specialty: doctor.specialty, doctor }); handleNavigate('booking'); }}
        refreshTrigger={refreshTrigger}
      />

      {showSubscription && <SubscriptionModal user={user} lang={lang} onClose={() => setShowSubscription(false)} />}
      {showNotifications && (
        <NotificationsSheet
          notifications={notifications}
          lang={lang}
          onClose={() => setShowNotifications(false)}
          onOpenNotification={async (item) => {
            if (!item.readAt) {
              await readUserNotification(user.id, item.id);
              setNotifications((list) => list.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)));
            }
          }}
        />
      )}
      <BottomNavigation view={view} setView={(v) => handleNavigate(v, false)} lang={lang} />
    </div>
  );
}

// The source logo image ships with a solid white background baked in, so
// dropping it directly onto the dark theme left a jarring floating white
// rectangle (see screenshot feedback). Wrapping it in a deliberate, tightly
// fitted chip turns that into an intentional "badge" that reads fine on
// both light and dark surfaces instead of looking like a bug.
function BrandLogo({ src, alt }: { src?: string; alt?: string }) {
  return (
    <div className="keep-logo-surface flex h-11 items-center rounded-xl bg-white px-2.5 shadow-sm ring-1 ring-black/5 dark:shadow-none dark:ring-1 dark:ring-white/10">
      <Image src={src || '/bees-medical-logo.png'} alt={alt || "Bee's medical"} width={142} height={91} className="h-7 w-auto object-contain" priority />
    </div>
  );
}

function NotificationsSheet({
  notifications,
  lang,
  onClose,
  onOpenNotification,
}: {
  notifications: any[];
  lang: 'UZ' | 'RU';
  onClose: () => void;
  onOpenNotification: (item: any) => void;
}) {
  const text = lang === 'RU'
    ? { title: 'Уведомления', subtitle: 'Новости и важные сообщения', close: 'Закрыть', empty: 'Уведомлений пока нет', locale: 'ru-RU' }
    : { title: 'Bildirishnomalar', subtitle: 'Yangiliklar va muhim xabarlar', close: 'Yopish', empty: "Bildirishnoma yo'q", locale: 'uz-UZ' };
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-slate-950/45 backdrop-blur-sm sm:items-center sm:justify-center" onClick={onClose}>
      <section
        className="max-h-[80vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-premium-lg dark:bg-slate-900 sm:max-w-md sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black">{text.title}</h2>
            <p className="text-xs text-slate-500">{text.subtitle}</p>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 transition hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={text.close}>
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="space-y-2">
          {notifications.length ? (
            notifications.map((item) => (
              <button
                key={item.id}
                onClick={() => onOpenNotification(item)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  item.readAt
                    ? 'border-slate-200 dark:border-slate-700'
                    : 'border-primary-300 bg-primary-50 dark:bg-primary-400/10'
                }`}
              >
                <b className="block text-sm">{item.title}</b>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.body}</p>
                <span className="mt-2 block text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString(text.locale)}</span>
              </button>
            ))
          ) : (
            <p className="py-12 text-center text-sm text-slate-400">{text.empty}</p>
          )}
        </div>
      </section>
    </div>
  );
}

function BottomNavigation({ view, setView, lang }: { view: MenuView; setView: (v: MenuView) => void; lang: 'UZ' | 'RU' }) {
  const clinicMode = typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('clinicId'));
  const items = [
    { key: 'home' as MenuView, icon: Home, uz: 'Bosh sahifa', ru: 'Главная' },
    { key: 'services' as MenuView, icon: Grid2X2, uz: 'Xizmatlar', ru: 'Услуги' },
    { key: 'doctors' as MenuView, icon: Stethoscope, uz: 'Shifokorlar', ru: 'Врачи' },
    { key: 'paidchat' as MenuView, icon: MessageCircle, uz: 'Shaxsiy', ru: 'Личный' },
    { key: 'profile' as MenuView, icon: User, uz: 'Profil', ru: 'Профиль' },
  ];
  const visibleItems = clinicMode ? items.filter((item) => item.key !== 'paidchat') : items;
  const activeKey: MenuView = view === 'booking' ? 'doctors'
    : view === 'clinicportal' ? 'home'
    : ['appointments', 'diagnoses', 'children', 'support', 'becoin'].includes(view) ? 'profile'
    : view;

  const navigate = (key: MenuView) => {
    if (key === activeKey) return;
    getTg()?.HapticFeedback?.selectionChanged?.();
    setView(key);
  };

  return (
    <nav
      aria-label={lang === 'UZ' ? 'Asosiy menyu' : 'Главное меню'}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95"
    >
      <div className={`mx-auto grid h-[68px] w-full max-w-md ${clinicMode ? 'grid-cols-4' : 'grid-cols-5'} items-stretch px-1`}>
        {visibleItems.map(({ key, icon: Icon, uz, ru }) => {
          const active = activeKey === key;
          return (
            <button
              key={key}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(key)}
              className={`group relative flex min-w-0 touch-manipulation flex-col items-center justify-center gap-0.5 overflow-hidden rounded-2xl px-0.5 outline-none transition-all duration-200 active:scale-[0.96] ${
                active ? 'text-slate-950' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {active && <span className="absolute inset-x-2 top-1.5 h-9 rounded-xl bg-[#fff7df] dark:bg-[#f7b500]/15" aria-hidden="true" />}
              <span className="relative z-10"><Icon className={`h-[22px] w-[22px] ${active ? 'stroke-[2.3] text-[#f7b500]' : 'stroke-[1.7]'}`} /></span>
              <span className={`relative z-10 w-full truncate text-center text-[10px] leading-4 ${active ? 'font-semibold text-[#f7b500]' : 'font-medium'}`}>
                {lang === 'UZ' ? uz : ru}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
