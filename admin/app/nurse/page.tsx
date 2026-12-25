"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FlaskConical, KeyRound, LogOut, Menu, Settings } from "lucide-react";
import toast from "react-hot-toast";
import NurseLogin from "./components/NurseLogin";
import NurseLaboratorySection from "./components/NurseLaboratorySection";
import { useAuthStore } from "../../lib/store";
import { changeNursePassword, getNurseProfile } from "../../lib/api";

/** Hamshira paneli. Bee's Plus boshqaruvi alohida — plus.bees.uz. */
type NurseTab = "laboratory" | "settings";

export default function NursePage({ domainHint }: { domainHint?: string }) {
  const router = useRouter();
  const { nurseUser, setNurseUser, clearNurse, _hasHydrated } = useAuthStore();
  const currentNurse = nurseUser?.data || nurseUser;
  const nurseId = currentNurse?.id;
  const nursePhone = currentNurse?.phone;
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
  const [tab, setTab] = useState<NurseTab>("laboratory");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordSaving, setPasswordSaving] = useState(false);

  const tabs = useMemo(
    () =>
      [
        { key: "laboratory", label: "Laboratoriya natijalari", icon: <FlaskConical className="h-5 w-5" /> },
        { key: "settings", label: "Sozlamalar", icon: <Settings className="h-5 w-5" /> },
      ] as { key: NurseTab; label: string; icon: React.ReactNode }[],
    [],
  );

  // Profilni yangilash (klinika, ism) — tokenlar saqlanib qoladi.
  useEffect(() => {
    if (!nurseId && !nursePhone) return;
    let cancelled = false;
    getNurseProfile()
      .then((profileRes) => {
        if (cancelled || !profileRes.data) return;
        setNurseUser({
          ...(profileRes.data?.data || profileRes.data),
          accessToken: nurseAccessToken,
          refreshToken: nurseRefreshToken,
        });
      })
      .catch(() => {
        if (!cancelled) toast.error("Hamshira ma'lumotlarini yuklab bo'lmadi");
      });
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
    return <NurseLogin onLogin={(data) => setNurseUser(data)} onBack={() => router.push("/")} domainHint={domainHint} />;
  }

  const changePassword = async () => {
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("Yangi parollar mos emas");
      return;
    }
    setPasswordSaving(true);
    try {
      await changeNursePassword(passwordForm.currentPassword, passwordForm.newPassword);
      toast.success("Parol yangilandi. Qayta kiring");
      clearNurse();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Parol yangilanmadi");
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white">
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:sticky ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="border-b border-slate-100 p-5">
          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <Image src="/logo.jpg" alt="Bees" width={170} height={82} className="h-[82px] w-[170px] object-contain" />
          </div>
          <div className="mt-4 inline-flex rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-black">Hamshira paneli</div>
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
                tab === item.key ? "bg-yellow-400 text-black shadow-lg shadow-yellow-100" : "text-slate-600 hover:bg-yellow-50 hover:text-black"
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
          <button onClick={() => setSidebarOpen(true)} className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100" aria-label="Menyu">
            <Menu className="h-6 w-6" />
          </button>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <h1 className="mb-6 text-3xl font-semibold text-slate-950">Hamshira paneli</h1>

          <div className="rounded-[32px] border border-yellow-100 bg-white p-6 shadow-sm">
            {tab === "laboratory" && <NurseLaboratorySection />}

            {tab === "settings" && (
              <div className="mx-auto max-w-xl space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Profil</p>
                  <h2 className="mt-2 text-xl font-black">
                    {currentNurse?.firstName} {currentNurse?.lastName}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {currentNurse?.clinic?.nameUz || "Klinika"} · {currentNurse?.phone}
                  </p>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-white p-6">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-yellow-100 p-3">
                      <KeyRound className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold">Parolni o&apos;zgartirish</h2>
                      <p className="text-sm text-slate-500">Yangi parol kamida 12 belgidan iborat bo&apos;lsin</p>
                    </div>
                  </div>
                  <div className="mt-6 space-y-3">
                    <input type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} placeholder="Joriy parol" className="input w-full" />
                    <input type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} placeholder="Yangi kuchli parol" className="input w-full" />
                    <input type="password" autoComplete="new-password" value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} placeholder="Yangi parolni takrorlang" className="input w-full" />
                    <button disabled={passwordSaving} onClick={() => void changePassword()} className="w-full rounded-2xl bg-slate-950 py-3 text-sm font-bold text-yellow-300 disabled:opacity-50">
                      {passwordSaving ? "Saqlanmoqda..." : "Parolni yangilash"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
