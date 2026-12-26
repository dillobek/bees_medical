"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import AuthShell from "../../../components/portal/AuthShell";
import OtpStep from "../../../components/portal/OtpStep";
import PasswordResetFlow from "../../../components/portal/PasswordResetFlow";
import { loginCrm, loginFounder, loginOwner, loginPlus, requestClinicPasswordReset, verifyClinicPasswordReset, verifyCrmOtp, verifyCrmTelegramLink } from "../../../lib/api";

type AdminMode = "FOUNDER" | "PLUS_ADMIN" | "CLINIC_OWNER" | "CRM";

interface Props {
  onLogin: (d: any, r: any) => void;
  onBack?: () => void;
  allowedModes?: AdminMode[];
  initialMode?: AdminMode;
  domainHint?: string;
  formOnly?: boolean;
}

export default function AdminLogin({
  onLogin,
  onBack,
  allowedModes = ["FOUNDER", "CLINIC_OWNER"],
  initialMode = "FOUNDER",
  domainHint,
  formOnly,
}: Props) {
  const safeInitialMode = useMemo(
    () => (allowedModes.includes(initialMode) ? initialMode : allowedModes[0]),
    [allowedModes, initialMode],
  );
  const [mode, setMode] = useState<AdminMode>(safeInitialMode);
  const [username, setUsername] = useState("");
  const [digits, setDigits] = useState(""); // faqat +998 dan keyingi qism
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [telegramLink, setTelegramLink] = useState<{ linkId: string; url: string }>();
  const [resetMode, setResetMode] = useState(false);

  const PREFIX = "+998";

  const handlePhone = (val: string) => {
    // faqat raqamlar, max 9 ta
    const clean = val.replace(/\D/g, "").slice(0, 9);
    setDigits(clean);
  };

  // input value = "+998" + digits
  const inputValue = PREFIX + digits;

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    // agar prefix o'chirilmoqchi bo'lsa — yo'qqa chiqar
    if (!val.startsWith(PREFIX)) {
      setDigits("");
      return;
    }
    const after = val.slice(PREFIX.length);
    handlePhone(after);
  };

  const submit = async () => {
    if (mode !== "CLINIC_OWNER" && username.trim().length < 3) {
      toast.error("Username kamida 8 belgidan iborat bo'lishi kerak");
      return;
    }
    if (mode === "CLINIC_OWNER" && digits.length !== 9) {
      toast.error("To'g'ri telefon raqam kiriting: +998XXXXXXXXX");
      return;
    }
    if (!password) {
      toast.error("Parolni kiriting");
      return;
    }
    setLoading(true);
    try {
      const { data } = mode === "FOUNDER" ? await loginFounder(username.trim(), password)
        : mode === "PLUS_ADMIN" ? await loginPlus(username.trim(), password)
        : mode === "CRM" ? await loginCrm(username.trim(), password)
        : await loginOwner(PREFIX + digits, password);
      if (mode === "CRM" && data?.otpRequired) {
        setChallengeId(data.challengeId);
        setLoading(false);
        toast.success("Tasdiqlash kodi Bee's botga yuborildi");
        return;
      }
      if (mode === "CRM" && data?.telegramLinkRequired) {
        setTelegramLink({ linkId: data.linkId, url: data.telegramLink });
        setLoading(false);
        return;
      }
      toast.success("Kirish muvaffaqiyatli");
      onLogin(data, mode === "CRM" ? data.role : mode);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Login yoki parol xato");
    }
    setLoading(false);
  };

  return (
    <AuthShell onBack={onBack} domainHint={domainHint} formOnly={formOnly}>
      {resetMode ? <PasswordResetFlow
        title="Klinika kabineti parolini tiklash"
        identifierLabel="CRM username yoki klinika telefoni"
        identifierPlaceholder="clinic.admin yoki +998901234567"
        requestReset={requestClinicPasswordReset}
        verifyReset={verifyClinicPasswordReset}
        onBack={() => setResetMode(false)}
      /> : challengeId ? <OtpStep loading={loading} onBack={() => setChallengeId("")} onVerify={async (code) => { setLoading(true); try { const { data } = await verifyCrmOtp(challengeId, code); toast.success("Kirish tasdiqlandi"); onLogin(data, data.role); } catch (error: any) { toast.error(error?.response?.data?.message || "Kod noto'g'ri"); } finally { setLoading(false); } }} /> : telegramLink ? <div className="space-y-5"><div><h2 className="text-xl font-bold text-ink-950">Telegramni bog‘lang</h2><p className="mt-2 text-sm leading-6 text-ink-500">Xavfsizlik uchun ushbu kabinetga Telegram akkauntingizni bir marta bog‘lang. Keyingi kodlar shu botga yuboriladi.</p></div><a href={telegramLink.url} target="_blank" rel="noreferrer" className="flex h-14 items-center justify-center rounded-2xl bg-primary-400 text-[15px] font-bold text-ink-900 hover:bg-primary-500">Telegram botni ochish</a><button onClick={async () => { setLoading(true); try { const { data } = await verifyCrmTelegramLink(telegramLink.linkId); if (data?.otpRequired) { setChallengeId(data.challengeId); setTelegramLink(undefined); toast.success("Tasdiqlash kodi botga yuborildi"); } else toast.error("Botda bog‘lash tugallanmagan"); } catch (error: any) { toast.error(error?.response?.data?.message || "Bog‘lash tekshirilmadi"); } finally { setLoading(false); } }} disabled={loading} className="h-14 w-full rounded-2xl border border-line text-[15px] font-bold text-ink-700 hover:bg-ink-50 disabled:opacity-60">{loading ? "Tekshirilmoqda..." : "Bog‘lanishni tekshirish"}</button><button type="button" onClick={() => setTelegramLink(undefined)} className="w-full text-sm font-semibold text-ink-500 hover:text-ink-900">Kirish sahifasiga qaytish</button></div> : <>
      {allowedModes.length > 1 && (
        <div className={`mb-6 grid gap-2 bg-canvas rounded-2xl p-1 ${allowedModes.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
          {allowedModes.map((role) => (
            <button
              key={role}
              onClick={() => setMode(role)}
              className={`rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                mode === role
                  ? "bg-white text-ink-900 shadow-sm"
                  : "text-ink-400 hover:text-ink-500"
              }`}
            >
              {role === "FOUNDER" ? "Founder" : role === "PLUS_ADMIN" ? "Plus" : role === "CRM" ? "CRM xodimi" : "Eski login"}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {/* Founder username / clinic owner phone */}
        <div>
          <label className="block text-sm font-medium text-ink-900 mb-2">
            {mode === "CLINIC_OWNER" ? "Telefon raqami" : "Username"}
          </label>
          {mode !== "CLINIC_OWNER" ? (
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              spellCheck={false}
              placeholder="Username"
              className="w-full h-14 rounded-2xl border border-line bg-white px-4 text-[15px] text-ink-900 placeholder:text-ink-300 outline-none transition focus:border-primary-400"
            />
          ) : (
            <input
              type="tel"
              value={inputValue}
              onChange={onInputChange}
              inputMode="numeric"
              autoComplete="username"
              placeholder="+998"
              className="w-full h-14 rounded-2xl border border-line bg-white px-4 text-[15px] text-ink-900 placeholder:text-ink-300 outline-none transition focus:border-primary-400"
            />
          )}
        </div>

        {/* Password */}
        <div>
          <label className="block text-sm font-medium text-ink-900 mb-2">
            Parol
          </label>
          <div className="flex items-center h-14 rounded-2xl border border-line bg-white px-4 focus-within:border-primary-400 transition">
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              className="flex-1 text-[15px] text-ink-900 placeholder:text-ink-300 outline-none bg-transparent"
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
            <button
              type="button"
              onClick={() => setShowPw((p) => !p)}
              className="text-ink-300 hover:text-ink-500 transition ml-2"
            >
              {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <button
          onClick={submit}
          disabled={loading}
          className="w-full h-14 rounded-2xl bg-primary-400 text-[15px] font-bold text-ink-900 transition hover:bg-primary-500 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed mt-1"
        >
          {loading ? "Kuting..." : "Kirish"}
        </button>
        {(mode === "CRM" || mode === "CLINIC_OWNER") && <button type="button" onClick={() => setResetMode(true)} className="w-full pt-1 text-sm font-semibold text-ink-500 hover:text-ink-900">Parolni unutdingizmi?</button>}
      </div>
      </>}
    </AuthShell>
  );
}
