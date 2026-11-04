"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { getPublicLeadForm, submitPublicLeadForm } from "../../../lib/api";

export default function PublicLeadFormPage() {
  const params = useParams<{slug:string}>();
  const search = useSearchParams();
  const source = search.get("utm_source") || search.get("source") || "direct";
  const campaign = search.get("utm_campaign") || search.get("campaign") || "";
  const [form,setForm]=useState<any>(); const [answers,setAnswers]=useState<Record<string,string>>({}); const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [done,setDone]=useState(false);
  useEffect(()=>{getPublicLeadForm(params.slug,source,campaign).then(({data})=>setForm(data)).catch((error)=>toast.error(error?.response?.data?.message||"Forma topilmadi")).finally(()=>setLoading(false))},[params.slug,source,campaign]);
  const submit=async()=>{setSaving(true);try{await submitPublicLeadForm(params.slug,{source,campaign,answers});setDone(true)}catch(error:any){toast.error(error?.response?.data?.message||"Yuborilmadi")}finally{setSaving(false)}};
  if(loading)return <main className="grid min-h-screen place-items-center bg-[#f6f7f9]"><Loader2 className="h-8 w-8 animate-spin text-amber-500"/></main>;
  if(!form)return <main className="grid min-h-screen place-items-center bg-[#f6f7f9] p-5 text-center"><div><h1 className="text-2xl font-black">Forma topilmadi</h1><p className="mt-2 text-slate-500">Havolani klinikadan qayta oling.</p></div></main>;
  if(done)return <main className="grid min-h-screen place-items-center bg-[#f6f7f9] p-5"><section className="w-full max-w-xl rounded-[28px] bg-white p-8 text-center shadow-xl"><CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500"/><h1 className="mt-5 text-2xl font-black">Arizangiz qabul qilindi</h1><p className="mt-2 text-slate-500">{form.clinic?.nameUz} xodimi tez orada siz bilan bog‘lanadi.</p></section></main>;
  return <main className="min-h-screen bg-[#f6f7f9] px-4 py-10"><section className="mx-auto w-full max-w-2xl overflow-hidden rounded-[28px] bg-white shadow-[0_20px_70px_rgba(15,23,42,.12)]"><header className="border-t-[10px] border-[#fbbf24] p-6 sm:p-8"><div className="text-sm font-extrabold text-amber-600">{form.clinic?.nameUz}</div><h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950">{form.title}</h1>{form.description?<p className="mt-2 text-slate-500">{form.description}</p>:null}</header><div className="space-y-5 border-t border-slate-100 p-6 sm:p-8">{(form.fields||[]).map((field:any)=><label key={field.id} className="block text-sm font-bold text-slate-700">{field.label}{field.required?<span className="text-red-500"> *</span>:null}{field.type==='textarea'?<textarea rows={4} value={answers[field.id]||""} onChange={(e)=>setAnswers({...answers,[field.id]:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-amber-400"/>:field.type==='select'?<select value={answers[field.id]||""} onChange={(e)=>setAnswers({...answers,[field.id]:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 font-normal outline-none focus:border-amber-400"><option value="">Tanlang</option>{(field.options||[]).map((option:string)=><option key={option}>{option}</option>)}</select>:<input type={field.type==='phone'?'tel':'text'} value={answers[field.id]||""} onChange={(e)=>setAnswers({...answers,[field.id]:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-amber-400"/>}</label>)}<button disabled={saving} onClick={()=>void submit()} className="w-full rounded-xl bg-[#fbbf24] py-3.5 font-black text-slate-950 disabled:opacity-50">{saving?"Yuborilmoqda...":"Arizani yuborish"}</button><p className="text-center text-xs text-slate-400">Ma’lumotlaringiz faqat klinika bilan bog‘lanish uchun ishlatiladi.</p></div></section></main>;
}
