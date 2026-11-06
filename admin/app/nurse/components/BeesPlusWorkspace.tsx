"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, BadgeX, CreditCard, Image as ImageIcon, Mic, Paperclip, Pencil, Search, Send, Users, X, ZoomIn } from "lucide-react";
import toast from "react-hot-toast";
import { getNurseBeesPlus, manuallyActivateNurseBeesPlus, replyNurseBeesPlusSupportMedia, sendNurseBeesPlusPost, setNurseBeesPlusActive } from "../../../lib/api";

export type BeesPlusTab = "statistics" | "payments" | "approvals" | "active" | "inactive" | "support" | "posts";

const money = (value: unknown) => `${Number(value || 0).toLocaleString("uz-UZ")} so'm`;
const date = (value: unknown) => value ? new Date(String(value)).toLocaleDateString("uz-UZ") : "—";

function SubscriptionList({ items, empty }: { items: any[]; empty: string }) {
  if (!items.length) return <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-12 text-center text-sm text-slate-500">{empty}</div>;
  return <div className="space-y-3">{items.map((item) => {
    const paid = item.payments?.find((payment: any) => payment.status === "PAID");
    return <article key={item.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div><h3 className="font-bold text-slate-950">{item.holderFirstName} {item.holderLastName}</h3><p className="mt-1 text-sm text-slate-500">{item.holderPhone} · {item.plan?.nameUz || "Bee's Plus"}</p></div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:text-right"><span className="text-slate-500">Summa</span><b>{money(paid?.amount || item.totalPrice)}</b><span className="text-slate-500">Sana</span><b>{date(paid?.paidAt || item.createdAt)}</b></div>
      </div>
    </article>;
  })}</div>;
}

export default function BeesPlusWorkspace({ tab }: { tab: BeesPlusTab }) {
  const [data, setData] = useState<any>({ stats: {}, paymentsWaiting: [], active: [], inactive: [] });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({ audience: "ACTIVE", title: "", message: "" });
  const [file, setFile] = useState<File | null>(null);
  const load = useCallback(async () => { try { const response = await getNurseBeesPlus(); setData(response.data || {}); } catch (error: any) { toast.error(error?.response?.data?.message || "Bee's Plus ma'lumotlari yuklanmadi"); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); const timer=setInterval(()=>void load(),4000); return()=>clearInterval(timer); }, [load]);
  const cards = useMemo(() => [
    { label: "Barcha foydalanuvchilar", value: data.stats?.totalUsers || 0, icon: Users, tone: "bg-slate-950 text-white" },
    { label: "To'lovni kutayotganlar", value: data.stats?.paymentsWaiting || 0, icon: CreditCard, tone: "bg-amber-100 text-amber-900" },
    { label: "Faol obunalar", value: data.stats?.active || 0, icon: BadgeCheck, tone: "bg-emerald-100 text-emerald-800" },
    { label: "Nofaol obunalar", value: data.stats?.inactive || 0, icon: BadgeX, tone: "bg-rose-100 text-rose-800" },
  ], [data.stats]);
  if (loading) return <div className="py-16 text-center text-sm text-slate-500">Ma&apos;lumotlar yuklanmoqda...</div>;
  if (tab === "statistics") return <div><div className="mb-7"><h2 className="text-2xl font-black">Statistika</h2><p className="mt-1 text-sm text-slate-500">Bee&apos;s Plus bo&apos;yicha umumiy holat</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, icon: Icon, tone }) => <div key={label} className={`rounded-3xl p-5 ${tone}`}><Icon className="h-6 w-6"/><div className="mt-7 text-3xl font-black">{value}</div><div className="mt-1 text-sm opacity-75">{label}</div></div>)}</div><StatisticsCharts data={data}/></div>;
  if (tab === "payments") return <Section title="To'lovlar" subtitle="To'lov qilgan va bog'lanishni kutayotgan mijozlar"><SubscriptionList items={data.paymentsWaiting || []} empty="Hozircha bog'lanishni kutayotgan to'lov yo'q." /></Section>;
  if (tab === "approvals") { const paid = (data.purchases || []).filter((item:any)=>item.payments?.some((payment:any)=>payment.status==='PAID'&&new Date(payment.periodEnd)>new Date())); return <Section title="Obunani boshqarish" subtitle="To'lov tasdiqlangach Bee's Plus xizmatini ON/OFF qiling"><div className="space-y-3">{paid.map((item:any)=><article key={item.id} className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 p-5 sm:flex-row sm:items-center"><div><b>{item.holderFirstName} {item.holderLastName}</b><p className="mt-1 text-sm text-slate-500">{item.holderPhone} · To'lov davri: {date(item.payments?.find((p:any)=>p.status==='PAID')?.periodEnd)} gacha</p></div><button onClick={async()=>{try{await setNurseBeesPlusActive(item.id,item.status!=='ACTIVE');toast.success(item.status==='ACTIVE'?"Obuna o'chirildi":"Obuna faollashtirildi");await load()}catch(error:any){toast.error(error?.response?.data?.message||"Holat o'zgarmadi")}}} className={`relative h-9 w-16 rounded-full transition ${item.status==='ACTIVE'?'bg-emerald-500':'bg-slate-300'}`} aria-label="Obuna holatini o'zgartirish"><span className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition ${item.status==='ACTIVE'?'left-8':'left-1'}`}/></button></article>)}{!paid.length&&<div className="rounded-3xl border border-dashed p-10 text-center text-sm text-slate-500">Joriy davr uchun tasdiqlangan to'lovlar yo'q.</div>}</div></Section>; }
  if (tab === "active") return <Section title="Faol obunalar" subtitle="Amal qilish muddati tugamagan Bee's Plus obunalari"><SubscriptionList items={data.active || []} empty="Faol obunalar topilmadi." /></Section>;
  if (tab === "inactive") return <InactiveManager items={data.inactive || []} onReload={load} />;
  if (tab === "support") return <SupportChat tickets={data.support || []} onReload={load} />;

  const submit = async () => {
    if (form.title.trim().length < 3 || form.message.trim().length < 3) return toast.error("Sarlavha va xabarni kiriting");
    setSending(true);
    try {
      const payload = new FormData(); Object.entries(form).forEach(([key, value]) => payload.append(key, value)); if (file) payload.append("file", file);
      const response = await sendNurseBeesPlusPost(payload);
      toast.success(`${response.data?.recipients || 0} ta foydalanuvchiga yuborildi`);
      setForm((current) => ({ ...current, title: "", message: "" })); setFile(null);
    } catch (error: any) { toast.error(error?.response?.data?.message || "Post yuborilmadi"); } finally { setSending(false); }
  };
  return <Section title="Post yuborish" subtitle="Faol yoki nofaol obunadorlarga alohida reklama yuboring">
    <div className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
      <div><label className="mb-2 block text-sm font-bold">Kimga yuboriladi?</label><div className="grid grid-cols-2 gap-3">{[["ACTIVE", "Faol obunadorlar"], ["INACTIVE", "Nofaol obunadorlar"]].map(([value, label]) => <button key={value} onClick={() => setForm({ ...form, audience: value })} className={`rounded-2xl border px-4 py-3 text-sm font-bold ${form.audience === value ? "border-yellow-400 bg-yellow-100" : "border-slate-200"}`}>{label}</button>)}</div></div>
      <input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Post sarlavhasi" className="input w-full" />
      <textarea value={form.message} maxLength={3000} rows={6} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Reklama yoki xabar matni" className="input w-full resize-none" />
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-600 hover:bg-slate-50"><ImageIcon className="h-5 w-5"/><span>{file ? file.name : "Rasm yoki video qo'shish (ixtiyoriy, 25 MB gacha)"}</span><input type="file" className="hidden" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
      <button disabled={sending} onClick={submit} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 py-3.5 font-bold text-yellow-300 disabled:opacity-50"><Send className="h-4 w-4"/>{sending ? "Yuborilmoqda..." : "Postni yuborish"}</button>
    </div>
  </Section>;
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <div><div className="mb-7"><h2 className="text-2xl font-black">{title}</h2><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div>{children}</div>;
}

function StatisticsCharts({data}:{data:any}){const active=Number(data.stats?.active||0),waiting=Number(data.stats?.paymentsWaiting||0),inactive=Number(data.stats?.inactive||0),total=Math.max(active+waiting+inactive,1);const r=42,c=2*Math.PI*r;const segments=[{label:'Faol',value:active,color:'#10b981'},{label:'To\'lov kutilmoqda',value:waiting,color:'#fbbf24'},{label:'Nofaol',value:inactive,color:'#f43f5e'}];let offset=0;const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));const key=d.toISOString().slice(0,10);const value=(data.purchases||[]).flatMap((p:any)=>p.payments||[]).filter((p:any)=>p.status==='PAID'&&String(p.paidAt||p.updatedAt||'').slice(0,10)===key).reduce((sum:number,p:any)=>sum+Number(p.amount||0),0);return{label:d.toLocaleDateString('uz-UZ',{day:'2-digit',month:'2-digit'}),value}});const max=Math.max(...days.map(x=>x.value),1);const points=days.map((x,i)=>`${20+i*(260/6)},${130-(x.value/max)*100}`).join(' ');return <div className="mt-6 grid gap-4 lg:grid-cols-2"><section className="rounded-3xl border border-slate-200 bg-white p-5"><h3 className="font-black">Obunalar holati</h3><p className="text-xs text-slate-500">Joriy taqsimot</p><div className="mt-4 flex items-center gap-6"><svg viewBox="0 0 120 120" className="h-36 w-36 -rotate-90">{segments.map((s)=>{const len=s.value/total*c;const el=<circle key={s.label} cx="60" cy="60" r={r} fill="none" stroke={s.color} strokeWidth="18" strokeDasharray={`${len} ${c-len}`} strokeDashoffset={-offset}/>;offset+=len;return el})}</svg><div className="space-y-2">{segments.map(s=><div key={s.label} className="flex items-center gap-2 text-sm"><span className="h-3 w-3 rounded-full" style={{background:s.color}}/><span className="text-slate-500">{s.label}</span><b>{s.value}</b></div>)}</div></div></section><section className="rounded-3xl border border-slate-200 bg-white p-5"><h3 className="font-black">Sotuv samaradorligi</h3><p className="text-xs text-slate-500">So&apos;nggi 7 kunlik tushum dinamikasi</p><svg viewBox="0 0 300 160" className="mt-3 w-full"><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbbf24" stopOpacity=".35"/><stop offset="1" stopColor="#fbbf24" stopOpacity="0"/></linearGradient></defs><path d={`M ${points} L 280 145 L 20 145 Z`} fill="url(#salesFill)"/><polyline points={points} fill="none" stroke="#e8a900" strokeWidth="3" strokeLinejoin="round"/>{days.map((x,i)=><circle key={x.label} cx={20+i*(260/6)} cy={130-(x.value/max)*100} r="4" fill="#111827"/>)}{days.map((x,i)=><text key={x.label} x={20+i*(260/6)} y="155" textAnchor="middle" fontSize="8" fill="#64748b">{x.label}</text>)}</svg></section></div>}

function InactiveManager({ items, onReload }: { items: any[]; onReload: () => Promise<void> }) {
  const [query,setQuery]=useState(""); const [status,setStatus]=useState("ALL"); const [editing,setEditing]=useState<any>(null); const [saving,setSaving]=useState(false);
  const initialDates=()=>{const start=new Date();const end=new Date(start);end.setMonth(end.getMonth()+1);return{startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10),reason:"Oldingi Bee's Plus obunasi asosida qo'lda faollashtirildi"}};
  const [form,setForm]=useState(initialDates);
  const statuses=useMemo(()=>Array.from(new Set(items.map((item)=>item.status).filter(Boolean))),[items]);
  const filtered=useMemo(()=>{const q=query.trim().toLowerCase();return items.filter((item)=>{const matchesStatus=status==="ALL"||item.status===status;const haystack=`${item.holderFirstName||""} ${item.holderLastName||""} ${item.holderPhone||""} ${item.holderPnfl||""}`.toLowerCase();return matchesStatus&&(!q||haystack.includes(q))})},[items,query,status]);
  const open=(item:any)=>{setEditing(item);setForm(initialDates())};
  const save=async()=>{if(!editing)return;setSaving(true);try{await manuallyActivateNurseBeesPlus(editing.id,{...form,startDate:new Date(form.startDate).toISOString(),endDate:new Date(form.endDate).toISOString()});toast.success(`${editing.holderFirstName} uchun Bee's Plus faollashtirildi`);setEditing(null);await onReload()}catch(error:any){toast.error(error?.response?.data?.message||"Obuna faollashtirilmadi")}finally{setSaving(false)}};
  return <Section title="Nofaol obunalar" subtitle="Qidiring, filtrlang yoki eski obunani qo'lda faollashtiring"><div className="mb-5 grid gap-3 sm:grid-cols-[1fr_220px]"><label className="relative"><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Ism, telefon yoki PNFL bo'yicha qidirish" className="input w-full pl-11"/></label><select value={status} onChange={(e)=>setStatus(e.target.value)} className="input w-full"><option value="ALL">Barcha holatlar</option>{statuses.map((value)=><option key={value} value={value}>{value}</option>)}</select></div><div className="mb-3 text-sm text-slate-500">{filtered.length} ta natija</div><div className="space-y-3">{filtered.map((item)=><article key={item.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-col justify-between gap-4 md:flex-row md:items-center"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{item.holderFirstName} {item.holderLastName}</h3><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold">{item.status}</span></div><p className="mt-1 text-sm text-slate-500">{item.holderPhone} · PNFL: {item.holderPnfl||"—"}</p></div><div className="flex items-center gap-4"><div className="text-right text-sm"><p><span className="text-slate-500">Summa </span><b>{money(item.totalPrice)}</b></p><p><span className="text-slate-500">Sana </span><b>{date(item.createdAt)}</b></p></div><button onClick={()=>open(item)} className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold"><Pencil className="h-4 w-4"/>Tahrirlash</button></div></div></article>)}{!filtered.length&&<div className="rounded-3xl border border-dashed p-12 text-center text-sm text-slate-500">Filter bo'yicha obuna topilmadi.</div>}</div>
  {editing&&<div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={()=>setEditing(null)}><div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl" onClick={(e)=>e.stopPropagation()}><div className="flex justify-between"><div><h3 className="text-xl font-black">Obunani qo&apos;lda ochish</h3><p className="mt-1 text-sm text-slate-500">{editing.holderFirstName} {editing.holderLastName} · {editing.holderPhone}</p></div><button onClick={()=>setEditing(null)}><X className="h-5 w-5"/></button></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Boshlanish sanasi<input type="date" value={form.startDate} onChange={(e)=>setForm({...form,startDate:e.target.value})} className="input mt-2 w-full"/></label><label className="text-sm font-bold">Tugash sanasi<input type="date" value={form.endDate} onChange={(e)=>setForm({...form,endDate:e.target.value})} className="input mt-2 w-full"/></label></div><label className="mt-4 block text-sm font-bold">Sabab / izoh<textarea rows={3} value={form.reason} onChange={(e)=>setForm({...form,reason:e.target.value})} className="input mt-2 w-full resize-none"/></label><div className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">Bu amal eski mijozga to'lov yozuvisiz Bee's Plus xizmatini qo'lda ochadi. Tugash sanasida obuna avtomatik o'chadi.</div><button disabled={saving} onClick={()=>void save()} className="mt-5 w-full rounded-2xl bg-slate-950 py-3.5 font-bold text-yellow-300 disabled:opacity-50">{saving?"Saqlanmoqda...":"Faol holatga o'tkazish"}</button></div></div>}</Section>;
}

function SupportChat({ tickets, onReload }: { tickets: any[]; onReload: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | undefined>(tickets[0]?.id);
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const selected = tickets.find((ticket) => ticket.id === selectedId) || tickets[0];
  const send = async () => {
    if (!selected || (!message.trim() && !file)) return toast.error("Xabar, rasm yoki voice tanlang");
    setSending(true);
    try {
      const payload = new FormData(); payload.append("message", message.trim() || "Media"); if (file) payload.append("file", file);
      await replyNurseBeesPlusSupportMedia(selected.id, payload); setMessage(""); setFile(null); await onReload();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Xabar yuborilmadi"); } finally { setSending(false); }
  };
  return <Section title="Bee's Plus Support" subtitle="Faqat faol obunadorlar bilan saqlanadigan shaxsiy support chat">
    <div className="grid min-h-[580px] overflow-hidden rounded-3xl border border-slate-200 lg:grid-cols-[280px_1fr]">
      <aside className="border-b bg-slate-50 p-3 lg:border-b-0 lg:border-r"><div className="space-y-2">{tickets.map((ticket)=><button key={ticket.id} onClick={()=>setSelectedId(ticket.id)} className={`w-full rounded-2xl p-3 text-left ${selected?.id===ticket.id?'bg-yellow-200':'bg-white hover:bg-yellow-50'}`}><b className="block truncate">{ticket.user?.firstName} {ticket.user?.lastName}</b><span className="text-xs text-slate-500">#{ticket.number} · {ticket.subject}</span></button>)}{!tickets.length&&<p className="p-6 text-center text-sm text-slate-500">Faol obunadorlardan murojaat yo&apos;q.</p>}</div></aside>
      <div className="flex min-h-0 flex-col bg-white">{selected?<><header className="border-b p-4"><b>{selected.user?.firstName} {selected.user?.lastName}</b><p className="text-xs text-slate-500">{selected.user?.phone} · chat tarixi saqlanadi</p></header><div className="flex-1 space-y-3 overflow-y-auto p-4">{selected.messages?.map((item:any)=><div key={item.id} className={`max-w-[85%] rounded-2xl p-3 ${item.sender==='ADMIN'?'ml-auto bg-slate-950 text-white':'bg-yellow-100'}`}>{item.mediaType==='IMAGE'&&<button onClick={()=>setPreview(item.mediaPath)} className="relative mb-2 block overflow-hidden rounded-xl"><img src={item.mediaPath} alt="Support rasmi" className="max-h-72 max-w-full object-contain"/><ZoomIn className="absolute right-2 top-2 h-5 w-5 rounded bg-black/50 p-0.5 text-white"/></button>}{item.mediaType==='AUDIO'&&<audio className="mb-2 max-w-full" controls src={item.mediaPath}/>} {item.message&&item.message!=="Media"&&<p className="whitespace-pre-wrap text-sm">{item.message}</p>}</div>)}</div><footer className="border-t p-3">{file&&<div className="mb-2 flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2 text-xs"><span className="truncate">{file.name}</span><button onClick={()=>setFile(null)}><X className="h-4 w-4"/></button></div>}<div className="flex gap-2"><label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border"><Paperclip className="h-4 w-4"/><input type="file" className="hidden" accept="image/jpeg,image/png,image/webp,audio/mpeg,audio/ogg,audio/webm,audio/mp4" onChange={(e)=>setFile(e.target.files?.[0]||null)}/></label><input value={message} onChange={(e)=>setMessage(e.target.value)} onKeyDown={(e)=>{if(e.key==='Enter')void send()}} placeholder="Xabar yozing..." className="input min-w-0 flex-1"/><button disabled={sending} onClick={()=>void send()} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-yellow-400 disabled:opacity-50"><Send className="h-4 w-4"/></button></div><p className="mt-2 flex items-center gap-1 text-[11px] text-slate-400"><Mic className="h-3 w-3"/>Voice fayl yoki rasm yuborish mumkin</p></footer></>:<div className="grid flex-1 place-items-center text-sm text-slate-400">Chat tanlanmagan</div>}</div>
    </div>{preview&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={()=>setPreview(null)}><button className="absolute right-5 top-5 rounded-full bg-white/15 p-3 text-white"><X className="h-6 w-6"/></button><img src={preview} alt="Kattalashtirilgan support rasmi" className="max-h-[92vh] max-w-[96vw] object-contain" onClick={(event)=>event.stopPropagation()}/></div>}
  </Section>;
}
