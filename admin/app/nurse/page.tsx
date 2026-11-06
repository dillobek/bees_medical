"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Activity,
  BadgeCheck,
  BadgeX,
  CreditCard,
  Baby,
  FlaskConical,
  LogOut,
  KeyRound,
  Menu,
  Save,
  Search,
  ShieldPlus,
  X,
  UserRoundSearch,
  Users,
  Send,
  Settings,
  Headphones,
  ClipboardPlus,
} from "lucide-react";
import toast from "react-hot-toast";
import BeesPlusWorkspace, { BeesPlusTab } from "./components/BeesPlusWorkspace";
import OwnerInsuranceSection from "../admin/components/OwnerInsuranceSection";
import NurseLogin from "./components/NurseLogin";
import NurseLaboratorySection from "./components/NurseLaboratorySection";
import { useAuthStore } from "../../lib/store";
import {
  getNurseInsuranceChildren,
  getNurseInsuranceDetail,
  getNurseInsurance,
  getNurseInsuranceStats,
  getNurseProfile,
  getNurseSubscriptions,
  changeNursePassword,
  searchNurseUsers,
  updateNurseInsuranceStatus,
  updateNurseInsuranceChild,
  updateNurseInsuranceMemberMedical,
  updateNurseBeesPlusPurchaseStatus,
} from "../../lib/api";

type NurseTab = BeesPlusTab | "medical" | "laboratory" | "settings";

const statusLabel: Record<string, string> = {
  PENDING: "Kutilmoqda",
  CONTACTED: "Bog'langan",
  APPROVED: "Tasdiqlangan",
  ACTIVE: "Faol",
  REJECTED: "Rad etilgan",
  CANCELLED: "Bekor qilingan",
  EXPIRED: "Tugagan",
};

const statusTone: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-900",
  CONTACTED: "bg-yellow-50 text-yellow-800",
  APPROVED: "bg-emerald-100 text-emerald-700",
  ACTIVE: "bg-black text-yellow-300",
  REJECTED: "bg-rose-100 text-rose-700",
  CANCELLED: "bg-rose-100 text-rose-700",
  EXPIRED: "bg-slate-200 text-slate-700",
};

const formatDate = (value: any) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("uz-UZ");
};

const formatMoney = (value: any) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return `${amount.toLocaleString()} so'm`;
};

const getPersonName = (item: any) => {
  const firstName = item?.user?.firstName || item?.firstName || item?.fullName;
  const lastName = item?.user?.lastName || item?.lastName;
  return [firstName, lastName].filter(Boolean).join(" ").trim() || "Noma'lum";
};

const medicalFields = [
  { key: "height", label: "Bo'y (sm)", type: "number" },
  { key: "weight", label: "Vazn (kg)", type: "number" },
  { key: "chestCircumference", label: "Ko'krak aylanasi", type: "number" },
  { key: "headCircumference", label: "Bosh aylanasi", type: "number" },
  { key: "birthWeight", label: "Tug'ilgandagi vazn", type: "number" },
  { key: "childOrder", label: "Nechinchi farzand", type: "number" },
  { key: "pregnancyOrder", label: "Nechinchi homiladorlik", type: "number" },
  { key: "bloodTest", label: "Qon tahlili" },
  { key: "bloodBiochemicalTest", label: "Biokimyoviy qon tahlili" },
  { key: "rw", label: "RW natijasi" },
  { key: "hiv", label: "HIV natijasi" },
  { key: "hepatitis", label: "Gepatit natijasi" },
  { key: "skinScars", label: "Teri/chandiqlar" },
  { key: "diseaseHistory", label: "Kasallik tarixi" },
  { key: "schoolInfo", label: "Maktab/MTM" },
  { key: "hospitalizationHistory", label: "Kasalxonaga yotish tarixi" },
  { key: "dentalCondition", label: "Tish holati" },
  { key: "livingCondition", label: "Yashash sharoiti" },
  { key: "heatingCondition", label: "Isitish sharoiti" },
  { key: "housingType", label: "Uy-joy turi" },
];

const boolFields = [
  { key: "vaccinationCompleted", label: "Emlash to'liq bajarilgan" },
  { key: "wasBreastFed", label: "Ona suti bilan boqilgan" },
];

const childIdentityKeys = ["firstName", "lastName", "fatherName", "pnfl"];

const toChildForm = (child: any) => {
  const form: Record<string, any> = {
    firstName: child?.firstName || "",
    lastName: child?.lastName || "",
    fatherName: child?.fatherName || "",
    pnfl: child?.pnfl || "",
  };

  [...medicalFields, ...boolFields].forEach((field) => {
    const value = child?.[field.key];
    form[field.key] = value === null || value === undefined ? "" : value;
  });

  return form;
};

export default function NursePage({ domainHint }: { domainHint?: string }) {
  const router = useRouter();
  const { nurseUser, setNurseUser, clearNurse, _hasHydrated } = useAuthStore();
  const currentNurse = nurseUser?.data || nurseUser;
  const nurseId = currentNurse?.id;
  const nursePhone = currentNurse?.phone;
  const nurseClinicId = currentNurse?.clinicId || currentNurse?.clinic?.id;
  const nurseAccessToken =
    currentNurse?.accessToken ||
    nurseUser?.accessToken ||
    nurseUser?.tokens?.accessToken ||
    nurseUser?.data?.accessToken ||
    nurseUser?.data?.tokens?.accessToken;
  const nurseRefreshToken =
    currentNurse?.refreshToken ||
    nurseUser?.refreshToken ||
    nurseUser?.tokens?.refreshToken ||
    nurseUser?.data?.refreshToken ||
    nurseUser?.data?.tokens?.refreshToken;
  const [tab, setTab] = useState<NurseTab>("statistics");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [insurance, setInsurance] = useState<any[]>([]);
  const [insuranceStats, setInsuranceStats] = useState<any>(null);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedInsurance, setSelectedInsurance] = useState<any | null>(null);
  const [insuranceChildren, setInsuranceChildren] = useState<any[]>([]);
  const [activeChildId, setActiveChildId] = useState<string | null>(null);
  const [childForm, setChildForm] = useState<Record<string, any>>({});
  const [insuranceDetailLoading, setInsuranceDetailLoading] = useState(false);
  const [childSaving, setChildSaving] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordSaving, setPasswordSaving] = useState(false);

  const tabs = useMemo(
    () =>
      [
        { key: "statistics", label: "Statistika", icon: <Activity className="h-5 w-5" /> },
        { key: "payments", label: "To'lovlar", icon: <CreditCard className="h-5 w-5" /> },
        { key: "approvals", label: "Obunani boshqarish", icon: <ShieldPlus className="h-5 w-5" /> },
        { key: "active", label: "Faol obunalar", icon: <BadgeCheck className="h-5 w-5" /> },
        { key: "inactive", label: "Nofaol obunalar", icon: <BadgeX className="h-5 w-5" /> },
        { key: "medical", label: "Tibbiy ma'lumotlar", icon: <ClipboardPlus className="h-5 w-5" /> },
        { key: "laboratory", label: "Laboratoriya natijalari", icon: <FlaskConical className="h-5 w-5" /> },
        { key: "support", label: "Support", icon: <Headphones className="h-5 w-5" /> },
        { key: "posts", label: "Post yuborish", icon: <Send className="h-5 w-5" /> },
        { key: "settings", label: "Sozlamalar", icon: <Settings className="h-5 w-5" /> },
      ] as { key: NurseTab; label: string; icon: React.ReactNode }[],
    [],
  );

  useEffect(() => {
    if (!nurseId && !nursePhone) return;

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const [profileRes, insuranceRes, insuranceStatsRes] = await Promise.all([
          getNurseProfile(),
          getNurseInsurance(),
          getNurseInsuranceStats(),
        ]);

        if (cancelled) return;

        if (profileRes.data) {
          setNurseUser({
            ...(profileRes.data?.data || profileRes.data),
            accessToken: nurseAccessToken,
            refreshToken: nurseRefreshToken,
          });
        }
        setInsurance(
          Array.isArray(insuranceRes.data)
            ? insuranceRes.data
            : insuranceRes.data?.items || insuranceRes.data?.data || [],
        );
        setInsuranceStats(insuranceStatsRes.data || null);
      } catch {
        if (!cancelled) {
          toast.error("Hamshira ma'lumotlarini yuklab bo'lmadi");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [nurseId, nursePhone, nurseAccessToken, nurseRefreshToken, setNurseUser]);

  if (!_hasHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-yellow-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-black border-t-yellow-300" />
      </div>
    );
  }

  if (!nurseUser) {
    return (
      <NurseLogin
        onLogin={(data) => setNurseUser(data)}
        onBack={() => router.push("/")}
        domainHint={domainHint}
      />
    );
  }

  const cards = [
    { label: "Sug'urta arizalari", value: insuranceStats?.totalPurchases ?? insurance.length, tone: "from-yellow-300 to-yellow-400 text-black" },
    {
      label: "Faol sug'urta",
      value: insuranceStats?.activePurchases ?? insurance.filter((item) => item?.status === "ACTIVE").length,
      tone: "from-black to-zinc-800 text-yellow-300",
    },
    { label: "Ko'rikdan o'tgan", value: insuranceStats?.medicalPassedMembers ?? 0, tone: "from-yellow-200 to-yellow-400 text-black" },
    {
      label: "Tushgan to'lov",
      value: formatMoney(insuranceStats?.totalPaidAmount ?? 0),
      tone: "from-white to-yellow-100 text-black",
    },
  ];

  const renderStatus = (status?: string) => {
    const label = statusLabel[status || ""] || status || "Noma'lum";
    const tone = statusTone[status || ""] || "bg-slate-100 text-slate-700";
    return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{label}</span>;
  };

  const openInsuranceDetail = async (item: any) => {
    setInsuranceDetailLoading(true);
    setSelectedInsurance(item);
    setInsuranceChildren([]);
    setActiveChildId(null);
    setChildForm({});
    try {
      const [detailRes, childrenRes] = await Promise.all([
        getNurseInsuranceDetail(item.id),
        getNurseInsuranceChildren(item.id),
      ]);
      const detail = detailRes.data || item;
      const children = Array.isArray(childrenRes.data)
        ? childrenRes.data
        : detail.children || [];
      setSelectedInsurance({ ...detail, children });
      setInsuranceChildren(children);
      if (children[0]) {
        setActiveChildId(children[0].id);
        setChildForm(toChildForm(children[0]));
      }
    } catch {
      toast.error("Sug'urta tafsilotlarini yuklab bo'lmadi");
    } finally {
      setInsuranceDetailLoading(false);
    }
  };

  const closeInsuranceDetail = () => {
    setSelectedInsurance(null);
    setInsuranceChildren([]);
    setActiveChildId(null);
    setChildForm({});
  };

  const selectChild = (child: any) => {
    setActiveChildId(child.id);
    setChildForm(toChildForm(child));
  };

  const updateChildForm = (key: string, value: any) => {
    setChildForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateInsuranceStatus = async (item: any, status: "APPROVED" | "REJECTED" | "CONTACTED") => {
    if (!item?.id) return;
    setStatusUpdatingId(item.id);
    try {
      const { data } = await updateNurseInsuranceStatus(item.id, { status });
      const updated = data || { ...item, status };
      setInsurance((prev) =>
        prev.map((insuranceItem) =>
          insuranceItem.id === item.id ? { ...insuranceItem, ...updated, status: updated.status || status } : insuranceItem,
        ),
      );
      setSelectedInsurance((prev: any) =>
        prev?.id === item.id ? { ...prev, ...updated, status: updated.status || status } : prev,
      );
      toast.success(status === "APPROVED" ? "Sug'urta tasdiqlandi" : status === "REJECTED" ? "Sug'urta rad etildi" : "Status yangilandi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Statusni yangilab bo'lmadi");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const saveChildMedical = async () => {
    if (!selectedInsurance || !activeChildId) return;
    const activeChild = insuranceChildren.find((child) => child.id === activeChildId);
    if (!activeChild) return;

    const payload: Record<string, any> = {
      firstName: childForm.firstName || activeChild.firstName,
      lastName: childForm.lastName || activeChild.lastName,
      fatherName: childForm.fatherName || activeChild.fatherName || "",
      pnfl: childForm.pnfl || activeChild.pnfl,
    };

    medicalFields.forEach((field) => {
      const value = childForm[field.key];
      if (value !== "" && value !== undefined && value !== null) {
        payload[field.key] = field.type === "number" ? Number(value) : value;
      }
    });

    boolFields.forEach((field) => {
      const value = childForm[field.key];
      if (value !== "" && value !== undefined && value !== null) {
        payload[field.key] = value === true || value === "true";
      }
    });

    setChildSaving(true);
    try {
      const { data } = await updateNurseInsuranceChild(selectedInsurance.id, activeChildId, payload);
      const updatedChildren = insuranceChildren.map((child) =>
        child.id === activeChildId ? data : child,
      );
      setInsuranceChildren(updatedChildren);
      setSelectedInsurance((prev: any) => prev ? { ...prev, children: updatedChildren } : prev);
      setChildForm(toChildForm(data));
      toast.success("Bola analiz javoblari saqlandi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Saqlashda xatolik");
    } finally {
      setChildSaving(false);
    }
  };

  const renderCollection = (items: any[], emptyLabel: string) => (
    <div className="space-y-3">
      {items.map((item: any) => (
        <div
          key={item?.id}
          className="rounded-[26px] border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">{getPersonName(item)}</h3>
                {renderStatus(item?.status)}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-500">
                <span>{item?.phone || item?.user?.phone || "Telefon yo'q"}</span>
                <span>{formatDate(item?.createdAt || item?.updatedAt)}</span>
                <span>{formatMoney(item?.price || item?.amount)}</span>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
              ID: {String(item?.id || "").slice(0, 8)}
            </span>
          </div>
        </div>
      ))}
      {items.length === 0 && (
        <div className="rounded-[28px] border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center text-sm text-slate-500">
          {emptyLabel}
        </div>
      )}
    </div>
  );

  const renderInsuranceCollection = () => (
    <div className="space-y-3">
      {insurance.map((item: any) => (
        <div
          key={item?.id}
          className="rounded-[26px] border border-yellow-100 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">{getPersonName(item)}</h3>
                {renderStatus(item?.status)}
                <span className="rounded-full bg-yellow-50 px-2.5 py-1 text-xs font-semibold text-yellow-900">
                  {item?.children?.length || 0} bola
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-500">
                <span>{item?.phone || item?.user?.phone || "Telefon yo'q"}</span>
                <span>PNFL: {item?.pnfl || "kiritilmagan"}</span>
                <span>{formatDate(item?.createdAt || item?.updatedAt)}</span>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {item?.status !== "APPROVED" && item?.status !== "ACTIVE" && (
                <button
                  onClick={() => updateInsuranceStatus(item, "APPROVED")}
                  disabled={statusUpdatingId === item.id}
                  className="inline-flex items-center justify-center rounded-2xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black transition hover:bg-yellow-300 disabled:opacity-60"
                >
                  Tasdiqlash
                </button>
              )}
              {item?.status !== "REJECTED" && (
                <button
                  onClick={() => updateInsuranceStatus(item, "REJECTED")}
                  disabled={statusUpdatingId === item.id}
                  className="inline-flex items-center justify-center rounded-2xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-100 disabled:opacity-60"
                >
                  Rad etish
                </button>
              )}
              <button
                onClick={() => openInsuranceDetail(item)}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-black px-4 py-2.5 text-sm font-bold text-yellow-300 transition hover:bg-gray-900"
              >
                <FlaskConical className="h-4 w-4" />
                Analizlarni to'ldirish
              </button>
            </div>
          </div>
        </div>
      ))}
      {insurance.length === 0 && (
        <div className="rounded-[28px] border border-dashed border-yellow-200 bg-yellow-50 px-6 py-12 text-center text-sm text-slate-500">
          Sug'urta arizalari topilmadi.
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:sticky ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="border-b border-slate-100 p-5">
          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <Image src="/logo.jpg" alt="Bees" width={170} height={82} className="h-[82px] w-[170px] object-contain" />
          </div>
          <div className="mt-4 inline-flex rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-black">
            Bee&apos;s Plus admin
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {tabs.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                setTab(item.key);
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                tab === item.key
                  ? "bg-yellow-400 text-black shadow-lg shadow-yellow-100"
                  : "text-slate-600 hover:bg-yellow-50 hover:text-black"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <button
            onClick={clearNurse}
            className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium text-red-500 transition hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Chiqish
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100"
          >
            <Menu className="h-6 w-6" />
          </button>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6">
            <div>
              <h1 className="text-3xl font-semibold text-slate-950">Bee&apos;s Plus administratori</h1>
              {/* <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-500">
                Endi bu bo&apos;lim real nurse API&apos;lari bilan ishlaydi: profil, obunalar, sug&apos;urta
                arizalari va foydalanuvchi qidiruvi shu yerda.
              </p> */}
            </div>
          </div>

          <div className="mt-6 rounded-[32px] border border-yellow-100 bg-white p-6 shadow-sm">
            {loading ? (
              <p className="py-12 text-center text-sm text-slate-400">Ma&apos;lumotlar yuklanmoqda...</p>
            ) : (
              <>
                {tab !== "settings" && tab !== "medical" && tab !== "laboratory" && <BeesPlusWorkspace tab={tab} />}
                {tab === "medical" && nurseClinicId && <OwnerInsuranceSection clinicId={nurseClinicId} readonlyPurchases medicalEditable updateMemberMedical={updateNurseInsuranceMemberMedical} updatePurchaseStatusFn={updateNurseBeesPlusPurchaseStatus} />}
                {tab === "laboratory" && <NurseLaboratorySection />}

                {tab === "settings" && (
                  <div className="mx-auto max-w-xl space-y-5">
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Profil</p><h2 className="mt-2 text-xl font-black">{currentNurse?.firstName} {currentNurse?.lastName}</h2><p className="mt-1 text-sm text-slate-500">{currentNurse?.clinic?.nameUz || "Klinika"} · {currentNurse?.phone}</p></div>
                  <div className="rounded-3xl border border-slate-200 bg-white p-6">
                    <div className="flex items-center gap-3"><div className="rounded-2xl bg-yellow-100 p-3"><KeyRound className="h-6 w-6"/></div><div><h2 className="text-xl font-bold">Parolni o&apos;zgartirish</h2><p className="text-sm text-slate-500">Yangi parol kamida 12 belgidan iborat bo&apos;lsin</p></div></div>
                    <div className="mt-6 space-y-3"><input type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={(e)=>setPasswordForm({...passwordForm,currentPassword:e.target.value})} placeholder="Joriy parol" className="input w-full"/><input type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={(e)=>setPasswordForm({...passwordForm,newPassword:e.target.value})} placeholder="Yangi kuchli parol" className="input w-full"/><input type="password" autoComplete="new-password" value={passwordForm.confirmPassword} onChange={(e)=>setPasswordForm({...passwordForm,confirmPassword:e.target.value})} placeholder="Yangi parolni takrorlang" className="input w-full"/><button disabled={passwordSaving} onClick={async()=>{if(passwordForm.newPassword!==passwordForm.confirmPassword)return toast.error('Yangi parollar mos emas');setPasswordSaving(true);try{await changeNursePassword(passwordForm.currentPassword,passwordForm.newPassword);toast.success('Parol yangilandi. Qayta kiring');clearNurse();}catch(error:any){toast.error(error?.response?.data?.message||'Parol yangilanmadi')}finally{setPasswordSaving(false)}}} className="w-full rounded-2xl bg-slate-950 py-3 text-sm font-bold text-yellow-300 disabled:opacity-50">{passwordSaving?'Saqlanmoqda...':'Parolni yangilash'}</button></div>
                  </div></div>
                )}

                {false && (
                  <div>
                    <div className="relative mb-5">
                      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="PNFL, pasport, telefon yoki ism bo'yicha qidiring"
                        className="h-12 w-full rounded-2xl border border-yellow-200 bg-yellow-50 pl-11 pr-4 text-sm outline-none transition focus:border-black focus:bg-white"
                      />
                    </div>

                    {searchLoading ? (
                      <p className="py-10 text-center text-sm text-slate-400">Qidiruv ketmoqda...</p>
                    ) : (
                      renderCollection(
                        searchResults,
                        searchText.trim().length < 2
                          ? "Qidiruv uchun kamida 2 ta belgi kiriting."
                          : "Natija topilmadi.",
                      )
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {selectedInsurance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[32px] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-yellow-100 bg-yellow-50 px-6 py-5">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldPlus className="h-5 w-5 text-black" />
                  <h2 className="text-xl font-black text-black">Sug'urta arizasi</h2>
                </div>
                <p className="mt-1 text-sm text-gray-600">
                  {selectedInsurance.firstName} {selectedInsurance.lastName} / {selectedInsurance.phone}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {renderStatus(selectedInsurance.status)}
                  {selectedInsurance.status !== "APPROVED" && selectedInsurance.status !== "ACTIVE" && (
                    <button
                      onClick={() => updateInsuranceStatus(selectedInsurance, "APPROVED")}
                      disabled={statusUpdatingId === selectedInsurance.id}
                      className="rounded-2xl bg-yellow-400 px-4 py-2 text-xs font-black text-black transition hover:bg-yellow-300 disabled:opacity-60"
                    >
                      Sug'urtani tasdiqlash
                    </button>
                  )}
                  {selectedInsurance.status !== "REJECTED" && (
                    <button
                      onClick={() => updateInsuranceStatus(selectedInsurance, "REJECTED")}
                      disabled={statusUpdatingId === selectedInsurance.id}
                      className="rounded-2xl border border-rose-100 bg-white px-4 py-2 text-xs font-black text-rose-600 transition hover:bg-rose-50 disabled:opacity-60"
                    >
                      Rad etish
                    </button>
                  )}
                </div>
              </div>
              <button
                onClick={closeInsuranceDetail}
                className="rounded-2xl p-2 text-gray-500 transition hover:bg-white hover:text-black"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {insuranceDetailLoading ? (
              <div className="py-16 text-center text-sm text-gray-500">Sug'urta ma'lumotlari yuklanmoqda...</div>
            ) : (
              <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[290px_1fr]">
                <aside className="border-b border-yellow-100 bg-white p-4 lg:border-b-0 lg:border-r">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-black">
                    <Baby className="h-4 w-4" />
                    Bolalar
                  </h3>
                  <div className="space-y-2">
                    {insuranceChildren.map((child) => (
                      <button
                        key={child.id}
                        onClick={() => selectChild(child)}
                        className={`w-full rounded-2xl border p-3 text-left transition ${
                          activeChildId === child.id
                            ? "border-yellow-300 bg-yellow-100"
                            : "border-gray-100 bg-white hover:bg-yellow-50"
                        }`}
                      >
                        <div className="font-bold text-black">{child.firstName} {child.lastName}</div>
                        <div className="mt-1 text-xs text-gray-500">PNFL: {child.pnfl}</div>
                        {child.bodyMassIndex && (
                          <div className="mt-1 text-xs font-semibold text-yellow-800">BMI: {child.bodyMassIndex}</div>
                        )}
                      </button>
                    ))}
                    {insuranceChildren.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-yellow-200 bg-yellow-50 p-4 text-center text-sm text-gray-500">
                        Bu arizada bola ma'lumoti yo'q.
                      </div>
                    )}
                  </div>
                </aside>

                <section className="min-h-0 overflow-y-auto p-5">
                  {activeChildId ? (
                    <div className="space-y-5">
                      <div className="rounded-[24px] border border-yellow-100 bg-yellow-50 p-4">
                        <h3 className="mb-3 text-sm font-black text-black">Bola asosiy ma'lumotlari</h3>
                        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                          {childIdentityKeys.map((key) => (
                            <MedicalInput
                              key={key}
                              label={key === "pnfl" ? "PNFL" : key === "fatherName" ? "Otasining ismi" : key === "firstName" ? "Ism" : "Familiya"}
                              value={childForm[key] ?? ""}
                              onChange={(value) => updateChildForm(key, value)}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="rounded-[24px] border border-gray-100 bg-white p-4">
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-black">
                          <FlaskConical className="h-4 w-4" />
                          Analiz va tibbiy ko'rik javoblari
                        </h3>
                        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                          {medicalFields.map((field) => (
                            <MedicalInput
                              key={field.key}
                              label={field.label}
                              type={field.type}
                              value={childForm[field.key] ?? ""}
                              onChange={(value) => updateChildForm(field.key, value)}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="rounded-[24px] border border-gray-100 bg-white p-4">
                        <h3 className="mb-3 text-sm font-black text-black">Qo'shimcha belgilar</h3>
                        <div className="grid gap-3 md:grid-cols-2">
                          {boolFields.map((field) => (
                            <label key={field.key} className="flex items-center justify-between rounded-2xl border border-yellow-100 bg-yellow-50 px-4 py-3 text-sm font-semibold text-black">
                              {field.label}
                              <select
                                value={childForm[field.key] === true ? "true" : childForm[field.key] === false ? "false" : ""}
                                onChange={(event) => updateChildForm(field.key, event.target.value)}
                                className="rounded-xl border border-yellow-200 bg-white px-3 py-2 text-sm outline-none focus:border-black"
                              >
                                <option value="">Tanlanmagan</option>
                                <option value="true">Ha</option>
                                <option value="false">Yo'q</option>
                              </select>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="sticky bottom-0 flex justify-end border-t border-yellow-100 bg-white/95 py-4 backdrop-blur">
                        <button
                          onClick={saveChildMedical}
                          disabled={childSaving}
                          className="inline-flex items-center gap-2 rounded-2xl bg-black px-6 py-3 text-sm font-bold text-yellow-300 transition hover:bg-gray-900 disabled:opacity-60"
                        >
                          <Save className="h-4 w-4" />
                          {childSaving ? "Saqlanmoqda..." : "Analiz javoblarini saqlash"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[28px] border border-dashed border-yellow-200 bg-yellow-50 px-6 py-16 text-center text-sm text-gray-500">
                      Analiz to'ldirish uchun bolani tanlang.
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MedicalInput({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: any;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-2xl border border-yellow-200 bg-white px-3 text-sm text-black outline-none transition focus:border-black"
      />
    </label>
  );
}
