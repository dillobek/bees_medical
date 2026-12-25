'use client';

// ─────────────────────────────────────────────────────────────────────────
// Click orqali ilova (webapp) ichida karta bilan to'lov — Click saytiga
// yo'naltirilmaydi. Oqim (API: /click/card/*):
//   1) karta raqami + amal muddati → Click kartaga bog'langan raqamga SMS yuboradi
//   2) SMS kod → karta tasdiqlanadi
//   3) to'lov → summa serverda hisoblanadi
// Karta ma'lumoti brauzerda saqlanmaydi; token bir martalik.
//
// Ishlatish:  <ClickCardHost lang={lang} /> bir marta joylanadi, keyin istalgan joyda
//   const paid = await payWithClickCard({ target: 'appointment', id, amount, title });
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Check, Loader2, Lock, X } from 'lucide-react';
import { clickCardPay, clickCardRequest, clickCardVerify, type ClickCardTarget } from '../lib/api';

type Lang = 'UZ' | 'RU';

export interface ClickCardRequest {
  target: ClickCardTarget;
  /** appointment: navbat id; insurance: paymentId; doctor-subscription: obuna id */
  id?: string;
  purchaseId?: string;
  /** Faqat BeCoin to'ldirish (topup) uchun */
  topupAmount?: number;
  /** Ko'rsatish uchun summa (haqiqiy summani server hisoblaydi) */
  amount: number;
  title: string;
}

interface Store {
  request: (ClickCardRequest & { resolve: (paid: boolean) => void }) | null;
  open: (r: ClickCardRequest & { resolve: (paid: boolean) => void }) => void;
  close: () => void;
}

const useClickCard = create<Store>((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
}));

/** Karta oynasini ochadi; to'lov muvaffaqiyatli bo'lsa true qaytaradi. */
export function payWithClickCard(r: ClickCardRequest): Promise<boolean> {
  return new Promise((resolve) => useClickCard.getState().open({ ...r, resolve }));
}

const t = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const som = (v: number, lang: Lang) => `${v.toLocaleString('ru-RU').replace(/ /g, ' ')} ${t(lang, "so'm", 'сум')}`;
const errText = (e: any, fallback: string) => {
  const m = e?.response?.data?.message;
  return (Array.isArray(m) ? m[0] : m) || fallback;
};

function formatCard(value: string) {
  return value.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
}
function formatExpiry(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}
function brand(digits: string) {
  if (digits.startsWith('8600') || digits.startsWith('5614')) return 'UZCARD';
  if (digits.startsWith('9860')) return 'HUMO';
  return '';
}

export function ClickCardHost({ lang }: { lang: Lang }) {
  const { request, close } = useClickCard();
  if (!request) return null;
  return (
    <ClickCardModal
      key={`${request.target}:${request.id ?? request.purchaseId ?? request.topupAmount}`}
      lang={lang}
      request={request}
      onDone={(paid) => {
        request.resolve(paid);
        close();
      }}
    />
  );
}

function ClickCardModal({ lang, request, onDone }: { lang: Lang; request: ClickCardRequest; onDone: (paid: boolean) => void }) {
  const [step, setStep] = useState<'card' | 'sms' | 'done'>('card');
  const [card, setCard] = useState('');
  const [expiry, setExpiry] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [masked, setMasked] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  const digits = card.replace(/\D/g, '');
  const mmyy = expiry.replace(/\D/g, '');
  const cardOk = digits.length === 16 && /^(0[1-9]|1[0-2])\d{2}$/.test(mmyy);
  const codeOk = /^\d{5,6}$/.test(code);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy && step !== 'done') onDone(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, step, onDone]);

  const run = async (fn: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(errText(e, fallback)); } finally { setBusy(false); }
  };

  const requestCode = () => run(async () => {
    const { data } = await clickCardRequest({ cardNumber: digits, expireDate: mmyy });
    tokenRef.current = data.cardToken;
    setPhone(data.phoneNumber ?? null);
    setCode('');
    setStep('sms');
  }, t(lang, 'Karta tekshirilmadi', 'Не удалось проверить карту'));

  const confirmAndPay = () => run(async () => {
    const cardToken = tokenRef.current;
    if (!cardToken) return;
    const { data } = await clickCardVerify({ cardToken, smsCode: code });
    setMasked(data.cardNumber ?? null);
    await clickCardPay({ cardToken, target: request.target, id: request.id, purchaseId: request.purchaseId, amount: request.topupAmount });
    setStep('done');
  }, t(lang, "To'lov amalga oshmadi", 'Оплата не прошла'));

  const field = 'h-[54px] w-full rounded-2xl bg-slate-100 px-4 text-[17px] tracking-wide text-ink-950 outline-none ring-[#0a84ff]/40 transition focus:bg-white focus:ring-2 tabular-nums';

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink-950/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => { if (!busy && step !== 'done') onDone(false); }}>
      <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Click">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-[#0a84ff] px-2.5 py-1 text-[15px] font-extrabold tracking-tight text-white">click</span>
          <span className="min-w-0 flex-1 truncate text-[15px] text-slate-500">{request.title}</span>
          {step !== 'done' && (
            <button type="button" onClick={() => onDone(false)} disabled={busy} aria-label={t(lang, 'Yopish', 'Закрыть')}
              className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 disabled:opacity-50"><X className="h-4 w-4" /></button>
          )}
        </div>
        <p className="mt-3 text-[32px] font-bold tracking-tight text-ink-950">{som(request.amount, lang)}</p>

        {step === 'card' && (
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (cardOk) void requestCode(); }}>
            <div className="relative aspect-[1.9] overflow-hidden rounded-[18px] bg-gradient-to-br from-[#1c1c1e] to-[#3a3a3c] p-4 text-white shadow-[0_14px_30px_-14px_rgba(0,0,0,.6)]">
              <div className="flex items-center justify-between">
                <span className="bm-gold-flat h-6 w-9 rounded-md" />
                <span className="text-[15px] font-extrabold tracking-widest">{brand(digits)}</span>
              </div>
              <p className="absolute bottom-11 left-4 right-4 truncate text-[21px] font-semibold tracking-[.12em] tabular-nums">
                {(digits + '•'.repeat(16 - digits.length)).replace(/(.{4})(?=.)/g, '$1  ')}
              </p>
              <p className="absolute bottom-4 left-4 text-sm tracking-widest text-[#b0b0b5]">{expiry || 'MM/YY'}</p>
            </div>
            <label className="block">
              <span className="mb-1.5 ml-1 block text-[13px] text-slate-500">{t(lang, 'Karta raqami', 'Номер карты')}</span>
              <input className={field} inputMode="numeric" autoComplete="cc-number" placeholder="8600 0000 0000 0000" autoFocus
                value={card} onChange={(e) => { setCard(formatCard(e.target.value)); setError(''); }} />
            </label>
            <label className="block">
              <span className="mb-1.5 ml-1 block text-[13px] text-slate-500">{t(lang, 'Amal qilish muddati', 'Срок действия')}</span>
              <input className={field} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY"
                value={expiry} onChange={(e) => { setExpiry(formatExpiry(e.target.value)); setError(''); }} />
            </label>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <PayButton disabled={!cardOk} busy={busy}>{t(lang, 'SMS kod olish', 'Получить СМС-код')}</PayButton>
            <p className="flex items-center justify-center gap-1.5 text-[12.5px] text-slate-500">
              <Lock className="h-3.5 w-3.5" />{t(lang, "Uzcard va Humo · karta ma'lumoti saqlanmaydi", 'Uzcard и Humo · данные карты не сохраняются')}
            </p>
          </form>
        )}

        {step === 'sms' && (
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (codeOk) void confirmAndPay(); }}>
            <p className="text-[15px] text-slate-500">
              {phone ? t(lang, `Kod ${phone} raqamiga yuborildi`, `Код отправлен на ${phone}`) : t(lang, 'Kod kartangizga bog‘langan raqamga yuborildi', 'Код отправлен на номер карты')}
            </p>
            <input className={`${field} text-center text-[26px] tracking-[.5em]`} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" autoFocus
              value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} />
            {error && <p className="text-sm text-red-500">{error}</p>}
            <PayButton disabled={!codeOk} busy={busy}>{t(lang, "To'lash", 'Оплатить')} · {som(request.amount, lang)}</PayButton>
            <button type="button" disabled={busy} onClick={() => { setStep('card'); setError(''); }}
              className="w-full py-2 text-[15px] font-medium text-[#0a84ff] disabled:opacity-50">{t(lang, 'Boshqa karta', 'Другая карта')}</button>
          </form>
        )}

        {step === 'done' && (
          <div className="mt-4 text-center">
            <div className="mx-auto grid h-[72px] w-[72px] animate-[bm-pop_.42s_cubic-bezier(.34,1.56,.64,1)] place-items-center rounded-full bg-emerald-50">
              <Check className="h-10 w-10 text-emerald-600" strokeWidth={2.6} />
            </div>
            <p className="mt-3 text-xl font-bold text-ink-950">{t(lang, "To'lov qabul qilindi", 'Оплата принята')}</p>
            {masked && <p className="mt-1 text-[14.5px] text-slate-500">{masked}</p>}
            <button type="button" onClick={() => onDone(true)} className="mt-5 h-[54px] w-full rounded-2xl bg-ink-950 text-[17px] font-semibold text-white active:scale-[.98]">
              {t(lang, 'Tayyor', 'Готово')}
            </button>
          </div>
        )}
      </div>
      <style>{'@keyframes bm-pop{from{transform:scale(.4)}to{transform:scale(1)}}'}</style>
    </div>
  );
}

function PayButton({ children, disabled, busy }: { children: React.ReactNode; disabled: boolean; busy: boolean }) {
  return (
    <button type="submit" disabled={disabled || busy}
      className="bm-gold-flat flex h-[56px] w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] text-[17px] font-bold text-[#1e1e1e] transition active:scale-[.98] disabled:opacity-50">
      {busy && <Loader2 className="h-5 w-5 animate-spin" />}{children}
    </button>
  );
}
