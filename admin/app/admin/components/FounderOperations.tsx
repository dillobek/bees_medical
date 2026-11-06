"use client";

import { useEffect, useState } from "react";
import { Activity, BarChart3, Building2, CalendarCheck, Coins, CreditCard, Gift, MessageSquare, Percent, PieChart, Search, Send, ShieldCheck, Star, Stethoscope, Users, WalletCards } from "lucide-react";
import { Badge, Button, DataTable, Field, FilterSelect, PersonCell, SummaryStrip, Toolbar, fieldClass, formatDateTime, textareaClass } from "../../../components/panel/kit";
import { Card, CardHeader, EmptyState, ErrorState, Segmented, SkeletonGrid, StatTile, compactMoney, formatNumber, HeroBanner, HeroButton, GlassStat } from "../../../components/panel/ui";
import { BarList, CHART, ColumnChart, DonutChart, LineChart } from "../../../components/panel/charts";
import toast from "react-hot-toast";
import { adjustBeCoin, getBeCoinTransactions, getFounderAudit, getFounderDashboard, getFounderSupport, getPlatformSettings, replyFounderSupport, searchFounderPatients, updateFounderSupportStatus, updatePlatformSetting } from "../../../lib/api";

const money = (value: number) => formatNumber(value || 0);

function Loading() {
  return <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-ink-400"><span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-200 border-t-primary-400" />Ma’lumotlar yuklanmoqda…</div>;
}

function Metric({ title, value, note, icon }: any) {
  return <StatTile label={title} value={value} hint={note} icon={icon} />;
}

export function FounderDashboardPro() {
  const [data, setData] = useState<any>();
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<"revenue" | "appointments" | "rating">("revenue");
  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      setData((await getFounderDashboard(days)).data);
    } catch (requestError: any) {
      const message = requestError?.response?.data?.message || "Statistika yuklanmadi";
      setError(Array.isArray(message) ? message.join(", ") : String(message));
      toast.error("Statistika yuklanmadi");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void loadDashboard(); }, [days]);
  if (loading && !data) return <SkeletonGrid tiles={6} />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void loadDashboard()} />;

  const timeline = (data.timeline || []).map((x: any) => ({ key: x.date, label: x.date.slice(5).split("-").reverse().join("."), value: x.appointments || 0 }));
  const periodTotal = timeline.reduce((sum: number, x: any) => sum + x.value, 0);
  const genders = data.demographics?.genders || { male: 0, female: 0, unknown: 0 };
  const genderTotal = (genders.male || 0) + (genders.female || 0) + (genders.unknown || 0);
  const ages = Object.entries(data.demographics?.ages || {}) as [string, number][];
  const topEarners = [...(data.doctorStats || [])].sort((x: any, y: any) => (y.revenue || 0) - (x.revenue || 0)).slice(0, 6);
  const doctors = [...(data.doctorStats || [])].sort((x: any, y: any) => (Number(y[sort]) || 0) - (Number(x[sort]) || 0));

  return (
    <div className="space-y-5">
      <HeroBanner
        eyebrow={`Platforma bo‘yicha, oxirgi ${days} kun`}
        title={`${money(periodTotal)} ta qabul`}
        subtitle={`${money(data.kpis.revenue)} so‘m tushum · ${money(data.kpis.clinics)} ta klinika · ${money(data.kpis.doctors)} ta shifokor`}
        actions={[7, 30, 90].map((d) => <HeroButton key={d} active={days === d} onClick={() => setDays(d)}>{d} kun</HeroButton>)}
      >
        <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6 ${loading ? "opacity-60" : ""}`}>
          <GlassStat label="Daromad" value={compactMoney(data.kpis.revenue)} hint={`${money(data.kpis.revenue)} so‘m`} />
          <GlassStat label="Bugungi qabullar" value={money(data.kpis.todayAppointments)} hint="Barcha klinikalarda" />
          <GlassStat label="Klinikalar" value={money(data.kpis.clinics)} hint="Platformadagi jami" />
          <GlassStat label="Shifokorlar" value={money(data.kpis.doctors)} hint="Barcha klinikalarda" />
          <GlassStat label="Foydalanuvchilar" value={money(data.kpis.users)} hint="Ro‘yxatdan o‘tgan" />
          <GlassStat label="Berilgan BeCoin" value={money(data.kpis.beCoinIssued)} hint="Cashback va bonuslar" />
        </div>
      </HeroBanner>

      {/* Qabullar dinamikasi (chiziqli) + jins bo'yicha (doira) */}
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader icon={Activity} title="Qabullar dinamikasi" subtitle={`Kunlik navbatlar soni, oxirgi ${days} kun`} />
          <div className="mt-5">
            {timeline.length
              ? <LineChart labels={timeline.map((t: any) => t.label)} series={[{ name: "Qabullar", color: CHART.yellow, values: timeline.map((t: any) => t.value) }]} format={(v) => `${money(v)} ta`} height={270} />
              : <EmptyState title="Ma’lumot yo‘q" />}
          </div>
        </Card>
        <Card>
          <CardHeader icon={PieChart} title="Bemorlar jinsi" subtitle={`${money(genderTotal)} ta bemor`} />
          <div className="mt-5">
            <DonutChart centerLabel="bemor" format={money} parts={[
              { label: "Erkaklar", value: genders.male || 0, color: CHART.black },
              { label: "Ayollar", value: genders.female || 0, color: CHART.yellow },
              { label: "Kiritilmagan", value: genders.unknown || 0, color: CHART.gray },
            ]} />
          </div>
        </Card>
      </div>

      {/* Yosh guruhlari (ustunli) + eng ko'p daromad (gorizontal) */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader icon={BarChart3} title="Yosh guruhlari" subtitle="Eng katta guruh sariq rangda" />
          <div className="mt-5">
            {ages.length
              ? <ColumnChart highlight="max" data={ages.map(([label, count]) => ({ key: label, label, value: count }))} format={(v) => `${money(v)} bemor`} />
              : <EmptyState title="Ma’lumot yo‘q" />}
          </div>
        </Card>
        <Card>
          <CardHeader icon={Stethoscope} title="Daromad bo‘yicha top shifokorlar" subtitle={`Oxirgi ${days} kun`} />
          <div className="mt-5">
            {topEarners.length
              ? <BarList format={compactMoney} rows={topEarners.map((d: any) => ({ key: String(d.id), label: d.name, sub: d.clinic, value: d.revenue || 0 }))} />
              : <EmptyState title="Ma’lumot yo‘q" />}
          </div>
        </Card>
      </div>

      <Card padded={false} className="overflow-hidden">
        <CardHeader className="px-5 pt-5 sm:px-6" icon={Stethoscope} title="Shifokorlar reytingi" subtitle={`${doctors.length} ta shifokor`}
          action={<Segmented size="sm" value={sort} onChange={setSort} options={[{ value: "revenue", label: "Daromad" }, { value: "appointments", label: "Qabul" }, { value: "rating", label: "Reyting" }]} />} />
        {doctors.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-y border-line text-xs">{["#", "Shifokor", "Klinika", "Qabullar", "Daromad", "Reyting"].map((x, i) => <th key={x} className={`px-5 py-2.5 font-semibold text-ink-500 ${i >= 3 ? "text-right" : ""} ${i === 0 ? "w-12" : ""}`}>{x}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {doctors.slice(0, 12).map((d: any, index: number) => (
                  <tr key={d.id} className="hover:bg-canvas/60">
                    <td className="px-5 py-3 tabular-nums text-ink-400">{index + 1}</td>
                    <td className="px-5 py-3"><p className="font-semibold text-ink-900">{d.name}</p><p className="text-xs text-ink-400">{d.specialty}</p></td>
                    <td className="px-5 py-3 text-ink-600">{d.clinic}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{money(d.appointments)}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums text-ink-900">{money(d.revenue)} so‘m</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ink-700">{d.rating ? <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-primary-400 text-primary-400" />{d.rating}</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="Hozircha ma’lumot yo‘q" />}
      </Card>
    </div>
  );
}

export function PatientSearchSection() {
  const [query, setQuery] = useState(""); const [rows, setRows] = useState<any[]>([]); const [loading, setLoading] = useState(false); const [searched, setSearched] = useState(false);
  const search = async () => { if (query.trim().length < 2) return toast.error("Kamida 2 ta belgi kiriting"); setLoading(true); try { setRows((await searchFounderPatients(query)).data); setSearched(true); } catch { toast.error("Qidiruv bajarilmadi"); } finally { setLoading(false); } };
  return (
    <div className="space-y-4">
      <Toolbar search={query} onSearch={setQuery} onEnter={() => void search()} placeholder="F.I.Sh., telefon yoki JSHSHIR"
        count={searched ? `${rows.length} ta natija` : undefined}
        actions={<Button icon={Search} onClick={() => void search()} disabled={loading}>{loading ? "Qidirilmoqda…" : "Qidirish"}</Button>} />
      {!searched && !loading ? (
        <Card><EmptyState icon={Search} title="Bemorni qidiring" text="Kamida 2 ta belgi kiriting va Enter tugmasini bosing. Ism, telefon raqami yoki JSHSHIR bo‘yicha qidiriladi." /></Card>
      ) : (
        <DataTable loading={loading} rows={rows} rowKey={(u) => u.id} minWidth={760}
          empty={{ title: "Bemor topilmadi", text: "Boshqa so‘z yoki raqam bilan qidirib ko‘ring.", icon: Users }}
          columns={[
            { key: "name", header: "Bemor", render: (u) => <PersonCell name={`${u.firstName || ""} ${u.lastName || ""}`.trim() || "Ism kiritilmagan"} sub={u.phone} /> },
            { key: "pnfl", header: "JSHSHIR", hideBelow: "md", render: (u) => <span className="font-mono text-xs">{u.pnfl || "—"}</span> },
            { key: "region", header: "Hudud", hideBelow: "lg", render: (u) => u.region?.nameUz || "—" },
            { key: "visits", header: "Tashriflar", align: "right", render: (u) => <span className="tabular-nums">{u.appointments?.length || 0}</span> },
            { key: "coin", header: "BeCoin", align: "right", render: (u) => <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-ink-900"><Coins className="h-3.5 w-3.5 text-primary-500" />{money(u.beCoinWallet?.balance || 0)}</span> },
          ]} />
      )}
    </div>
  );
}

export function CashbackSettings() {
  const [form, setForm] = useState({ baseAmount: "100000", reward: "2000" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPlatformSettings().then(({ data }) => {
      const base = data.find((item: any) => item.key === "becoin_cashback_base_amount");
      const reward = data.find((item: any) => item.key === "becoin_cashback_reward");
      setForm({ baseAmount: String(base?.value ?? 100000), reward: String(reward?.value ?? 2000) });
    }).catch(() => toast.error("Cashback sozlamasi yuklanmadi"));
  }, []);

  const save = async () => {
    const baseAmount = Math.trunc(Number(form.baseAmount));
    const reward = Math.trunc(Number(form.reward));
    if (baseAmount <= 0 || reward < 0) return toast.error("Cashback miqdorini to‘g‘ri kiriting");
    setSaving(true);
    try {
      await Promise.all([
        updatePlatformSetting("becoin_cashback_base_amount", baseAmount, "Cashback hisoblanadigan asosiy to‘lov miqdori (so‘m)"),
        updatePlatformSetting("becoin_cashback_reward", reward, "Asosiy to‘lov miqdori uchun beriladigan BeCoin"),
      ]);
      toast.success("Cashback qoidasi saqlandi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Sozlama saqlanmadi");
    } finally {
      setSaving(false);
    }
  };

  const percent = Number(form.baseAmount) > 0 ? ((Number(form.reward) / Number(form.baseAmount)) * 100).toFixed(1).replace(".0", "") : "0";
  return (
    <Card className="flex h-full flex-col">
      <CardHeader icon={Percent} title="Avtomatik cashback qoidasi" subtitle="Qabul yakunlanganda to‘lovga mutanosib BeCoin beriladi." />
      <div className="mt-5 grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <Field label="To‘lov miqdori (so‘m)"><input type="number" min="1" value={form.baseAmount} onChange={(e) => setForm({ ...form, baseAmount: e.target.value })} className={fieldClass} /></Field>
        <span className="hidden pb-3 text-sm text-ink-400 sm:block">uchun</span>
        <Field label="Beriladigan BeCoin"><input type="number" min="0" value={form.reward} onChange={(e) => setForm({ ...form, reward: e.target.value })} className={fieldClass} /></Field>
      </div>
      <div className="mt-4 flex flex-1 items-end justify-between gap-3">
        <p className="text-sm text-ink-500">{money(Number(form.baseAmount))} so‘m → <b className="text-ink-900">{money(Number(form.reward))} BeCoin</b> <span className="text-ink-400">({percent}%)</span></p>
        <Button onClick={() => void save()} disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlash"}</Button>
      </div>
    </Card>
  );
}

export function BeCoinSection() {
  const [rows, setRows] = useState<any[]>();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any>();
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ amount: "", description: "" });
  const [filter, setFilter] = useState("");
  const [type, setType] = useState("");

  const load = () => getBeCoinTransactions().then((response) => setRows(response.data)).catch(() => toast.error("BeCoin tarixi yuklanmadi"));
  useEffect(() => { void load(); }, []);

  const searchUser = async () => {
    if (query.trim().length < 2) return toast.error("Telefon yoki ismning kamida 2 ta belgisini kiriting");
    setSearching(true);
    try { setResults((await searchFounderPatients(query.trim())).data); }
    catch { toast.error("Foydalanuvchi qidirilmadi"); }
    finally { setSearching(false); }
  };

  const submit = async () => {
    const amount = Math.trunc(Number(form.amount));
    if (!selectedUser) return toast.error("Avval foydalanuvchini tanlang");
    if (!amount) return toast.error("Coin miqdorini kiriting");
    if (form.description.trim().length < 3) return toast.error("Coin berish sababini yozing");
    setSaving(true);
    try {
      await adjustBeCoin({ userId: selectedUser.id, amount, description: form.description.trim() });
      toast.success(`${selectedUser.firstName || "Foydalanuvchi"} hisobiga ${money(amount)} BeCoin qo‘shildi`);
      setForm({ amount: "", description: "" }); setQuery(""); setResults([]); setSelectedUser(undefined);
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Tranzaksiya bajarilmadi");
    } finally { setSaving(false); }
  };

  const types = Array.from(new Set((rows || []).map((t: any) => t.type).filter(Boolean))) as string[];
  const visible = (rows || []).filter((t: any) =>
    (!type || t.type === type) &&
    `${t.wallet?.user?.firstName || ""} ${t.wallet?.user?.lastName || ""} ${t.wallet?.user?.phone || ""} ${t.description || ""}`.toLowerCase().includes(filter.trim().toLowerCase()));
  const issued = (rows || []).filter((t: any) => t.amount > 0).reduce((s: number, t: any) => s + t.amount, 0);
  const spent = (rows || []).filter((t: any) => t.amount < 0).reduce((s: number, t: any) => s + Math.abs(t.amount), 0);

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Tranzaksiyalar", value: money((rows || []).length) },
        { label: "Berilgan BeCoin", value: money(issued), dot: "var(--chart-1)" },
        { label: "Sarflangan BeCoin", value: money(spent), dot: "var(--chart-2)" },
        { label: "Farq", value: money(issued - spent) },
      ]} />

      <Card>
        <CardHeader icon={Gift} title="Foydalanuvchiga BeCoin berish" subtitle="Telefon raqami yoki ism orqali toping, miqdor va sababni kiriting." />
        <div className="relative mt-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="panel-search flex-1">
              <Search className="h-[18px] w-[18px] text-ink-400" />
              <input value={query} onChange={(e) => { setQuery(e.target.value); setSelectedUser(undefined); }} onKeyDown={(e) => e.key === "Enter" && void searchUser()} placeholder="Masalan: +998 90 123 45 67 yoki Aziz" />
            </label>
            <Button variant="dark" onClick={() => void searchUser()} disabled={searching}>{searching ? "Qidirilmoqda…" : "Topish"}</Button>
          </div>
          {!selectedUser && results.length > 0 && (
            <ul className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-line bg-surface shadow-premium-lg sm:w-[calc(100%-110px)]">
              {results.map((user: any) => (
                <li key={user.id}>
                  <button onClick={() => { setSelectedUser(user); setQuery(`${user.firstName || ""} ${user.lastName || ""} · ${user.phone}`); setResults([]); }} className="flex w-full items-center justify-between gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-ink-50">
                    <PersonCell name={`${user.firstName || ""} ${user.lastName || ""}`.trim() || user.phone} sub={user.phone} />
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-500">{money(user.beCoinWallet?.balance)} BeCoin</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {selectedUser && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-200 bg-primary-50/60 px-4 py-3">
            <PersonCell name={`${selectedUser.firstName || ""} ${selectedUser.lastName || ""}`.trim()} sub={selectedUser.phone} />
            <span className="text-sm text-ink-500">Balans: <b className="tabular-nums text-ink-900">{money(selectedUser.beCoinWallet?.balance)}</b> BeCoin</span>
          </div>
        )}
        <div className="mt-4 grid gap-3 md:grid-cols-[180px_1fr_auto] md:items-end">
          <Field label="Miqdor"><input type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={fieldClass} placeholder="100 000" /></Field>
          <Field label="Sabab"><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={fieldClass} placeholder="Masalan: kelolmagan navbat uchun qaytarish" /></Field>
          <Button icon={Coins} onClick={() => void submit()} disabled={saving || !selectedUser}>{saving ? "Berilmoqda…" : "BeCoin berish"}</Button>
        </div>
      </Card>

      <Toolbar search={filter} onSearch={setFilter} placeholder="Foydalanuvchi, telefon yoki izoh"
        filters={types.length > 0 ? <FilterSelect label="Turi" value={type} onChange={setType} options={[{ value: "", label: "Barcha turlar" }, ...types.map((t) => ({ value: t, label: t }))]} /> : undefined}
        count={`${visible.length} ta`} />
      <DataTable loading={!rows} rows={visible} rowKey={(t) => t.id} minWidth={850}
        empty={{ title: "BeCoin tranzaksiyalari hali yo‘q", icon: Coins }}
        columns={[
          { key: "date", header: "Sana", render: (t) => <span className="whitespace-nowrap tabular-nums text-ink-500">{formatDateTime(t.createdAt)}</span> },
          { key: "user", header: "Foydalanuvchi", render: (t) => <PersonCell name={`${t.wallet?.user?.firstName || ""} ${t.wallet?.user?.lastName || ""}`.trim() || "—"} sub={t.wallet?.user?.phone} /> },
          { key: "type", header: "Turi", hideBelow: "md", render: (t) => <Badge tone="neutral" dot={false}>{t.type}</Badge> },
          { key: "amount", header: "Miqdor", align: "right", render: (t) => <span className={`font-bold tabular-nums ${t.amount >= 0 ? "text-emerald-700" : "text-red-600"}`}>{t.amount > 0 ? "+" : ""}{money(t.amount)}</span> },
          { key: "balance", header: "Yangi balans", align: "right", hideBelow: "md", render: (t) => <span className="tabular-nums">{money(t.balanceAfter)}</span> },
          { key: "desc", header: "Izoh", hideBelow: "lg", render: (t) => <span className="line-clamp-1 max-w-xs text-ink-500">{t.description || "—"}</span> },
        ]} />
    </div>
  );
}

const supportStatus: Record<string, { label: string; tone: "warning" | "info" | "success" | "neutral" }> = {
  OPEN: { label: "Ochiq", tone: "warning" },
  IN_PROGRESS: { label: "Jarayonda", tone: "info" },
  RESOLVED: { label: "Hal qilindi", tone: "success" },
  CLOSED: { label: "Yopilgan", tone: "neutral" },
};

export function SupportSection() {
  const [rows, setRows] = useState<any[]>(); const [selected, setSelected] = useState<any>(); const [reply, setReply] = useState("");
  const [status, setStatus] = useState(""); const [query, setQuery] = useState("");
  const load = () => getFounderSupport().then((r) => { setRows(r.data); if (selected) setSelected(r.data.find((x: any) => x.id === selected.id)); }).catch(() => toast.error("Support yuklanmadi"));
  useEffect(() => { void load(); }, []);
  const send = async () => { if (!selected || reply.trim().length < 2) return; await replyFounderSupport(selected.id, reply); setReply(""); toast.success("Javob yuborildi"); load(); };
  const who = (t: any) => t.user ? `${t.user.firstName || ""} ${t.user.lastName || ""}`.trim() : t.clinic?.nameUz || "Noma’lum";
  const visible = (rows || []).filter((t) => (!status || t.status === status) && `${t.number} ${t.subject} ${who(t)}`.toLowerCase().includes(query.trim().toLowerCase()));
  const count = (s: string) => (rows || []).filter((t) => t.status === s).length;

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Barchasi", value: (rows || []).length, onClick: () => setStatus(""), active: status === "" },
        { label: "Ochiq", value: count("OPEN"), dot: "#f59e0b", onClick: () => setStatus("OPEN"), active: status === "OPEN" },
        { label: "Jarayonda", value: count("IN_PROGRESS"), dot: "#0ea5e9", onClick: () => setStatus("IN_PROGRESS"), active: status === "IN_PROGRESS" },
        { label: "Hal qilindi", value: count("RESOLVED"), dot: "#10b981", onClick: () => setStatus("RESOLVED"), active: status === "RESOLVED" },
      ]} />
      <div className="grid min-h-[600px] overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:grid-cols-[360px_1fr]">
        <div className="flex min-h-0 flex-col border-b border-line lg:border-b-0 lg:border-r">
          <div className="border-b border-line p-3">
            <label className="panel-search"><Search className="h-[18px] w-[18px] text-ink-400" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Raqam, mavzu yoki ism" /></label>
          </div>
          <div className="max-h-[520px] flex-1 overflow-y-auto">
            {!rows ? <Loading /> : visible.length ? visible.map((t: any) => (
              <button key={t.id} onClick={() => setSelected(t)} className={`relative w-full border-b border-line px-4 py-3.5 text-left transition ${selected?.id === t.id ? "bg-primary-50/70" : "hover:bg-ink-50/60"}`}>
                {selected?.id === t.id && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-primary-400" />}
                <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-ink-900">#{t.number} · {t.subject}</p><Badge tone={supportStatus[t.status]?.tone || "neutral"} dot={false}>{supportStatus[t.status]?.label || t.status}</Badge></div>
                <p className="mt-1 truncate text-xs text-ink-400">{who(t)}{t.priority ? ` · ${t.priority}` : ""}</p>
              </button>
            )) : <EmptyState icon={MessageSquare} title="Murojaat topilmadi" />}
          </div>
        </div>
        <div className="flex min-h-[560px] flex-col">
          {selected ? <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0"><h4 className="truncate font-semibold text-ink-900">#{selected.number} · {selected.subject}</h4><p className="text-xs text-ink-400">{who(selected)}{selected.user?.phone || selected.clinic?.phone ? ` · ${selected.user?.phone || selected.clinic?.phone}` : ""}</p></div>
              <FilterSelect label="Holat" value={selected.status} onChange={async (v) => { await updateFounderSupportStatus(selected.id, v); load(); }} options={Object.entries(supportStatus).map(([value, s]) => ({ value, label: s.label }))} />
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto bg-ink-50/50 p-5">
              {selected.messages.map((m: any) => (
                <div key={m.id} className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm ${m.sender === "ADMIN" ? "ml-auto rounded-br-md bg-primary-400" : "rounded-bl-md bg-surface text-ink-700 ring-1 ring-line"}`}>
                  <p className="whitespace-pre-wrap">{m.message}</p>
                  <span className={`mt-1 block text-[11px] ${m.sender === "ADMIN" ? "text-[#1c1c1c]/60" : "text-ink-400"}`}>{formatDateTime(m.createdAt)}</span>
                </div>
              ))}
            </div>
            <div className="flex items-end gap-2 border-t border-line p-4">
              <textarea value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send(); }} rows={2} className={`${textareaClass} resize-none`} placeholder="Javob yozing… (Ctrl+Enter — yuborish)" />
              <Button icon={Send} onClick={() => void send()}>Yuborish</Button>
            </div>
          </> : <div className="grid flex-1 place-items-center"><EmptyState icon={MessageSquare} title="Murojaatni tanlang" text="Chap tomondagi ro‘yxatdan murojaatni oching va javob yozing." /></div>}
        </div>
      </div>
    </div>
  );
}

export function AuditSection() {
  const [rows, setRows] = useState<any[]>(); const [query, setQuery] = useState(""); const [action, setAction] = useState("");
  useEffect(() => { getFounderAudit().then((r) => setRows(r.data)).catch(() => toast.error("Audit jurnali yuklanmadi")); }, []);
  const actions = Array.from(new Set((rows || []).map((a: any) => a.action).filter(Boolean))) as string[];
  const visible = (rows || []).filter((a: any) => (!action || a.action === action) && `${a.actorName} ${a.summary} ${a.entityType} ${a.ipAddress || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="space-y-4">
      <Toolbar search={query} onSearch={setQuery} placeholder="Foydalanuvchi, tafsilot yoki IP"
        filters={actions.length > 0 ? <FilterSelect label="Amal" value={action} onChange={setAction} options={[{ value: "", label: "Barcha amallar" }, ...actions.map((a) => ({ value: a, label: a }))]} /> : undefined}
        count={`${visible.length} ta yozuv`} />
      <DataTable loading={!rows} rows={visible} rowKey={(a) => a.id} minWidth={900} pageSize={30}
        empty={{ title: "Audit yozuvlari topilmadi", icon: ShieldCheck }}
        columns={[
          { key: "date", header: "Sana", render: (a) => <span className="whitespace-nowrap tabular-nums text-ink-500">{formatDateTime(a.createdAt)}</span> },
          { key: "actor", header: "Foydalanuvchi", render: (a) => <PersonCell tone="neutral" name={a.actorName || "Tizim"} sub={a.actorRole} /> },
          { key: "action", header: "Amal", render: (a) => <Badge tone={/DELETE|BLOCK/.test(a.action) ? "danger" : /CREATE/.test(a.action) ? "success" : "neutral"} dot={false}>{a.action}</Badge> },
          { key: "entity", header: "Obyekt", hideBelow: "md", render: (a) => a.entityType },
          { key: "summary", header: "Tafsilot", render: (a) => <span className="line-clamp-2 max-w-sm text-ink-600">{a.summary}</span> },
          { key: "ip", header: "IP manzil", hideBelow: "lg", render: (a) => <span className="font-mono text-xs text-ink-400">{a.ipAddress || "—"}</span> },
        ]} />
    </div>
  );
}

export function PaymentsSection() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Metric title="To‘lov oqimi" value="Monitoring" note="Click va sug‘urta to‘lovlari" icon={WalletCards} />
        <Metric title="BeCoin qaytarishlar" value="Faol" note="BeCoin tarixi orqali kuzatiladi" icon={Coins} />
        <Metric title="Muvaffaqiyatsiz to‘lovlar" value="0" note="Tanlangan davrda" icon={Activity} />
      </div>
      <Card><EmptyState icon={CreditCard} title="To‘lovlar jadvali tayyorlanmoqda" text="To‘lov provayderlari (Click va boshqalar) webhooklari ulangach, har bir to‘lov va qaytarish shu yerda avtomatik ko‘rinadi." /></Card>
    </div>
  );
}
