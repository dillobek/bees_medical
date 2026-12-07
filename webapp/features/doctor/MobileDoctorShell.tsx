"use client";

// ─────────────────────────────────────────────────────────────────────────
// MobileDoctorShell — Telegram Mini App ichidagi shifokor paneli.
// 4 bo'limli pastki menyu: Bugun · Muloqot · Jadval · Ko'proq.
// Har bir bo'lim mavjud tab komponentlarini (AppointmentsTab va h.k.)
// qayta ishlatadi — biznes mantiq o'zgarmagan, faqat qobiq yangi.
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeftRight, BadgeDollarSign, Bot, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, FileText,
  History, LayoutGrid, LogOut, Megaphone, MessageCircle, Settings, UserPlus, Users,
} from "lucide-react";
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
import QueueCallerSheet from "./components/QueueCallerSheet";
import { formatWeekdayDate } from "../../lib/uzDate";

export type DoctorTab = "appointments" | "medicalHistory" | "jarvis" | "prescriptions" | "questions" | "consultations" | "subscriptions" | "paidServices" | "addPatient" | "schedule" | "timeoff" | "settings";
type Section = "today" | "inbox" | "schedule" | "more";

const SECTION_OF: Record<DoctorTab, Section> = {
  appointments: "today",
  questions: "inbox", consultations: "inbox", subscriptions: "inbox",
  schedule: "schedule", timeoff: "schedule",
  addPatient: "more", medicalHistory: "more", prescriptions: "more", paidServices: "more", jarvis: "more", settings: "more",
};

const MORE_ITEMS: { key: DoctorTab; label: string; hint: string; icon: typeof UserPlus; group: string }[] = [
  { key: "addPatient", label: "Bemor qo‘shish", hint: "Qo‘lda navbatga yozish", icon: UserPlus, group: "Bemorlar" },
  { key: "medicalHistory", label: "Kasallik tarixi", hint: "JSHSHIR yoki F.I.O bo‘yicha", icon: History, group: "Bemorlar" },
  { key: "prescriptions", label: "Retseptlarim", hint: "PDF yuborish, chop etish", icon: FileText, group: "Bemorlar" },
  { key: "questions", label: "Bepul savollar", hint: "Bemorlar savollari", icon: MessageCircle, group: "Bemorlar" },
  { key: "paidServices", label: "Pullik xizmatlar", hint: "Chat va obuna narxlari", icon: BadgeDollarSign, group: "Daromad" },
  { key: "subscriptions", label: "Shaxsiy obunalar", hint: "Sizga obuna bo‘lganlar", icon: Users, group: "Daromad" },
  { key: "schedule", label: "Ish jadvali", hint: "Kunlar va soatlar", icon: CalendarDays, group: "Ish tartibi va sozlamalar" },
  { key: "settings", label: "Sozlamalar", hint: "Narx, davomiylik, profil", icon: Settings, group: "Ish tartibi va sozlamalar" },
];

const TITLES: Record<DoctorTab, string> = {
  appointments: "Navbatlar", medicalHistory: "Kasallik tarixi", jarvis: "Jarvis AI", prescriptions: "Retseptlarim",
  questions: "Bepul savollar", consultations: "Pullik chat", subscriptions: "Shaxsiy obunalar", paidServices: "Pullik xizmatlar",
  addPatient: "Bemor qo‘shish", schedule: "Ish jadvali", timeoff: "Dam olish kunlari", settings: "Sozlamalar",
};

interface Props {
  doctor: any;
  tab: DoctorTab;
  onTab: (tab: DoctorTab) => void;
  onBackToUser: () => void;
  onLogout: () => void;
  paidChatEnabled: boolean;
  subscriptionsEnabled: boolean;
}

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? "Xayrli tong" : h < 18 ? "Xayrli kun" : "Xayrli kech";
}

export default function MobileDoctorShell({ doctor, tab, onTab, onBackToUser, onLogout, paidChatEnabled, subscriptionsEnabled }: Props) {
  const section = SECTION_OF[tab] ?? "today";
  // "Ko'proq" bo'limida avval katalog ko'rinadi; element bosilganda ichki sahifa ochiladi.
  const [moreDetail, setMoreDetail] = useState(section === "more");
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueRefresh, setQueueRefresh] = useState(0);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (!tg?.BackButton) return;
    const handler = () => (section === "more" && moreDetail ? setMoreDetail(false) : onBackToUser());
    tg.BackButton.show();
    tg.BackButton.onClick(handler);
    return () => { tg.BackButton.offClick(handler); };
  }, [moreDetail, onBackToUser, section]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab, moreDetail]);

  const goSection = (next: Section) => {
    (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
    if (next === "today") onTab("appointments");
    if (next === "inbox") onTab(section === "inbox" ? tab : "questions");
    if (next === "schedule") onTab(section === "schedule" ? tab : "schedule");
    if (next === "more") { setMoreDetail(false); if (section !== "more") onTab("settings"); }
  };
  const openMore = (key: DoctorTab) => {
    onTab(key);
    setMoreDetail(SECTION_OF[key] === "more");
  };

  const firstName = doctor.firstName || "Shifokor";
  const initials = `${doctor.firstName?.[0] || ""}${doctor.lastName?.[0] || ""}` || "Dr";
  const photo = doctor.photoUrl || doctor.photo;
  const today = formatWeekdayDate(new Date());
  const place = [doctor.clinic?.nameUz, doctor.room ? `${doctor.room}-xona` : ""].filter(Boolean).join(", ");

  const inboxTabs: [DoctorTab, string][] = [
    ["questions", "Savollar"],
    ...(paidChatEnabled ? [["consultations", "Pullik chat"] as [DoctorTab, string]] : []),
    ...(subscriptionsEnabled ? [["subscriptions", "Obunachilar"] as [DoctorTab, string]] : []),
  ];
  const visibleMore = MORE_ITEMS.filter((item) => (item.key !== "subscriptions" || subscriptionsEnabled));

  return (
    <div className="panel-root min-h-[var(--tg-viewport-height,100dvh)] bg-white pb-[calc(6rem+env(safe-area-inset-bottom))] text-[#1e1e1e]">
      {section === "today" && (
        <>
          <section className="rounded-[0_0_8px_32px] bg-[#1e1e1e] px-5 pb-6 pt-4 text-white">
            <div className="flex items-center justify-between">
              <button type="button" onClick={onBackToUser} className="inline-flex h-9 items-center gap-2 rounded-[12px_12px_12px_3px] bg-white/10 px-3 text-[13.5px] font-semibold">
                <i className="h-2 w-2 rounded-full bg-primary-400" />Shifokor rejimi<ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
              <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-[14px_14px_14px_4px] bg-primary-400 font-bold text-[#1e1e1e]">
                {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials}
              </span>
            </div>
            <h1 className="mt-4 text-[28px] font-bold leading-[1.1] tracking-[-0.03em]">{greeting()}, {firstName}</h1>
            <p className="mt-0.5 text-sm text-[#bdbdb6]">{today}{place ? ` · ${place}` : ""}</p>
            <div className="mt-5 grid grid-cols-4 gap-2">
              {([["addPatient", UserPlus, "Bemor qo‘shish"], ["queue", Megaphone, "Online navbat"], ["prescriptions", FileText, "Retsept"], ["medicalHistory", History, "Tarix"]] as const).map(([key, Icon, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => (key === "queue" ? setQueueOpen(true) : openMore(key))}
                  className={`flex flex-col items-start gap-2 rounded-[16px_16px_16px_4px] p-3 text-left text-[13px] font-semibold leading-tight ${key === "queue" ? "bg-primary-400 text-[#1e1e1e] active:bg-primary-300" : "bg-white/[.08] active:bg-white/15"}`}
                >
                  <Icon className={`h-5 w-5 ${key === "queue" ? "text-[#1e1e1e]" : "text-primary-400"}`} />{label}
                </button>
              ))}
            </div>
          </section>
          <div className="px-4 pt-5">
            <AppointmentsTab doctor={doctor} hideQueueBar refreshSignal={queueRefresh} />
          </div>
          <QueueCallerSheet doctorId={doctor.id} open={queueOpen} onClose={() => setQueueOpen(false)} onCalled={() => setQueueRefresh((n) => n + 1)} />
        </>
      )}

      {section === "inbox" && (
        <div className="px-5 pt-4">
          <h1 className="text-[30px] font-bold tracking-[-0.03em]">Muloqot</h1>
          {inboxTabs.length > 1 && (
            <div role="tablist" className="mt-4 flex gap-1.5 overflow-x-auto">
              {inboxTabs.map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => onTab(key)} className={`h-[42px] shrink-0 rounded-[14px_14px_14px_4px] px-3.5 text-sm font-semibold ${tab === key ? "bg-[#1e1e1e] text-white" : "bg-[#f4f4f1]"}`}>{label}</button>
              ))}
            </div>
          )}
          <Surface>
            {tab === "questions" && <DoctorQuestionsTab doctor={doctor} />}
            {tab === "consultations" && <ConsultationsTab doctor={doctor} />}
            {tab === "subscriptions" && <SubscriptionsTab doctor={doctor} />}
          </Surface>
        </div>
      )}

      {section === "schedule" && (
        <div className="px-5 pt-4">
          <h1 className="text-[30px] font-bold tracking-[-0.03em]">Jadval</h1>
          <p className="mt-1 text-sm text-[#66665f]">Bemorlar faqat shu vaqtlarga navbat ola oladi.</p>
          <div role="tablist" className="mt-4 grid grid-cols-2 rounded-[16px] bg-[#f4f4f1] p-1">
            {([["schedule", "Ish jadvali"], ["timeoff", "Dam olish kunlari"]] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => onTab(key)} className={`h-[42px] rounded-[12px] text-sm font-semibold ${tab === key ? "bg-[#1e1e1e] text-white" : "text-[#66665f]"}`}>{label}</button>
            ))}
          </div>
          <Surface>
            {tab === "schedule" && <ScheduleTab doctor={doctor} />}
            {tab === "timeoff" && <TimeOffTab doctor={doctor} />}
          </Surface>
        </div>
      )}

      {section === "more" && !moreDetail && (
        <div className="flex flex-col gap-5 px-5 pt-4">
          <h1 className="text-[30px] font-bold tracking-[-0.03em]">Bo‘limlar</h1>
          <button type="button" onClick={() => openMore("jarvis")} className="flex items-center gap-3.5 rounded-[24px_24px_24px_6px] bg-primary-400 p-4 text-left">
            <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[18px_18px_18px_5px] bg-[#1e1e1e] text-primary-400"><Bot className="h-6 w-6" /></span>
            <span className="flex-1"><b className="block text-lg font-bold">Jarvis AI</b><span className="text-[13.5px] text-[#3d3a2c]">Shaxsiy AI yordamchi va avtomatik vazifalar</span></span>
            <ChevronRight className="h-5 w-5" />
          </button>
          {Array.from(new Set(visibleMore.map((i) => i.group))).map((group) => (
            <div key={group}>
              <p className="mb-2 text-[13px] font-semibold text-[#66665f]">{group}</p>
              <div className="grid grid-cols-2 gap-2.5">
                {visibleMore.filter((i) => i.group === group).map(({ key, label, hint, icon: Icon }) => (
                  <button key={key} type="button" onClick={() => openMore(key)} className="flex min-h-[104px] flex-col gap-2.5 rounded-[20px_20px_20px_6px] bg-[#f4f4f1] p-3.5 text-left active:scale-[.98]">
                    <span className="grid h-[38px] w-[38px] place-items-center rounded-[12px_12px_12px_3px] bg-white"><Icon className="h-5 w-5" /></span>
                    <span><b className="block text-[15px] font-semibold leading-tight">{label}</b><span className="mt-0.5 block text-[12.5px] text-[#66665f]">{hint}</span></span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button type="button" onClick={onBackToUser} className="flex h-[54px] items-center justify-center gap-2.5 rounded-[18px_18px_18px_5px] bg-[#1e1e1e] font-semibold text-white">
            <ArrowLeftRight className="h-[18px] w-[18px] text-primary-400" />Bemor rejimiga o‘tish
          </button>
          <button type="button" onClick={onLogout} className="flex h-12 items-center justify-center gap-2 text-sm font-semibold text-[#66665f]">
            <LogOut className="h-4 w-4" />Kabinetdan chiqish
          </button>
        </div>
      )}

      {section === "more" && moreDetail && (
        <div className="px-5 pt-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMoreDetail(false)} aria-label="Orqaga" className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1]"><ChevronLeft className="h-5 w-5" /></button>
            <h1 className="text-[24px] font-bold tracking-[-0.02em]">{TITLES[tab]}</h1>
          </div>
          <Surface>
            {tab === "addPatient" && <AddPatientTab doctor={doctor} />}
            {tab === "medicalHistory" && <MedicalHistoryTab doctor={doctor} />}
            {tab === "prescriptions" && <PrescriptionsTab doctor={doctor} />}
            {tab === "paidServices" && <PaidServicesTab doctor={doctor} />}
            {tab === "jarvis" && <JarvisTab doctor={doctor} />}
            {tab === "settings" && <SettingsTab doctor={doctor} />}
          </Surface>
        </div>
      )}

      <nav aria-label="Shifokor menyusi" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#ebeae5] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <div className="mx-auto grid max-w-md grid-cols-4 px-1.5 pb-1.5 pt-2">
          {([["today", ClipboardList, "Bugun"], ["inbox", MessageCircle, "Muloqot"], ["schedule", CalendarDays, "Jadval"], ["more", LayoutGrid, "Ko‘proq"]] as const).map(([key, Icon, label]) => {
            const active = section === key;
            return (
              <button key={key} type="button" aria-current={active ? "page" : undefined} onClick={() => goSection(key)} className={`flex min-h-12 flex-col items-center gap-0.5 text-[11px] font-medium ${active ? "text-[#1e1e1e]" : "text-[#66665f]"}`}>
                <span className={`grid h-[30px] w-[52px] place-items-center rounded-[15px] ${active ? "bg-[#1e1e1e] text-primary-400" : ""}`}><Icon className="h-[22px] w-[22px] stroke-[1.9]" /></span>
                {label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function Surface({ children }: { children: ReactNode }) {
  return <div className="mt-4 w-full min-w-0 overflow-hidden rounded-[22px_22px_22px_6px] border border-[#ebeae5] bg-white p-4">{children}</div>;
}
