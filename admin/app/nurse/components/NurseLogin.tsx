"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import AuthShell from "../../../components/portal/AuthShell";
import OtpStep from "../../../components/portal/OtpStep";
import { loginNurse, verifyNurseOtp } from "../../../lib/api";

interface NurseLoginProps {
  onLogin: (nurse: any) => void;
  onBack?: () => void;
  domainHint?: string;
}

export default function NurseLogin({ onLogin, onBack, domainHint }: NurseLoginProps) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [challengeId, setChallengeId] = useState("");

  const submit = async () => {
    if (login.trim().length < 8) { toast.error("Username yoki telefonni kiriting"); return; }
    if (!password) { toast.error("Parolni kiriting"); return; }
    setLoading(true);
    try {
      const { data } = await loginNurse(login.trim(), password);
      setChallengeId(data.challengeId);
      toast.success("Tasdiqlash kodi Bee's botga yuborildi");
    } catch (error: any) {
      if (error?.response?.status === 404) {
        toast.error("Bee's Plus admin API ulanmagan");
      } else {
        toast.error(error?.response?.data?.message || "Login yoki parol xato");
      }
    }
    setLoading(false);
  };

  return (
    <AuthShell onBack={onBack} domainHint={domainHint} title="Bee's Plus" badge="admin boshqaruvi" subtitle="Obunalar, to'lovlar, tibbiy ma'lumotlar va support" accentClass="bees-plus">
      {challengeId ? <OtpStep loading={loading} onBack={() => setChallengeId("")} onVerify={async (code) => { setLoading(true); try { const { data } = await verifyNurseOtp(challengeId, code); toast.success("Xush kelibsiz"); onLogin({ ...(data?.data || data), accessToken: data?.accessToken, refreshToken: data?.refreshToken }); } catch (error: any) { toast.error(error?.response?.data?.message || "Kod noto'g'ri"); } finally { setLoading(false); } }} /> :
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-[#1a1a1a] mb-2">Username yoki telefon</label>
          <input
            type="text"
            value={login}
            onChange={(event) => setLogin(event.target.value)}
            autoComplete="username"
            placeholder="ham_bees_7x9k2m"
            className="w-full h-14 rounded-2xl border border-[#e0e0e0] bg-white px-4 text-[15px] text-[#1a1a1a] placeholder:text-[#bbb] outline-none transition focus:border-[#F5A800]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1a1a1a] mb-2">Parol</label>
          <div className="flex items-center h-14 rounded-2xl border border-[#e0e0e0] bg-white px-4 focus-within:border-[#F5A800] transition">
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              className="flex-1 text-[15px] text-[#1a1a1a] placeholder:text-[#bbb] outline-none bg-transparent"
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
            <button type="button" onClick={() => setShowPw((p) => !p)} className="text-[#bbb] hover:text-[#777] transition ml-2">
              {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>
        <button onClick={submit} disabled={loading} className="w-full h-14 rounded-2xl bg-[#F5A800] text-[15px] font-bold text-[#1a1a1a] transition hover:bg-[#e09b00] active:scale-[0.98] disabled:opacity-60 mt-1">
          {loading ? "Kuting..." : "Kirish"}
        </button>
      </div>
      }
    </AuthShell>
  );
}
