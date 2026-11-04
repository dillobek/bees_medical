"use client";

import { useState } from "react";
import { FileText, History, Search, Stethoscope } from "lucide-react";
import toast from "react-hot-toast";
import { searchDoctorMedicalHistory } from "../../../lib/api";

export default function MedicalHistoryTab({ doctor }: { doctor: any }) {
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const search = async () => {
    if (query.trim().length < 2) return toast.error("JSHSHR yoki bemor ismini kiriting");
    setLoading(true);
    try {
      const { data } = await searchDoctorMedicalHistory(doctor.id, query.trim());
      setGroups(Array.isArray(data) ? data : []);
      if (!data?.length) toast.error("Kasallik tarixi topilmadi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Qidirishda xatolik");
    } finally { setLoading(false); }
  };

  return <div>
    <div className="flex flex-col gap-3 sm:flex-row">
      <label className="flex flex-1 items-center gap-2 rounded-2xl border border-line px-4 focus-within:border-primary-400"><Search className="h-5 w-5 text-ink-300"/><input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&void search()} className="w-full py-3.5 outline-none" placeholder="JSHSHR yoki bemor F.I.O bo‘yicha qidirish"/></label>
      <button onClick={()=>void search()} disabled={loading} className="rounded-2xl bg-primary-400 px-6 py-3 font-bold text-ink-950 disabled:opacity-50">{loading?"Qidirilmoqda...":"Qidirish"}</button>
    </div>
    <p className="mt-3 text-xs text-ink-400">Natijada Bee&apos;s Medical tizimidagi barcha klinika va shifokorlarda yozilgan tashxis, tavsiya va retseptlar sana bo‘yicha chiqadi.</p>
    <div className="mt-5 space-y-4">{groups.map(group=><section key={group.key} className="overflow-hidden rounded-2xl border border-line bg-white"><header className="border-b bg-ink-50 p-5"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-100 text-amber-700"><History className="h-5 w-5"/></span><div><h3 className="font-bold text-ink-900">{group.name}</h3><p className="text-xs text-ink-400">JSHSHR: <span className="font-mono">{group.pnfl||"—"}</span> · {group.phone||"Telefon yo‘q"}</p></div></div></header><div className="divide-y">{group.visits.map((visit:any)=><article key={visit.id} className="p-5"><div className="flex flex-wrap items-center justify-between gap-2"><b className="flex items-center gap-2"><Stethoscope className="h-4 w-4 text-amber-600"/>Dr. {visit.doctor?.firstName} {visit.doctor?.lastName}</b><span className="text-xs text-ink-400">{new Date(visit.date).toLocaleDateString("uz-UZ")} · {visit.doctor?.clinic?.nameUz}</span></div><div className="mt-3 rounded-2xl bg-amber-50 p-4"><p className="text-xs font-bold tracking-wide text-amber-700">Tashxis</p><p className="mt-1 font-semibold text-ink-900">{visit.diagnosis?.description||"Tashxis yozilmagan"}</p>{visit.diagnosis?.prescription?<p className="mt-2 whitespace-pre-line text-sm text-ink-500"><b>Tavsiya:</b> {visit.diagnosis.prescription}</p>:null}</div>{visit.prescriptions?.map((rx:any)=><div key={rx.id} className="mt-3 rounded-2xl border p-4"><p className="flex items-center gap-2 text-sm font-bold"><FileText className="h-4 w-4 text-amber-600"/>Retsept {rx.code}</p><p className="mt-2 text-sm text-ink-500">{rx.instructions||"Qo‘shimcha tavsiya yo‘q"}</p></div>)}</article>)}</div></section>)}{!groups.length&&!loading?<div className="rounded-2xl border border-dashed py-16 text-center text-sm text-ink-300">Bemor JSHSHR yoki F.I.O sini kiriting</div>:null}</div>
  </div>;
}
