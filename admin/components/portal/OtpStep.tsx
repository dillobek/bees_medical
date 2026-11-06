"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";

export default function OtpStep({ loading, onVerify, onBack, actionLabel = "Kirishni tasdiqlash" }: { loading: boolean; onVerify: (code: string) => void; onBack: () => void; actionLabel?: string }) {
  const [code, setCode] = useState("");
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-primary-200 bg-primary-50 p-4">
        <ShieldCheck className="h-7 w-7 text-primary-600" />
        <h3 className="mt-2 font-bold text-ink-950">Telegram orqali tasdiqlang</h3>
        <p className="mt-1 text-sm leading-6 text-ink-500">Bee&apos;s botga yuborilgan 6 xonali kodni kiriting. Kod 5 daqiqa amal qiladi.</p>
      </div>
      <label className="block text-sm font-medium text-ink-700">
        Tasdiqlash kodi
        <input
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          onKeyDown={(event) => event.key === "Enter" && code.length === 6 && onVerify(code)}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="000000"
          className="ring-focus mt-2 h-14 w-full rounded-2xl border border-ink-100 text-center text-2xl font-black tracking-[.35em] outline-none transition focus:border-primary-400"
        />
      </label>
      <button
        disabled={loading || code.length !== 6}
        onClick={() => onVerify(code)}
        className="btn-primary h-14 w-full text-base"
      >
        {loading ? "Tekshirilmoqda..." : actionLabel}
      </button>
      <button onClick={onBack} className="w-full py-2 text-sm font-medium text-ink-400 transition hover:text-ink-700">
        Login sahifasiga qaytish
      </button>
    </div>
  );
}
