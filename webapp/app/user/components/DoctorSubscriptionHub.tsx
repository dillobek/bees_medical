'use client';

// ─────────────────────────────────────────────────────────────────────────
// DoctorSubscriptionHub — "Shifokorlar obunasi" screen. Bemor shifokorni
// tanlab shaxsiy oylik obunaga yoziladi va navbatdagi to'lovni xohlagan
// usulda (BeCoin yoki Click) to'laydi. UX "Shaxsiy chat" (PaidChatHub) ga
// o'xshash, lekin to'lov ikkita usulni qo'llab-quvvatlaydi.
// ─────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useState } from 'react';
import { Calendar, ChevronRight, Coins, CreditCard, Stethoscope, X } from 'lucide-react';
import toast from 'react-hot-toast';
import BackButton from './BackButton';
import {
  createClickDoctorSubscriptionPayment,
  getDoctorSubscriptionOfferings,
  getMyDoctorSubscriptions,
  payDoctorSubscriptionWithBeCoin,
  subscribeToDoctor,
} from '../../../lib/api';

export default function DoctorSubscriptionHub({ user, onBack }: { user: any; onBack: () => void }) {
  const [tab, setTab] = useState<'offerings' | 'mine'>('mine');
  const [doctors, setDoctors] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string>();
  const [payModal, setPayModal] = useState<{ subscriptionId: string; paymentId: string; amount: number } | null>(null);

  const load = useCallback(async () => {
    const [offerings, mine] = await Promise.all([
      getDoctorSubscriptionOfferings(user.id),
      getMyDoctorSubscriptions(user.id),
    ]);
    setDoctors(offerings.data || []);
    setSubscriptions(mine.data || []);
  }, [user.id]);

  useEffect(() => {
    setLoading(true);
    load().catch(() => toast.error('Yuklab bo‘lmadi')).finally(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    if (!loading && subscriptions.length === 0 && doctors.length) setTab('offerings');
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const subscribe = async (doctor: any) => {
    setBusyId(doctor.id);
    try {
      const { data } = await subscribeToDoctor(doctor.id, user.id);
      await load();
      setTab('mine');
      toast.success(`${doctor.firstName} ${doctor.lastName} obunasi ochildi`);
      const pending = data?.payments?.find?.((p: any) => p.status !== 'PAID') || null;
      if (pending) setPayModal({ subscriptionId: data.id, paymentId: pending.id, amount: pending.amount });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Obuna ochilmadi');
    } finally {
      setBusyId(undefined);
    }
  };

  const openPay = (sub: any) => {
    const pending = (sub.payments || []).find((p: any) => p.status !== 'PAID');
    if (!pending) { toast.success('Barcha to‘lovlar amalga oshirilgan'); return; }
    setPayModal({ subscriptionId: sub.id, paymentId: pending.id, amount: pending.amount });
  };

  const payWithBeCoin = async () => {
    if (!payModal) return;
    setBusyId(payModal.subscriptionId);
    try {
      await payDoctorSubscriptionWithBeCoin(payModal.subscriptionId, user.id);
      toast.success('BeCoin bilan to‘landi');
      setPayModal(null);
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'To‘lov amalga oshmadi');
    } finally {
      setBusyId(undefined);
    }
  };

  const payWithClick = async () => {
    if (!payModal) return;
    setBusyId(payModal.subscriptionId);
    try {
      const returnUrl = typeof window !== 'undefined' ? window.location.href : undefined;
      const { data } = await createClickDoctorSubscriptionPayment({
        subscriptionId: payModal.subscriptionId,
        paymentId: payModal.paymentId,
        returnUrl,
      });
      const paymentUrl = data?.data?.paymentUrl;
      if (!paymentUrl) throw new Error('Click payment url not found');
      window.location.href = paymentUrl;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'To‘lovni boshlashda xatolik');
      setBusyId(undefined);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 px-3 pb-4 pt-2">
      <BackButton onBack={onBack} lang="UZ" />

      <div className="px-1">
        <h1 className="text-[26px] font-bold tracking-[-0.04em] text-slate-950">Shifokorlar obunasi</h1>
        <p className="mt-1 text-[14px] text-slate-500">Tanlagan shifokoringiz bilan doimiy oylik hamkorlik</p>
      </div>

      <div className="flex gap-1 rounded-[14px] bg-[#f2f2f7] p-1 dark:bg-slate-800">
        <button
          onClick={() => setTab('mine')}
          className={`flex-1 rounded-[11px] py-2 text-sm font-semibold transition ${tab === 'mine' ? 'bg-[#f7b500] text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.12)]' : 'text-slate-500'}`}
        >
          Obunalarim
        </button>
        <button
          onClick={() => setTab('offerings')}
          className={`flex-1 rounded-[11px] py-2 text-sm font-semibold transition ${tab === 'offerings' ? 'bg-[#f7b500] text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.12)]' : 'text-slate-500'}`}
        >
          Shifokorlar
        </button>
      </div>

      {loading ? (
        [1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />)
      ) : tab === 'mine' ? (
        <div className="space-y-3">
          {subscriptions.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-400 dark:border-slate-700">
              Hozircha shifokor obunangiz yo‘q
            </div>
          )}
          {subscriptions.map((sub) => (
            <SubscriptionCard key={sub.id} sub={sub} busy={busyId === sub.id} onPay={() => openPay(sub)} />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-[#e3e5ea] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {doctors.map((doctor) => (
            <DoctorSubscribeCard
              key={doctor.id}
              doctor={doctor}
              busy={busyId === doctor.id}
              onSubscribe={() => void subscribe(doctor)}
            />
          ))}
          {!doctors.length && (
            <div className="rounded-3xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-400 dark:border-slate-700">
              Hozircha shaxsiy obuna xizmati mavjud emas
            </div>
          )}
        </div>
      )}

      {payModal && (
        <PaymentMethodModal
          amount={payModal.amount}
          busy={Boolean(busyId)}
          onClose={() => setPayModal(null)}
          onBeCoin={() => void payWithBeCoin()}
          onClick={() => void payWithClick()}
        />
      )}
    </div>
  );
}

function DoctorSubscribeCard({ doctor, busy, onSubscribe }: { doctor: any; busy: boolean; onSubscribe: () => void }) {
  const price = doctor.effectiveSubscriptionPrice || 0;
  return (
    <article className="flex items-center gap-3 border-b border-[#eceef2] p-3.5 last:border-b-0">
        <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-50">
          {doctor.photo ? <img src={doctor.photo} alt="" className="h-full w-full object-cover" /> : <Stethoscope className="h-6 w-6 text-primary-600" />}
        </div>
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[16px] tracking-[-0.02em] text-slate-950">{doctor.firstName} {doctor.lastName}</b>
          <p className="truncate text-[13px] text-slate-500">{doctor.specialty?.nameUz} · {doctor.clinic?.nameUz}</p>
          <p className="mt-1 flex items-center gap-1 text-[13px] font-semibold text-[#d99f00]">
            <Coins className="h-4 w-4" />
            {price.toLocaleString()} so'm / oy
          </p>
        </div>
      <button
        disabled={busy || doctor.hasActiveSubscription || price <= 0}
        onClick={onSubscribe}
        className="shrink-0 whitespace-nowrap rounded-[14px] bg-[#f7b500] px-3 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_4px_12px_rgba(247,181,0,0.18)] transition active:scale-[0.97] disabled:opacity-60"
      >
        {doctor.hasActiveSubscription ? 'Allaqachon obunasiz' : busy ? 'Kutilmoqda...' : "Obuna bo'lish"}
      </button>
    </article>
  );
}

function SubscriptionCard({ sub, busy, onPay }: { sub: any; busy: boolean; onPay: () => void }) {
  const pending = (sub.payments || []).find((p: any) => p.status !== 'PAID');
  const doctor = sub.doctor;
  const statusMap: Record<string, { uz: string; cls: string }> = {
    ACTIVE: { uz: 'Faol', cls: 'bg-ink-950 text-white' },
    PAUSED: { uz: 'To‘xtatilgan', cls: 'bg-slate-100 text-slate-600' },
    CANCELLED: { uz: 'Bekor qilingan', cls: 'bg-red-100 text-red-600' },
    EXPIRED: { uz: 'Muddati tugagan', cls: 'bg-slate-100 text-slate-500' },
  };
  const s = statusMap[sub.status] || statusMap.ACTIVE;
  return (
    <article className="surface-premium p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <b>{doctor?.firstName} {doctor?.lastName}</b>
          <p className="text-xs text-slate-500">{doctor?.specialty?.nameUz} · {doctor?.clinic?.nameUz}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
            <Calendar className="h-3.5 w-3.5" />
            Keyingi to'lov: {sub.nextPaymentDate ? new Date(sub.nextPaymentDate).toLocaleDateString() : '—'}
          </p>
        </div>
        <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${s.cls}`}>{s.uz}</span>
      </div>
      {pending && sub.status === 'ACTIVE' && (
        <button disabled={busy} onClick={onPay} className="btn-primary mt-3 w-full disabled:opacity-60">
          {busy ? 'Kutilmoqda...' : `${Number(pending.amount).toLocaleString()} so'm to'lash`}
        </button>
      )}
    </article>
  );
}

function PaymentMethodModal({ amount, busy, onClose, onBeCoin, onClick }: { amount: number; busy: boolean; onClose: () => void; onBeCoin: () => void; onClick: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div className="w-full rounded-t-[28px] bg-white p-5 shadow-premium-lg sm:max-w-sm sm:rounded-[24px] dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-ink-950 dark:text-white">To'lov usulini tanlang</h3>
            <p className="text-xs text-slate-500">{amount.toLocaleString()} so'm</p>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <button disabled={busy} onClick={onClick}
            className="flex w-full items-center justify-between rounded-2xl bg-ink-950 px-4 py-3.5 transition hover:bg-black disabled:opacity-50"
          >
            <div className="flex items-center gap-3">
              <CreditCard className="h-4 w-4 text-white" strokeWidth={1.5} />
              <div className="text-left">
                <div className="text-sm font-semibold text-white">Click orqali to'lash</div>
                <div className="text-xs text-white/50">Click sahifasiga o'tadi</div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-white/50" />
          </button>

          <button disabled={busy} onClick={onBeCoin}
            className="flex w-full items-center justify-between rounded-2xl border border-primary-300 bg-primary-50 px-4 py-3.5 transition hover:bg-primary-100 disabled:opacity-50 dark:border-primary-400/30 dark:bg-primary-400/10"
          >
            <div className="flex items-center gap-3">
              <Coins className="h-5 w-5 text-primary-700 dark:text-primary-300" />
              <div className="text-left">
                <div className="text-sm font-semibold text-ink-950 dark:text-white">BeCoin bilan to'lash</div>
                <div className="text-xs text-slate-500">Balansdan darhol yechiladi</div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-primary-700 dark:text-primary-300" />
          </button>
        </div>
      </div>
    </div>
  );
}
