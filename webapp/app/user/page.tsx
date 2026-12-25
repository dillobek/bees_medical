'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Script from 'next/script';
import { useAuthStore } from '../../lib/store';
import { authUserWithTelegram, updateUserLanguage } from '../../lib/api';
import RegisterPage from './components/RegisterPage';
import UserMenu from './components/UserMenu';
import GenderOnboarding from './components/GenderOnboarding';
import { ClickCardHost } from '../../components/ClickCardPay';

function getTg(): any {
  if (typeof window !== 'undefined' && (window as any).Telegram?.WebApp) {
    return (window as any).Telegram.WebApp;
  }
  return null;
}

export default function UserPage() {
  const { currentUser, setCurrentUser, clearUser, _hasHydrated } = useAuthStore();
  const [lang, setLang] = useState<'UZ' | 'RU' | null>(null);
  const [tgUser, setTgUser] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const initializing = useRef(false);

  const onSdkLoad = useCallback(() => {
    if (initializing.current) return;
    initializing.current = true;
    const tg = getTg();
    if (tg?.initDataUnsafe?.user) {
      const u = tg.initDataUnsafe.user;
      setTgUser(u);
      tg.expand();
      tg.ready();
      
      if (!currentUser) {
        // Server Telegram imzosini tekshiradi va accessToken qaytaradi.
        authUserWithTelegram(tg.initData || '')
          .then(({ data }: { data: any }) => {
            setCurrentUser(data);
            setLang(data.language === 'RU' ? 'RU' : 'UZ');
            setReady(true);
            initializing.current = false;
          })
          .catch(() => {
            setLang(u.language_code === 'ru' ? 'RU' : 'UZ');
            setReady(true);
            initializing.current = false;
          });
        return;
      } else {
        setLang(currentUser.language === 'RU' ? 'RU' : 'UZ');
      }
    }
    if (!tg?.initDataUnsafe?.user && !currentUser) setLang('UZ');
    setReady(true);
    initializing.current = false;
  }, [currentUser, setCurrentUser]);

  useEffect(() => {
    if (!_hasHydrated) return;
    // Eski versiyadan qolgan tokensiz sessiya — tozalab, qayta kirish.
    if (currentUser && !currentUser.accessToken) {
      clearUser();
      return;
    }
    if (currentUser) {
      setLang(currentUser.language === 'RU' ? 'RU' : 'UZ');
      setReady(true);
      return;
    }
    if (getTg()) onSdkLoad();
  }, [_hasHydrated, currentUser, onSdkLoad, clearUser]);

  const TgScript = (
    <Script 
      src="https://telegram.org/js/telegram-web-app.js" 
      strategy="afterInteractive" 
      onLoad={onSdkLoad} 
      onReady={onSdkLoad}
    />
  );

  // Loading state
  if (!_hasHydrated || !ready) {
    return (
      <>
        {TgScript}
        <div className="min-h-screen flex items-center justify-center bg-white">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-4 border-black border-t-yellow-300 mx-auto" />
            <p className="text-sm text-black mt-3">Bees</p>
          </div>
        </div>
      </>
    );
  }

  // Keep the loading state visible while the language/profile is resolving.
  if (!lang) return <>{TgScript}<LoadingScreen /></>;

  // Registration
  if (!currentUser) {
    return <>{TgScript}<RegisterPage lang={lang} onDone={setCurrentUser} onBack={() => window.history.back()} tgUser={tgUser} /></>;
  }

  if (!currentUser.gender) {
    return <>{TgScript}<GenderOnboarding user={currentUser} lang={lang} onDone={setCurrentUser} /></>;
  }

  // Main menu
  return (
    <>
      {TgScript}
      <ClickCardHost lang={lang} />
      <UserMenu 
        user={{ ...currentUser, telegramPhotoUrl: tgUser?.photo_url }} 
        lang={lang} 
        onLanguageChange={async (language) => {
          const { data } = await updateUserLanguage(currentUser.id, language);
          setCurrentUser({ ...currentUser, ...data, language });
          setLang(language);
        }}
        onLogout={() => { 
          clearUser(); 
        }} 
      />
    </> 
  );
}

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="text-center">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-black border-t-yellow-300 mx-auto" />
        <p className="text-sm text-black mt-3">Bees</p>
      </div>
    </div>
  );
}
