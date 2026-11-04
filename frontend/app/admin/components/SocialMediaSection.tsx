"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Copy, ExternalLink, FilePlus2, Instagram, Link2, Plus, Save, Send, Target, Trash2, Users } from "lucide-react";
import toast from "react-hot-toast";
import {
  createClinicLeadForm,
  getClinicLeadWorkspace,
  getClinicWorkspaceSettings,
  updateClinicLead,
  updateClinicLeadForm,
  updateClinicWorkspaceSettings,
} from "../../../lib/api";

const sources = [
  { id: "instagram", label: "Instagram", icon: Instagram },
  { id: "telegram", label: "Telegram", icon: Send },
  { id: "meta_ads", label: "Meta Ads", icon: Target },
  { id: "google_ads", label: "Google Ads", icon: Target },
];
const statuses = [
  ["NEW", "Yangi"], ["CONTACTED", "Aloqa qilindi"], ["BOOKED", "Qabulga yozildi"], ["WON", "Mijoz bo‘ldi"], ["LOST", "Yo‘qotildi"],
];
const blankField = () => ({ id: crypto.randomUUID(), label: "", type: "text", required: false, options: [] as string[] });

export default function SocialMediaSection({ clinicId }: { clinicId: string }) {
  const [tab, setTab] = useState("forms");
  const [leadFilter, setLeadFilter] = useState<"all" | "contacted" | "uncontacted">("all");
  const [workspace, setWorkspace] = useState<any>({ forms: [], leads: [], analytics: { clicks: 0, leads: 0, booked: 0, won: 0, bySource: {} } });
  const [settings, setSettings] = useState<any>({});
  const [campaign, setCampaign] = useState("asosiy");
  const [selectedFormId, setSelectedFormId] = useState("");
  const [form, setForm] = useState<any>({ title: "Qabulga yozilish", description: "Ma’lumotlaringizni qoldiring, klinika xodimi siz bilan bog‘lanadi.", fields: [{ ...blankField(), label: "Ism va familiya", required: true }, { ...blankField(), label: "Telefon raqami", type: "phone", required: true }] });

  const load = async () => {
    const [a, b] = await Promise.all([getClinicWorkspaceSettings(), getClinicLeadWorkspace()]);
    setSettings(a.data || {}); setWorkspace(b.data || {});
    if (!selectedFormId && b.data?.forms?.[0]) setSelectedFormId(b.data.forms[0].id);
  };
  useEffect(() => { void load().catch(() => toast.error("Marketing ma’lumotlari yuklanmadi")); }, []);

  const publicBase = useMemo(() => {
    if (typeof window === "undefined") return "https://bees.uz";
    const host = window.location.hostname;
    return host === "localhost" || host === "127.0.0.1" ? window.location.origin : `${window.location.protocol}//${host.split(".").slice(-2).join(".")}`;
  }, []);
  const selectedForm = workspace.forms?.find((x: any) => x.id === selectedFormId);
  const links = sources.map((source) => ({ ...source, url: selectedForm ? `${publicBase}/lead/${selectedForm.slug}?utm_source=${source.id}&utm_campaign=${encodeURIComponent(campaign || "asosiy")}` : "" }));

  const saveAccounts = async () => {
    try { const r = await updateClinicWorkspaceSettings({ instagramUrl: settings.instagramUrl, telegramUrl: settings.telegramUrl }); setSettings((x: any) => ({ ...x, ...r.data })); toast.success("Tarmoqlar saqlandi"); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Saqlanmadi"); }
  };
  const saveForm = async () => {
    if (!form.title.trim() || form.fields.some((x: any) => !x.label.trim())) return toast.error("Forma nomi va savollarni kiriting");
    try {
      await createClinicLeadForm(form); toast.success("Forma yaratildi");
      setForm({ title: "Qabulga yozilish", description: "", fields: [{ ...blankField(), label: "Ism va familiya", required: true }, { ...blankField(), label: "Telefon raqami", type: "phone", required: true }] });
      await load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Forma yaratilmadi"); }
  };
  const patchLead = async (id: string, body: any) => {
    try { await updateClinicLead(id, body); setWorkspace((w: any) => ({ ...w, leads: w.leads.map((x: any) => x.id === id ? { ...x, ...body } : x) })); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Lid yangilanmadi"); }
  };
  const copy = (value: string) => navigator.clipboard.writeText(value).then(() => toast.success("Havola nusxalandi"));
  const conversion = workspace.analytics?.clicks ? Math.round((workspace.analytics.leads / workspace.analytics.clicks) * 100) : 0;
  const allLeads = workspace.leads || [];
  const uncontactedCount = allLeads.filter((lead: any) => lead.status === "NEW").length;
  const contactedCount = allLeads.length - uncontactedCount;
  const visibleLeads = allLeads.filter((lead: any) => leadFilter === "all" || (leadFilter === "uncontacted" ? lead.status === "NEW" : lead.status !== "NEW"));

  return <div className="space-y-5">
    <section className="overflow-hidden rounded-2xl bg-ink-900 p-6 text-white">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold text-primary-600">Bee’s Growth CRM</p><h2 className="mt-2 text-2xl font-bold">Marketing va lidlar</h2><p className="mt-1 text-sm text-ink-300">Reklamadan kelgan murojaatni birinchi bosishdan qabulgacha kuzating.</p></div><div className="flex gap-2">{[["Bosish",workspace.analytics?.clicks],["Lid",workspace.analytics?.leads],["Konversiya",`${conversion}%`]].map(([k,v])=><div key={String(k)} className="rounded-2xl bg-white/10 px-4 py-3"><p className="text-xs text-ink-300">{k}</p><b className="text-xl">{v||0}</b></div>)}</div></div>
    </section>
    <nav className="flex gap-2 overflow-x-auto rounded-2xl border bg-white p-2">{[["forms","Formalar",FilePlus2],["links","Reklama linklari",Link2],["crm","Lidlar CRM",Users],["analytics","Analitika",BarChart3],["accounts","Tarmoqlar",Instagram]].map(([id,label,Icon]:any)=><button key={id} onClick={()=>setTab(id)} className={`inline-flex whitespace-nowrap items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${tab===id?"bg-primary-400 text-ink-950":"text-ink-400 hover:bg-ink-50"}`}><Icon className="h-4 w-4"/>{label}</button>)}</nav>

    {tab === "forms" && <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
      <section className="rounded-2xl border bg-white p-6"><h3 className="text-lg font-bold">Yangi forma yaratish</h3><p className="text-sm text-ink-400">Google Forms kabi forma. Har bir klinika o‘z formasini va savollarini yaratadi.</p><div className="mt-5 grid gap-3"><input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Forma nomi" className="rounded-xl border px-4 py-3 font-semibold"/><textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Qisqa izoh" className="rounded-xl border px-4 py-3"/>{form.fields.map((field:any,index:number)=><div key={field.id} className="rounded-2xl bg-ink-50 p-4"><div className="grid gap-2 md:grid-cols-[1fr_150px_auto]"><input value={field.label} onChange={e=>setForm({...form,fields:form.fields.map((x:any,i:number)=>i===index?{...x,label:e.target.value}:x)})} placeholder="Savol nomi" className="rounded-xl border bg-white px-3 py-2"/><select value={field.type} onChange={e=>setForm({...form,fields:form.fields.map((x:any,i:number)=>i===index?{...x,type:e.target.value}:x)})} className="rounded-xl border bg-white px-3 py-2"><option value="text">Qisqa matn</option><option value="phone">Telefon</option><option value="textarea">Uzun matn</option><option value="select">Tanlov</option></select><button onClick={()=>setForm({...form,fields:form.fields.filter((_:any,i:number)=>i!==index)})} className="rounded-xl border border-red-200 p-2 text-red-500"><Trash2 className="h-4 w-4"/></button></div>{field.type==="select"&&<input value={(field.options||[]).join(", ")} onChange={e=>setForm({...form,fields:form.fields.map((x:any,i:number)=>i===index?{...x,options:e.target.value.split(",").map(v=>v.trim()).filter(Boolean)}:x)})} placeholder="Variantlar, vergul bilan" className="mt-2 w-full rounded-xl border bg-white px-3 py-2"/>}<label className="mt-2 flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={field.required} onChange={e=>setForm({...form,fields:form.fields.map((x:any,i:number)=>i===index?{...x,required:e.target.checked}:x)})}/>Majburiy savol</label></div>)}</div><div className="mt-4 flex gap-2"><button onClick={()=>setForm({...form,fields:[...form.fields,blankField()]})} className="inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-bold"><Plus className="h-4 w-4"/>Savol qo‘shish</button><button onClick={()=>void saveForm()} className="rounded-xl bg-ink-900 px-5 py-3 font-bold text-white">Formani yaratish</button></div></section>
      <section className="rounded-2xl border bg-white p-6"><h3 className="text-lg font-bold">Mavjud formalar</h3><div className="mt-4 space-y-3">{workspace.forms?.length?workspace.forms.map((x:any)=><article key={x.id} className="rounded-2xl border p-4"><div className="flex items-start gap-3"><div><b>{x.title}</b><p className="text-xs text-ink-400">{x._count?.leads||0} ta lid · {x.fields?.length||0} savol</p></div><button onClick={()=>void updateClinicLeadForm(x.id,{isActive:!x.isActive}).then(load)} className={`ml-auto rounded-full px-3 py-1 text-xs font-bold ${x.isActive?"bg-emerald-50 text-emerald-700":"bg-ink-100/70 text-ink-400"}`}>{x.isActive?"Faol":"O‘chiq"}</button></div><button onClick={()=>copy(`${publicBase}/lead/${x.slug}`)} className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-amber-700"><Copy className="h-3.5 w-3.5"/>Ommaviy linkni olish</button></article>):<p className="rounded-2xl bg-ink-50 p-5 text-sm text-ink-400">Hali forma yaratilmagan.</p>}</div></section>
    </div>}

    {tab === "links" && <section className="rounded-2xl border bg-white p-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-lg font-bold">Brauzer forma URL generator</h3><p className="text-sm text-ink-400">Bu havola oddiy Chrome, Safari yoki boshqa brauzerda ochiladi. Telegram webappga yo‘naltirilmaydi.</p></div><div className="flex gap-2"><select value={selectedFormId} onChange={e=>setSelectedFormId(e.target.value)} className="rounded-xl border px-3 py-2">{workspace.forms?.map((x:any)=><option key={x.id} value={x.id}>{x.title}</option>)}</select><input value={campaign} onChange={e=>setCampaign(e.target.value)} placeholder="Kampaniya" className="rounded-xl border px-3 py-2"/></div></div><div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>Mustaqil brauzer sahifasi:</b> mijoz havolani bosganda to‘g‘ridan-to‘g‘ri klinika formasini ko‘radi va arizasi CRM’ga tushadi.</div><div className="mt-5 grid gap-3 md:grid-cols-2">{links.map(link=><article key={link.id} className="rounded-2xl border p-4"><div className="flex items-center gap-2"><link.icon className="h-5 w-5 text-amber-600"/><b>{link.label}</b><span className="ml-auto rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">{workspace.analytics?.bySource?.[link.id]?.leads||0} lid</span></div><div className="mt-3 flex gap-2"><input readOnly value={link.url||"Avval forma yarating"} className="min-w-0 flex-1 rounded-xl bg-ink-50 px-3 py-2 text-xs"/><button disabled={!link.url} onClick={()=>copy(link.url)} className="rounded-xl border p-2 disabled:opacity-40"><Copy className="h-4 w-4"/></button>{link.url&&<a href={link.url} target="_blank" rel="noreferrer" className="rounded-xl border p-2"><ExternalLink className="h-4 w-4"/></a>}</div></article>)}</div></section>}

    {tab === "crm" && <section className="rounded-2xl border bg-white p-6"><h3 className="text-lg font-bold">Tushgan lidlar</h3><p className="text-sm text-ink-400">Operator qo‘ng‘iroq qiladi, holat va izohni yangilaydi.</p><div className="mt-5 grid gap-3 sm:grid-cols-3">{[
      ["all","Barcha lid",allLeads.length],
      ["contacted","Gaplashilgan",contactedCount],
      ["uncontacted","Gaplashilmagan",uncontactedCount],
    ].map(([id,label,count])=><button key={String(id)} onClick={()=>setLeadFilter(id as any)} className={`flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition ${leadFilter===id?"border-primary-400 bg-amber-50 ring-2 ring-amber-100":"hover:border-ink-200"}`}><span className="font-bold text-ink-600">{label}</span><span className={`rounded-full px-3 py-1 text-sm font-bold ${leadFilter===id?"bg-primary-400 text-ink-950":"bg-ink-100/70 text-ink-500"}`}>{count}</span></button>)}</div><div className="mt-5 space-y-3">{visibleLeads.length?visibleLeads.map((lead:any)=><article key={lead.id} className={`grid gap-3 rounded-2xl border p-4 lg:grid-cols-[1fr_180px_1.2fr] ${lead.status==="NEW"?"border-amber-200 bg-amber-50/40":""}`}><div><div className="flex items-center gap-2"><b>{lead.firstName||"Nomsiz lid"}</b>{lead.status==="NEW"&&<span className="rounded-full bg-primary-400 px-2 py-0.5 text-[11px] font-bold">Yangi</span>}</div><p className="text-sm text-ink-500">{lead.phone||"Telefon kiritilmagan"}</p><p className="mt-1 text-xs text-ink-300">{lead.source} · {lead.campaign||"Kampaniyasiz"} · {new Date(lead.createdAt).toLocaleString("uz-UZ")}</p></div><select value={lead.status} onChange={e=>void patchLead(lead.id,{status:e.target.value})} className="rounded-xl border bg-white px-3 py-2">{statuses.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><input defaultValue={lead.note||""} onBlur={e=>void patchLead(lead.id,{note:e.target.value})} placeholder="Operator izohi..." className="rounded-xl border bg-white px-3 py-2"/></article>):<p className="rounded-2xl bg-ink-50 p-6 text-center text-sm text-ink-400">Bu bo‘limda lidlar yo‘q.</p>}</div></section>}

    {tab === "analytics" && <section className="rounded-2xl border bg-white p-6"><h3 className="text-lg font-bold">Manbalar samaradorligi</h3><div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-ink-300"><tr><th className="p-3">Manba</th><th>Bosish</th><th>Lid</th><th>Qabul</th><th>Mijoz</th><th>Konversiya</th></tr></thead><tbody>{sources.map(s=>{const d=workspace.analytics?.bySource?.[s.id]||{};return <tr key={s.id} className="border-t"><td className="p-3 font-bold">{s.label}</td><td>{d.clicks||0}</td><td>{d.leads||0}</td><td>{d.booked||0}</td><td>{d.won||0}</td><td>{d.clicks?Math.round((d.leads/d.clicks)*100):0}%</td></tr>})}</tbody></table></div></section>}

    {tab === "accounts" && <section className="rounded-2xl border bg-white p-6"><h3 className="text-lg font-bold">Ijtimoiy tarmoq sahifalari</h3><p className="text-sm text-ink-400">Profil linklarini saqlang. Reklama natijasi yuqoridagi maxsus URL orqali o‘lchanadi.</p><div className="mt-5 grid gap-4 md:grid-cols-2"><label className="text-sm font-semibold">Instagram<input value={settings.instagramUrl||""} onChange={e=>setSettings({...settings,instagramUrl:e.target.value})} placeholder="https://instagram.com/..." className="mt-1 w-full rounded-xl border px-4 py-3"/></label><label className="text-sm font-semibold">Telegram kanal<input value={settings.telegramUrl||""} onChange={e=>setSettings({...settings,telegramUrl:e.target.value})} placeholder="https://t.me/..." className="mt-1 w-full rounded-xl border px-4 py-3"/></label></div><button onClick={()=>void saveAccounts()} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-400 px-5 py-3 font-bold"><Save className="h-4 w-4"/>Saqlash</button></section>}
  </div>;
}
