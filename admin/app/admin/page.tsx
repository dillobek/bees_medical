"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "../../lib/store";
import {
  Building2, Stethoscope, Tag, LayoutDashboard, CalendarCheck, Users, UserCheck, MapPin, ShieldCheck,
  Hospital, Search, Coins, CreditCard, Headphones, ScrollText, MessageCircle, UserCog, Megaphone, Calculator,
  ReceiptText, Bot, Share2, FlaskConical, BellRing, Globe2, HousePlus, Settings2, Wallet, Plug, KeyRound, UsersRound, MonitorPlay,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import PanelShell, { BeesMark, type PanelNavGroup } from "../../components/panel/PanelShell";

import AdminLogin from "./components/AdminLogin";
import ClinicsSection from "./components/ClinicsSection";
import SpecialtiesSection from "./components/SpecialtiesSection";
import OwnerDoctorsSection from "./components/OwnerDoctorsSection";
import OwnerDashboard from "./components/OwnerDashboard";
import FounderDoctorsSection from "./components/FounderDoctorsSection";
import FounderUsersSection from "./components/FounderUsersSection";
import OwnerPatientsSection from "./components/OwnerPatientsSection";
import OwnerAppointments from "./components/OwnerAppointments";
import { AuditSection, BeCoinSection, CashbackSettings, FounderDashboardPro, PatientSearchSection, PaymentsSection, SupportSection } from "./components/FounderOperations";
import CrmAccountsSection from "./components/CrmAccountsSection";
import CrmSettings from "./components/CrmSettings";
import EngagementSection from "./components/EngagementSection";
import PrescriptionsSection from "./components/PrescriptionsSection";
import BotIntegrationSection from "./components/BotIntegrationSection";
import SocialMediaSection from "./components/SocialMediaSection";
import LaboratorySection from "./components/LaboratorySection";
import FounderBotAccessSection from "./components/FounderBotAccessSection";
import OwnerStaffSection from "./components/OwnerStaffSection";
import AccountingSection from "./components/AccountingSection";
import WebsiteIntegrationSection from "./components/WebsiteIntegrationSection";
import ClinicTvSection from "./components/ClinicTvSection";
import CrmNotificationsSection from "./components/CrmNotificationsSection";
import CrmNotificationBell from "./components/CrmNotificationBell";
import HomeVisitsSection from "./components/HomeVisitsSection";
import ClinicAuditSection from "./components/ClinicAuditSection";
import ClickSettingsSection from "./components/ClickSettingsSection";
import NursesSection from "./components/NursesSection";
import OwnersSection from "./components/OwnersSection";

type FounderTab = "founder-dashboard" | "crm-notifications" | "prescriptions" | "engagement" | "paid-chat" | "clinics" | "clinic-bots" | "crm-accounts" | "users" | "doctors" | "specialties" | "patient-search" | "becoin" | "payments" | "click-settings" | "support" | "audit" | "founder-nurses" | "owners";
type OwnerTab = "dashboard" | "accounting" | "accountants" | "cashiers" | "prescriptions" | "doctors" | "nurses" | "staff" | "appointments" | "online-appointments" | "offline-appointments" | "home-visits" | "patients" | "laboratory" | "clinic-audit" | "bot-integration" | "website-integration" | "tv-board" | "social-media" | "settings";
type Tab = FounderTab | OwnerTab;

interface AdminPageProps {
  loginMode?: "all" | "founder" | "owner";
  domainHint?: string;
}

type NavDef<K extends string> = { key: K; label: string; icon: LucideIcon; description?: string };

const roleLabels: Record<string, string> = {
  FOUNDER: "Founder paneli",
  AI_ADMIN: "AI admin",
  CLINIC_OWNER: "Klinika egasi",
  CLINIC_ADMIN: "Glavni admin",
  DIRECTOR: "Direktor",
  ACCOUNTANT: "Buxgalter",
  CASHIER: "Kassir",
  RECEPTIONIST: "Qabulxona",
  NURSE: "Hamshira",
  DOCTOR: "Shifokor",
};

export default function AdminPage({ loginMode = "all", domainHint }: AdminPageProps) {
  const router = useRouter();
  const { adminUser, adminRole, setAdminUser, clearAdmin, _hasHydrated } = useAuthStore();
  const [tab, setTab] = useState<Tab>(adminRole === "FOUNDER" ? "founder-dashboard" : "dashboard");

  // Ochiq bo'lim URL #hash'da saqlanadi: sahifa yangilansa ham shu bo'limda qoladi.
  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "");
    if (fromHash) setTab(fromHash as Tab);
  }, []);
  const changeTab = (next: Tab) => {
    setTab(next);
    try { window.history.replaceState(null, "", `#${next}`); } catch { /* ignore */ }
  };

  const isFounder = adminRole === "FOUNDER";

  const groups = useMemo<PanelNavGroup<Tab>[]>(() => {
    if (!adminUser) return [];
    if (isFounder) return founderGroups;
    return buildOwnerGroups(adminRole, adminUser);
  }, [adminUser, adminRole, isFounder]);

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

  if (!adminUser) {
    const allowedModes =
      loginMode === "founder" ? (["FOUNDER"] as const)
      : loginMode === "owner" ? (["CRM"] as const)
      : (["FOUNDER", "CRM", "CLINIC_OWNER"] as const);

    return (
      <AdminLogin
        onLogin={(data, role) => setAdminUser(data, role)}
        onBack={() => router.push("/")}
        allowedModes={[...allowedModes]}
        initialMode={allowedModes[0]}
        domainHint={domainHint}
      />
    );
  }

  const flat = groups.flatMap((g) => g.items);
  const activeTab = (flat.find((t) => t.key === tab) ? tab : flat[0]?.key) as Tab;
  const roleLabel = roleLabels[adminRole || ""] || "Klinika kabineti";
  const clinic = adminUser?.clinic;

  return (
    <PanelShell<Tab>
      roleLabel={isFounder ? roleLabel : clinic?.nameUz || roleLabel}
      groups={groups}
      active={activeTab}
      onSelect={changeTab}
      onLogout={clearAdmin}
      user={{ name: adminUser?.fullName || adminUser?.username || adminUser?.phone || "Admin", subtitle: roleLabel }}
      context={!isFounder && clinic ? {
        title: clinic.nameUz,
        lines: clinic.address ? [<span key="a" className="inline-flex gap-1"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{clinic.address}</span>] : [],
      } : undefined}
      headerRight={!isFounder ? <CrmNotificationBell /> : undefined}
    >
      {isFounder && activeTab === "founder-dashboard" && <FounderDashboardPro />}
      {isFounder && activeTab === "crm-notifications" && <CrmNotificationsSection />}
      {isFounder && activeTab === "prescriptions" && <PrescriptionsSection />}
      {isFounder && activeTab === "engagement" && <EngagementSection mode="banners" />}
      {isFounder && activeTab === "paid-chat" && <EngagementSection mode="paidchat" />}
      {isFounder && activeTab === "clinics" && <ClinicsSection />}
      {isFounder && activeTab === "clinic-bots" && <FounderBotAccessSection />}
      {isFounder && activeTab === "crm-accounts" && <CrmAccountsSection />}
      {isFounder && activeTab === "specialties" && <SpecialtiesSection />}
      {isFounder && activeTab === "doctors" && <FounderDoctorsSection />}
      {isFounder && activeTab === "users" && <FounderUsersSection />}
      {isFounder && activeTab === "patient-search" && <PatientSearchSection />}
      {isFounder && activeTab === "becoin" && <div className="space-y-4"><CashbackSettings /><BeCoinSection /></div>}
      {isFounder && activeTab === "payments" && <PaymentsSection />}
      {isFounder && activeTab === "click-settings" && <ClickSettingsSection />}
      {isFounder && activeTab === "founder-nurses" && <NursesSection />}
      {isFounder && activeTab === "owners" && <OwnersSection />}
      {isFounder && activeTab === "support" && <SupportSection />}
      {isFounder && activeTab === "audit" && <AuditSection />}

      {!isFounder && activeTab === "dashboard" && adminUser?.clinicId && <OwnerDashboard clinicId={adminUser.clinicId} onNavigate={(key: string) => changeTab(key as Tab)} availableTabs={flat.map((item) => item.key)} />}
      {!isFounder && activeTab === "accounting" && adminUser?.clinicId && <AccountingSection clinicId={adminUser.clinicId} />}
      {!isFounder && activeTab === "accountants" && <OwnerStaffSection key="accountants" fixedRole="ACCOUNTANT" />}
      {!isFounder && activeTab === "cashiers" && <OwnerStaffSection key="cashiers" fixedRole="CASHIER" />}
      {!isFounder && activeTab === "prescriptions" && <PrescriptionsSection />}
      {!isFounder && activeTab === "doctors" && adminUser?.clinicId && <OwnerDoctorsSection clinicId={adminUser.clinicId} />}
      {!isFounder && activeTab === "nurses" && adminUser?.clinicId && <OwnerStaffSection key="nurses" fixedRole="NURSE" />}
      {!isFounder && activeTab === "staff" && <OwnerStaffSection />}
      {!isFounder && activeTab === "appointments" && adminUser?.clinicId && <OwnerAppointments clinicId={adminUser.clinicId} />}
      {!isFounder && activeTab === "online-appointments" && adminUser?.clinicId && <OwnerAppointments clinicId={adminUser.clinicId} mode="ONLINE" />}
      {!isFounder && activeTab === "offline-appointments" && adminUser?.clinicId && <OwnerAppointments clinicId={adminUser.clinicId} mode="OFFLINE" />}
      {!isFounder && activeTab === "home-visits" && <HomeVisitsSection />}
      {!isFounder && activeTab === "patients" && adminUser?.clinicId && <OwnerPatientsSection clinicId={adminUser.clinicId} />}
      {!isFounder && activeTab === "laboratory" && adminUser?.clinicId && <LaboratorySection clinicId={adminUser.clinicId} />}
      {!isFounder && activeTab === "clinic-audit" && <ClinicAuditSection />}
      {!isFounder && activeTab === "bot-integration" && <BotIntegrationSection />}
      {!isFounder && activeTab === "website-integration" && <WebsiteIntegrationSection />}
      {!isFounder && activeTab === "tv-board" && <ClinicTvSection />}
      {!isFounder && activeTab === "social-media" && adminUser?.clinicId && <SocialMediaSection clinicId={adminUser.clinicId} />}
      {!isFounder && activeTab === "settings" && <CrmSettings user={adminUser} />}
    </PanelShell>
  );
}

/* ─── Founder menyusi: vazifa bo'yicha guruhlangan ─── */
const founderGroups: PanelNavGroup<Tab>[] = [
  { label: "Bosh sahifa", items: [
    { key: "founder-dashboard", label: "Bosh sahifa", icon: LayoutDashboard, description: "Platformaning asosiy biznes va tibbiy ko‘rsatkichlari." },
  ] },
  { label: "Bemor qidirish", items: [
    { key: "patient-search", label: "Bemor qidirish", icon: Search, description: "Bemorni F.I.Sh., telefon yoki JSHSHIR orqali toping." },
  ] },
  { label: "Tarmoq", icon: Building2, items: [
    { key: "clinics", label: "Klinikalar", icon: Building2, description: "Klinikalarni qo‘shing, tahrirlang yoki o‘chiring." },
    { key: "specialties", label: "Mutaxassisliklar", icon: Tag, description: "Stomatolog, pediatr va boshqa yo‘nalishlar ro‘yxati." },
    { key: "users", label: "Foydalanuvchilar", icon: Users, description: "Ro‘yxatdan o‘tgan barcha bemorlar." },
    { key: "clinic-bots", label: "Klinika botlari", icon: Bot, description: "Klinikalarning Telegram botlariga ruxsatlar." },
  ] },
  { label: "Xodimlar", icon: UsersRound, items: [
    { key: "doctors", label: "Shifokorlar", icon: Stethoscope, description: "Shifokorlarni qo‘shing, to‘liq tahrirlang, faollik va pullik xizmat ruxsatlarini boshqaring." },
    { key: "crm-accounts", label: "CRM kabinetlari", icon: UserCog, description: "Klinika admini, kassir, qabulxona, buxgalter va boshqa xodimlar kabinetlari." },
    { key: "founder-nurses", label: "Hamshiralar", icon: UserCheck, description: "Barcha klinikalar hamshiralari: qo‘shish, tahrirlash, parolni almashtirish." },
    { key: "owners", label: "Klinika egalari", icon: KeyRound, description: "Klinika egalari kabinetlari: telefon va parol." },
  ] },
  { label: "Moliya", icon: Wallet, items: [
    { key: "payments", label: "To‘lovlar", icon: CreditCard, description: "To‘lovlar, qaytarishlar va provayder holatlari." },
    { key: "becoin", label: "BeCoin", icon: Coins, description: "Cashback qoidasi va BeCoin tranzaksiyalari tarixi." },
    { key: "click-settings", label: "Click sozlamalari", icon: Plug, description: "Click to‘lov tizimi kalitlari va kabinet manzillari." },
    { key: "paid-chat", label: "Pullik chat arizalari", icon: MessageCircle, description: "Obuna arizalari, faol shifokorlar va daromad ulushlari." },
  ] },
  { label: "Kontent va aloqa", icon: Megaphone, items: [
    { key: "engagement", label: "Banner va yangiliklar", icon: Megaphone, description: "WebApp bannerlari va foydalanuvchilarga yangiliklar." },
    { key: "crm-notifications", label: "CRM bildirishnomalari", icon: BellRing, description: "Barcha klinika kabinetlariga rasm va matnli xabar yuboring." },
    { key: "prescriptions", label: "Retseptlar", icon: ScrollText, description: "Shifokorlar yozgan elektron retseptlar va PDF hujjatlar." },
    { key: "support", label: "Support", icon: Headphones, description: "Foydalanuvchi va klinika murojaatlariga javob bering." },
  ] },
  { label: "Audit jurnali", items: [
    { key: "audit", label: "Audit jurnali", icon: ShieldCheck, description: "Admin amallari va xavfsizlik hodisalari." },
  ] },
];

/* ─── Klinika menyusi: rol va ruxsatlarga qarab filtrlanadi ─── */
function buildOwnerGroups(adminRole: string | null, adminUser: any): PanelNavGroup<Tab>[] {
  const all: Record<OwnerTab, NavDef<OwnerTab>> = {
    dashboard: { key: "dashboard", label: "Bosh sahifa", icon: LayoutDashboard, description: "Klinikangizning bugungi holati: tushum, qabullar va jamoa." },
    appointments: { key: "appointments", label: adminRole === "CASHIER" ? "Kassa va to‘lovlar" : "Barcha qabullar", icon: CalendarCheck, description: "Barcha shifokorlar bo‘yicha qabullar ro‘yxati." },
    "online-appointments": { key: "online-appointments", label: "Online qabullar", icon: Globe2, description: "To‘langan va to‘lanmagan online qabullar — birinchi va qayta ko‘ruvlar." },
    "offline-appointments": { key: "offline-appointments", label: "Offline qabullar", icon: Hospital, description: "Klinikaga o‘zi kelgan bemorlarni navbatga qo‘shing." },
    "home-visits": { key: "home-visits", label: "Uyga chaqiruvlar", icon: HousePlus, description: "Bemorlarning uyga chaqiruv so‘rovlari." },
    patients: { key: "patients", label: "Bemorlar", icon: Users, description: "Klinika bemorlari, tashxislar va shifokor xulosalari." },
    laboratory: { key: "laboratory", label: adminRole === "NURSE" ? "Laboratoriya natijalari" : "Laboratoriya", icon: FlaskConical, description: "Analiz javoblari, rentgen, UZI va boshqa hujjatlar arxivi." },
    prescriptions: { key: "prescriptions", label: "Retseptlar", icon: ScrollText, description: "Shifokorlar yozgan elektron retseptlar." },
    doctors: { key: "doctors", label: "Shifokorlar", icon: Stethoscope, description: "Shifokorlarni qo‘shing, tahrirlang va jadvalini boshqaring." },
    nurses: { key: "nurses", label: "Hamshiralar", icon: UserCheck, description: "Klinikangiz hamshiralari uchun kabinetlar." },
    staff: { key: "staff", label: "Xodimlar va rollar", icon: UserCog, description: "Qabulxona, kassir va navbat nazorati uchun alohida kabinetlar." },
    accountants: { key: "accountants", label: "Buxgalterlar", icon: Calculator, description: "Buxgalterlar uchun login yarating va boshqaring." },
    cashiers: { key: "cashiers", label: "Kassirlar", icon: ReceiptText, description: "Kassirlar uchun login yarating va boshqaring." },
    accounting: { key: "accounting", label: "Buxgalteriya", icon: Wallet, description: "Klinika hisob-kitoblari va shifokorlar ulushi." },
    "bot-integration": { key: "bot-integration", label: "Telegram bot", icon: Bot, description: "Klinikangiz botini ulang va sozlang." },
    "website-integration": { key: "website-integration", label: "Veb-sayt", icon: Globe2, description: "Klinikaning rasmiy domenini ulang va boshqaring." },
    "tv-board": { key: "tv-board", label: "Zal tablosi (TV)", icon: MonitorPlay, description: "Kutish zalidagi televizorda barcha shifokorlarning jonli navbati." },
    "social-media": { key: "social-media", label: "Marketing va lidlar", icon: Share2, description: "Lid formalari, reklama havolalari va CRM." },
    "clinic-audit": { key: "clinic-audit", label: "Audit jurnali", icon: ShieldCheck, description: "Klinika xodimlarining amallari tarixi." },
    settings: { key: "settings", label: "Kabinet sozlamalari", icon: Settings2, description: "Parol va kabinet xavfsizligi." },
  };

  const roleTabs: Record<string, OwnerTab[]> = {
    CLINIC_ADMIN: ["dashboard","accounting","accountants","cashiers","prescriptions","doctors","nurses","staff","appointments","online-appointments","offline-appointments","home-visits","patients","laboratory","clinic-audit","bot-integration","website-integration","tv-board","social-media","settings"],
    CLINIC_OWNER: ["dashboard","accounting","accountants","cashiers","prescriptions","doctors","nurses","staff","appointments","online-appointments","offline-appointments","home-visits","patients","laboratory","clinic-audit","bot-integration","website-integration","tv-board","social-media"],
    DIRECTOR: ["dashboard","accounting","accountants","cashiers","prescriptions","doctors","nurses","staff","appointments","online-appointments","offline-appointments","home-visits","patients","laboratory","clinic-audit","bot-integration","website-integration","tv-board","social-media","settings"],
    ACCOUNTANT: ["accounting"],
    RECEPTIONIST: ["appointments","online-appointments","offline-appointments","tv-board"],
    CASHIER: ["appointments","online-appointments","offline-appointments"],
    NURSE: ["appointments","online-appointments","offline-appointments","home-visits","laboratory"],
    DOCTOR: ["dashboard","appointments","online-appointments","offline-appointments","patients","settings"],
  };
  const accountPermissions = Array.isArray(adminUser?.permissions) && adminUser.permissions.length ? adminUser.permissions as OwnerTab[] : null;
  const homeVisitRoles = new Set(["CLINIC_ADMIN", "CLINIC_OWNER", "DIRECTOR", "NURSE"]);
  const automaticPermissions: OwnerTab[] = homeVisitRoles.has(adminRole || "") ? ["home-visits"] : [];
  if (adminRole === "NURSE") automaticPermissions.push("laboratory");
  if (["CLINIC_ADMIN", "CLINIC_OWNER", "DIRECTOR"].includes(adminRole || "")) automaticPermissions.push("clinic-audit", "tv-board");
  const effectivePermissions = accountPermissions && automaticPermissions.length
    ? Array.from(new Set<OwnerTab>([...accountPermissions, ...automaticPermissions]))
    : accountPermissions;
  const allowed = new Set(effectivePermissions || roleTabs[adminRole || "CLINIC_OWNER"] || roleTabs.CLINIC_OWNER);

  const layout: { label: string; icon?: LucideIcon; keys: OwnerTab[] }[] = [
    { label: "Bosh sahifa", keys: ["dashboard"] },
    { label: "Qabullar", icon: CalendarCheck, keys: ["appointments", "online-appointments", "offline-appointments", "home-visits"] },
    { label: "Bemorlar", icon: Users, keys: ["patients", "laboratory", "prescriptions"] },
    { label: "Jamoa", icon: UserCog, keys: ["doctors", "nurses", "staff", "accountants", "cashiers"] },
    { label: "Buxgalteriya", icon: Wallet, keys: ["accounting"] },
    { label: "Integratsiyalar", icon: Plug, keys: ["bot-integration", "website-integration", "tv-board", "social-media"] },
    { label: "Tizim", icon: Settings2, keys: ["clinic-audit", "settings"] },
  ];

  return layout
    .map((group) => ({ label: group.label, icon: group.icon, items: group.keys.filter((key) => allowed.has(key)).map((key) => all[key]) }))
    .filter((group) => group.items.length > 0);
}
