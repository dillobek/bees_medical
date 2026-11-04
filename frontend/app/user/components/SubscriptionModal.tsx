// ─────────────────────────────────────────────────────────────────────────
// SubscriptionModal — "Bee's Plus" purchase flow. A slide-up modal with
// steps: myApplications (hub) → paymentHistory | plan → holder → children
// → payment → success. The applicant ("holder") fills their own details
// for the application, and can optionally include themselves as an
// insured member; children are added as separate insured members.
// ─────────────────────────────────────────────────────────────────────────

'use client';

import { InputHTMLAttributes, useCallback, useEffect, useState } from 'react';
import { Baby, CheckCircle, ChevronLeft, ChevronRight, Clock, Coins, CreditCard, ShieldCheck, UserPlus, Users, X, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  createClickInsurancePayment, getInsurancePlans, getMyInsurancePaymentHistory, getMyInsurancePurchases,
  payInsurancePurchaseWithBeCoin, purchaseInsurancePlan, updateInsurancePurchaseStatus,
} from '../../../lib/api';

interface ChildForm { id: string; firstName: string; lastName: string; fatherName: string; pnfl: string; }
interface InsurancePlan {
  id: string; nameUz: string; nameRu?: string; pricePerPerson: number;
  minPersons: number; maxPersons?: number | null; durationMonths: number;
  descriptionUz?: string; descriptionRu?: string;
  clinic?: { id: string; nameUz?: string; nameRu?: string };
}
interface Props { user: any; lang: 'UZ' | 'RU'; onClose: () => void; }

type Step = 'myApplications' | 'paymentHistory' | 'plan' | 'holder' | 'children' | 'payment' | 'success';
type PayMethod = 'click' | 'becoin' | 'clinic';

const t = (lang: 'UZ' | 'RU', uz: string, ru: string) => lang === 'UZ' ? uz : ru;
const emptyChild = (): ChildForm => ({ id: `${Date.now()}_${Math.random()}`, firstName: '', lastName: '', fatherName: '', pnfl: '' });

const STATUS: Record<string, { uz: string; ru: string; cls: string }> = {
  PAYMENT_PENDING: { uz: "To'lov kutilmoqda", ru: 'Ожидает оплаты', cls: 'bg-slate-100 text-slate-600' },
  PENDING: { uz: 'Kutilmoqda', ru: 'Ожидание', cls: 'bg-primary-100 text-primary-800' },
  CONTACTED: { uz: "Bog'lanildi", ru: 'Связались', cls: 'bg-slate-100 text-ink-950' },
  APPROVED: { uz: 'Tasdiqlandi', ru: 'Одобрено', cls: 'bg-ink-950 text-white' },
  ACTIVE: { uz: 'Faol', ru: 'Активно', cls: 'bg-ink-950 text-white' },
  REJECTED: { uz: 'Rad etildi', ru: 'Отклонено', cls: 'bg-red-100 text-red-600' },
  EXPIRED: { uz: 'Muddati tugagan', ru: 'Истекло', cls: 'bg-slate-100 text-slate-500' },
  APPROVED_BY_ADMIN: { uz: 'Admin tasdiqladi', ru: 'Одобрено админом', cls: 'bg-primary-100 text-primary-800' },
  REJECTED_BY_ADMIN: { uz: 'Admin rad etdi', ru: 'Отклонено админом', cls: 'bg-red-100 text-red-600' },
  WAITING_MEDICAL_CHECK: { uz: "Ko'rik kutilmoqda", ru: 'Ожидает осмотра', cls: 'bg-primary-50 text-primary-800' },
  MEDICAL_CHECK_PASSED: { uz: "Ko'rikdan o'tdi", ru: 'Осмотр пройден', cls: 'bg-emerald-100 text-emerald-700' },
  MEDICAL_CHECK_FAILED: { uz: "Ko'rikdan o'tmadi", ru: 'Осмотр не пройден', cls: 'bg-red-100 text-red-600' },
  INSURANCE_ACTIVATED: { uz: "Bee's Plus faol", ru: "Bee's Plus активен", cls: 'bg-ink-950 text-white' },
};

export default function SubscriptionModal({ user, lang, onClose }: Props) {
  const [step, setStep] = useState<Step>('myApplications');
  const [plans, setPlans] = useState<InsurancePlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansError, setPlansError] = useState("");
  const [myApps, setMyApps] = useState<any[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentTotalPages, setPaymentTotalPages] = useState(1);
  const [appsLoading, setAppsLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<InsurancePlan | null>(null);
  const [createdPurchase, setCreatedPurchase] = useState<any>(null);

  // Holder = ariza topshiruvchi (majburiy, lekin members ga kiritilishi ixtiyoriy)
  const [holderForm, setHolderForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    pnfl: user?.pnfl || '',
    passportSeries: '',
    phone: user?.phone || '',
  });
  const [includeHolder, setIncludeHolder] = useState(false); // "O'zimni ham qo'shish"

  // Faqat bolalar
  const [children, setChildren] = useState<ChildForm[]>([emptyChild()]);
  const [holderErrors, setHolderErrors] = useState<Record<string, string>>({});
  const [childErrors, setChildErrors] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(false);

  // numPersons = bolalar soni (+ agar holder ham members ga qo'shilsa +1)
  const numPersons = children.length + (includeHolder ? 1 : 0);
  const totalPrice = selectedPlan ? selectedPlan.pricePerPerson * Math.max(numPersons, 1) : 0;

  const loadMyApps = useCallback(async () => {
    setAppsLoading(true);
    try {
      if (!user?.id) { setMyApps([]); return; }
      const { data } = await getMyInsurancePurchases(user.id);
      const activeStatuses = new Set(['ACTIVE', 'APPROVED', 'INSURANCE_ACTIVATED']);
      setMyApps(
        (Array.isArray(data) ? data : [])
          .filter((item: any) => activeStatuses.has(item?.status))
          .sort((a: any, b: any) => {
            const left = new Date(a?.createdAt || a?.approvedAt || 0).getTime();
            const right = new Date(b?.createdAt || b?.approvedAt || 0).getTime();
            return right - left;
          }),
      );
    } catch { setMyApps([]); }
    finally { setAppsLoading(false); }
  }, [user?.id]);

  const loadPaymentHistory = useCallback(async (page = 1) => {
    try {
      if (!user?.id) { setPaymentHistory([]); return; }
      const { data } = await getMyInsurancePaymentHistory(user.id, page, 5);
      const hiddenStatuses = new Set(['CANCELLED', 'CANCELED', 'FAILED']);
      const items = Array.isArray(data?.items) ? data.items : [];
      setPaymentHistory(
        items
          .filter((payment: any) => !hiddenStatuses.has(payment?.status))
          .sort((a: any, b: any) => {
            const left = new Date(a?.createdAt || a?.paidAt || a?.periodStart || 0).getTime();
            const right = new Date(b?.createdAt || b?.paidAt || b?.periodStart || 0).getTime();
            return right - left;
          }),
      );
      setPaymentTotalPages(data?.totalPages || 1);
      setPaymentPage(data?.page || page);
    } catch {
      setPaymentHistory([]);
      setPaymentTotalPages(1);
    }
  }, [user?.id]);

  const loadPlans = useCallback(async () => {
    setPlansLoading(true);
    setPlansError("");
    try {
      const { data } = await getInsurancePlans();
      setPlans((Array.isArray(data) ? data : []).filter((plan: any) => plan?.isActive !== false));
    } catch { toast.error(t(lang, "Yuklab bo'lmadi", 'Ошибка загрузки')); setPlans([]); }
    finally { setPlansLoading(false); }
  }, [lang]);

  useEffect(() => { loadMyApps(); loadPlans(); loadPaymentHistory(1); }, [loadMyApps, loadPlans, loadPaymentHistory]);

  const pickPlan = (plan: InsurancePlan) => {
    setSelectedPlan(plan);
    // minPersons dan bolalar soni hisoblash (holder ixtiyoriy, shuning uchun barcha min = bolalar)
    const childCount = Math.max((plan.minPersons || 1), 1);
    setChildren(Array.from({ length: childCount }, (_, i) => children[i] || emptyChild()));
    setStep('holder');
  };

  const validateHolder = () => {
    const e: Record<string, string> = {};
    if (!/^[A-Z]{2}\d{7}$/.test(holderForm.passportSeries)) e.passportSeries = t(lang, 'Passport AA1234567 formatida', 'Passport AA1234567');
    if (!holderForm.firstName.trim()) e.firstName = t(lang, 'Ism kiritilmagan', 'Введите имя');
    if (!holderForm.lastName.trim()) e.lastName = t(lang, 'Familiya kiritilmagan', 'Введите фамилию');
    if (!/^\d{14}$/.test(holderForm.pnfl)) e.pnfl = t(lang, 'PNFL 14 ta raqam', 'ПНФЛ — 14 цифр');
    if (!holderForm.phone.trim()) e.phone = t(lang, 'Telefon kiritilmagan', 'Введите телефон');
    return e;
  };

  const validateChildren = () => {
    const e: Record<string, Record<string, string>> = {};
    children.forEach(c => {
      const ce: Record<string, string> = {};
      if (!c.firstName.trim()) ce.firstName = t(lang, 'Ism kiritilmagan', 'Введите имя');
      if (!c.lastName.trim()) ce.lastName = t(lang, 'Familiya kiritilmagan', 'Введите фамилию');
      if (!/^\d{14}$/.test(c.pnfl)) ce.pnfl = t(lang, 'PNFL 14 ta raqam', 'ПНФЛ — 14 цифр');
      if (Object.keys(ce).length) e[c.id] = ce;
    });
    return e;
  };

  const goChildren = () => {
    const e = validateHolder();
    if (Object.keys(e).length) { setHolderErrors(e); return; }
    setHolderErrors({}); setStep('children');
  };

  const goPayment = () => {
    const e = validateChildren();
    if (Object.keys(e).length) { setChildErrors(e); return; }
    setChildErrors({}); setStep('payment');
  };

  const submit = async (method: PayMethod) => {
    if (!selectedPlan) return;

    setLoading(true);

    try {
      const members = [
        ...(includeHolder
          ? [
            {
              firstName: holderForm.firstName,
              lastName: holderForm.lastName,
              pnfl: holderForm.pnfl,
              relation: 'owner',
            },
          ]
          : []),

        ...children.map((child) => ({
          firstName: child.firstName,
          lastName: child.lastName,
          pnfl: child.pnfl,
          relation: 'child',
        })),
      ];

      const payload = {
        userId: user?.id,

        holderFirstName: holderForm.firstName,
        holderLastName: holderForm.lastName,
        holderPhone: holderForm.phone,
        holderPnfl: holderForm.pnfl,

        numberOfPersons: members.length,
        members,
      };

      const { data } = await purchaseInsurancePlan(
        selectedPlan.id,
        payload,
      );

      const purchase = data?.data || data;

      setCreatedPurchase(purchase);

      if (!selectedPlan.clinic?.id) {
        throw new Error(t(lang, 'Klinika topilmadi', 'Klinika topilmadi'));
      }

      if (method === 'click') {
        const returnUrl =
          typeof window !== 'undefined'
            ? window.location.href
            : undefined;

        const paymentResponse =
          await createClickInsurancePayment({
            purchaseId: purchase.id,
            returnUrl,
          });

        const paymentUrl =
          paymentResponse?.data?.data?.paymentUrl;

        if (!paymentUrl) {
          throw new Error('Click payment url not found');
        }

        window.location.href = paymentUrl;
        return;
      }

      if (method === 'becoin') {
        await payInsurancePurchaseWithBeCoin(purchase.id, user.id);
        setStep('success');
        await loadMyApps();
        toast.success(t(lang, "Bee's Plus BeCoin orqali to'landi. Admin tasdig'i kutilmoqda", "Bee's Plus оплачен через BeCoin. Ожидается подтверждение"));
        return;
      }

      setStep('success');

      await loadMyApps();

      toast.success(
        t(
          lang,
          "Bee's Plus arizasi muvaffaqiyatli yuborildi",
          'Заявка успешно отправлена',
        ),
      );
    } catch (error: any) {
      console.error(error);

      toast.error(
        error?.response?.data?.message ||
        t(
          lang,
          'Xatolik yuz berdi',
          'Произошла ошибка',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (!confirm(t(lang, 'Bekor qilishni tasdiqlaysizmi?', 'Подтвердите отмену'))) return;
    try {
      await updateInsurancePurchaseStatus(id, { status: 'REJECTED' });
      toast.success(t(lang, 'Bekor qilindi', 'Отменено'));
      loadMyApps();
    } catch { toast.error(t(lang, 'Xatolik', 'Ошибка')); }
  };

  const payPurchaseWithClick = async (purchaseId?: string, paymentId?: string) => {
    setLoading(true);
    try {
      const returnUrl =
        typeof window !== 'undefined'
          ? window.location.href
          : undefined;

      const paymentResponse = await createClickInsurancePayment({
        purchaseId,
        paymentId,
        returnUrl,
      });

      const paymentUrl = paymentResponse?.data?.data?.paymentUrl;
      if (!paymentUrl) throw new Error('Click payment url not found');
      window.location.href = paymentUrl;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t(lang, "To'lovni boshlashda xatolik", 'Ошибка запуска оплаты'));
      setLoading(false);
    }
  };

  const pnfl = (v: string) => v.replace(/\D/g, '').slice(0, 14);
  const passport = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9);

  const addChild = () => {
    const max = selectedPlan?.maxPersons;
    const current = children.length + (includeHolder ? 1 : 0);
    if (max && current >= max) {
      toast.error(t(lang, `Maksimal ${max} kishi`, `Макс. ${max} чел.`));
      return;
    }
    setChildren(p => [...p, emptyChild()]);
  };

  const removeChild = (id: string) => {
    if (children.length <= 1) {
      toast.error(t(lang, 'Kamida 1 ta bola kerak', 'Нужен минимум 1 ребёнок'));
      return;
    }
    setChildren(p => p.filter(c => c.id !== id));
  };

  const progressSteps: Step[] = ['plan', 'holder', 'children', 'payment'];
  const progIdx = progressSteps.indexOf(step);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-premium-lg sm:max-w-lg sm:rounded-[24px] dark:bg-slate-900" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex flex-shrink-0 items-center justify-between border-b border-slate-100 bg-ink-gradient px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-primary-400">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
            </span>
            <h2 className="text-base font-bold text-white">Bee&apos;s Plus — salomatlik to‘lovi</h2>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress */}
        {progressSteps.includes(step) && (
          <div className="flex-shrink-0 border-b border-slate-100 px-5 py-2.5 dark:border-slate-700">
            <div className="flex gap-1">
              {progressSteps.map((s, i) => (
                <div key={s} className={`h-1 flex-1 rounded-full transition-all ${i <= progIdx ? 'bg-gold-gradient' : 'bg-slate-200 dark:bg-slate-700'}`} />
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">

          {/* ── My applications ── */}
          {step === 'myApplications' && (
            <div className="space-y-4 p-5">
              <button onClick={() => setStep('plan')}
                className="flex w-full items-center justify-between rounded-2xl bg-gold-gradient px-4 py-3.5 shadow-glow transition hover:shadow-glow-lg"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 flex-shrink-0 text-ink-950" strokeWidth={1.5} />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-ink-950">{t(lang, "Bee's Plus salomatlik to'lovi", "Оплатить Bee's Plus Здоровье")}</div>
                    <div className="text-xs text-ink-950/60">{t(lang, 'Click yoki klinikada', 'Click или в клинике')}</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-ink-950/60" />
              </button>

              <button
                onClick={() => setStep('paymentHistory')}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition hover:border-primary-300 hover:bg-primary-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-800/70"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5 flex-shrink-0 text-ink-950 dark:text-white" strokeWidth={1.5} />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-ink-950 dark:text-white">{t(lang, "To'lovlar tarixi", 'История платежей')}</div>
                    <div className="text-xs text-slate-500">{t(lang, "Sana, soat va receiptlar", 'Дата, время и чеки')}</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-ink-950/60 dark:text-white/40" />
              </button>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-ink-950 dark:text-white">{t(lang, 'Xaridlarim', 'Мои покупки')}</h3>
                {appsLoading ? (
                  [1, 2].map(i => <div key={i} className="mb-2 h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />)
                ) : myApps.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400 dark:border-slate-700">
                    {t(lang, "Xarid yo'q", 'Покупок нет')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {myApps.map((app: any) => {
                      const s = STATUS[app.status] || STATUS.PENDING;
                      const paidTransaction = app.clickTransactions?.[0];
                      return (
                        <div key={app.id} className="surface-premium p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold text-ink-950 dark:text-white">{app.holderFirstName} {app.holderLastName}</div>
                              <div className="mt-0.5 text-xs text-slate-500">{app.plan?.nameUz || app.plan?.nameRu}</div>
                              <div className="mt-1 text-xs text-slate-400">
                                {app.numberOfPersons} {t(lang, 'kishi', 'чел.')} · {Number(app.totalPrice || 0).toLocaleString()} {t(lang, "so'm", 'сум')}
                              </div>
                              {paidTransaction && (
                                <div className="mt-1 text-xs font-semibold text-emerald-600">
                                  {t(lang, "To'langan vaqt", 'Время оплаты')}: {new Date(paidTransaction.updatedAt).toLocaleString()}
                                </div>
                              )}
                            </div>
                            <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${s.cls}`}>
                              {lang === 'UZ' ? s.uz : s.ru}
                            </span>
                          </div>
                          {(app.status === 'PENDING' || app.status === 'CONTACTED') && (
                            <button onClick={() => handleCancel(app.id)} className="mt-2 flex items-center gap-1 text-xs text-red-500 transition hover:text-red-600">
                              <XCircle className="h-3 w-3" />
                              {t(lang, 'Bekor qilish', 'Отменить')}
                            </button>
                          )}
                          {(app.status === 'ACTIVE' || app.status === 'APPROVED' || app.status === 'INSURANCE_ACTIVATED') && (
                            <button
                              onClick={() => payPurchaseWithClick(app.id)}
                              disabled={loading}
                              className="mt-3 w-full rounded-xl bg-ink-950 px-3 py-2 text-xs font-bold text-primary-400 transition hover:bg-black disabled:opacity-60"
                            >
                              {t(lang, "Keyingi to'lovni Click orqali to'lash", 'Оплатить следующий платеж через Click')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 'paymentHistory' && (
            <div className="space-y-4 p-5">
              <button
                onClick={() => setStep('myApplications')}
                className="-ml-2 inline-flex min-h-10 items-center gap-0.5 rounded-lg px-2 text-[15px] font-medium text-[#f7b500] transition active:bg-[#fff7df]"
              >
                <ChevronLeft className="h-5 w-5 stroke-[2.2]" /> {t(lang, 'Ortga', 'Назад')}
              </button>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-ink-950 dark:text-white">{t(lang, "To'lovlar tarixi", 'История платежей')}</h3>
                {paymentHistory.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-400 dark:border-slate-700">
                    {t(lang, "To'lovlar yo'q", 'Платежей нет')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {paymentHistory.map((payment: any) => {
                      const createdAt = payment.createdAt ? new Date(payment.createdAt).toLocaleString() : null;
                      const paidAt = payment.paidAt ? new Date(payment.paidAt).toLocaleString() : null;
                      return (
                        <div key={payment.id} className="surface-premium p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-ink-950 dark:text-white">
                                {payment.purchase?.plan?.nameUz || payment.purchase?.plan?.nameRu || "Bee's Plus"}
                              </div>
                              <div className="mt-1 text-xs text-slate-500">
                                {payment.periodIndex}-oy: {new Date(payment.periodStart).toLocaleDateString()} - {new Date(payment.periodEnd).toLocaleDateString()}
                              </div>
                              <div className="mt-1 text-xs text-slate-500">
                                Click · {Number(payment.amount || 0).toLocaleString()} {t(lang, "so'm", 'сум')}
                              </div>
                              {createdAt && (
                                <div className="mt-1 text-xs text-slate-500">
                                  {t(lang, "Yaratilgan vaqt", 'Время создания')}: {createdAt}
                                </div>
                              )}
                              {paidAt && (
                                <div className="mt-1 text-xs font-semibold text-emerald-600">
                                  {t(lang, "To'langan vaqt", 'Время оплаты')}: {paidAt}
                                </div>
                              )}
                              {payment.clickTransactionId && (
                                <div className="mt-1 text-xs text-slate-500">Click ID: {payment.clickTransactionId}</div>
                              )}
                              {payment.receiptUrl && (
                                <a
                                  href={payment.receiptUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-2 inline-flex text-xs font-bold text-primary-700 underline"
                                >
                                  Receipt PDF
                                </a>
                              )}
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${payment.status === 'PAID' ? 'bg-emerald-100 text-emerald-700' : 'bg-primary-100 text-primary-800'}`}>
                              {payment.status === 'PAID' ? t(lang, "To'langan", 'Оплачен') : t(lang, "To'lanmagan", 'Не оплачен')}
                            </span>
                          </div>
                          {payment.status !== 'PAID' && (
                            <button
                              onClick={() => payPurchaseWithClick(undefined, payment.id)}
                              disabled={loading}
                              className="btn-primary mt-3 w-full !py-2 text-xs"
                            >
                              {t(lang, "Shu oyni Click orqali to'lash", 'Оплатить этот месяц через Click')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between pt-1">
                      <button
                        disabled={paymentPage <= 1}
                        onClick={() => loadPaymentHistory(paymentPage - 1)}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-ink-950 disabled:opacity-40 dark:border-slate-700 dark:text-white"
                      >
                        {t(lang, 'Oldingi', 'Назад')}
                      </button>
                      <span className="text-xs text-slate-500">{paymentPage}/{paymentTotalPages}</span>
                      <button
                        disabled={paymentPage >= paymentTotalPages}
                        onClick={() => loadPaymentHistory(paymentPage + 1)}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-ink-950 disabled:opacity-40 dark:border-slate-700 dark:text-white"
                      >
                        {t(lang, 'Keyingi', 'Далее')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Plan selection ── */}
          {step === 'plan' && (
            <div className="space-y-3 p-5">
              <p className="text-sm font-semibold text-ink-950 dark:text-white">{t(lang, 'Paket tanlang', 'Выберите пакет')}</p>
              {plansError && (
                <div className="rounded-2xl border border-red-100 bg-red-50 p-3 text-sm text-red-600">
                  {plansError}
                </div>
              )}
              {plansLoading
                ? [1, 2, 3].map(i => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />)
                : plans.length === 0
                  ? <div className="py-8 text-center text-sm text-slate-400">{t(lang, 'Paket topilmadi', 'Пакеты не найдены')}</div>
                  : plans.map(plan => (
                    <button key={plan.id} onClick={() => pickPlan(plan)}
                      className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-primary-300 hover:shadow-premium dark:border-slate-700 dark:bg-slate-800"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary-50 dark:bg-primary-400/10">
                            <Users className="h-4 w-4 text-primary-600 dark:text-primary-300" strokeWidth={1.5} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-ink-950 dark:text-white">{lang === 'UZ' ? plan.nameUz : plan.nameRu || plan.nameUz}</div>
                            <div className="text-xs text-slate-400">{plan.durationMonths} {t(lang, 'oy', 'мес.')}</div>
                          </div>
                        </div>
                        <div className="flex-shrink-0 text-right">
                          <div className="text-sm font-semibold text-ink-950 dark:text-white">{plan.pricePerPerson.toLocaleString()}</div>
                          <div className="text-xs text-slate-400">{t(lang, "so'm/oy", 'сум/мес.')}</div>
                        </div>
                      </div>
                    </button>
                  ))
              }
              <button onClick={() => setStep('myApplications')} className="w-full rounded-2xl border border-slate-200 py-3 text-sm font-medium text-[#f7b500] transition active:bg-[#fff7df] dark:border-slate-700">
                {t(lang, 'Orqaga', 'Назад')}
              </button>
            </div>
          )}

          {/* ── Holder (ariza topshiruvchi) ── */}
          {step === 'holder' && (
            <div className="p-5">
              <p className="mb-4 text-xs text-slate-400">
                {t(lang, "Bu ma'lumotlar ariza uchun — siz sug'urtaga kiritilmaysiz", 'Эти данные для заявки — вы не будете включены в страховку')}
              </p>
              <div className="space-y-3">
                <Field label={t(lang, 'Familiya', 'Фамилия')} value={holderForm.lastName} onChange={v => setHolderForm(f => ({ ...f, lastName: v }))} error={holderErrors.lastName} />
                <Field label={t(lang, 'Ism', 'Имя')} value={holderForm.firstName} onChange={v => setHolderForm(f => ({ ...f, firstName: v }))} error={holderErrors.firstName} />
                <Field label="PNFL" value={holderForm.pnfl} onChange={v => setHolderForm(f => ({ ...f, pnfl: pnfl(v) }))} error={holderErrors.pnfl} inputMode="numeric" suffix={`${holderForm.pnfl.length}/14`} mono />
                <Field label={t(lang, 'Passport seriyasi', 'Passport')} value={holderForm.passportSeries} onChange={v => setHolderForm(f => ({ ...f, passportSeries: passport(v) }))} error={holderErrors.passportSeries} placeholder="AA1234567" suffix={`${holderForm.passportSeries.length}/9`} mono />
                <Field label={t(lang, 'Telefon', 'Телефон')} value={holderForm.phone} onChange={v => setHolderForm(f => ({ ...f, phone: v }))} error={holderErrors.phone} placeholder="+998XXXXXXXXX" />
              </div>

              {/* O'zimni ham qo'shish toggle */}
              <button
                onClick={() => setIncludeHolder(v => !v)}
                className={`mt-4 flex w-full items-center gap-3 rounded-2xl border px-4 py-3 transition ${includeHolder ? 'border-ink-950 bg-ink-950 text-white' : 'border-slate-200 bg-white text-ink-950 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white'}`}
              >
                <UserPlus className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} />
                <div className="flex-1 text-left">
                  <div className="text-sm font-medium">{t(lang, "O'zimni ham sug'urtaga qo'shish", 'Включить себя в страховку')}</div>
                  <div className={`mt-0.5 text-xs ${includeHolder ? 'text-white/60' : 'text-slate-400'}`}>
                    {t(lang, 'Ixtiyoriy', 'Необязательно')}
                  </div>
                </div>
                <div className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 ${includeHolder ? 'border-white bg-white' : 'border-slate-300'}`}>
                  {includeHolder && <div className="h-2.5 w-2.5 rounded-full bg-ink-950" />}
                </div>
              </button>

              <div className="mt-4 flex gap-3">
                <button onClick={() => setStep('plan')} className="flex-1 rounded-2xl border border-slate-200 py-3 text-sm font-medium text-[#f7b500] transition active:bg-[#fff7df] dark:border-slate-700">
                  {t(lang, 'Orqaga', 'Назад')}
                </button>
                <button onClick={goChildren} className="btn-primary flex-1">
                  {t(lang, 'Davom etish', 'Продолжить')}
                </button>
              </div>
            </div>
          )}

          {/* ── Children ── */}
          {step === 'children' && (
            <div className="p-5">
              <div className="mb-4 flex items-center gap-2">
                <Baby className="h-4 w-4 text-primary-600" strokeWidth={1.5} />
                <h3 className="text-sm font-semibold text-ink-950 dark:text-white">{t(lang, 'Bolalar ma\'lumotlari', 'Данные детей')}</h3>
                <span className="ml-auto rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-800 dark:bg-primary-400/10 dark:text-primary-300">
                  {children.length + (includeHolder ? 1 : 0)} {t(lang, 'kishi', 'чел.')}
                </span>
              </div>

              {/* Holder reminder if included */}
              {includeHolder && (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-ink-950">
                    <span className="text-[10px] font-bold text-primary-400">1</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-ink-950 dark:text-white">{holderForm.firstName} {holderForm.lastName}</div>
                    <div className="text-xs text-slate-400">{t(lang, "O'zingiz", 'Вы')}</div>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {children.map((c, i) => (
                  <div key={c.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="mb-3 flex items-center gap-2">
                      <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-ink-950">
                        <span className="text-[10px] font-bold text-primary-400">{i + (includeHolder ? 2 : 1)}</span>
                      </div>
                      <span className="text-sm font-medium text-ink-950 dark:text-white">{t(lang, 'Bola', 'Ребёнок')} {i + 1}</span>
                      <button onClick={() => removeChild(c.id)} className="ml-auto rounded-lg p-1 text-slate-400 transition hover:bg-white hover:text-ink-950 dark:hover:bg-slate-700 dark:hover:text-white">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-2">
                      <Field label={t(lang, 'Familiya', 'Фамилия')} value={c.lastName} onChange={v => setChildren(p => p.map(x => x.id === c.id ? { ...x, lastName: v } : x))} error={childErrors[c.id]?.lastName} compact />
                      <Field label={t(lang, 'Ism', 'Имя')} value={c.firstName} onChange={v => setChildren(p => p.map(x => x.id === c.id ? { ...x, firstName: v } : x))} error={childErrors[c.id]?.firstName} compact />

                      <Field label="PNFL" value={c.pnfl} onChange={v => setChildren(p => p.map(x => x.id === c.id ? { ...x, pnfl: pnfl(v) } : x))} error={childErrors[c.id]?.pnfl} inputMode="numeric" suffix={`${c.pnfl.length}/14`} mono compact />
                    </div>
                  </div>
                ))}
              </div>

              <button onClick={addChild} className="mt-3 w-full rounded-2xl border border-dashed border-slate-300 py-2.5 text-sm font-medium text-ink-950 transition hover:bg-slate-50 dark:border-slate-600 dark:text-white dark:hover:bg-slate-800">
                + {t(lang, "Yana bola qo'shish", 'Добавить ребёнка')}
              </button>

              <div className="mt-4 flex gap-3">
                <button onClick={() => setStep('holder')} className="flex-1 rounded-2xl border border-slate-200 py-3 text-sm font-medium text-[#f7b500] transition active:bg-[#fff7df] dark:border-slate-700">
                  {t(lang, 'Orqaga', 'Назад')}
                </button>
                <button onClick={goPayment} className="btn-primary flex-1">
                  {t(lang, 'Davom etish', 'Продолжить')}
                </button>
              </div>
            </div>
          )}

          {/* ── Payment ── */}
          {step === 'payment' && selectedPlan && (
            <div className="space-y-3 p-5">
              <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="mb-3 text-sm font-semibold text-ink-950 dark:text-white">{lang === 'UZ' ? selectedPlan.nameUz : selectedPlan.nameRu || selectedPlan.nameUz}</div>
                <div className="space-y-1.5 text-sm">
                  {includeHolder && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t(lang, "O'zingiz", 'Вы')}</span>
                      <span className="font-medium text-ink-950 dark:text-white">1 {t(lang, 'kishi', 'чел.')}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t(lang, 'Bolalar', 'Дети')}</span>
                    <span className="font-medium text-ink-950 dark:text-white">{children.length} {t(lang, 'kishi', 'чел.')}</span>
                  </div>
                  <div className="mt-1.5 flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-700">
                    <span className="text-slate-500">{t(lang, 'Jami', 'Итого')}</span>
                    <span className="font-semibold text-ink-950 dark:text-white">
                      {(selectedPlan.pricePerPerson * (children.length + (includeHolder ? 1 : 0))).toLocaleString()} {t(lang, "so'm", 'сум')}
                    </span>
                  </div>
                </div>
              </div>

              <button disabled={loading} onClick={() => submit('click')}
                className="flex w-full items-center justify-between rounded-2xl bg-ink-950 px-4 py-3.5 transition hover:bg-black disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="h-4 w-4 text-white" strokeWidth={1.5} />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-white">{t(lang, "Click orqali to'lash", 'Оплатить через Click')}</div>
                    <div className="text-xs text-white/50">{t(lang, "Click sahifasiga o'tadi", 'Переход на страницу Click')}</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-white/50" />
              </button>

              <button disabled={loading} onClick={() => submit('becoin')}
                className="flex w-full items-center justify-between rounded-2xl border border-primary-300 bg-primary-50 px-4 py-3.5 transition hover:bg-primary-100 disabled:opacity-50 dark:border-primary-400/30 dark:bg-primary-400/10"
              >
                <div className="flex items-center gap-3">
                  <Coins className="h-5 w-5 text-primary-700 dark:text-primary-300" />
                  <div className="text-left"><div className="text-sm font-semibold text-ink-950 dark:text-white">{t(lang, "BeCoin bilan to'lash", 'Оплатить через BeCoin')}</div><div className="text-xs text-slate-500">{t(lang, "Balansdan darhol yechiladi", 'Списывается с баланса')}</div></div>
                </div>
                <ChevronRight className="h-4 w-4 text-primary-700 dark:text-primary-300" />
              </button>

              <button disabled={loading} onClick={() => submit('clinic')}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-800/70"
              >
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 text-ink-950 dark:text-white" strokeWidth={1.5} />
                  <div className="text-left">
                    <div className="text-sm font-semibold text-ink-950 dark:text-white">{t(lang, "Borganda to'lash", 'Оплатить в клинике')}</div>
                    <div className="text-xs text-slate-400">{t(lang, 'Ariza yuboriladi', 'Заявка будет отправлена')}</div>
                  </div>
                </div>
                <CheckCircle className="h-4 w-4 text-slate-400" />
              </button>

              <button onClick={() => setStep('children')} className="w-full rounded-2xl border border-slate-200 py-3 text-sm font-medium text-[#f7b500] transition active:bg-[#fff7df] dark:border-slate-700">
                {t(lang, 'Orqaga', 'Назад')}
              </button>
            </div>
          )}

          {/* ── Success ── */}
          {step === 'success' && (
            <div className="p-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gold-gradient shadow-glow">
                <CheckCircle className="h-8 w-8 text-ink-950" strokeWidth={1.5} />
              </div>
              <h3 className="mb-1 text-lg font-semibold text-ink-950 dark:text-white">{t(lang, 'Ariza qabul qilindi', 'Заявка принята')}</h3>
              <p className="mb-6 text-sm text-slate-500">{t(lang, 'Klinika siz bilan bog\'lanadi', 'Клиника свяжется с вами')}</p>
              <button onClick={() => setStep('myApplications')} className="btn-primary mb-2 w-full">
                {t(lang, "Xaridlarimni ko'rish", 'Мои покупки')}
              </button>
              <button onClick={onClose} className="w-full rounded-2xl border border-slate-200 py-3 text-sm font-medium text-ink-950 transition hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                {t(lang, 'Yopish', 'Закрыть')}
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, error, placeholder, mono = false, inputMode, suffix, compact = false }: {
  label: string; value: string; onChange: (v: string) => void; error?: string;
  placeholder?: string; mono?: boolean; inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
  suffix?: string; compact?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500">{label}</label>
      <div className="relative">
        <input
          value={value} onChange={e => onChange(e.target.value)}
          placeholder={placeholder} inputMode={inputMode}
          className={`w-full rounded-xl border bg-white text-sm text-ink-950 outline-none transition dark:bg-slate-800 dark:text-white
            ${mono ? 'font-mono tracking-wider' : ''}
            ${compact ? 'px-3 py-2' : 'px-3 py-2.5'}
            ${error ? 'border-red-300 bg-red-50 dark:bg-red-500/10' : 'border-slate-200 focus:border-primary-400 dark:border-slate-600'}
            ${suffix ? 'pr-12' : ''}`}
        />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{suffix}</span>}
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
  );
}
