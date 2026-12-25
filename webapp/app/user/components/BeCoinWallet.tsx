'use client';

// ─────────────────────────────────────────────────────────────────────────
// BeCoinWallet — balance + top-up + cashback history + "pay an appointment
// with BeCoin" screen. Layout top to bottom: gold balance hero, buy-more
// card (Click payment), cashback history, payable appointments (only
// rendered when there's something to pay).
// ─────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, CreditCard, Gift, Plus, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import BeCoinIcon from '../../../components/BeCoinIcon';
import BackButton from './BackButton';
import { payWithClickCard } from '../../../components/ClickCardPay';
import { getMyBeCoinWallet, getUserAppointments, payAppointmentWithBeCoin } from '../../../lib/api';

const number = (value: number) => new Intl.NumberFormat('uz-UZ').format(value || 0);

export default function BeCoinWallet({ user, lang, onBack }: { user: any; lang: 'UZ' | 'RU'; onBack: () => void }) {
  const [wallet, setWallet] = useState<any>();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string>();
  const [buyAmount, setBuyAmount] = useState('50000');
  const [buying, setBuying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [walletResponse, appointmentResponse] = await Promise.all([
        getMyBeCoinWallet(user.id),
        getUserAppointments(user.id),
      ]);
      setWallet(walletResponse.data);
      setAppointments(appointmentResponse.data || []);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          (lang === 'UZ' ? "BeCoin ma'lumotlari yuklanmadi" : 'Не удалось загрузить BeCoin'),
      );
    } finally {
      setLoading(false);
    }
  }, [lang, user.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') !== 'click') return;
    toast.success(lang === 'UZ' ? 'To‘lov holati tekshirilmoqda' : 'Проверяем статус платежа');
    params.delete('payment');
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    void load();
  }, [lang, load]);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);

  const cashbackTransactions = useMemo(
    () => (wallet?.transactions || []).filter((transaction: any) => transaction.amount > 0),
    [wallet],
  );

  const payable = useMemo(
    () =>
      appointments.filter(
        (appointment) =>
          appointment.status !== 'CANCELLED' &&
          (appointment.finalPrice ?? appointment.doctor?.price ?? 0) > (appointment.beCoinPaid || 0),
      ),
    [appointments],
  );

  const pay = async (appointment: any) => {
    const total = appointment.finalPrice ?? appointment.doctor?.price ?? 0;
    const due = Math.max(total - (appointment.beCoinPaid || 0), 0);
    const amount = Math.min(due, wallet?.balance || 0);
    if (!amount) {
      toast.error(lang === 'UZ' ? 'Balans yetarli emas' : 'Недостаточно средств');
      return;
    }

    setPayingId(appointment.id);
    try {
      await payAppointmentWithBeCoin(user.id, appointment.id, amount);
      toast.success(
        lang === 'UZ'
          ? `${number(amount)} BeCoin ishlatildi`
          : `Использовано ${number(amount)} BeCoin`,
      );
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Xatolik');
    } finally {
      setPayingId(undefined);
    }
  };

  const buy = async () => {
    const amount = Number(buyAmount);
    if (!Number.isInteger(amount) || amount < 1000 || amount > 10000000) {
      return toast.error(lang === 'UZ' ? 'Miqdor 1 000 dan 10 000 000 gacha bo‘lsin' : 'Введите сумму от 1 000 до 10 000 000');
    }
    setBuying(true);
    try {
      // Ilova ichida karta bilan to'lov (Click saytiga o'tmasdan). BeCoin Click tasdig'idan keyin tushadi.
      const paid = await payWithClickCard({ target: 'topup', topupAmount: amount, amount, title: lang === 'UZ' ? 'BeCoin hamyonini to‘ldirish' : 'Пополнение BeCoin' });
      if (paid) {
        toast.success(lang === 'UZ' ? 'To‘lov qabul qilindi, BeCoin tez orada tushadi' : 'Оплата принята, BeCoin скоро поступят');
        setTimeout(() => void load(), 2500);
      }
    } finally {
      setBuying(false);
    }
  };

  if (loading && !wallet) {
    return <div className="p-8 text-center text-sm text-gray-400">{lang === 'UZ' ? 'Yuklanmoqda...' : 'Загрузка...'}</div>;
  }

  if (!wallet) {
    return (
      <div className="space-y-4 p-8 text-center">
        <p className="text-sm text-gray-500">{lang === 'UZ' ? "Ma'lumotlarni yuklab bo'lmadi" : 'Не удалось загрузить данные'}</p>
        <button onClick={() => void load()} className="btn-primary">
          {lang === 'UZ' ? 'Qayta urinish' : 'Повторить'}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <BackButton onBack={onBack} lang={lang} />

      <section className="overflow-hidden rounded-[28px] bg-gold-gradient p-6 text-ink-950 shadow-glow-lg">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-ink-800/70">{lang === 'UZ' ? 'BeCoin balans' : 'Баланс BeCoin'}</p>
            <p className="mt-2 text-4xl font-black tracking-tight">{number(wallet.balance)}</p>
            <p className="mt-1 text-xs text-ink-800/70">1 BeCoin = 1 so‘m</p>
          </div>
          <div className="rounded-2xl bg-white/70 p-4 shadow-sm">
            <BeCoinIcon className="h-10 w-10" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-ink-950/10 pt-4 text-sm">
          <div>
            <span className="text-ink-800/60">{lang === 'UZ' ? 'Jami yig‘ilgan' : 'Всего начислено'}</span>
            <b className="mt-1 block">+{number(wallet.earned)}</b>
          </div>
          <div>
            <span className="text-ink-800/60">{lang === 'UZ' ? 'Ishlatilgan' : 'Использовано'}</span>
            <b className="mt-1 block">-{number(wallet.spent)}</b>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-primary-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-400/10 dark:text-primary-300"><Plus className="h-5 w-5" /></span>
          <div>
            <h3 className="font-bold">{lang === 'UZ' ? 'BeCoin sotib olish' : 'Купить BeCoin'}</h3>
            <p className="text-xs text-gray-400">{lang === 'UZ' ? 'Click orqali xavfsiz to‘lov' : 'Безопасная оплата через Click'}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[10000, 50000, 100000].map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setBuyAmount(String(amount))}
              className={`rounded-xl border px-2 py-3 text-sm font-bold transition ${
                buyAmount === String(amount) ? 'border-primary-400 bg-primary-50 text-primary-700 dark:bg-primary-400/10' : 'border-gray-200 text-slate-600 dark:border-slate-600 dark:text-slate-300'
              }`}
            >
              {number(amount)}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            type="number"
            min="1000"
            max="10000000"
            step="1000"
            value={buyAmount}
            onChange={(event) => setBuyAmount(event.target.value)}
            className="input min-w-0 flex-1"
            aria-label="BeCoin miqdori"
          />
          <button type="button" onClick={() => void buy()} disabled={buying} className="btn-primary shrink-0 px-5">
            <CreditCard className="h-4 w-4" />
            {buying ? '...' : 'Click'}
          </button>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500">
          <ShieldCheck className="h-4 w-4 text-primary-600" />
          1 BeCoin = 1 so‘m. Balans to‘lov tasdiqlangach avtomatik yangilanadi.
        </p>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-400/10 dark:text-primary-300"><Gift className="h-4 w-4" /></span>
          <div>
            <h3 className="font-bold">{lang === 'UZ' ? 'Cashback tarixi' : 'История кешбэка'}</h3>
            <p className="text-xs text-gray-400">{lang === 'UZ' ? 'Hisobingizga tushgan BeCoinlar' : 'Начисления BeCoin на ваш счёт'}</p>
          </div>
        </div>
        <div className="mt-3 divide-y divide-gray-100 dark:divide-slate-700">
          {cashbackTransactions.length ? (
            cashbackTransactions.map((transaction: any) => (
              <div key={transaction.id} className="flex items-center gap-3 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-400/10 dark:text-primary-300"><ArrowDownLeft className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{transaction.description || (lang === 'UZ' ? 'Cashback tushdi' : 'Начислен кешбэк')}</p>
                  <p className="text-[11px] text-gray-400">{new Date(transaction.createdAt).toLocaleString(lang === 'UZ' ? 'uz-UZ' : 'ru-RU')}</p>
                </div>
                <b className="text-sm text-primary-700 dark:text-primary-300">+{number(transaction.amount)}</b>
              </div>
            ))
          ) : (
            <div className="py-9 text-center">
              <BeCoinIcon className="mx-auto h-9 w-9 text-gray-300" />
              <p className="mt-2 text-sm text-gray-400">{lang === 'UZ' ? 'Hozircha cashback tushmagan' : 'Кешбэк пока не начислялся'}</p>
            </div>
          )}
        </div>
      </section>

      {payable.length > 0 && (
        <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h3 className="font-bold">{lang === 'UZ' ? 'Qabul uchun to‘lash' : 'Оплатить приём'}</h3>
          <div className="mt-3 space-y-2">
            {payable.slice(0, 5).map((appointment: any) => {
              const due = Math.max(
                (appointment.finalPrice ?? appointment.doctor?.price ?? 0) - (appointment.beCoinPaid || 0),
                0,
              );
              return (
                <div key={appointment.id} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3 dark:bg-slate-900/60">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{appointment.doctor?.firstName} {appointment.doctor?.lastName}</p>
                    <p className="text-xs text-gray-400">{new Date(appointment.date).toLocaleDateString()} · {number(due)} so‘m</p>
                  </div>
                  <button
                    onClick={() => void pay(appointment)}
                    disabled={payingId === appointment.id}
                    className="flex shrink-0 items-center gap-1 rounded-xl bg-gold-gradient px-3 py-2 text-xs font-bold text-ink-950 shadow-glow transition disabled:opacity-50"
                  >
                    <CreditCard className="h-4 w-4" />
                    {payingId === appointment.id ? '...' : 'BeCoin'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
