'use client';

// ─────────────────────────────────────────────────────────────────────────
// BeesPlusPage — Bee's Plus to'liq ekranli premium sahifa (eski
// SubscriptionModal o'rniga). Qadamlar:
//   intro → (plan) → holder → members → payment → success
//   intro → mine (faol obunalar + to'lovlar tarixi)
// Backend oqimi o'zgarmagan: purchaseInsurancePlan → Click / BeCoin / klinikada.
// ─────────────────────────────────────────────────────────────────────────

import { InputHTMLAttributes, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Clock, Coins, CreditCard, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getDoctorSubscriptionOfferings, getMyDoctorSubscriptions,
  payDoctorSubscriptionWithBeCoin, subscribeToDoctor,
  getInsurancePlans, getMyInsurancePaymentHistory, getMyInsurancePurchases,
  payInsurancePurchaseWithBeCoin, purchaseInsurancePlan,
} from '../../../lib/api';
import { HexIcon } from './ConceptHome';
import { payWithClickCard } from '../../../components/ClickCardPay';

type Lang = 'UZ' | 'RU';
type Step = 'intro' | 'plan' | 'holder' | 'members' | 'payment' | 'success' | 'mine' | 'docpay' | 'docdone';
type PayMethod = 'click' | 'becoin' | 'clinic';
interface ChildForm { id: string; firstName: string; lastName: string; pnfl: string }
interface InsurancePlan {
  id: string; nameUz: string; nameRu?: string; pricePerPerson: number;
  minPersons: number; maxPersons?: number | null; durationMonths: number;
  descriptionUz?: string; descriptionRu?: string;
  clinic?: { id: string; nameUz?: string; nameRu?: string };
}

const tr = (lang: Lang, uz: string, ru: string) => (lang === 'RU' ? ru : uz);
const money = (n: number) => Number(n || 0).toLocaleString('ru-RU').replace(/\s/g, ' ');
const emptyChild = (): ChildForm => ({ id: `${Date.now()}_${Math.random()}`, firstName: '', lastName: '', pnfl: '' });
const ACTIVE = new Set(['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED']);
const DEFAULT_PRICE = 350_000;

const STATUS: Record<string, [string, string]> = {
  ACTIVE: ['Faol', 'Активно'],
  APPROVED: ['Tasdiqlangan', 'Одобрено'],
  INSURANCE_ACTIVATED: ['Faol', 'Активно'],
};

interface Props {
  user: any;
  lang: Lang;
  onBack: () => void;
  onOpenDoctorSubscription: () => void;
  onOpenSupport: () => void;
}

export default function BeesPlusPage({ user, lang, onBack, onOpenDoctorSubscription, onOpenSupport }: Props) {
  const [step, setStep] = useState<Step>('intro');
  const [tab, setTab] = useState<'family' | 'doctor'>('family');
  const [plans, setPlans] = useState<InsurancePlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [myApps, setMyApps] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPages, setHistoryPages] = useState(1);
  const [plan, setPlan] = useState<InsurancePlan | null>(null);
  const [holder, setHolder] = useState({ firstName: user?.firstName || '', lastName: user?.lastName || '', pnfl: user?.pnfl || '', passportSeries: '', phone: user?.phone || '' });
  const [includeHolder, setIncludeHolder] = useState(false);
  const [children, setChildren] = useState<ChildForm[]>([emptyChild()]);
  const [holderErrors, setHolderErrors] = useState<Record<string, string>>({});
  const [childErrors, setChildErrors] = useState<Record<string, Record<string, string>>>({});
  const [method, setMethod] = useState<PayMethod>('click');
  const [paidWith, setPaidWith] = useState<PayMethod>('click');
  const [loading, setLoading] = useState(false);
  // Shaxsiy shifokor obunasi
  const [docOffers, setDocOffers] = useState<any[]>([]);
  const [docSubs, setDocSubs] = useState<any[]>([]);
  const [docLoading, setDocLoading] = useState(true);
  const [pickedDoc, setPickedDoc] = useState<any>(null);
  const [docPayment, setDocPayment] = useState<{ subscriptionId: string; paymentId?: string; amount: number } | null>(null);
  const [docMethod, setDocMethod] = useState<'click' | 'becoin'>('click');

  const persons = children.length + (includeHolder ? 1 : 0);
  const price = plan?.pricePerPerson ?? plans[0]?.pricePerPerson ?? DEFAULT_PRICE;
  const total = price * Math.max(persons, 1);
  const activeApp = myApps[0];

  const loadMine = useCallback(async () => {
    try {
      const { data } = await getMyInsurancePurchases(user.id);
      setMyApps((Array.isArray(data) ? data : []).filter((a: any) => ACTIVE.has(a?.status))
        .sort((a: any, b: any) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime()));
    } catch { setMyApps([]); }
  }, [user.id]);

  const loadHistory = useCallback(async (page = 1) => {
    try {
      const { data } = await getMyInsurancePaymentHistory(user.id, page, 5);
      const hidden = new Set(['CANCELLED', 'CANCELED', 'FAILED']);
      setHistory((Array.isArray(data?.items) ? data.items : []).filter((p: any) => !hidden.has(p?.status)));
      setHistoryPages(data?.totalPages || 1);
      setHistoryPage(data?.page || page);
    } catch { setHistory([]); setHistoryPages(1); }
  }, [user.id]);

  useEffect(() => {
    getInsurancePlans()
      .then(({ data }) => setPlans((Array.isArray(data) ? data : []).filter((p: any) => p?.isActive !== false)))
      .catch(() => setPlans([]))
      .finally(() => setPlansLoading(false));
    void loadMine();
    void loadHistory(1);
  }, [loadMine, loadHistory]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);

  const loadDoctorOffers = useCallback(async () => {
    setDocLoading(true);
    const [offers, mine] = await Promise.allSettled([getDoctorSubscriptionOfferings(user.id), getMyDoctorSubscriptions(user.id)]);
    // Faqat ruxsat berilgan (narxi belgilangan) shifokorlar ko'rsatiladi.
    const list = offers.status === 'fulfilled' ? (offers.value.data || []).filter((d: any) => Number(d.effectiveSubscriptionPrice || d.subscriptionPrice || 0) > 0) : [];
    setDocOffers(list);
    setDocSubs(mine.status === 'fulfilled' ? mine.value.data || [] : []);
    setPickedDoc((prev: any) => prev && list.find((d: any) => d.id === prev.id) ? prev : list.find((d: any) => !d.hasActiveSubscription) || list[0] || null);
    setDocLoading(false);
  }, [user.id]);

  useEffect(() => { void loadDoctorOffers(); }, [loadDoctorOffers]);

  const docPrice = (d: any) => Number(d?.effectiveSubscriptionPrice || d?.subscriptionPrice || 0);

  const subscribeDoctor = async () => {
    if (!pickedDoc) return;
    const existing = docSubs.find((s: any) => (s.doctorId || s.doctor?.id) === pickedDoc.id);
    if (existing) {
      const pending = (existing.payments || []).find((p: any) => p.status !== 'PAID');
      if (!pending) { toast.success(tr(lang, 'Bu shifokorga obunangiz faol', 'Подписка на этого врача активна'), { id: 'doc-sub' }); return; }
      setDocPayment({ subscriptionId: existing.id, paymentId: pending.id, amount: pending.amount });
      setStep('docpay');
      return;
    }
    setLoading(true);
    try {
      const { data } = await subscribeToDoctor(pickedDoc.id, user.id);
      const pending = data?.payments?.find?.((p: any) => p.status !== 'PAID');
      setDocPayment({ subscriptionId: data.id, paymentId: pending?.id, amount: pending?.amount ?? docPrice(pickedDoc) });
      setStep('docpay');
      void loadDoctorOffers();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || tr(lang, 'Obuna ochilmadi', 'Не удалось оформить подписку'), { id: 'doc-sub' });
    } finally { setLoading(false); }
  };

  const payDoctor = async () => {
    if (!docPayment) return;
    setLoading(true);
    try {
      if (docMethod === 'becoin') {
        await payDoctorSubscriptionWithBeCoin(docPayment.subscriptionId, user.id);
        setStep('docdone');
        void loadDoctorOffers();
      } else {
        // Ilova ichida karta bilan to'lov (Click saytiga o'tmasdan).
        const paid = await payWithClickCard({ target: 'doctor-subscription', id: docPayment.subscriptionId, amount: docPayment.amount, title: tr(lang, 'Shifokor obunasi', 'Подписка на врача') });
        if (!paid) return;
        setStep('docdone');
        void loadDoctorOffers();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || tr(lang, "To'lov amalga oshmadi", 'Оплата не прошла'), { id: 'doc-pay' });
    } finally { setLoading(false); }
  };

  const pickPlan = (p: InsurancePlan) => {
    setPlan(p);
    const need = Math.max(p.minPersons || 1, 1);
    setChildren((prev) => Array.from({ length: Math.max(need, prev.length) }, (_, i) => prev[i] || emptyChild()));
    setStep('holder');
  };

  const startPurchase = () => {
    if (plansLoading) return;
    if (!plans.length) { toast.error(tr(lang, 'Hozircha faol paket yo‘q', 'Сейчас нет активных пакетов'), { id: 'no-plans' }); return; }
    if (plans.length === 1) pickPlan(plans[0]); else setStep('plan');
  };

  const validateHolder = () => {
    const e: Record<string, string> = {};
    if (!holder.lastName.trim()) e.lastName = tr(lang, 'Familiya kiritilmagan', 'Введите фамилию');
    if (!holder.firstName.trim()) e.firstName = tr(lang, 'Ism kiritilmagan', 'Введите имя');
    if (!/^\d{14}$/.test(holder.pnfl)) e.pnfl = tr(lang, 'JSHSHIR 14 ta raqam', 'ПИНФЛ — 14 цифр');
    if (!/^[A-Z]{2}\d{7}$/.test(holder.passportSeries)) e.passportSeries = tr(lang, 'Pasport AA1234567 formatida', 'Паспорт в формате AA1234567');
    if (!holder.phone.trim()) e.phone = tr(lang, 'Telefon kiritilmagan', 'Введите телефон');
    return e;
  };

  const validateChildren = () => {
    const e: Record<string, Record<string, string>> = {};
    children.forEach((c) => {
      const ce: Record<string, string> = {};
      if (!c.lastName.trim()) ce.lastName = tr(lang, 'Familiya kiritilmagan', 'Введите фамилию');
      if (!c.firstName.trim()) ce.firstName = tr(lang, 'Ism kiritilmagan', 'Введите имя');
      if (!/^\d{14}$/.test(c.pnfl)) ce.pnfl = tr(lang, 'JSHSHIR 14 ta raqam', 'ПИНФЛ — 14 цифр');
      if (Object.keys(ce).length) e[c.id] = ce;
    });
    return e;
  };

  const addChild = () => {
    if (plan?.maxPersons && persons >= plan.maxPersons) { toast.error(tr(lang, `Maksimal ${plan.maxPersons} kishi`, `Максимум ${plan.maxPersons} чел.`)); return; }
    setChildren((prev) => [...prev, emptyChild()]);
  };
  const removeChild = (id: string) => {
    if (children.length <= 1) { toast.error(tr(lang, 'Kamida 1 ta farzand kerak', 'Нужен минимум 1 ребёнок')); return; }
    setChildren((prev) => prev.filter((c) => c.id !== id));
  };

  // Bee's Plus to'lovi — ilova ichida karta bilan (Click saytiga o'tmasdan).
  const payInsuranceWithCard = (data: { purchaseId?: string; paymentId?: string }, amount: number) =>
    payWithClickCard({ target: 'insurance', id: data.paymentId, purchaseId: data.purchaseId, amount, title: "Bee's Plus" });

  const submit = async () => {
    if (!plan) return;
    setLoading(true);
    try {
      const members = [
        ...(includeHolder ? [{ firstName: holder.firstName, lastName: holder.lastName, pnfl: holder.pnfl, relation: 'owner' }] : []),
        ...children.map((c) => ({ firstName: c.firstName, lastName: c.lastName, pnfl: c.pnfl, relation: 'child' })),
      ];
      const { data } = await purchaseInsurancePlan(plan.id, {
        userId: user.id,
        holderFirstName: holder.firstName,
        holderLastName: holder.lastName,
        holderPhone: holder.phone,
        holderPnfl: holder.pnfl,
        numberOfPersons: members.length,
        members,
      });
      const purchase = data?.data || data;
      if (!plan.clinic?.id) throw new Error(tr(lang, 'Klinika topilmadi', 'Клиника не найдена'));
      if (method === 'click' && !(await payInsuranceWithCard({ purchaseId: purchase.id }, total))) {
        toast(tr(lang, "Ariza saqlandi. To'lovni «Obunalarim»dan qilishingiz mumkin", 'Заявка сохранена. Оплатить можно в «Мои подписки»'));
        void loadMine();
        setStep('mine');
        return;
      }
      if (method === 'becoin') await payInsurancePurchaseWithBeCoin(purchase.id, user.id);
      setPaidWith(method);
      setStep('success');
      void loadMine();
      void loadHistory(1);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || tr(lang, 'Xatolik yuz berdi', 'Произошла ошибка'));
    } finally {
      setLoading(false);
    }
  };

  const payNext = async (data: { purchaseId?: string; paymentId?: string }, amount: number) => {
    setLoading(true);
    try {
      if (await payInsuranceWithCard(data, amount)) {
        toast.success(tr(lang, "To'landi", 'Оплачено'));
        void loadMine();
        void loadHistory(1);
      }
    } finally { setLoading(false); }
  };

  const back = () => {
    const prev: Partial<Record<Step, Step>> = { docpay: 'intro', docdone: 'intro', plan: 'intro', holder: plans.length > 1 ? 'plan' : 'intro', members: 'holder', payment: 'members', mine: 'intro', success: 'intro' };
    const target = prev[step];
    if (target) setStep(target); else onBack();
  };

  const stepTitle: Partial<Record<Step, string>> = {
    plan: tr(lang, 'Paketni tanlang', 'Выберите пакет'),
    holder: tr(lang, 'Ariza beruvchi', 'Заявитель'),
    members: tr(lang, 'Kimlar kiradi?', 'Кто входит?'),
    payment: tr(lang, "To'lov", 'Оплата'),
    docpay: tr(lang, "To'lov", 'Оплата'),
    mine: tr(lang, 'Mening obunam', 'Моя подписка'),
  };
  const progress = ['holder', 'members', 'payment'].indexOf(step);

  return (
    <div className="relative min-h-[var(--tg-viewport-height,100dvh)] overflow-x-hidden bg-[#0f0f0e] pb-[calc(9rem+env(safe-area-inset-bottom))] text-[#f6f5f0]">
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-24 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(242,194,0,.26),transparent)]" />

      {step !== 'success' && step !== 'docdone' && (
        <header className="relative mx-auto flex max-w-md items-center gap-3 px-5 pt-4">
          <button type="button" onClick={back} aria-label={tr(lang, 'Orqaga', 'Назад')} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white/[.08] active:scale-95"><ChevronLeft className="h-5 w-5" /></button>
          {stepTitle[step] ? <h1 className="flex-1 text-[22px] font-bold tracking-[-0.02em]">{stepTitle[step]}</h1> : (
            <span className="flex flex-1 items-center justify-center gap-1.5 pr-11 text-xs font-bold tracking-[.12em] text-primary-400"><HexIcon className="h-3 w-3" />{tr(lang, "A'ZOLIK", 'ЧЛЕНСТВО')}</span>
          )}
        </header>
      )}
      {progress >= 0 && (
        <div className="relative mx-auto mt-4 flex max-w-md gap-1.5 px-5" aria-hidden>
          {[0, 1, 2].map((i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= progress ? 'bm-gold-flat' : 'bg-white/10'}`} />)}
        </div>
      )}

      <div className="relative mx-auto max-w-md px-5">
        {step === 'intro' && (
          <>
            <div className="mt-6 text-center">
              <h2 className="text-[36px] font-bold leading-[1.02] tracking-[-0.035em]">{tr(lang, 'Salomatlik uchun', 'Здоровье на уровне')}<br /><span className="bm-gold-text">{tr(lang, 'Plus darajasi', 'Plus')}</span></h2>
              <p className="mx-auto mt-2.5 max-w-[300px] text-[15px] text-[#a3a39b]">{tr(lang, "O'zingizga mos obunani tanlang — har oy yangilanadi.", 'Выберите подписку — продлевается ежемесячно.')}</p>
            </div>

            <MemberCard
              className="mt-6 -rotate-3"
              title={tab === 'family' ? 'Plus · Oila' : 'Plus · Shifokor'}
              leftLabel={activeApp ? tr(lang, 'Holat', 'Статус') : tr(lang, "A'zo", 'Участник')}
              left={activeApp ? tr(lang, 'Faol', 'Активна') : [user.firstName, user.lastName].filter(Boolean).join(' ') || "Bee's Medical"}
              rightLabel={tr(lang, 'Oyiga', 'В месяц')}
              right={tab === 'family' ? money(price) : pickedDoc ? money(docPrice(pickedDoc)) : '—'}
            />

            {activeApp && (
              <button type="button" onClick={() => setStep('mine')} className="mt-6 flex w-full items-center gap-3 rounded-[22px_22px_22px_6px] border-[1.5px] border-primary-400 bg-[#1b1b19] p-4 text-left">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px_14px_14px_4px] bm-gold-flat text-[#1e1e1e]"><Check className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><b className="block font-semibold">{tr(lang, 'Sizda faol obuna bor', 'У вас есть активная подписка')}</b><span className="text-[13.5px] text-[#a3a39b]">{activeApp.numberOfPersons} {tr(lang, 'kishi', 'чел.')} · {money(activeApp.totalPrice)} {tr(lang, "so'm", 'сум')}</span></span>
                <ArrowRight className="h-5 w-5" />
              </button>
            )}

            <div role="tablist" className="mt-6 grid grid-cols-2 rounded-[18px] bg-[#1b1b19] p-1">
              {([['family', "Bee's Plus"], ['doctor', tr(lang, 'Shaxsiy shifokor', 'Личный врач')]] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`h-[46px] rounded-[14px_14px_14px_4px] text-[14.5px] font-semibold transition ${tab === key ? 'bm-gold-flat text-[#1e1e1e]' : 'text-[#a3a39b]'}`}>{label}</button>
              ))}
            </div>

            {tab === 'family' ? (
              <section className="mt-6">
                <h3 className="text-[22px] font-bold tracking-[-0.02em]">{tr(lang, "Sug'urtaga o'xshash oilaviy himoya", 'Семейная защита как страховка')}</h3>
                <p className="mt-1.5 text-[14.5px] text-[#a3a39b]">
                  {plans[0] ? (lang === 'RU' ? plans[0].descriptionRu || plans[0].descriptionUz : plans[0].descriptionUz) || tr(lang, `Har bir oila a'zosi uchun oyiga ${money(price)} so'm.`, `${money(price)} сум в месяц за каждого члена семьи.`) : tr(lang, `Har bir oila a'zosi uchun oyiga ${money(price)} so'm.`, `${money(price)} сум в месяц за каждого члена семьи.`)}
                </p>
                <Benefits items={[
                  [tr(lang, 'Shaxsiy yordam chati', 'Личный чат поддержки'), tr(lang, 'Faqat obunachilar uchun', 'Только для подписчиков')],
                  [tr(lang, 'Butun oila', 'Вся семья'), tr(lang, "Har bir a'zo alohida", 'Каждый участник отдельно')],
                  [tr(lang, "To'lovlar ilovada", 'Платежи в приложении'), tr(lang, 'Holat va tarix doim ko‘rinadi', 'Статус и история всегда видны')],
                  [tr(lang, 'Click yoki BeCoin', 'Click или BeCoin'), tr(lang, "Yoki klinikada to'lash", 'Или оплата в клинике')],
                ]} />
                {plans.length > 1 && (
                  <p className="mt-3 text-center text-[13px] text-[#a3a39b]">{plans.length} {tr(lang, 'ta paket mavjud — keyingi qadamda tanlaysiz', 'пакета доступно — выберете на следующем шаге')}</p>
                )}
              </section>
            ) : (
              <section className="mt-6">
                <h3 className="text-[22px] font-bold tracking-[-0.02em]">{tr(lang, 'Shifokoringizni tanlang', 'Выберите врача')}</h3>
                <p className="mt-1.5 text-[14.5px] text-[#a3a39b]">{tr(lang, "Shaxsiy obuna ochishga ruxsat berilgan shifokorlar. Obuna aynan tanlangan shifokor uchun rasmiylashtiriladi.", 'Врачи, которым разрешена личная подписка. Подписка оформляется именно на выбранного врача.')}</p>
                <div className="mt-3.5 space-y-2" role="radiogroup">
                  {docLoading && [0, 1, 2].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-[20px] bg-[#1b1b19]" />)}
                  {!docLoading && docOffers.map((d) => {
                    const on = pickedDoc?.id === d.id;
                    const photo = d.photoUrl || d.photo;
                    const active = d.hasActiveSubscription || docSubs.some((sub: any) => (sub.doctorId || sub.doctor?.id) === d.id && sub.status === 'ACTIVE');
                    return (
                      <button key={d.id} type="button" role="radio" aria-checked={on} onClick={() => setPickedDoc(d)} className={`flex w-full items-center gap-3 rounded-[20px_20px_20px_6px] border-[1.5px] p-3 text-left transition ${on ? 'border-primary-400 bg-primary-400/[.07]' : 'border-[#2c2c29] bg-[#1b1b19]'}`}>
                        <span className="grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-[18px_18px_18px_5px] bg-primary-400 font-bold text-[#1e1e1e]">
                          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : `${d.firstName?.[0] || ''}${d.lastName?.[0] || ''}`}
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate font-semibold">{d.lastName} {d.firstName}</b>
                          <span className="block truncate text-[13px] text-[#a3a39b]">{[d.specialty?.nameUz, d.clinic?.nameUz].filter(Boolean).join(' · ')}</span>
                          <span className="mt-0.5 block text-[13px] font-semibold text-primary-400">{active ? tr(lang, 'Obunangiz faol', 'Подписка активна') : `${money(docPrice(d))} ${tr(lang, "so'm / oy", 'сум / мес')}`}</span>
                        </span>
                        <span className={`h-[22px] w-[22px] shrink-0 rounded-full border-2 ${on ? 'border-[7px] border-primary-400' : 'border-[#4a4a45]'}`} />
                      </button>
                    );
                  })}
                  {!docLoading && !docOffers.length && (
                    <p className="rounded-[20px] border border-dashed border-[#3a3a36] px-5 py-8 text-center text-sm text-[#a3a39b]">{tr(lang, "Hozircha shaxsiy obuna ochgan shifokor yo'q", 'Пока нет врачей с личной подпиской')}</p>
                  )}
                </div>
              </section>
            )}

            <BottomBar>
              {tab === 'family' ? (
                <>
                  <div className="mb-2.5 flex items-baseline justify-between"><span className="text-sm text-[#a3a39b]">{tr(lang, 'Har bir kishi uchun', 'За одного человека')}</span><span className="text-xl font-bold">{money(price)} {tr(lang, "so'm / oy", 'сум / мес')}</span></div>
                  {!plansLoading && !plans.length && (
                    <p className="mb-2.5 rounded-[14px_14px_14px_4px] bg-white/[.06] px-3.5 py-2.5 text-center text-[13px] text-[#a3a39b]">{tr(lang, "Obuna tez orada ochiladi — hozircha faol paket yo'q.", 'Подписка скоро откроется — активных пакетов пока нет.')}</p>
                  )}
                  <GoldButton onClick={startPurchase} disabled={plansLoading || !plans.length}>{activeApp ? tr(lang, "Yana a'zo qo'shish", 'Добавить участников') : tr(lang, "Obuna bo'lish", 'Подписаться')}<ArrowRight className="h-[18px] w-[18px]" /></GoldButton>
                </>
              ) : (
                <>
                  {pickedDoc && <div className="mb-2.5 flex items-baseline justify-between gap-3"><span className="truncate text-sm text-[#a3a39b]">{pickedDoc.lastName} {pickedDoc.firstName}</span><span className="shrink-0 text-xl font-bold">{money(docPrice(pickedDoc))} {tr(lang, "so'm / oy", 'сум / мес')}</span></div>}
                  <GoldButton onClick={() => void subscribeDoctor()} disabled={!pickedDoc || loading}>{loading ? tr(lang, 'Kutilmoqda…', 'Подождите…') : tr(lang, "Shu shifokorga obuna bo'lish", 'Подписаться на врача')}<ArrowRight className="h-[18px] w-[18px]" /></GoldButton>
                </>
              )}
            </BottomBar>
          </>
        )}

        {step === 'docpay' && pickedDoc && docPayment && (
          <>
            <div className="mt-5 flex items-center gap-3 rounded-[24px_24px_24px_6px] border border-[#2c2c29] bg-[#1b1b19] p-4">
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-[18px_18px_18px_5px] bg-primary-400 font-bold text-[#1e1e1e]">{(pickedDoc.photoUrl || pickedDoc.photo) ? <img src={pickedDoc.photoUrl || pickedDoc.photo} alt="" className="h-full w-full object-cover" /> : `${pickedDoc.firstName?.[0] || ''}${pickedDoc.lastName?.[0] || ''}`}</span>
              <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{pickedDoc.lastName} {pickedDoc.firstName}</b><span className="block truncate text-[13.5px] text-[#a3a39b]">{tr(lang, 'Shaxsiy oylik obuna', 'Личная месячная подписка')}</span></span>
            </div>
            <h3 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, "To'lov usuli", 'Способ оплаты')}</h3>
            <div role="radiogroup" className="space-y-2">
              {([['click', 'Click', tr(lang, 'Ilova yoki karta orqali', 'Через приложение или карту')], ['becoin', 'BeCoin', tr(lang, 'Balansdan darhol yechiladi', 'Списывается с баланса')]] as const).map(([key, name, note]) => (
                <button key={key} type="button" role="radio" aria-checked={docMethod === key} onClick={() => setDocMethod(key)} className={`flex min-h-16 w-full items-center gap-3 rounded-[18px_18px_18px_5px] border-[1.5px] px-3.5 text-left ${docMethod === key ? 'border-primary-400 bg-primary-400/[.06]' : 'border-[#2c2c29]'}`}>
                  {key === 'click' ? <span className="grid h-8 w-11 place-items-center rounded-[9px_9px_9px_2px] bg-[#0f6fff] text-xs font-bold text-white">Click</span> : <span className="grid h-8 w-11 place-items-center rounded-[9px_9px_9px_2px] bg-primary-400 text-[#1e1e1e]"><Coins className="h-4 w-4" /></span>}
                  <span className="flex-1"><b className="block font-semibold">{name}</b><span className="text-[13px] text-[#a3a39b]">{note}</span></span>
                  <span className={`h-[22px] w-[22px] shrink-0 rounded-full border-2 ${docMethod === key ? 'border-[7px] border-primary-400' : 'border-[#4a4a45]'}`} />
                </button>
              ))}
            </div>
            <div className="mt-5 flex items-baseline justify-between border-t border-[#2c2c29] pt-3.5"><span className="text-[17px] font-semibold">{tr(lang, 'Oylik', 'В месяц')}</span><b className="text-[22px] font-bold">{money(docPayment.amount)} {tr(lang, "so'm", 'сум')}</b></div>
            <BottomBar>
              <GoldButton onClick={() => void payDoctor()} disabled={loading}><CreditCard className="h-[18px] w-[18px]" />{loading ? tr(lang, 'Kutilmoqda…', 'Подождите…') : `${docMethod === 'click' ? 'Click' : 'BeCoin'} ${tr(lang, 'bilan to‘lash', '· оплатить')}`}</GoldButton>
            </BottomBar>
          </>
        )}

        {step === 'docdone' && pickedDoc && (
          <div className="flex min-h-[calc(var(--tg-viewport-height,100dvh)-2rem)] flex-col items-center justify-center gap-6 text-center">
            <MemberCard className="bm-drop w-[300px]" title="Plus · Shifokor" leftLabel={tr(lang, 'Shifokor', 'Врач')} left={`${pickedDoc.lastName} ${pickedDoc.firstName}`} rightLabel={tr(lang, 'Oyiga', 'В месяц')} right={money(docPayment?.amount || docPrice(pickedDoc))} />
            <div>
              <h2 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">{tr(lang, 'Obuna faollashdi!', 'Подписка активна!')}</h2>
              <p className="mt-2 text-[#a3a39b]">{tr(lang, "Endi shifokoringiz bilan shaxsiy chatda yozishingiz mumkin.", 'Теперь вы можете писать врачу в личном чате.')}</p>
            </div>
            <div className="w-full space-y-2.5">
              <GoldButton onClick={onOpenDoctorSubscription}>{tr(lang, 'Obunalarimni ko‘rish', 'Мои подписки')}</GoldButton>
              <button type="button" onClick={onBack} className="h-[52px] w-full rounded-[16px_16px_16px_4px] bg-white/[.08] font-semibold">{tr(lang, 'Asosiyga qaytish', 'На главную')}</button>
            </div>
          </div>
        )}

        {step === 'plan' && (
          <div className="mt-5 space-y-2.5">
            {plans.map((p) => (
              <button key={p.id} type="button" onClick={() => pickPlan(p)} className="flex w-full items-center gap-3 rounded-[20px_20px_20px_6px] border border-[#2c2c29] bg-[#1b1b19] p-4 text-left active:border-primary-400">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px_14px_14px_4px] bg-primary-400/15 text-primary-400"><HexIcon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block font-semibold">{lang === 'RU' ? p.nameRu || p.nameUz : p.nameUz}</b>
                  <span className="text-[13px] text-[#a3a39b]">{p.clinic?.nameUz ? `${p.clinic.nameUz} · ` : ''}{p.durationMonths} {tr(lang, 'oy', 'мес.')}</span>
                </span>
                <span className="text-right"><b className="block">{money(p.pricePerPerson)}</b><span className="text-xs text-[#a3a39b]">{tr(lang, "so'm / oy", 'сум / мес')}</span></span>
              </button>
            ))}
          </div>
        )}

        {step === 'holder' && (
          <>
            <p className="mt-5 text-sm text-[#a3a39b]">{tr(lang, "Bu ma'lumotlar ariza uchun. O'zingizni obunaga qo'shish keyingi qadamda ixtiyoriy.", 'Данные для заявки. Включить себя в подписку можно на следующем шаге.')}</p>
            <div className="mt-4 space-y-3">
              <Field label={tr(lang, 'Familiya', 'Фамилия')} value={holder.lastName} error={holderErrors.lastName} onChange={(v) => setHolder((f) => ({ ...f, lastName: v }))} />
              <Field label={tr(lang, 'Ism', 'Имя')} value={holder.firstName} error={holderErrors.firstName} onChange={(v) => setHolder((f) => ({ ...f, firstName: v }))} />
              <Field label={tr(lang, 'JSHSHIR (PINFL)', 'ПИНФЛ')} value={holder.pnfl} error={holderErrors.pnfl} inputMode="numeric" suffix={`${holder.pnfl.length}/14`} onChange={(v) => setHolder((f) => ({ ...f, pnfl: v.replace(/\D/g, '').slice(0, 14) }))} />
              <Field label={tr(lang, 'Pasport seriyasi', 'Серия паспорта')} value={holder.passportSeries} error={holderErrors.passportSeries} placeholder="AA1234567" suffix={`${holder.passportSeries.length}/9`} onChange={(v) => setHolder((f) => ({ ...f, passportSeries: v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9) }))} />
              <Field label={tr(lang, 'Telefon', 'Телефон')} value={holder.phone} error={holderErrors.phone} placeholder="+998" inputMode="tel" onChange={(v) => setHolder((f) => ({ ...f, phone: v }))} />
            </div>
            <BottomBar>
              <GoldButton onClick={() => { const e = validateHolder(); setHolderErrors(e); if (!Object.keys(e).length) setStep('members'); }}>{tr(lang, 'Davom etish', 'Продолжить')}<ArrowRight className="h-[18px] w-[18px]" /></GoldButton>
            </BottomBar>
          </>
        )}

        {step === 'members' && (
          <>
            <button type="button" role="checkbox" aria-checked={includeHolder} onClick={() => setIncludeHolder((v) => !v)} className={`mt-5 flex w-full items-center gap-3 rounded-[18px_18px_18px_5px] border-[1.5px] px-3.5 py-3 text-left ${includeHolder ? 'border-primary-400 bg-primary-400/[.06]' : 'border-[#2c2c29]'}`}>
              <CheckBox on={includeHolder} />
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px_14px_14px_4px] bg-[#262624] font-bold">{holder.firstName.charAt(0) || '?'}</span>
              <span className="flex-1"><b className="block font-semibold">{[holder.firstName, holder.lastName].filter(Boolean).join(' ')}</b><span className="text-[13px] text-[#a3a39b]">{tr(lang, "O'zimni ham qo'shish · ixtiyoriy", 'Включить себя · необязательно')}</span></span>
            </button>

            <div className="mt-3 space-y-3">
              {children.map((c, i) => (
                <div key={c.id} className="rounded-[20px_20px_20px_6px] border border-[#2c2c29] bg-[#1b1b19] p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-[9px_9px_9px_2px] bg-primary-400 text-xs font-bold text-[#1e1e1e]">{i + 1}</span>
                    <b className="flex-1 font-semibold">{tr(lang, 'Farzand', 'Ребёнок')} {i + 1}</b>
                    <button type="button" onClick={() => removeChild(c.id)} aria-label={tr(lang, "O'chirish", 'Удалить')} className="grid h-8 w-8 place-items-center rounded-[10px] bg-white/[.06] text-[#a3a39b]"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="space-y-2.5">
                    <Field compact label={tr(lang, 'Familiya', 'Фамилия')} value={c.lastName} error={childErrors[c.id]?.lastName} onChange={(v) => setChildren((p) => p.map((x) => (x.id === c.id ? { ...x, lastName: v } : x)))} />
                    <Field compact label={tr(lang, 'Ism', 'Имя')} value={c.firstName} error={childErrors[c.id]?.firstName} onChange={(v) => setChildren((p) => p.map((x) => (x.id === c.id ? { ...x, firstName: v } : x)))} />
                    <Field compact label={tr(lang, 'JSHSHIR (PINFL)', 'ПИНФЛ')} value={c.pnfl} error={childErrors[c.id]?.pnfl} inputMode="numeric" suffix={`${c.pnfl.length}/14`} onChange={(v) => setChildren((p) => p.map((x) => (x.id === c.id ? { ...x, pnfl: v.replace(/\D/g, '').slice(0, 14) } : x)))} />
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={addChild} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] border-[1.5px] border-dashed border-[#3a3a36] font-semibold text-[#a3a39b]"><Plus className="h-[18px] w-[18px]" />{tr(lang, "Farzand qo'shish", 'Добавить ребёнка')}</button>

            <BottomBar>
              <div className="mb-2.5 flex items-baseline justify-between"><span className="text-sm text-[#a3a39b]">{persons} {tr(lang, 'kishi · oylik jami', 'чел. · в месяц')}</span><span className="text-xl font-bold">{money(total)} {tr(lang, "so'm", 'сум')}</span></div>
              <GoldButton onClick={() => { const e = validateChildren(); setChildErrors(e); if (!Object.keys(e).length) setStep('payment'); }}>{tr(lang, "To'lovga o'tish", 'К оплате')}<ArrowRight className="h-[18px] w-[18px]" /></GoldButton>
            </BottomBar>
          </>
        )}

        {step === 'payment' && plan && (
          <>
            <div className="mt-5 flex items-center gap-3.5 rounded-[24px_24px_24px_6px] border border-[#2c2c29] bg-[#1b1b19] p-4">
              <span aria-hidden className="bm-gold-flat relative h-[50px] w-[76px] shrink-0 overflow-hidden rounded-[12px_12px_12px_3px]"><span className="absolute -right-3 -top-3.5 h-11 w-11 rounded-[22px_22px_22px_0] bg-[#1e1e1e]" /></span>
              <span className="min-w-0 flex-1"><b className="block font-semibold">{lang === 'RU' ? plan.nameRu || plan.nameUz : plan.nameUz}</b><span className="block truncate text-[13.5px] text-[#a3a39b]">{[includeHolder ? holder.firstName : '', ...children.map((c) => c.firstName)].filter(Boolean).join(', ')} · {persons} {tr(lang, 'kishi', 'чел.')}</span></span>
              <button type="button" onClick={() => setStep('members')} className="text-sm font-semibold text-primary-400">{tr(lang, "O'zgartirish", 'Изменить')}</button>
            </div>

            <h3 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, "To'lov usuli", 'Способ оплаты')}</h3>
            <div role="radiogroup" className="space-y-2">
              {([
                ['click', 'Click', tr(lang, 'Ilova yoki karta orqali', 'Через приложение или карту'), <span key="c" className="grid h-8 w-11 place-items-center rounded-[9px_9px_9px_2px] bg-[#0f6fff] text-xs font-bold text-white">Click</span>],
                ['becoin', 'BeCoin', tr(lang, 'Balansdan darhol yechiladi', 'Списывается с баланса'), <span key="b" className="grid h-8 w-11 place-items-center rounded-[9px_9px_9px_2px] bg-primary-400 text-[#1e1e1e]"><Coins className="h-4 w-4" /></span>],
                ['clinic', tr(lang, 'Klinikada', 'В клинике'), tr(lang, "Ariza yuboriladi, borganda to'laysiz", 'Заявка отправится, оплата на месте'), <span key="k" className="grid h-8 w-11 place-items-center rounded-[9px_9px_9px_2px] bg-[#262624]"><Clock className="h-4 w-4" /></span>],
              ] as const).map(([key, name, note, logo]) => (
                <button key={key} type="button" role="radio" aria-checked={method === key} onClick={() => setMethod(key)} className={`flex min-h-16 w-full items-center gap-3 rounded-[18px_18px_18px_5px] border-[1.5px] px-3.5 text-left ${method === key ? 'border-primary-400 bg-primary-400/[.06]' : 'border-[#2c2c29]'}`}>
                  {logo}
                  <span className="flex-1"><b className="block font-semibold">{name}</b><span className="text-[13px] text-[#a3a39b]">{note}</span></span>
                  <span className={`h-[22px] w-[22px] shrink-0 rounded-full border-2 ${method === key ? 'border-[7px] border-primary-400' : 'border-[#4a4a45]'}`} />
                </button>
              ))}
            </div>

            <div className="mt-5 text-[15px]">
              <div className="flex justify-between py-2 text-[#a3a39b]"><span>{money(plan.pricePerPerson)} × {persons} {tr(lang, 'kishi', 'чел.')}</span><b className="font-medium text-[#f6f5f0]">{money(total)} {tr(lang, "so'm", 'сум')}</b></div>
              <div className="flex justify-between py-2 text-[#a3a39b]"><span>{tr(lang, 'Davr', 'Период')}</span><b className="font-medium text-[#f6f5f0]">{plan.durationMonths} {tr(lang, 'oy', 'мес.')}</b></div>
              <div className="mt-1.5 flex items-baseline justify-between border-t border-[#2c2c29] pt-3.5"><span className="text-[17px] font-semibold">{tr(lang, 'Jami', 'Итого')}</span><b className="text-[22px] font-bold">{money(total)} {tr(lang, "so'm", 'сум')}</b></div>
            </div>

            <BottomBar>
              <GoldButton onClick={submit} disabled={loading}>
                <CreditCard className="h-[18px] w-[18px]" />
                {loading ? tr(lang, 'Yuborilmoqda…', 'Отправка…') : method === 'clinic' ? tr(lang, 'Ariza yuborish', 'Отправить заявку') : `${method === 'click' ? 'Click' : 'BeCoin'} ${tr(lang, 'bilan', '·')} ${money(total)} ${tr(lang, "so'm to'lash", 'сум')}`}
              </GoldButton>
              <p className="mt-2.5 text-center text-[12.5px] text-[#a3a39b]">{tr(lang, "To'lash orqali ommaviy oferta shartlariga rozilik bildirasiz", 'Оплачивая, вы принимаете условия публичной оферты')}</p>
            </BottomBar>
          </>
        )}

        {step === 'success' && (
          <div className="flex min-h-[calc(var(--tg-viewport-height,100dvh)-2rem)] flex-col items-center justify-center gap-6 text-center">
            <MemberCard className="bm-drop w-[300px]" title="Plus · Oila" leftLabel={tr(lang, 'Holat', 'Статус')} left={paidWith === 'clinic' ? tr(lang, 'Ariza qabul qilindi', 'Заявка принята') : tr(lang, "To'landi", 'Оплачено')} rightLabel={tr(lang, 'Oyiga', 'В месяц')} right={money(total)} />
            <div>
              <h2 className="text-[30px] font-bold leading-tight tracking-[-0.03em]">{paidWith === 'clinic' ? tr(lang, 'Arizangiz yuborildi!', 'Заявка отправлена!') : tr(lang, "Xush kelibsiz, Plus a'zosi!", 'Добро пожаловать в Plus!')}</h2>
              <p className="mt-2 text-[#a3a39b]">{paidWith === 'clinic' ? tr(lang, "Klinika siz bilan bog'lanadi.", 'Клиника свяжется с вами.') : tr(lang, "Admin tasdig'idan so'ng obuna faollashadi.", 'Подписка активируется после подтверждения.')}</p>
            </div>
            <div className="w-full space-y-2.5">
              <GoldButton onClick={() => setStep('mine')}>{tr(lang, "Obunamni ko'rish", 'Моя подписка')}</GoldButton>
              <button type="button" onClick={onBack} className="h-[52px] w-full rounded-[16px_16px_16px_4px] bg-white/[.08] font-semibold">{tr(lang, 'Asosiyga qaytish', 'На главную')}</button>
            </div>
          </div>
        )}

        {step === 'mine' && (
          <>
            {myApps.length ? myApps.map((app) => (
              <div key={app.id} className="mt-5">
                <MemberCard
                  title={app.plan?.nameUz || 'Plus · Oila'}
                  badge={lang === 'RU' ? STATUS[app.status]?.[1] : STATUS[app.status]?.[0]}
                  leftLabel={tr(lang, "A'zolar", 'Участники')}
                  left={`${app.numberOfPersons} ${tr(lang, 'kishi', 'чел.')}`}
                  rightLabel={tr(lang, 'Oyiga', 'В месяц')}
                  right={money(app.totalPrice)}
                />
                <button type="button" disabled={loading} onClick={() => payNext({ purchaseId: app.id }, Number(app.totalPrice || 0))} className="mt-3 h-12 w-full rounded-[16px_16px_16px_4px] bg-white/[.08] text-sm font-semibold text-primary-400 disabled:opacity-50">{tr(lang, "Keyingi oyni Click orqali to'lash", 'Оплатить следующий месяц через Click')}</button>
              </div>
            )) : (
              <div className="mt-6 rounded-[22px] border border-dashed border-[#3a3a36] px-6 py-10 text-center text-sm text-[#a3a39b]">{tr(lang, "Faol obuna yo'q", 'Нет активной подписки')}</div>
            )}

            <button type="button" onClick={onOpenSupport} className="mt-5 flex w-full items-center gap-3 rounded-[22px_22px_22px_6px] border-[1.5px] border-primary-400 bg-[#1b1b19] p-4 text-left">
              <span className="bm-gold-flat grid h-12 w-12 shrink-0 place-items-center rounded-[16px_16px_16px_4px] text-[#1e1e1e]"><HexIcon className="h-5 w-5" /></span>
              <span className="flex-1"><b className="block text-base font-semibold">{tr(lang, 'Plus yordam markazi', 'Центр поддержки Plus')}</b><span className="text-[13.5px] text-[#a3a39b]">{tr(lang, "Faqat a'zolar uchun shaxsiy yordam", 'Личная поддержка для участников')}</span></span>
              <ArrowRight className="h-5 w-5" />
            </button>

            <h3 className="mb-2.5 mt-6 text-lg font-semibold">{tr(lang, "To'lovlar tarixi", 'История платежей')}</h3>
            <div className="overflow-hidden rounded-[22px_22px_22px_6px] bg-[#1b1b19]">
              {history.length ? history.map((p) => (
                <div key={p.id} className="border-t border-[#2c2c29] px-4 py-3.5 first:border-t-0">
                  <div className="flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <b className="block font-semibold">{p.periodIndex ? `${p.periodIndex}-${tr(lang, 'oy', 'й мес.')}` : "Bee's Plus"}{p.periodStart ? ` · ${new Date(p.periodStart).toLocaleDateString('ru-RU')}` : ''}</b>
                      <span className="text-[13px] text-[#a3a39b]">{p.paidAt ? `${tr(lang, "To'langan", 'Оплачено')}: ${new Date(p.paidAt).toLocaleString('ru-RU')}` : tr(lang, "To'lanmagan", 'Не оплачено')}</span>
                      {p.receiptUrl && <a href={p.receiptUrl} target="_blank" rel="noreferrer" className="mt-1 block text-[13px] font-semibold text-primary-400">{tr(lang, 'Chek (PDF)', 'Чек (PDF)')}</a>}
                    </span>
                    <span className="text-right"><b className="block font-semibold">{money(p.amount)}</b><span className={`text-xs font-semibold ${p.status === 'PAID' ? 'text-[#3ddc84]' : 'text-primary-400'}`}>{p.status === 'PAID' ? tr(lang, "To'langan", 'Оплачен') : tr(lang, 'Kutilmoqda', 'Ожидает')}</span></span>
                  </div>
                  {p.status !== 'PAID' && <button type="button" disabled={loading} onClick={() => payNext({ paymentId: p.id }, Number(p.amount || 0))} className="bm-gold-flat mt-3 h-10 w-full rounded-[12px_12px_12px_3px] text-sm font-bold text-[#1e1e1e] disabled:opacity-50">{tr(lang, "Shu oyni to'lash", 'Оплатить этот месяц')}</button>}
                </div>
              )) : <p className="px-4 py-8 text-center text-sm text-[#a3a39b]">{tr(lang, "To'lovlar yo'q", 'Платежей нет')}</p>}
            </div>
            {historyPages > 1 && (
              <div className="mt-3 flex items-center justify-between">
                <button type="button" disabled={historyPage <= 1} onClick={() => loadHistory(historyPage - 1)} className="h-10 rounded-[12px] bg-white/[.08] px-4 text-sm font-semibold disabled:opacity-40">{tr(lang, 'Oldingi', 'Назад')}</button>
                <span className="text-sm text-[#a3a39b]">{historyPage}/{historyPages}</span>
                <button type="button" disabled={historyPage >= historyPages} onClick={() => loadHistory(historyPage + 1)} className="h-10 rounded-[12px] bg-white/[.08] px-4 text-sm font-semibold disabled:opacity-40">{tr(lang, 'Keyingi', 'Далее')}</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function MemberCard({ title, leftLabel, left, rightLabel, right, badge, className = '' }: { title: string; leftLabel: string; left: string; rightLabel: string; right: string; badge?: string; className?: string }) {
  return (
    <div className={`bm-gold relative mx-auto h-[200px] overflow-hidden rounded-[28px_28px_28px_8px] p-5 text-[#1e1e1e] shadow-[0_34px_60px_-26px_rgba(242,194,0,.65)] ${className}`}>
      <span aria-hidden className="absolute -right-10 -top-[50px] h-[170px] w-[170px] rounded-[85px_85px_85px_0] bg-[#1e1e1e]" />
      <span aria-hidden className="bm-sheen" />
      <div className="relative">
        {badge ? <span className="inline-flex h-[26px] items-center gap-1.5 rounded-[9px_9px_9px_2px] bg-[#1e1e1e] px-2.5 text-xs font-bold text-primary-400"><i className="h-[7px] w-[7px] rounded-full bg-[#3ddc84]" />{badge.toUpperCase()}</span>
          : <span className="text-xs font-bold tracking-[.12em]">BEE&apos;S MEDICAL</span>}
        <div className="mt-1 max-w-[190px] truncate text-[28px] font-bold tracking-[-0.03em]">{title}</div>
      </div>
      <HexIcon className="absolute right-5 top-5 h-[34px] w-[34px] text-primary-400" />
      <div className="absolute inset-x-5 bottom-[18px] flex items-end justify-between gap-3">
        <div className="min-w-0"><div className="text-xs text-[#3d3400]">{leftLabel}</div><div className="truncate text-[17px] font-semibold">{left}</div></div>
        <div className="shrink-0 text-right"><div className="text-xs text-[#3d3400]">{rightLabel}</div><div className="text-[17px] font-bold">{right}</div></div>
      </div>
    </div>
  );
}

function Benefits({ items }: { items: [string, string][] }) {
  return (
    <div className="mt-3.5 grid grid-cols-2 gap-2.5">
      {items.map(([t, d]) => (
        <div key={t} className="rounded-[20px_20px_20px_6px] border border-[#2c2c29] bg-[#1b1b19] p-3.5">
          <span className="mb-2.5 grid h-9 w-9 place-items-center rounded-[12px_12px_12px_3px] bg-primary-400/15 text-primary-400"><Check className="h-[18px] w-[18px]" /></span>
          <b className="block text-[14.5px] font-semibold leading-tight">{t}</b>
          <span className="mt-0.5 block text-[12.5px] text-[#a3a39b]">{d}</span>
        </div>
      ))}
    </div>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2c2c29] bg-[#0f0f0e]/90 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3.5 backdrop-blur-xl">
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}

function GoldButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="bm-gold-flat flex h-[58px] w-full items-center justify-center gap-2 rounded-[18px_18px_18px_5px] text-[17px] font-bold text-[#1e1e1e] shadow-[0_16px_32px_-16px_rgba(242,194,0,.8)] transition active:scale-[.98] disabled:opacity-60">
      {children}
    </button>
  );
}

function CheckBox({ on }: { on: boolean }) {
  return <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-[8px_8px_8px_2px] border-2 ${on ? 'border-primary-400 bg-primary-400 text-[#1e1e1e]' : 'border-[#4a4a45] text-transparent'}`}><Check className="h-3.5 w-3.5 stroke-[3.2]" /></span>;
}

function Field({ label, value, onChange, error, placeholder, inputMode, suffix, compact = false }: {
  label: string; value: string; onChange: (v: string) => void; error?: string; placeholder?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']; suffix?: string; compact?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-[#a3a39b]">{label}</span>
      <span className="relative block">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          inputMode={inputMode}
          className={`w-full rounded-[14px_14px_14px_4px] border-[1.5px] bg-[#141413] px-3.5 text-[16px] text-[#f6f5f0] outline-none placeholder:text-[#5c5c56] focus:border-primary-400 ${compact ? 'h-11' : 'h-12'} ${error ? 'border-[#e5484d]' : 'border-[#2c2c29]'} ${suffix ? 'pr-14' : ''}`}
        />
        {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#5c5c56]">{suffix}</span>}
      </span>
      {error && <span className="mt-1 block text-xs text-[#ff7a7e]">{error}</span>}
    </label>
  );
}
