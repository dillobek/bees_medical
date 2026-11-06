"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "../../lib/store";
import { getDoctor, getDoctorsByClinic, loginDoctorWithTelegram } from "../../lib/api";
import {
  ClipboardList, UserPlus, CalendarDays, Umbrella, Settings, Phone, Users, MessageCircle, FileText, Bot,
  UserRound, MessagesSquare, BadgeDollarSign, History, DoorOpen,
} from "lucide-react";
import PanelShell, { BeesMark, type PanelNavGroup } from "../../components/panel/PanelShell";
import DoctorLogin from "./components/DoctorLogin";
import AppointmentsTab from "./components/AppointmentsTab";
import AddPatientTab from "./components/AddPatientTab";
import ScheduleTab from "./components/ScheduleTab";
import TimeOffTab from "./components/TimeOffTab";
import SettingsTab from "./components/SettingsTab";
import SubscriptionsTab from "./components/SubscriptionsTab";
import ConsultationsTab from "./components/ConsultationsTab";
import DoctorQuestionsTab from "./components/DoctorQuestionsTab";
import PrescriptionsTab from "./components/PrescriptionsTab";
import JarvisTab from "./components/JarvisTab";
import PaidServicesTab from "./components/PaidServicesTab";
import MedicalHistoryTab from "./components/MedicalHistoryTab";
import MobileDoctorShell from "./MobileDoctorShell";

type DTab = "appointments" | "medicalHistory" | "jarvis" | "prescriptions" | "questions" | "consultations" | "subscriptions" | "paidServices" | "addPatient" | "schedule" | "timeoff" | "settings";

interface DoctorPageProps {
  domainHint?: string;
  onBackToUser?: () => void;
  telegramOnly?: boolean;
}

export default function DoctorPage({ domainHint, onBackToUser, telegramOnly = false }: DoctorPageProps) {
  const router = useRouter();
  const { doctorUser, setDoctorUser, updateDoctorUser, clearDoctor, _hasHydrated } = useAuthStore();
  const [tab, setTab] = useState<DTab>("appointments");

  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "");
    if (fromHash) setTab(fromHash as DTab);
  }, []);
  const changeTab = (next: DTab) => {
    setTab(next);
    try { window.history.replaceState(null, "", `#${next}`); } catch { /* ignore */ }
  };
  const syncKeyRef = useRef("");
  const telegramLoginStartedRef = useRef(false);
  const [telegramAuthState, setTelegramAuthState] = useState<'loading' | 'ready' | 'error'>(telegramOnly ? 'loading' : 'ready');
  const [telegramAuthError, setTelegramAuthError] = useState('');

  useEffect(() => {
    if (!telegramOnly || telegramLoginStartedRef.current) return;
    telegramLoginStartedRef.current = true;
    const initData = (window as any).Telegram?.WebApp?.initData;
    if (!initData) {
      setTelegramAuthError('Telegram WebApp sessiyasi topilmadi. Iltimos, bot ichidan qayta oching.');
      setTelegramAuthState('error');
      return;
    }

    let cancelled = false;
    loginDoctorWithTelegram(initData)
      .then(({ data }) => {
        if (cancelled) return;
        setDoctorUser(data);
        setTelegramAuthState('ready');
      })
      .catch((error: any) => {
        if (cancelled) return;
        setTelegramAuthError(error?.response?.data?.message || 'Shifokor kabinetini ochib bo‘lmadi');
        setTelegramAuthState('error');
      });

    return () => { cancelled = true; };
  }, [setDoctorUser, telegramOnly]);

  useEffect(() => {
    if (!doctorUser) return;
    const syncKey = [doctorUser.doctorId || "", doctorUser.id || "", doctorUser.clinicId || "", doctorUser.phone || ""].join("|");
    if (syncKeyRef.current === syncKey) return;
    syncKeyRef.current = syncKey;
    let cancelled = false;
    const sync = async () => {
      const ids = [doctorUser.doctorId, doctorUser.id].filter(Boolean);
      for (const id of ids) {
        try { const { data } = await getDoctor(id); if (!cancelled && data) updateDoctorUser(data); return; } catch {}
      }
      if (!doctorUser.clinicId) return;
      try {
        const { data } = await getDoctorsByClinic(doctorUser.clinicId);
        const match = (data || []).find((d: any) => d.phone === doctorUser.phone || (d.firstName === doctorUser.firstName && d.lastName === doctorUser.lastName));
        if (!match) return;
        const { data: full } = await getDoctor(match.id);
        if (!cancelled && full) updateDoctorUser(full);
      } catch {}
    };
    sync();
    return () => { cancelled = true; };
  }, [doctorUser, updateDoctorUser]);

  if (!_hasHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-4">
          <BeesMark className="h-11 w-10 animate-pulse" body="#171613" />
          <p className="text-sm text-ink-400">Kabinet ochilmoqda…</p>
        </div>
      </div>
    );
  }

  if (telegramOnly && telegramAuthState !== 'ready') {
    return <TelegramWebAppLogin loading={telegramAuthState === 'loading'} error={telegramAuthError} onBack={onBackToUser} />;
  }

  if (!doctorUser) {
    return <DoctorLogin onLogin={(d) => setDoctorUser(d)} onBack={() => onBackToUser ? onBackToUser() : router.push("/")} domainHint={domainHint} />;
  }

  const personalSubscriptionsEnabled = doctorUser.personalSubscriptionEnabled && doctorUser.personalSubscriptionApplicationStatus === "APPROVED";
  const openUserWebapp = () => {
    if (onBackToUser) {
      onBackToUser();
      return;
    }
    window.location.assign("https://web.bees.uz/user");
  };
  const groups: PanelNavGroup<DTab>[] = [
    { label: "Navbatlar", items: [
      { key: "appointments", label: "Navbatlar", icon: ClipboardList, description: "Kunlik navbatlaringiz: qabul qiling, yakunlang va retsept yozing." },
    ] },
    { label: "Bemorlar", icon: Users, items: [
      { key: "addPatient", label: "Bemor qo‘shish", icon: UserPlus, description: "Yangi bemorni qo‘lda navbatga qo‘shing." },
      { key: "medicalHistory", label: "Kasallik tarixi", icon: History, description: "JSHSHIR yoki F.I.O bo‘yicha bemorning umumiy kasallik tarixini ko‘ring." },
      { key: "prescriptions", label: "Retseptlarim", icon: FileText, description: "Elektron retsept yozing, bemorga PDF yuboring yoki chop eting." },
    ] },
    { label: "Muloqot", icon: MessageCircle, items: [
      { key: "questions", label: "Bepul savollar", icon: MessageCircle, description: "Bemorlarning bepul savollariga javob bering." },
      ...(doctorUser.paidChatEnabled ? [{ key: "consultations" as DTab, label: "Pullik chat", icon: MessagesSquare, description: "Obuna bo‘lgan bemorlar bilan shaxsiy chat." }] : []),
      ...(personalSubscriptionsEnabled ? [{ key: "subscriptions" as DTab, label: "Shaxsiy obunalar", icon: Users, description: "Sizga obuna bo‘lgan bemorlar ro‘yxati." }] : []),
      { key: "paidServices", label: "Pullik xizmatlar", icon: BadgeDollarSign, description: "Pullik chat va shaxsiy oylik obunani boshqaring." },
    ] },
    { label: "Jarvis AI", items: [
      { key: "jarvis", label: "Jarvis AI", icon: Bot, description: "Shaxsiy AI yordamchi, integratsiyalar va avtomatik vazifalar." },
    ] },
    { label: "Ish tartibi", icon: CalendarDays, items: [
      { key: "schedule", label: "Ish jadvali", icon: CalendarDays, description: "Haftalik ish kunlari va soatlaringizni belgilang." },
      { key: "timeoff", label: "Dam olish kunlari", icon: Umbrella, description: "Bu kunlarda bemorlar sizga navbat ola olmaydi." },
    ] },
    { label: "Sozlamalar", items: [
      { key: "settings", label: "Sozlamalar", icon: Settings, description: "Qabul narxi, davomiyligi va profil ma’lumotlari." },
    ] },
  ];
  const allKeys = groups.flatMap((group) => group.items.map((item) => item.key));
  const activeTab: DTab = allKeys.includes(tab) ? tab : "appointments";

  // Telegram Mini App ichida — mobil qobiq (Bugun · Muloqot · Jadval · Ko'proq).
  if (telegramOnly) {
    return (
      <MobileDoctorShell
        doctor={doctorUser}
        tab={activeTab}
        onTab={changeTab}
        onBackToUser={openUserWebapp}
        onLogout={clearDoctor}
        paidChatEnabled={Boolean(doctorUser.paidChatEnabled)}
        subscriptionsEnabled={Boolean(personalSubscriptionsEnabled)}
      />
    );
  }
  const doctorName = `${doctorUser.firstName || ""} ${doctorUser.lastName || ""}`.trim() || "Shifokor";

  return (
    <PanelShell<DTab>
      roleLabel="Shifokor kabineti"
      groups={groups}
      active={activeTab}
      onSelect={changeTab}
      onLogout={clearDoctor}
      user={{ name: doctorName, subtitle: doctorUser.specialty?.nameUz || "Shifokor", avatarUrl: doctorUser.photoUrl || doctorUser.photo }}
      context={(doctorUser.phone || doctorUser.room) ? {
        title: doctorUser.clinic?.nameUz || "Ish joyi",
        lines: [
          doctorUser.phone ? <span key="p" className="inline-flex items-center gap-1.5"><Phone className="h-3 w-3" />{doctorUser.phone}</span> : null,
          doctorUser.room ? <span key="r" className="inline-flex items-center gap-1.5"><DoorOpen className="h-3 w-3" />{doctorUser.room}-xona</span> : null,
        ].filter(Boolean) as React.ReactNode[],
      } : undefined}
      footerActions={[{ label: "Foydalanuvchi rejimi", icon: UserRound, onClick: openUserWebapp }]}
    >
      {activeTab === "appointments" && <AppointmentsTab doctor={doctorUser} />}
      {activeTab === "medicalHistory" && <TabSurface><MedicalHistoryTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "jarvis" && <TabSurface><JarvisTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "prescriptions" && <TabSurface><PrescriptionsTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "consultations" && <TabSurface><ConsultationsTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "questions" && <TabSurface><DoctorQuestionsTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "subscriptions" && <TabSurface><SubscriptionsTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "paidServices" && <TabSurface><PaidServicesTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "addPatient" && <TabSurface><AddPatientTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "schedule" && <TabSurface><ScheduleTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "timeoff" && <TabSurface><TimeOffTab doctor={doctorUser} /></TabSurface>}
      {activeTab === "settings" && <TabSurface><SettingsTab doctor={doctorUser} /></TabSurface>}
    </PanelShell>
  );
}

/** Eski tab komponentlari o'z fonini bermaydi — ularni oq yuzaga joylaymiz. */
function TabSurface({ children }: { children: React.ReactNode }) {
  return <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">{children}</div>;
}

function TelegramWebAppLogin({ loading, error, onBack }: { loading: boolean; error: string; onBack?: () => void }) {
  return (
    <div className="flex min-h-[var(--tg-viewport-height,100dvh)] items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-7 text-center">
        {loading ? <BeesMark className="mx-auto h-11 w-10 animate-pulse" body="#171613" /> : <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-red-50 text-lg font-bold text-red-500">!</div>}
        <h1 className="mt-5 text-lg font-bold text-ink-900">{loading ? 'Shifokor kabineti ochilmoqda' : 'Kirish amalga oshmadi'}</h1>
        <p className="mt-2 text-sm leading-6 text-gray-500">{loading ? 'Telegram hisobingiz tekshirilmoqda...' : error}</p>
        {!loading && onBack && <button type="button" onClick={onBack} className="mt-6 w-full rounded-xl bg-primary-400 px-4 py-3 text-sm font-semibold text-ink-900 hover:bg-primary-500">Foydalanuvchi rejimiga qaytish</button>}
      </div>
    </div>
  );
}
