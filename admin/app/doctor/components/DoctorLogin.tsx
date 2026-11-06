"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import AuthShell from "../../../components/portal/AuthShell";
import OtpStep from "../../../components/portal/OtpStep";
import PasswordResetFlow from "../../../components/portal/PasswordResetFlow";
import { loginDoctor, requestDoctorPasswordReset, verifyDoctorOtp, verifyDoctorPasswordReset } from "../../../lib/api";

interface DoctorLoginProps {
  onLogin: (doctor: any) => void;
  onBack?: () => void;
  domainHint?: string;
}

export default function DoctorLogin({ onLogin, onBack, domainHint }: DoctorLoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [resetMode, setResetMode] = useState(false);

  const submit = async () => {
    if (username.trim().length < 4) { toast.error("Username kiriting"); return; }
    if (!password) { toast.error("Parolni kiriting"); return; }
    setLoading(true);
    try {
      const { data } = await loginDoctor(username.trim(), password);
      setChallengeId(data.challengeId);
      toast.success("Tasdiqlash kodi Bee's botga yuborildi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Login yoki parol xato");
    }
    setLoading(false);
  };

  return (
    <AuthShell
      onBack={onBack}
      domainHint={domainHint}
      title="Shifokor kabineti"
      badge="bir joyda"
      subtitle="Qabul jadvali, bemorlar, tashriflar va ish statistikasi — barchasi tez va qulay."
    >
      {resetMode ? <PasswordResetFlow
        title="Shifokor parolini tiklash"
        identifierLabel="Username yoki telefon"
        identifierPlaceholder="doctor.username"
        requestReset={requestDoctorPasswordReset}
        verifyReset={verifyDoctorPasswordReset}
        onBack={() => setResetMode(false)}
      /> : challengeId ? <OtpStep loading={loading} onBack={() => setChallengeId("")} onVerify={async (code) => { setLoading(true); try { const { data } = await verifyDoctorOtp(challengeId, code); toast.success("Xush kelibsiz"); onLogin(data); } catch (error: any) { toast.error(error?.response?.data?.message || "Kod noto'g'ri"); } finally { setLoading(false); } }} /> :
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-ink-900 mb-2">Username</label>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value.toLowerCase())}
            autoComplete="username"
            placeholder="doctor.username"
            className="w-full h-14 rounded-2xl border border-line bg-white px-4 text-[15px] text-ink-900 placeholder:text-ink-300 outline-none transition focus:border-primary-400"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-ink-900 mb-2">Parol</label>
          <div className="flex items-center h-14 rounded-2xl border border-line bg-white px-4 focus-within:border-primary-400 transition">
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="flex-1 text-[15px] text-ink-900 placeholder:text-ink-300 outline-none bg-transparent"
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
            <button type="button" onClick={() => setShowPw((p) => !p)} className="text-ink-300 hover:text-ink-500 transition ml-2">
              {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>
        <button onClick={submit} disabled={loading} className="w-full h-14 rounded-2xl bg-primary-400 text-[15px] font-bold text-ink-900 transition hover:bg-primary-500 active:scale-[0.98] disabled:opacity-60 mt-1">
          {loading ? "Kuting..." : "Kirish"}
        </button>
        <button type="button" onClick={() => setResetMode(true)} className="w-full pt-1 text-sm font-semibold text-ink-500 hover:text-ink-900">Parolni unutdingizmi?</button>
      </div>
      }
    </AuthShell>
  );
}
