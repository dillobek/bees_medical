"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, FileClock, FlaskConical, Home, Loader2, Send, Stethoscope, UserRoundCheck } from "lucide-react";
import toast from "react-hot-toast";
import { getClinicWebappOverview, requestClinicHomeNurse } from "../../../lib/api";
import BackButton from "./BackButton";

type ClinicTab = "doctors" | "services" | "appointments" | "history" | "results" | "nurse";

export default function ClinicWebappHub({ clinicId, onBack, onBook }: { clinicId: string; onBack: () => void; onBook: (doctor: any) => void }) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<ClinicTab>("doctors");
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({ service: "", address: "", preferredAt: "", note: "" });
  const initData = typeof window === "undefined" ? "" : (window as any).Telegram?.WebApp?.initData || "";
  const load = useCallback(async () => {
    if (!initData) throw new Error("Webapp klinika Telegram boti ichidan ochilishi kerak");
    setData((await getClinicWebappOverview(clinicId, initData)).data);
  }, [clinicId, initData]);
  useEffect(() => { void load().catch((error: any) => toast.error(error?.response?.data?.message || error?.message || "Klinika ma’lumotlari yuklanmadi")); }, [load]);

  const modules = useMemo(() => [
    { key: "doctors" as ClinicTab, enabled: data?.features?.doctors, label: "Shifokorlar", icon: Stethoscope },
    { key: "services" as ClinicTab, enabled: data?.features?.services, label: "Xizmatlar", icon: UserRoundCheck },
    { key: "appointments" as ClinicTab, enabled: data?.features?.appointments, label: "Navbatlar", icon: CalendarClock },
    { key: "history" as ClinicTab, enabled: data?.features?.medicalHistory, label: "Kasallik tarixi", icon: FileClock },
    { key: "results" as ClinicTab, enabled: data?.features?.labResults, label: "Analizlar", icon: FlaskConical },
    { key: "nurse" as ClinicTab, enabled: data?.features?.homeNurse, label: "Uyga hamshira", icon: UserRoundCheck },
  ].filter((item) => item.enabled !== false), [data?.features]);
  useEffect(() => {
    if (modules.length && !modules.some((item) => item.key === tab)) setTab(modules[0].key);
  }, [modules, tab]);

  const requestNurse = async () => {
    if (!form.service.trim() || !form.address.trim()) return toast.error("Xizmat va manzilni kiriting");
    setSending(true);
    try { await requestClinicHomeNurse(clinicId, initData, form); toast.success("So‘rov klinikaga yuborildi"); setForm({ service: "", address: "", preferredAt: "", note: "" }); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.message || "So‘rov yuborilmadi"); }
    finally { setSending(false); }
  };

  if (!data) return <div className="grid min-h-72 place-items-center"><div className="text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-amber-500"/>Klinika webappi ochilmoqda...</div></div>;

  return <div className="mx-auto max-w-3xl pb-8"><BackButton onBack={onBack} lang="UZ"/><header className="mt-3 overflow-hidden rounded-[26px] bg-slate-950 p-5 text-white"><div className="flex items-center gap-3">{data.clinic.logoUrl?<img src={data.clinic.logoUrl} alt="" className="h-14 w-14 rounded-2xl bg-white object-contain p-1"/>:<span className="grid h-14 w-14 place-items-center rounded-2xl bg-amber-400 text-slate-950"><Home className="h-7 w-7"/></span>}<div><h1 className="text-xl font-black">{data.clinic.nameUz}</h1><p className="mt-1 text-xs text-slate-400">Shaxsiy klinika webappi · ma’lumotlar himoyalangan</p></div></div></header>
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{modules.map(({key,label,icon:Icon})=><button key={key} onClick={()=>setTab(key)} className={`rounded-2xl border p-3 text-left transition ${tab===key?"border-amber-400 bg-amber-50":"border-slate-200 bg-white"}`}><Icon className={`h-5 w-5 ${tab===key?"text-amber-600":"text-slate-400"}`}/><b className="mt-2 block text-xs">{label}</b></button>)}</div>
    {tab==="doctors"&&<section className="mt-5 space-y-3"><Title title="Klinika shifokorlari" subtitle={`${data.doctors.length} ta faol shifokor`}/>{data.doctors.map((d:any)=><button key={d.id} onClick={()=>onBook(d)} className="flex w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left"><span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-amber-50">{d.photo?<img src={d.photo} alt="" className="h-full w-full object-cover"/>:<Stethoscope className="text-amber-500"/>}</span><span className="min-w-0 flex-1"><b className="block truncate">{d.firstName} {d.lastName}</b><span className="text-xs text-slate-500">{d.specialty?.nameUz} · {Number(d.price||0).toLocaleString()} so‘m</span></span><span className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold">Navbat olish</span></button>)}</section>}
    {tab==="services"&&<section className="mt-5 space-y-3"><Title title="Klinika xizmatlari" subtitle="Klinika tasdiqlagan xizmat va narxlar"/>{data.services.map((x:any)=><article key={x.id} className="rounded-2xl border bg-white p-4"><div className="flex items-start justify-between gap-3"><div><b>{x.name||x.nameUz}</b><p className="mt-1 text-xs text-slate-500">{x.description||'Klinika xizmati'}</p></div><span className="shrink-0 text-sm font-black text-amber-700">{Number(x.price||0).toLocaleString()} so‘m</span></div></article>)}{!data.services.length&&<Empty text="Xizmatlar hali kiritilmagan"/>}</section>}
    {tab==="appointments"&&<section className="mt-5 space-y-3"><Title title="Navbatlarim" subtitle="Faqat shu klinikadagi qabullar"/>{data.appointments.map((x:any)=><article key={x.id} className="rounded-2xl border bg-white p-4"><div className="flex justify-between gap-3"><b>{x.doctor?.firstName} {x.doctor?.lastName}</b><span className="rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">{x.status}</span></div><p className="mt-2 text-sm text-slate-500">{new Date(x.date).toLocaleDateString("uz-UZ")} · {x.startTime}–{x.endTime}</p></article>)}{!data.appointments.length&&<Empty text="Bu klinikada navbat topilmadi"/>}</section>}
    {tab==="history"&&<section className="mt-5 space-y-3"><Title title="Kasallik tarixi" subtitle="Ko‘riklar, tashxis va retseptlar yagona bazada"/>{data.history.map((x:any)=><article key={x.id} className="rounded-2xl border bg-white p-4"><b>{x.doctor?.firstName} {x.doctor?.lastName}</b><p className="mt-1 text-xs text-slate-400">{new Date(x.date).toLocaleDateString("uz-UZ")} · {x.doctor?.specialty?.nameUz}</p>{x.diagnosis?<div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm"><b>Tashxis:</b> {x.diagnosis.description}</div>:null}{x.prescriptions?.map((rx:any)=><p key={rx.id} className="mt-2 text-sm text-slate-600"><b>Retsept:</b> {rx.diagnosis}</p>)}</article>)}{!data.history.length&&<Empty text="Kasallik tarixi hali shakllanmagan"/>}</section>}
    {tab==="results"&&<section className="mt-5 space-y-3"><Title title="Analiz va diagnostika" subtitle="Laboratoriya, rentgen, UZI va boshqa natijalar"/>{data.medicalDocuments.map((x:any)=><article key={x.id} className="flex items-center gap-3 rounded-2xl border bg-white p-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-50"><FlaskConical className="h-5 w-5 text-amber-600"/></span><span className="min-w-0 flex-1"><b className="block truncate text-sm">{x.title}</b><span className="text-xs text-slate-400">{new Date(x.createdAt).toLocaleDateString("uz-UZ")}</span></span><a href={x.fileUrl} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-bold text-white">Ochish</a></article>)}{!data.medicalDocuments.length&&<Empty text="Analiz natijalari topilmadi"/>}</section>}
    {tab==="nurse"&&<section className="mt-5"><Title title="Uyga hamshira chaqirish" subtitle="So‘rov klinika hamshiralariga yuboriladi"/><div className="mt-3 space-y-3 rounded-3xl border bg-white p-5"><input value={form.service} onChange={e=>setForm({...form,service:e.target.value})} placeholder="Xizmat: ukol, sistema, bog‘lam..." className="input w-full"/><textarea value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="To‘liq manzil" rows={3} className="input w-full resize-none"/><input type="datetime-local" value={form.preferredAt} onChange={e=>setForm({...form,preferredAt:e.target.value})} className="input w-full"/><textarea value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Qo‘shimcha izoh" rows={3} className="input w-full resize-none"/><button disabled={sending} onClick={()=>void requestNurse()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3 font-black disabled:opacity-50"><Send className="h-4 w-4"/>{sending?"Yuborilmoqda...":"So‘rov yuborish"}</button></div><div className="mt-4 space-y-2">{data.homeVisits.map((x:any)=><article key={x.id} className="rounded-2xl border p-4"><div className="flex justify-between"><b className="text-sm">{x.service}</b><span className="text-xs font-bold text-amber-700">{x.status}</span></div><p className="mt-1 text-xs text-slate-500">{x.address}</p></article>)}</div></section>}
  </div>;
}

function Title({title,subtitle}:{title:string;subtitle:string}){return <div><h2 className="text-xl font-black">{title}</h2><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div>}
function Empty({text}:{text:string}){return <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-400">{text}</p>}
