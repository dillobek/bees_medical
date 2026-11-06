"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, MessageCircle, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import OtpStep from "./OtpStep";

type ResetRequest = (identifier: string) => Promise<{ data: { challengeId?: string; delivered?: boolean } }>;
type ResetVerify = (challengeId: string, code: string, newPassword: string) => Promise<unknown>;

interface PasswordResetFlowProps {
  title: string;
  identifierLabel: string;
  identifierPlaceholder: string;
  requestReset: ResetRequest;
  verifyReset: ResetVerify;
  onBack: () => void;
}

export default function PasswordResetFlow({
  title,
  identifierLabel,
  identifierPlaceholder,
  requestReset,
  verifyReset,
  onBack,
}: PasswordResetFlowProps) {
  const [identifier, setIdentifier] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const request = async () => {
    if (identifier.trim().length < 3) return toast.error(`${identifierLabel}ni kiriting`);
    setLoading(true);
    try {
      const { data } = await requestReset(identifier.trim());
      if (data.challengeId && data.delivered) {
        setChallengeId(data.challengeId);
        toast.success("Tasdiqlash kodi Bee's botga yuborildi");
      } else {
        toast.success("Agar hisob topilib Telegram bilan bog‘langan bo‘lsa, kod yuborildi");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Kod yuborib bo‘lmadi. Keyinroq qayta urinib ko‘ring");
    } finally {
      setLoading(false);
    }
  };

  const complete = async (code: string) => {
    if (newPassword.length < 8) return toast.error("Yangi parol kamida 8 belgidan iborat bo‘lsin");
    if (newPassword !== repeatPassword) return toast.error("Yangi parollar bir xil emas");
    setLoading(true);
    try {
      await verifyReset(challengeId, code, newPassword);
      toast.success("Parol yangilandi. Endi yangi parol bilan kiring");
      onBack();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Kod yoki parol tekshirilmadi");
    } finally {
      setLoading(false);
    }
  };

  if (challengeId) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-primary-100 bg-primary-50/60 p-4 text-sm text-ink-600">
          <div className="flex gap-3"><MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" /><p>Telegram botga yuborilgan 6 xonali kodni kiriting va yangi parolni belgilang.</p></div>
        </div>
        <label className="block text-sm font-medium text-ink-900">Yangi parol
          <div className="mt-2 flex h-14 items-center rounded-2xl border border-line bg-white px-4 focus-within:border-primary-400">
            <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" placeholder="Kamida 8 belgi" />
            <button type="button" onClick={() => setShowPassword((value) => !value)} className="ml-2 text-ink-300 hover:text-ink-500">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
          </div>
        </label>
        <label className="block text-sm font-medium text-ink-900">Yangi parolni takrorlang
          <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={repeatPassword} onChange={(e) => setRepeatPassword(e.target.value)} className="mt-2 h-14 w-full rounded-2xl border border-line bg-white px-4 text-[15px] outline-none focus:border-primary-400" placeholder="••••••••" />
        </label>
        <OtpStep loading={loading} onBack={() => setChallengeId("")} onVerify={complete} actionLabel="Parolni yangilash" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-50 text-primary-600"><KeyRound className="h-5 w-5" /></div>
        <h2 className="mt-4 text-xl font-bold text-ink-950">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-ink-500">Tasdiqlash kodi faqat ushbu profilga avval bog‘langan Telegram hisobiga yuboriladi.</p>
      </div>
      <label className="block text-sm font-medium text-ink-900">{identifierLabel}
        <input autoFocus autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void request()} placeholder={identifierPlaceholder} className="mt-2 h-14 w-full rounded-2xl border border-line bg-white px-4 text-[15px] outline-none focus:border-primary-400" />
      </label>
      <div className="flex gap-3 rounded-2xl bg-canvas p-3 text-xs leading-5 text-ink-500"><ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" /><p>Kod 5 daqiqa amal qiladi, bir marta ishlatiladi va urinishlar cheklangan.</p></div>
      <button onClick={() => void request()} disabled={loading} className="h-14 w-full rounded-2xl bg-primary-400 text-[15px] font-bold text-ink-900 transition hover:bg-primary-500 disabled:opacity-60">{loading ? "Yuborilmoqda..." : "Telegramga kod yuborish"}</button>
      <button type="button" onClick={onBack} className="w-full text-sm font-semibold text-ink-500 hover:text-ink-900">Kirish sahifasiga qaytish</button>
    </div>
  );
}
