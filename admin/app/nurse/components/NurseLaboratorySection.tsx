"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileImage, FileText, FlaskConical, Search, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { getNurseClinicPatients, getNurseMedicalDocuments, uploadNurseMedicalDocument } from "../../../lib/api";

const typeLabels: Record<string, string> = {
  LAB_RESULT: "Analiz javobi",
  XRAY: "Rentgen",
  ULTRASOUND: "UZI",
  OTHER: "Boshqa tibbiy hujjat",
};

const emptyForm = { userId: "", type: "LAB_RESULT", title: "", description: "", file: null as File | null };

export default function NurseLaboratorySection() {
  const [patients, setPatients] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [patientsResponse, documentsResponse] = await Promise.all([
        getNurseClinicPatients(),
        getNurseMedicalDocuments(),
      ]);
      setPatients(patientsResponse.data || []);
      setDocuments(documentsResponse.data || []);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Laboratoriya ma’lumotlari yuklanmadi");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visibleDocuments = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return documents;
    return documents.filter((item) => `${item.title || ""} ${item.user?.firstName || ""} ${item.user?.lastName || ""} ${item.user?.phone || ""} ${item.user?.pnfl || ""}`.toLowerCase().includes(normalized));
  }, [documents, query]);

  const upload = async () => {
    if (!form.userId || !form.title.trim() || !form.file) return toast.error("Bemor, natija nomi va faylni kiriting");
    setSaving(true);
    try {
      const payload = new FormData();
      payload.append("userId", form.userId);
      payload.append("type", form.type);
      payload.append("title", form.title.trim());
      if (form.description.trim()) payload.append("description", form.description.trim());
      payload.append("file", form.file);
      const response = await uploadNurseMedicalDocument(payload);
      setDocuments((current) => [response.data, ...current]);
      setForm(emptyForm);
      toast.success("Natija bemorning tibbiy tarixiga saqlandi va bot orqali xabar yuborildi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Natija saqlanmadi");
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100";

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-amber-200 bg-amber-50/60 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-400 text-slate-950"><FlaskConical className="h-6 w-6" /></span>
          <div><h2 className="text-xl font-black text-slate-950">Laboratoriya natijasini kiritish</h2><p className="mt-1 text-sm leading-6 text-slate-600">Bemorni tanlang va PDF yoki rasm faylini uning kasallik tarixiga biriktiring.</p></div>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <label className="text-xs font-bold text-slate-700">Bemor *<select value={form.userId} onChange={(event) => setForm((current) => ({ ...current, userId: event.target.value }))} className={`${inputClass} mt-1.5`}><option value="">Bemorni tanlang</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.firstName} {patient.lastName} · {patient.phone}{patient.pnfl ? ` · ${patient.pnfl}` : ""}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Natija turi *<select value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} className={`${inputClass} mt-1.5`}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Natija nomi *<input value={form.title} maxLength={255} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className={`${inputClass} mt-1.5`} placeholder="Masalan: Umumiy qon tahlili" /></label>
          <label className="text-xs font-bold text-slate-700">Fayl *<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setForm((current) => ({ ...current, file: event.target.files?.[0] || null }))} className={`${inputClass} mt-1.5 py-2.5 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-bold`} /></label>
          <label className="text-xs font-bold text-slate-700 md:col-span-2">Izoh<textarea value={form.description} maxLength={2000} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="mt-1.5 min-h-24 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100" placeholder="Natija bo‘yicha izoh (ixtiyoriy)" /></label>
        </div>
        <button type="button" disabled={saving || !form.userId || !form.title.trim() || !form.file} onClick={() => void upload()} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"><Upload className="h-4 w-4" />{saving ? "Yuklanmoqda..." : "Natijani saqlash"}</button>
      </section>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-4 sm:p-5"><div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-100"><Search className="h-4 w-4 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Bemor, telefon, JSHSHR yoki natija nomi" className="h-11 w-full text-sm outline-none" /></div></div>
        <div className="divide-y divide-slate-100">
          {loading ? <p className="py-12 text-center text-sm text-slate-400">Yuklanmoqda...</p> : visibleDocuments.map((document) => <article key={document.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">{document.type === "XRAY" ? <FileImage className="h-5 w-5" /> : <FileText className="h-5 w-5" />}</span><div className="min-w-0 flex-1"><h3 className="truncate font-black text-slate-900">{document.title}</h3><p className="mt-1 text-xs text-slate-500">{document.user?.firstName} {document.user?.lastName} · {typeLabels[document.type] || document.type} · {new Date(document.createdAt).toLocaleDateString("uz-UZ")}</p></div><a href={document.fileUrl} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-950 px-4 py-2.5 text-center text-sm font-bold text-white">Ochish</a></article>)}
          {!loading && !visibleDocuments.length ? <p className="py-12 text-center text-sm text-slate-400">Laboratoriya natijalari topilmadi</p> : null}
        </div>
      </section>
    </div>
  );
}
