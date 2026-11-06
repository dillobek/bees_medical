"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, Plus, Printer, Save, Search, Trash2 } from "lucide-react";
import { createDoctorPrescription, getDoctorPrescriptionPatients, getDoctorPrescriptionPdf, getDoctorPrescriptions } from "../../../lib/api";

const emptyMedicine = () => ({ name: "", dosage: "", frequency: "", duration: "" });

export default function PrescriptionsTab({ doctor }: { doctor: any }) {
  const doctorId = doctor.doctorId || doctor.id;
  const [patients, setPatients] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [userId, setUserId] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [instructions, setInstructions] = useState("");
  const [medications, setMedications] = useState([emptyMedicine()]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [historyError, setHistoryError] = useState("");

  const loadHistory = useCallback(async () => {
    try { setHistory((await getDoctorPrescriptions(doctorId)).data || []); setHistoryError(""); }
    catch (error: any) { if (error?.response?.status !== 401) setHistoryError(error?.response?.data?.message || "Retseptlar arxivini yuklab bo‘lmadi"); }
  }, [doctorId]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);
  useEffect(() => {
    const timer = setTimeout(() => getDoctorPrescriptionPatients(doctorId, query).then(({ data }) => setPatients(data || [])).catch(() => setPatients([])), 250);
    return () => clearTimeout(timer);
  }, [doctorId, query]);

  const updateMedicine = (index: number, key: string, value: string) => setMedications((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row));
  const print = async (id: string) => {
    const { data } = await getDoctorPrescriptionPdf(doctorId, id);
    const url = URL.createObjectURL(data);
    const win = window.open(url, "_blank");
    if (win) setTimeout(() => win.print(), 800);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const save = async () => {
    setMessage("");
    if (!userId || !diagnosis.trim() || !medications.some((m) => m.name.trim())) return setMessage("Bemor, tashxis va kamida bitta dori majburiy.");
    setSaving(true);
    try {
      await createDoctorPrescription(doctorId, { userId, diagnosis, medications, instructions });
      setDiagnosis(""); setInstructions(""); setMedications([emptyMedicine()]); setMessage("Retsept saqlandi va bemorga PDF yuborildi.");
      await loadHistory();
    } catch (error: any) { setMessage(error?.response?.data?.message || "Retseptni saqlashda xatolik."); }
    finally { setSaving(false); }
  };

  return <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
    <section className="space-y-5">
      <div><h3 className="text-lg font-bold text-ink-900">Yangi retsept</h3><p className="text-sm text-ink-400">Saqlanganda PDF bemorga yuboriladi va chop etish oynasi ochiladi.</p></div>
      <div className="rounded-2xl border border-line bg-ink-50 p-4">
        <label className="text-sm font-semibold">Bemorni tanlang</label>
        <div className="relative mt-2"><Search className="absolute left-3 top-3 h-4 w-4 text-ink-300"/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Ism, telefon yoki JSHSHIR" className="w-full rounded-xl border border-line bg-white py-2.5 pl-10 pr-3 outline-none focus:border-primary-400"/></div>
        <select value={userId} onChange={(e)=>setUserId(e.target.value)} className="mt-2 w-full rounded-xl border border-line bg-white px-3 py-2.5"><option value="">Bemorni tanlang</option>{patients.map((p)=><option key={p.id} value={p.id}>{p.firstName} {p.lastName} — {p.phone}</option>)}</select>
      </div>
      <div><label className="text-sm font-semibold">Tashxis</label><textarea value={diagnosis} onChange={(e)=>setDiagnosis(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-line p-3 outline-none focus:border-primary-400" placeholder="Tashxisni yozing"/></div>
      <div className="space-y-3"><div className="flex items-center justify-between"><label className="text-sm font-semibold">Dorilar</label><button onClick={()=>setMedications((v)=>[...v,emptyMedicine()])} className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700"><Plus className="h-4 w-4"/> Dori qo‘shish</button></div>
        {medications.map((m,i)=><div key={i} className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-2"><input value={m.name} onChange={(e)=>updateMedicine(i,"name",e.target.value)} placeholder="Dori nomi" className="rounded-lg border p-2"/><input value={m.dosage} onChange={(e)=>updateMedicine(i,"dosage",e.target.value)} placeholder="Dozasi" className="rounded-lg border p-2"/><input value={m.frequency} onChange={(e)=>updateMedicine(i,"frequency",e.target.value)} placeholder="Kuniga necha marta" className="rounded-lg border p-2"/><div className="flex gap-2"><input value={m.duration} onChange={(e)=>updateMedicine(i,"duration",e.target.value)} placeholder="Davomiyligi" className="min-w-0 flex-1 rounded-lg border p-2"/><button aria-label="Dorini o‘chirish" onClick={()=>setMedications((v)=>v.length===1?[emptyMedicine()]:v.filter((_,x)=>x!==i))} className="rounded-lg border px-3 text-red-500"><Trash2 className="h-4 w-4"/></button></div></div>)}
      </div>
      <div><label className="text-sm font-semibold">Qo‘shimcha tavsiya</label><textarea value={instructions} onChange={(e)=>setInstructions(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-line p-3"/></div>
      {message && <p className={`rounded-xl px-3 py-2 text-sm ${message.startsWith("Retsept")?"bg-emerald-50 text-emerald-700":"bg-red-50 text-red-600"}`}>{message}</p>}
      <button onClick={save} disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-400 px-4 py-3 font-bold text-black disabled:opacity-50"><Save className="h-5 w-5"/>{saving?"Saqlanmoqda...":"Saqlash va PDF yuborish"}</button>
    </section>
    <section><h3 className="mb-3 text-lg font-bold">Retseptlar tarixi</h3>{historyError ? <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{historyError}</p> : null}<div className="max-h-[760px] space-y-3 overflow-y-auto pr-1">{history.map((item)=><article key={item.id} className="rounded-2xl border border-line p-4"><div className="flex gap-3"><div className="rounded-xl bg-amber-50 p-2 text-amber-600"><FileText className="h-5 w-5"/></div><div className="min-w-0 flex-1"><b>{item.user?.firstName} {item.user?.lastName}</b><p className="text-xs text-ink-400">{new Date(item.createdAt).toLocaleString("uz-UZ")}</p><p className="mt-2 line-clamp-2 text-sm text-ink-600">{item.diagnosis}</p></div></div><button onClick={()=>print(item.id)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 py-2 text-sm font-semibold"><Printer className="h-4 w-4"/> PDF / Printer</button></article>)}{!historyError&&!history.length&&<p className="rounded-2xl bg-ink-50 py-10 text-center text-sm text-ink-300">Hali retsept yozilmagan</p>}</div></section>
  </div>;
}
