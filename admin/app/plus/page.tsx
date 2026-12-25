"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  BadgeDollarSign, Banknote, CalendarCheck, CalendarClock, Check, CreditCard, Crown, Hourglass, LayoutDashboard, MessageCircle, Plus, Save, Send, Users, X,
} from "lucide-react";
import PanelShell, { BeesMark, type PanelNavGroup } from "../../components/panel/PanelShell";
import { Badge, Button, DataTable, Drawer, Field, FilterSelect, PersonCell, Toggle, Toolbar, fieldClass, formatDate, formatDateTime, type Column } from "../../components/panel/kit";
import { Card, CardHeader, ErrorState, Segmented, SkeletonGrid, StatTile, formatMoney } from "../../components/panel/ui";
import AdminLogin from "../admin/components/AdminLogin";
import { useAuthStore } from "../../lib/store";
import {
  createPlusPlan, getClinics, getPlusAppointments, getPlusChats, getPlusOverview, getPlusPayments, getPlusPlans, getPlusPurchases, getPlusTiers,
  confirmPlusCash, replyPlusChat, savePlusTiers, setPlusChatStatus, setPlusPurchasePeriod, setPlusPurchaseStatus, updatePlusPlan,
  type PlusTier,
} from "../../lib/api";

type Tab = "overview" | "purchases" | "chats" | "appointments" | "payments" | "pricing";

const errMsg = (e: any, fallback: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || fallback;
};
const person = (u: any, fallback?: { first?: string; last?: string; phone?: string }) => ({
  name: [u?.firstName || fallback?.first, u?.lastName || fallback?.last].filter(Boolean).join(" ") || "—",
  phone: u?.phone || fallback?.phone || "",
});

const TERM_LABEL: Record<number, string> = { 1: "1 oylik", 3: "3 oylik", 6: "6 oylik", 12: "12 oylik" };
const termLabel = (m?: number) => (m ? TERM_LABEL[m] || `${m} oylik` : "—");
const ACTIVE_STATUSES = ["ACTIVE", "APPROVED", "INSURANCE_ACTIVATED"];
/** Tugashiga qolgan kun (o'tgan bo'lsa manfiy); sana yo'q bo'lsa null. */
const daysLeft = (end?: string | null) => (end ? Math.ceil((new Date(end).getTime() - Date.now()) / 864e5) : null);
const isoDay = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");

/** Bemor ilovada "naqd to'layman" deb tanlagan va pul hali qabul qilinmagan. */
const cashPending = (r: any) => (r?.payments || []).some((p: any) => p.paymentMethod === "CASH" && ["PENDING", "PREPARED"].includes(p.status));

const PURCHASE_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "info" | "brand" }> = {
  ACTIVE: { label: "Faol", tone: "success" },
  APPROVED: { label: "Tasdiqlangan", tone: "success" },
  INSURANCE_ACTIVATED: { label: "Faol", tone: "success" },
  PENDING: { label: "Yangi ariza", tone: "warning" },
  PAYMENT_PENDING: { label: "To‘lov kutilmoqda", tone: "warning" },
  CONTACTED: { label: "Bog‘lanildi", tone: "info" },
  WAITING_MEDICAL_CHECK: { label: "Ko‘rik kutilmoqda", tone: "info" },
  REJECTED: { label: "Rad etilgan", tone: "danger" },
  EXPIRED: { label: "Muddati tugagan", tone: "neutral" },
};
const CHAT_STATUS: Record<string, { label: string; tone: "warning" | "info" | "success" | "neutral" }> = {
  OPEN: { label: "Yangi", tone: "warning" },
  IN_PROGRESS: { label: "Jarayonda", tone: "info" },
  RESOLVED: { label: "Hal qilindi", tone: "success" },
  CLOSED: { label: "Yopilgan", tone: "neutral" },
};
const VISIT_STATUS: Record<string, string> = {
  PENDING: "Kutilmoqda", ACCEPTED: "Tasdiqlangan", COMPLETED: "Yakunlangan", CANCELLED: "Bekor qilingan", NO_SHOW: "Kelmagan", PAYMENT_PENDING: "To‘lov kutilmoqda",
};
const PAYMENT_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  PAID: { label: "To‘langan", tone: "success" },
  PENDING: { label: "Kutilmoqda", tone: "warning" },
  PREPARED: { label: "Jarayonda", tone: "warning" },
  FAILED: { label: "Xato", tone: "danger" },
  CANCELED: { label: "Bekor", tone: "neutral" },
  CANCELLED: { label: "Bekor", tone: "neutral" },
};

const groups: PanelNavGroup<Tab>[] = [
  { label: "Bosh sahifa", items: [{ key: "overview", label: "Umumiy holat", icon: LayoutDashboard, description: "Obunadorlar, tushum va kutilayotgan ishlar." }] },
  { label: "Bee's Plus", icon: Crown, items: [
    { key: "purchases", label: "Obunalar", icon: Users, description: "Arizalarni tasdiqlang, naqd to‘lovni qabul qiling, muddatini uzaytiring yoki qisqartiring." },
    { key: "chats", label: "Chatlar", icon: MessageCircle, description: "Faqat Plus obunadorlarining murojaatlari." },
    { key: "appointments", label: "Navbatlar", icon: CalendarCheck, description: "Plus obunadorlarining shifokor navbatlari." },
    { key: "payments", label: "To‘lovlar", icon: CreditCard, description: "Bee's Plus to‘lovlari: Click, BeCoin va naqd." },
    { key: "pricing", label: "Narxlar va muddatlar", icon: BadgeDollarSign, description: "1, 3, 6 va 12 oylik narxlar shu yerda — ilova darhol yangi narxlarni ko‘rsatadi." },
  ] },
];

export default function PlusPanelPage() {
  const router = useRouter();
  const { adminUser, adminRole, setAdminUser, clearAdmin, _hasHydrated } = useAuthStore();
  const [tab, setTab] = useState<Tab>("overview");
  const [purchaseFilter, setPurchaseFilter] = useState("");

  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "") as Tab;
    if (groups.some((g) => g.items.some((i) => i.key === fromHash))) setTab(fromHash);
  }, []);
  const changeTab = (next: Tab, filter = "") => {
    setTab(next);
    setPurchaseFilter(filter);
    try { window.history.replaceState(null, "", `#${next}`); } catch { /* ignore */ }
  };

  if (!_hasHydrated) {
    return <div className="flex min-h-screen items-center justify-center bg-canvas"><BeesMark className="h-11 w-10 animate-pulse" body="#171613" /></div>;
  }
  if (!adminUser || (adminRole !== "FOUNDER" && adminRole !== "PLUS_ADMIN")) {
    return (
      <AdminLogin
        onLogin={(data, role) => setAdminUser(data, role)}
        onBack={() => router.push("/")}
        allowedModes={["PLUS_ADMIN", "FOUNDER"]}
        initialMode="PLUS_ADMIN"
        domainHint="plus.bees.uz"
      />
    );
  }

  return (
    <PanelShell<Tab>
      roleLabel="Bee's Plus paneli"
      groups={groups}
      active={tab}
      onSelect={changeTab}
      onLogout={clearAdmin}
      user={{ name: adminUser?.fullName || adminUser?.username || adminUser?.phone || "Founder", subtitle: "Bee's Plus" }}
    >
      {tab === "overview" && <Overview onNavigate={changeTab} />}
      {tab === "purchases" && <Purchases key={purchaseFilter} initialStatus={purchaseFilter} />}
      {tab === "chats" && <Chats />}
      {tab === "appointments" && <Appointments />}
      {tab === "payments" && <Payments />}
      {tab === "pricing" && <Pricing />}
    </PanelShell>
  );
}

function useLoad<T>(loader: () => Promise<{ data: T }>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData((await loader()).data);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Server javob bermadi"));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { void load(); }, [load]);
  return { data, error, loading, reload: load };
}

/* ─── Umumiy holat ─── */

function Overview({ onNavigate }: { onNavigate: (t: Tab, filter?: string) => void }) {
  const { data, error, loading, reload } = useLoad<any>(getPlusOverview);
  if (loading && !data) return <SkeletonGrid tiles={8} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const d = data || {};
  const selling = ((d.tiers || []) as PlusTier[]).filter((t) => t.active);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label="Faol obunadorlar" value={d.subscribers ?? 0} hint={`${d.coveredPersons ?? 0} kishi himoyada`} icon={Crown} tone="honey" onClick={() => onNavigate("purchases", "ACTIVE_NOW")} />
        <StatTile label="Yangi arizalar" value={d.pendingRequests ?? 0} hint="Ko‘rib chiqilishi kerak" icon={Users} tone="warning" onClick={() => onNavigate("purchases", "PENDING")} />
        <StatTile label="Tugayotgan obunalar" value={d.expiringSoon ?? 0} hint="7 kun ichida tugaydi" icon={Hourglass} tone="warning" onClick={() => onNavigate("purchases", "EXPIRING")} />
        <StatTile label="Ochiq chatlar" value={d.openChats ?? 0} hint="Javob kutmoqda" icon={MessageCircle} tone="warning" onClick={() => onNavigate("chats")} />
        <StatTile label="Kelgusi navbatlar" value={d.upcomingVisits ?? 0} hint="Obunadorlarniki" icon={CalendarCheck} onClick={() => onNavigate("appointments")} />
        <StatTile label="Bu oy tushum" value={formatMoney(d.revenueMonth ?? 0)} icon={CreditCard} tone="positive" onClick={() => onNavigate("payments")} />
        <StatTile label="Jami tushum" value={formatMoney(d.revenueTotal ?? 0)} icon={CreditCard} tone="positive" />
        <StatTile label="Obuna bo‘lmaganlar" value={d.nonSubscribers ?? 0} hint={`Jami ${d.totalUsers ?? 0} foydalanuvchi`} icon={Users} />
      </div>
      <Card>
        <CardHeader icon={BadgeDollarSign} title="Sotuvdagi muddatlar" subtitle="Bir kishi uchun narx. O‘zgartirish — «Narxlar va muddatlar» bo‘limida."
          action={<Button variant="secondary" onClick={() => onNavigate("pricing")}>O‘zgartirish</Button>} />
        {selling.length ? (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {selling.map((t) => (
              <div key={t.months} className="rounded-xl border border-line p-3">
                <p className="text-xs text-ink-400">{termLabel(t.months)}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-ink-900">{formatMoney(t.price)}</p>
                {t.months > 1 && <p className="text-xs text-ink-400">oyiga {formatMoney(Math.round(t.price / t.months))}</p>}
              </div>
            ))}
          </div>
        ) : <p className="mt-3 text-sm text-ink-400">Hozir sotuvda muddat yo‘q — ilovada Bee&apos;s Plus sotib olib bo‘lmaydi.</p>}
      </Card>
    </div>
  );
}

/* ─── Obunalar ─── */

function Purchases({ initialStatus = "" }: { initialStatus?: string }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [query, setQuery] = useState({ q: "", status: initialStatus });
  useEffect(() => { const t = setTimeout(() => setQuery({ q, status }), 300); return () => clearTimeout(t); }, [q, status]);
  const { data, error, loading, reload } = useLoad<any[]>(() => getPlusPurchases(query), [query.q, query.status]);
  const [open, setOpen] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState("");
  const [endDate, setEndDate] = useState("");
  const openRow = (r: any) => { setOpen(r); setComment(""); setEndDate(isoDay(r.endDate)); };

  /** Muddatni o'zgartirish: oy qo'shish/ayirish yoki aniq tugash sanasi. */
  const changePeriod = async (data: { addMonths?: number; endDate?: string }) => {
    if (!open) return;
    setBusy(true);
    try {
      const { data: updated } = await setPlusPurchasePeriod(open.id, data);
      toast.success(`Muddat yangilandi: ${formatDate(updated?.endDate)} gacha`);
      const next = { ...open, ...updated };
      setOpen(next);
      setEndDate(isoDay(next.endDate));
      await reload();
    } catch (e) {
      toast.error(errMsg(e, "Muddat o‘zgarmadi"));
    } finally {
      setBusy(false);
    }
  };

  const act = async (next: string) => {
    if (!open) return;
    if (next === "REJECTED" && !comment.trim()) { toast.error("Rad etish sababini yozing"); return; }
    setBusy(true);
    try {
      await setPlusPurchaseStatus(open.id, next, comment);
      toast.success(next === "ACTIVE" ? "Obuna faollashtirildi" : "Holat yangilandi");
      setOpen(null);
      setComment("");
      await reload();
    } catch (e) {
      toast.error(errMsg(e, "Holat yangilanmadi"));
    } finally {
      setBusy(false);
    }
  };

  const cashPaid = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await confirmPlusCash(open.id);
      toast.success("Naqd to‘lov qabul qilindi — obuna faollashdi");
      setOpen(null);
      await reload();
    } catch (e) {
      toast.error(errMsg(e, "To‘lov yozilmadi"));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<any>[] = [
    { key: "who", header: "Obunador", render: (r) => { const p = person(r.user, { first: r.holderFirstName, last: r.holderLastName, phone: r.holderPhone }); return <PersonCell name={p.name} sub={p.phone} />; } },
    { key: "plan", header: "Paket", hideBelow: "md", render: (r) => <span>{r.plan?.nameUz || "Bee's Plus"}<span className="block text-xs text-ink-400">{r.plan?.clinic?.nameUz}</span></span> },
    { key: "persons", header: "Kishi", align: "center", render: (r) => r.numberOfPersons },
    { key: "term", header: "Muddat", hideBelow: "md", render: (r) => termLabel(r.durationMonths) },
    { key: "total", header: "Summa", align: "right", hideBelow: "lg", render: (r) => formatMoney(r.totalPrice ?? r.pricePerPerson * r.numberOfPersons) },
    { key: "status", header: "Holat", render: (r) => { const s = PURCHASE_STATUS[r.status] || { label: r.status, tone: "neutral" as const }; return <span className="inline-flex flex-wrap gap-1"><Badge tone={s.tone}>{s.label}</Badge>{cashPending(r) && <Badge tone="warning" dot={false}>Naqd to‘lov</Badge>}</span>; } },
    { key: "end", header: "Tugash", hideBelow: "lg", render: (r) => {
      const left = ACTIVE_STATUSES.includes(r.status) ? daysLeft(r.endDate) : null;
      return <span className="tabular-nums">{formatDate(r.endDate)}{left !== null && <span className={`block text-xs ${left <= 7 ? "text-orange-600" : "text-ink-400"}`}>{left > 0 ? `${left} kun qoldi` : "tugagan"}</span>}</span>;
    } },
  ];

  return (
    <div className="space-y-4">
      <Toolbar search={q} onSearch={setQ} placeholder="Ism yoki telefon"
        filters={<FilterSelect label="Holat" value={status} onChange={setStatus} options={[
          { value: "", label: "Barcha holatlar" },
          { value: "ACTIVE_NOW", label: "Hozir faol" },
          { value: "EXPIRING", label: "7 kunda tugaydi" },
          { value: "PENDING", label: "Yangi arizalar" },
          { value: "PAYMENT_PENDING", label: "To‘lov kutilmoqda" },
          { value: "WAITING_MEDICAL_CHECK", label: "Ko‘rik kutilmoqda" },
          { value: "REJECTED", label: "Rad etilgan" },
          { value: "EXPIRED", label: "Muddati tugagan" },
        ]} />}
        count={data ? `${data.length} ta` : undefined} />
      {error ? <ErrorState message={error} onRetry={reload} /> : (
        <DataTable columns={columns} rows={data || []} rowKey={(r) => r.id} loading={loading && !data} onRowClick={openRow}
          empty={{ title: "Obunalar topilmadi", icon: Users }} minWidth={640} />
      )}
      <Drawer open={Boolean(open)} onClose={() => setOpen(null)} title="Obuna tafsilotlari"
        subtitle={open ? person(open.user, { first: open.holderFirstName, last: open.holderLastName }).name : undefined}
        footer={open && <>
          {open.status !== "REJECTED" && <Button variant="danger" icon={X} disabled={busy} onClick={() => act("REJECTED")}>Rad etish</Button>}
          {cashPending(open)
            ? <Button icon={Banknote} disabled={busy} onClick={() => void cashPaid()}>Naqd to‘lov qabul qilindi</Button>
            : !["ACTIVE", "APPROVED", "INSURANCE_ACTIVATED"].includes(open.status) && <Button icon={Check} disabled={busy} onClick={() => act("ACTIVE")}>Faollashtirish</Button>}
        </>}>
        {open && <>
          <Card>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <dt className="text-ink-400">Telefon</dt><dd>{open.user?.phone || open.holderPhone}</dd>
              <dt className="text-ink-400">Holat</dt><dd>{PURCHASE_STATUS[open.status]?.label || open.status}</dd>
              <dt className="text-ink-400">Kishi soni</dt><dd>{open.numberOfPersons}</dd>
              <dt className="text-ink-400">Muddat</dt><dd>{termLabel(open.durationMonths)}</dd>
              <dt className="text-ink-400">Narx (kishi)</dt><dd>{formatMoney(open.pricePerPerson)}</dd>
              <dt className="text-ink-400">Jami summa</dt><dd>{formatMoney(open.totalPrice)}</dd>
              <dt className="text-ink-400">Boshlanish</dt><dd>{formatDate(open.startDate)}</dd>
              <dt className="text-ink-400">Tugash</dt><dd>{formatDate(open.endDate)}</dd>
              <dt className="text-ink-400">Ariza sanasi</dt><dd>{formatDateTime(open.createdAt)}</dd>
            </dl>
          </Card>
          {(ACTIVE_STATUSES.includes(open.status) || open.status === "EXPIRED") && <Card>
            <CardHeader icon={CalendarClock} title="Muddatni boshqarish"
              subtitle={open.endDate ? `Hozir: ${formatDate(open.endDate)} gacha${daysLeft(open.endDate)! > 0 ? ` · ${daysLeft(open.endDate)} kun qoldi` : " · tugagan"}` : "Tugash sanasi yo‘q"} />
            <div className="mt-3 flex flex-wrap gap-2">
              {[1, 3, 6, 12].map((m) => <Button key={m} size="sm" variant="secondary" icon={Plus} disabled={busy} onClick={() => void changePeriod({ addMonths: m })}>{m} oy</Button>)}
              <Button size="sm" variant="ghost" disabled={busy || !open.endDate} onClick={() => void changePeriod({ addMonths: -1 })}>−1 oy</Button>
            </div>
            <div className="mt-3 flex gap-2">
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={`${fieldClass} flex-1`} aria-label="Tugash sanasi" />
              <Button size="sm" icon={Save} disabled={busy || !endDate || endDate === isoDay(open.endDate)} onClick={() => void changePeriod({ endDate })}>Saqlash</Button>
            </div>
            <p className="mt-2 text-xs text-ink-400">Bemorga bildirishnoma boradi. O‘tgan sana qo‘yilsa obuna tugaydi.</p>
          </Card>}
          {open.members?.length ? <Card>
            <CardHeader title="Oila a’zolari" />
            <ul className="mt-3 divide-y divide-line text-sm">{open.members.map((m: any) => <li key={m.id} className="py-2">{[m.firstName, m.lastName].filter(Boolean).join(" ")}<span className="ml-2 text-ink-400">{m.relation || ""}</span></li>)}</ul>
          </Card> : null}
          {open.payments?.length ? <Card>
            <CardHeader title="To‘lovlar" />
            <ul className="mt-3 divide-y divide-line text-sm">{open.payments.map((p: any) => <li key={p.id} className="flex justify-between py-2"><span>{p.periodIndex}-to‘lov · {formatMoney(p.amount)}{p.paymentMethod ? ` · ${p.paymentMethod}` : ""}</span><Badge tone={PAYMENT_STATUS[p.status]?.tone || "neutral"}>{PAYMENT_STATUS[p.status]?.label || p.status}</Badge></li>)}</ul>
          </Card> : null}
          {open.comment ? <p className="rounded-xl bg-ink-50 p-3 text-sm text-ink-600">Izoh: {open.comment}</p> : null}
          <Field label="Izoh (rad etishda majburiy, bemorga yuboriladi)">
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={500} className={fieldClass} />
          </Field>
        </>}
      </Drawer>
    </div>
  );
}

/* ─── Chatlar ─── */

function Chats() {
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useLoad<any[]>(() => getPlusChats(status || undefined), [status]);
  const [activeId, setActiveId] = useState<string>();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const active = useMemo(() => (data || []).find((t) => t.id === activeId) || (data || [])[0], [data, activeId]);

  const send = async () => {
    if (!active || !text.trim()) return;
    setSending(true);
    try {
      await replyPlusChat(active.id, text.trim());
      setText("");
      await reload();
    } catch (e) {
      toast.error(errMsg(e, "Javob yuborilmadi"));
    } finally {
      setSending(false);
    }
  };
  const changeStatus = async (next: string) => {
    if (!active) return;
    try { await setPlusChatStatus(active.id, next); await reload(); } catch (e) { toast.error(errMsg(e, "Holat yangilanmadi")); }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <div className="space-y-4">
      <Segmented value={status} onChange={setStatus} options={[
        { value: "", label: "Hammasi" }, { value: "OPEN", label: "Yangi" }, { value: "IN_PROGRESS", label: "Jarayonda" }, { value: "RESOLVED", label: "Hal qilingan" },
      ]} />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card padded={false} className="max-h-[70vh] overflow-y-auto">
          {loading && !data ? <p className="p-6 text-sm text-ink-400">Yuklanmoqda…</p> : !(data || []).length ? (
            <p className="p-6 text-center text-sm text-ink-400">Obunadorlardan murojaat yo‘q</p>
          ) : (data || []).map((t) => {
            const p = person(t.user);
            const last = t.messages?.[t.messages.length - 1];
            return (
              <button key={t.id} onClick={() => setActiveId(t.id)} className={`block w-full border-b border-line px-4 py-3 text-left transition hover:bg-ink-50 ${active?.id === t.id ? "bg-primary-50/60" : ""}`}>
                <div className="flex items-center justify-between gap-2"><b className="truncate text-sm">{p.name}</b><Badge tone={CHAT_STATUS[t.status]?.tone || "neutral"} dot={false}>{CHAT_STATUS[t.status]?.label || t.status}</Badge></div>
                <p className="mt-0.5 truncate text-xs text-ink-500">#{t.number} · {t.subject}</p>
                {last && <p className="mt-1 truncate text-xs text-ink-400">{last.sender === "USER" ? "" : "Siz: "}{last.message}</p>}
              </button>
            );
          })}
        </Card>
        <Card className="flex min-h-[420px] flex-col">
          {!active ? <p className="m-auto text-sm text-ink-400">Chatni tanlang</p> : <>
            <CardHeader title={`#${active.number} · ${active.subject}`} subtitle={`${person(active.user).name} · ${person(active.user).phone}`}
              action={<FilterSelect label="Holat" value={active.status} onChange={changeStatus} options={Object.entries(CHAT_STATUS).map(([value, s]) => ({ value, label: s.label }))} />} />
            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {(active.messages || []).map((m: any) => (
                <div key={m.id} className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${m.sender === "USER" ? "bg-ink-50" : "ml-auto bg-primary-100"}`}>
                  <p className="whitespace-pre-wrap">{m.message}</p>
                  <p className="mt-1 text-[11px] text-ink-400">{formatDateTime(m.createdAt)}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && void send()} placeholder="Javob yozing…" maxLength={4000} className={`${fieldClass} flex-1`} />
              <Button icon={Send} disabled={sending || !text.trim()} onClick={() => void send()}>Yuborish</Button>
            </div>
          </>}
        </Card>
      </div>
    </div>
  );
}

/* ─── Navbatlar ─── */

function Appointments() {
  const [scope, setScope] = useState<"upcoming" | "past">("upcoming");
  const { data, error, loading, reload } = useLoad<any[]>(() => getPlusAppointments(scope), [scope]);
  const columns: Column<any>[] = [
    { key: "when", header: "Sana", render: (r) => <span className="tabular-nums">{formatDate(r.date)} · {r.startTime}</span> },
    { key: "patient", header: "Bemor", render: (r) => { const p = person(r.user); return <PersonCell name={r.patientName || p.name} sub={p.phone} />; } },
    { key: "doctor", header: "Shifokor", hideBelow: "md", render: (r) => <span>{[r.doctor?.lastName, r.doctor?.firstName].filter(Boolean).join(" ")}<span className="block text-xs text-ink-400">{r.doctor?.clinic?.nameUz}</span></span> },
    { key: "status", header: "Holat", render: (r) => <Badge tone={r.status === "COMPLETED" ? "success" : r.status === "CANCELLED" || r.status === "NO_SHOW" ? "danger" : "warning"}>{VISIT_STATUS[r.status] || r.status}</Badge> },
  ];
  return (
    <div className="space-y-4">
      <Segmented value={scope} onChange={setScope} options={[{ value: "upcoming", label: "Kelgusi" }, { value: "past", label: "O‘tgan" }]} />
      {error ? <ErrorState message={error} onRetry={reload} /> : <DataTable columns={columns} rows={data || []} rowKey={(r) => r.id} loading={loading && !data} empty={{ title: "Navbatlar yo‘q", icon: CalendarCheck }} minWidth={560} />}
    </div>
  );
}

/* ─── To'lovlar ─── */

function Payments() {
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useLoad<any[]>(() => getPlusPayments(status || undefined), [status]);
  const total = (data || []).filter((p) => p.status === "PAID").reduce((s, p) => s + (p.amount || 0), 0);
  const columns: Column<any>[] = [
    { key: "who", header: "To‘lovchi", render: (r) => { const p = person(r.purchase?.user, { first: r.purchase?.holderFirstName, last: r.purchase?.holderLastName, phone: r.purchase?.holderPhone }); return <PersonCell name={r.payerName || p.name} sub={p.phone} />; } },
    { key: "period", header: "Davr", hideBelow: "md", render: (r) => <span className="tabular-nums">{formatDate(r.periodStart)} – {formatDate(r.periodEnd)}</span> },
    { key: "amount", header: "Summa", align: "right", render: (r) => <b className="tabular-nums">{formatMoney(r.amount)}</b> },
    { key: "method", header: "Usul", hideBelow: "lg", render: (r) => r.paymentMethod || "—" },
    { key: "status", header: "Holat", render: (r) => <Badge tone={PAYMENT_STATUS[r.status]?.tone || "neutral"}>{PAYMENT_STATUS[r.status]?.label || r.status}</Badge> },
    { key: "paid", header: "Sana", hideBelow: "lg", render: (r) => formatDateTime(r.paidAt || r.createdAt) },
  ];
  return (
    <div className="space-y-4">
      <Toolbar filters={<FilterSelect label="Holat" value={status} onChange={setStatus} options={[
        { value: "", label: "Barchasi" }, { value: "PAID", label: "To‘langan" }, { value: "PENDING", label: "Kutilmoqda" }, { value: "FAILED", label: "Xato" },
      ]} />} count={data ? `To‘langan: ${formatMoney(total)}` : undefined} />
      {error ? <ErrorState message={error} onRetry={reload} /> : <DataTable columns={columns} rows={data || []} rowKey={(r) => r.id} loading={loading && !data} empty={{ title: "To‘lovlar yo‘q", icon: CreditCard }} minWidth={620} />}
    </div>
  );
}

/* ─── Narxlar va muddatlar ─── */

/** 1 / 3 / 6 / 12 oylik narxlar: narx — bir kishi uchun butun muddatga. */
function TierEditor() {
  const { data, error, loading, reload } = useLoad<PlusTier[]>(getPlusTiers);
  const [form, setForm] = useState<{ months: PlusTier["months"]; price: string; active: boolean }[] | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data) setForm(data.map((t) => ({ months: t.months, price: t.price ? String(t.price) : "", active: t.active }))); }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !form) return <SkeletonGrid tiles={4} />;
  if (!form) return null;

  const monthly = Number(form.find((t) => t.months === 1)?.price || 0);
  const dirty = JSON.stringify(form.map((t) => [t.months, Number(t.price || 0), t.active])) !== JSON.stringify((data || []).map((t) => [t.months, t.price, t.active]));
  const set = (months: number, patch: Partial<{ price: string; active: boolean }>) =>
    setForm(form.map((t) => (t.months === months ? { ...t, ...patch } : t)));

  const save = async () => {
    const tiers = form.map((t) => ({ months: t.months, price: Number(t.price || 0), active: t.active }));
    const bad = tiers.find((t) => t.active && (!Number.isInteger(t.price) || t.price < 1000));
    if (bad) { toast.error(`${termLabel(bad.months)} narxni kiriting (kamida 1 000 so‘m)`); return; }
    if (!tiers.some((t) => t.active)) { toast.error("Kamida bitta muddat sotuvda bo‘lishi kerak"); return; }
    setSaving(true);
    try {
      await savePlusTiers(tiers);
      toast.success("Saqlandi — ilovada yangi narxlar ko‘rinadi");
      await reload();
    } catch (e) {
      toast.error(errMsg(e, "Saqlanmadi"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader icon={BadgeDollarSign} title="Obuna narxlari"
        subtitle="Narx — bir kishi uchun butun muddatga. Bemor ilovada muddatni tanlaydi va bir marta to‘laydi. Narx o‘zgarsa, eski obunalar o‘z narxida qoladi."
        action={<Button icon={Save} disabled={saving || !dirty} onClick={() => void save()}>{saving ? "Saqlanmoqda…" : "Saqlash"}</Button>} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {form.map((t) => {
          const price = Number(t.price || 0);
          const perMonth = price ? Math.round(price / t.months) : 0;
          const discount = monthly && t.months > 1 && price ? Math.round((1 - price / (monthly * t.months)) * 100) : 0;
          return (
            <div key={t.months} className={`rounded-2xl border p-4 transition ${t.active ? "border-primary-200 bg-primary-50/40" : "border-line bg-surface opacity-80"}`}>
              <div className="flex items-center justify-between gap-2">
                <b className="text-ink-900">{termLabel(t.months)}</b>
                <Toggle checked={t.active} onChange={(v) => set(t.months, { active: v })} label={`${termLabel(t.months)} sotuvda`} />
              </div>
              <label className="mt-3 block text-xs text-ink-400" htmlFor={`tier-${t.months}`}>Narx (so‘m, bir kishi)</label>
              <input id={`tier-${t.months}`} inputMode="numeric" value={t.price ? Number(t.price).toLocaleString("ru-RU") : ""}
                onChange={(e) => set(t.months, { price: e.target.value.replace(/\D/g, "").slice(0, 9) })}
                placeholder={monthly ? (monthly * t.months).toLocaleString("ru-RU") : "350 000"} className={`${fieldClass} mt-1 tabular-nums`} />
              <p className="mt-2 text-xs text-ink-500">
                {t.months > 1 && perMonth ? <>oyiga {formatMoney(perMonth)}</> : t.months === 1 ? "har oy to‘lanadi" : " "}
                {discount > 0 && <span className="ml-1 font-semibold text-positive-600">−{discount}%</span>}
                {discount < 0 && <span className="ml-1 font-semibold text-orange-600">oylikdan qimmat</span>}
              </p>
              <p className="mt-1 text-xs text-ink-400">{t.active ? "Ilovada ko‘rinadi" : "Sotuvda emas"}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const emptyPlan = { id: "", clinicId: "", nameUz: "", nameRu: "", descriptionUz: "", minPersons: "1", maxPersons: "", isActive: true };

function Pricing() {
  const { data, error, loading, reload } = useLoad<any[]>(getPlusPlans);
  const [clinics, setClinics] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { getClinics().then(({ data }) => setClinics(Array.isArray(data) ? data : data?.items || [])).catch(() => setClinics([])); }, []);

  const save = async () => {
    if (!form.nameUz.trim()) { toast.error("Paket nomini yozing"); return; }
    if (!form.id && !form.clinicId) { toast.error("Klinikani tanlang"); return; }
    const body: Record<string, unknown> = {
      nameUz: form.nameUz.trim(),
      nameRu: form.nameRu.trim() || undefined,
      descriptionUz: form.descriptionUz.trim() || undefined,
      minPersons: Number(form.minPersons) || 1,
      ...(form.maxPersons ? { maxPersons: Number(form.maxPersons) } : {}),
      isActive: form.isActive,
    };
    setSaving(true);
    try {
      if (form.id) await updatePlusPlan(form.id, body);
      else {
        // Narx muddatlardan olinadi; paketga boshlang'ich oylik narx yoziladi (keyin muddatlar saqlanganda yangilanadi).
        const tiers = (await getPlusTiers()).data || [];
        const monthly = tiers.find((t) => t.months === 1 && t.price)?.price || 350000;
        await createPlusPlan({ ...body, clinicId: form.clinicId, pricePerPerson: monthly, durationMonths: 1 });
      }
      toast.success("Saqlandi");
      setForm(null);
      await reload();
    } catch (e) {
      toast.error(errMsg(e, "Saqlanmadi"));
    } finally {
      setSaving(false);
    }
  };
  const toggle = async (plan: any, next: boolean) => {
    try { await updatePlusPlan(plan.id, { isActive: next }); await reload(); } catch (e) { toast.error(errMsg(e, "O‘zgartirilmadi")); }
  };

  const current = (data || []).filter((p) => p.isActive && p.clinic?.isActive !== false).sort((a, b) => a.pricePerPerson - b.pricePerPerson)[0];
  const columns: Column<any>[] = [
    { key: "name", header: "Paket", render: (r) => <span className="font-medium text-ink-900">{r.nameUz}{current?.id === r.id && <span className="ml-2"><Badge tone="brand" dot={false}>Ilovada ishlatiladi</Badge></span>}</span> },
    { key: "clinic", header: "Klinika", hideBelow: "md", render: (r) => r.clinic?.nameUz || "—" },
    { key: "persons", header: "Kishi soni", align: "center", hideBelow: "md", render: (r) => `${r.minPersons}–${r.maxPersons ?? "∞"}` },
    { key: "buyers", header: "Arizalar", align: "center", hideBelow: "lg", render: (r) => r.purchases },
    { key: "active", header: "Faol", align: "center", render: (r) => <Toggle checked={r.isActive} onChange={(v) => void toggle(r, v)} label="Faol" /> },
  ];

  return (
    <div className="space-y-4">
      <TierEditor />
      <Card>
        <CardHeader icon={Crown} title="Paket va klinika"
          subtitle="Obunadorlar xizmat oladigan klinika va oiladagi kishi soni chegarasi. Ilova faol paketni ishlatadi."
          action={<Button variant="secondary" icon={Plus} onClick={() => setForm({ ...emptyPlan })}>Yangi paket</Button>} />
      </Card>
      {error ? <ErrorState message={error} onRetry={reload} /> : (
        <DataTable columns={columns} rows={data || []} rowKey={(r) => r.id} loading={loading && !data}
          onRowClick={(r) => setForm({ id: r.id, clinicId: r.clinicId, nameUz: r.nameUz || "", nameRu: r.nameRu || "", descriptionUz: r.descriptionUz || "", minPersons: String(r.minPersons), maxPersons: r.maxPersons ? String(r.maxPersons) : "", isActive: r.isActive })}
          empty={{ title: "Paketlar yo‘q", text: "Yangi paket qo‘shing — obuna shu klinikaga bog‘lanadi.", icon: Crown }} minWidth={520} />
      )}
      <Drawer open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "Paketni tahrirlash" : "Yangi paket"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Bekor qilish</Button><Button disabled={saving} onClick={() => void save()}>{saving ? "Saqlanmoqda…" : "Saqlash"}</Button></>}>
        {form && <>
          {!form.id && <Field label="Klinika" required>
            <select value={form.clinicId} onChange={(e) => setForm({ ...form, clinicId: e.target.value })} className={fieldClass}>
              <option value="">Tanlang</option>
              {clinics.map((c) => <option key={c.id} value={c.id}>{c.nameUz}</option>)}
            </select>
          </Field>}
          <Field label="Paket nomi (o‘zbekcha)" required><input value={form.nameUz} onChange={(e) => setForm({ ...form, nameUz: e.target.value })} maxLength={120} className={fieldClass} /></Field>
          <Field label="Paket nomi (ruscha)"><input value={form.nameRu} onChange={(e) => setForm({ ...form, nameRu: e.target.value })} maxLength={120} className={fieldClass} /></Field>
          <Field label="Tavsif"><textarea value={form.descriptionUz} onChange={(e) => setForm({ ...form, descriptionUz: e.target.value })} rows={3} maxLength={2000} className={fieldClass} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kamida kishi"><input inputMode="numeric" value={form.minPersons} onChange={(e) => setForm({ ...form, minPersons: e.target.value.replace(/\D/g, "") })} className={fieldClass} /></Field>
            <Field label="Ko‘pi bilan"><input inputMode="numeric" value={form.maxPersons} onChange={(e) => setForm({ ...form, maxPersons: e.target.value.replace(/\D/g, "") })} placeholder="—" className={fieldClass} /></Field>
          </div>
          <p className="text-xs text-ink-400">Narx bu yerda emas — yuqoridagi «Obuna narxlari»da belgilanadi.</p>
          <Toggle checked={form.isActive} onChange={(v) => setForm({ ...form, isActive: v })} label="Faol" showLabel />
        </>}
      </Drawer>
    </div>
  );
}
