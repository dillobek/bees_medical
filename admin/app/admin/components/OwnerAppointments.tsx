"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, CalendarCheck, CheckCircle2, Clock, CreditCard, DoorOpen, Phone, Plus, RefreshCw, Stethoscope } from "lucide-react";
import toast from "react-hot-toast";
import { crmCheckInQueue, crmCreatePatient, crmCreateQueue, crmPayQueue, crmSearchPatients, getCrmDoctors, getCrmQueue } from "../../../lib/api";
import { useAuthStore } from "../../../lib/store";
import { getErrorMsg } from "../lib/helpers";
import OfflineQueueModal from "./OfflineQueueModal";

type QueueMode = "ALL" | "ONLINE" | "OFFLINE";

export default function OwnerAppointments({ clinicId, mode = "ALL" }: { clinicId: string; mode?: QueueMode }) {
  const { adminRole } = useAuthStore();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [queueType, setQueueType] = useState(mode === "OFFLINE" ? "OFFLINE" : "all");
  const [status, setStatus] = useState("all");
  const [doctor, setDoctor] = useState("all");
  const [paying, setPaying] = useState<string>();
  const [checkingIn, setCheckingIn] = useState<string>();
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [patientQuery, setPatientQuery] = useState("");
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>();
  const [doctorsList, setDoctorsList] = useState<any[]>([]);
  const [offlineForm, setOfflineForm] = useState({ doctorId: "", startTime: new Date().toTimeString().slice(0,5), visitType: "FIRST", finalPrice: "", referralNote: "", paymentMethod: "CASH" });
  const [creatingOffline, setCreatingOffline] = useState(false);
  const [familyGroupId, setFamilyGroupId] = useState("");
  const [familyCount, setFamilyCount] = useState(0);
  const [newPatient, setNewPatient] = useState({ firstName: "", lastName: "", phone: "+998", pnfl: "", birthDate: "", passportSeries: "" });
  const canPay = ["CLINIC_OWNER", "CLINIC_ADMIN", "DIRECTOR", "CASHIER"].includes(adminRole || "");
  const canCheckIn = ["CLINIC_OWNER", "CLINIC_ADMIN", "DIRECTOR", "RECEPTIONIST", "NURSE"].includes(adminRole || "");

  const load = useCallback(async (silent = false) => {
    try { setRows((await getCrmQueue()).data || []); }
    catch { if (!silent) toast.error("Navbatlar yuklanmadi"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); const timer = setInterval(() => void load(true), 5000); return () => clearInterval(timer); }, [load]);
  useEffect(() => { setQueueType(mode === "OFFLINE" ? "OFFLINE" : "all"); }, [mode]);
  useEffect(() => { if (offlineOpen && !doctorsList.length) getCrmDoctors().then(({data})=>setDoctorsList(data || [])).catch((error)=>toast.error(getErrorMsg(error), { id: "crm-doctors-load" })); }, [doctorsList.length, offlineOpen]);

  const doctors = useMemo(() => Array.from(new Map(rows.map((row) => [row.doctorId, row.doctor])).values()), [rows]);
  const queueCounts = useMemo(() => rows.reduce((counts, row) => {
    counts.all += 1;
    if (row.bookingSource === "OFFLINE") counts.OFFLINE += 1;
    if (row.bookingSource === "ONLINE" && row.paymentStatus === "PAID") counts.ONLINE_PAID += 1;
    if (row.bookingSource === "ONLINE" && row.paymentStatus !== "PAID") counts.ONLINE_UNPAID += 1;
    if (row.bookingSource === "ONLINE" && row.paymentStatus === "PAID" && row.visitType === "FOLLOW_UP") counts.ONLINE_PAID_FOLLOW_UP += 1;
    if (row.bookingSource === "ONLINE" && row.paymentStatus !== "PAID" && row.visitType === "FOLLOW_UP") counts.ONLINE_UNPAID_FOLLOW_UP += 1;
    return counts;
  }, { all: 0, ONLINE_PAID: 0, ONLINE_UNPAID: 0, ONLINE_PAID_FOLLOW_UP: 0, ONLINE_UNPAID_FOLLOW_UP: 0, OFFLINE: 0 }), [rows]);
  const visible = useMemo(() => rows.filter((row) => {
    const matchesMode = mode === "ALL" || (mode === "ONLINE" ? row.bookingSource === "ONLINE" : row.bookingSource === "OFFLINE");
    const matchesQueueType = queueType === "all"
      || (queueType === "OFFLINE" && row.bookingSource === "OFFLINE")
      || (queueType === "ONLINE_PAID" && row.bookingSource === "ONLINE" && row.paymentStatus === "PAID")
      || (queueType === "ONLINE_UNPAID" && row.bookingSource === "ONLINE" && row.paymentStatus !== "PAID");
    const matchesStatus = status === "all" || (status === "ARRIVED" ? !!row.checkedInAt : row.status === status);
    return matchesMode && matchesQueueType && matchesStatus && (doctor === "all" || row.doctorId === doctor);
  }), [doctor, mode, queueType, rows, status]);
  const pay = async (row: any, requestedMethod?: "CASH" | "CARD") => { const method = requestedMethod || (row.paymentMethod === "CARD" ? "CARD" : row.paymentMethod === "CASH" ? "CASH" : window.confirm("To‘lov karta orqali qilindimi?\nOK — Karta, Bekor — Naqd") ? "CARD" : "CASH"); setPaying(row.id); try { await crmPayQueue(row.id, { amount: row.finalPrice ?? row.doctor?.price ?? 0, method }); toast.success(`${method === "CARD" ? "Karta" : "Naqd"} to‘lovi tasdiqlandi`); await load(true); } catch (e) { toast.error(getErrorMsg(e)); } finally { setPaying(undefined); } };
  const checkIn = async (row: any) => { setCheckingIn(row.id); try { await crmCheckInQueue(row.id); toast.success("Bemor klinikaga keldi deb belgilandi", { id: "queue-check-in" }); await load(true); } catch (e) { toast.error(getErrorMsg(e), { id: "queue-check-in" }); } finally { setCheckingIn(undefined); } };
  const searchPatient = async () => { if (offlineForm.visitType === "FOLLOW_UP" && !/^\d{14}$/.test(patientQuery.trim())) return toast.error("Qayta ko‘ruv uchun 14 xonali JSHSHR kiriting"); if (patientQuery.trim().length < 2) return toast.error("JSHSHR kiriting"); try { setPatients((await crmSearchPatients(patientQuery.trim())).data || []); setSelectedPatient(undefined); } catch (e) { toast.error(getErrorMsg(e)); } };
  const createPatient = async () => { if (!newPatient.firstName.trim() || !newPatient.lastName.trim() || newPatient.phone.length < 12 || !/^\d{14}$/.test(newPatient.pnfl) || !newPatient.birthDate) return toast.error("F.I.O, tug‘ilgan sana, telefon va 14 xonali JSHSHR majburiy"); try { const {data}=await crmCreatePatient(newPatient); setSelectedPatient({...data,appointments:[],medicalDocuments:[]}); setPatients([data]); toast.success("Yangi bemor yaratildi"); } catch(e) { toast.error(getErrorMsg(e)); } };
  const createOffline = async () => { if (!selectedPatient || !offlineForm.doctorId || !offlineForm.startTime) return toast.error("Bemor, shifokor va vaqtni tanlang"); const manualPrice = offlineForm.finalPrice === "" ? undefined : Number(offlineForm.finalPrice); if (manualPrice !== undefined && (!Number.isInteger(manualPrice) || manualPrice < 0)) return toast.error("Narx manfiy bo‘lmagan butun son bo‘lishi kerak"); setCreatingOffline(true); try { const { data } = await crmCreateQueue({ userId: selectedPatient.id, doctorId: offlineForm.doctorId, date: new Date().toISOString().slice(0,10), startTime: offlineForm.startTime, visitType: offlineForm.visitType, paymentMethod: offlineForm.paymentMethod, referralNote: offlineForm.referralNote, ...(manualPrice !== undefined ? { finalPrice: manualPrice } : {}), ...(familyGroupId ? { familyGroupId } : {}) }); const count = Number(data?.familySummary?._count?.id || 0); const total = Number(data?.familySummary?._sum?.finalPrice || 0); if (familyGroupId) { setFamilyCount(count); toast.success(count >= 2 ? `Oilaviy chegirma qo‘llandi. Jami: ${total.toLocaleString("uz-UZ")} so‘m` : "Birinchi oila a’zosi saqlandi. Endi ikkinchi bemorni qo‘shing"); setPatientQuery(""); setPatients([]); setSelectedPatient(undefined); setNewPatient({ firstName: "", lastName: "", phone: "+998", pnfl: "", birthDate: "", passportSeries: "" }); setOfflineForm((current) => ({ ...current, doctorId: "", startTime: new Date().toTimeString().slice(0,5), finalPrice: "", referralNote: "" })); } else { toast.success("Offline qabul saqlandi"); setOfflineOpen(false); setPatientQuery(""); setPatients([]); setSelectedPatient(undefined); setOfflineForm((current) => ({ ...current, finalPrice: "" })); } await load(true); } catch(e) { toast.error(getErrorMsg(e)); } finally { setCreatingOffline(false); } };

  if (loading) return <p className="py-10 text-center text-ink-300">Yuklanmoqda...</p>;
  return <div className="space-y-4">
    <div className={`grid gap-3 sm:grid-cols-2 ${mode === "ALL" ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {([
        ...(mode !== "OFFLINE" ? [{ value: "all", label: mode === "ONLINE" ? "Barcha online qabullar" : "Barcha navbatlar", sub: "Tanlangan kun bo‘yicha", count: mode === "ONLINE" ? queueCounts.ONLINE_PAID + queueCounts.ONLINE_UNPAID : queueCounts.all, dot: "bg-ink-800" }] : []),
        ...(mode !== "OFFLINE" ? [
          { value: "ONLINE_PAID", label: "Online · to‘langan", sub: `${queueCounts.ONLINE_PAID - queueCounts.ONLINE_PAID_FOLLOW_UP} birinchi, ${queueCounts.ONLINE_PAID_FOLLOW_UP} qayta ko‘ruv`, count: queueCounts.ONLINE_PAID, dot: "bg-positive-600" },
          { value: "ONLINE_UNPAID", label: "Online · to‘lanmagan", sub: `${queueCounts.ONLINE_UNPAID - queueCounts.ONLINE_UNPAID_FOLLOW_UP} birinchi, ${queueCounts.ONLINE_UNPAID_FOLLOW_UP} qayta ko‘ruv`, count: queueCounts.ONLINE_UNPAID, dot: "bg-primary-400" },
        ] : []),
        ...(mode !== "ONLINE" ? [{ value: "OFFLINE", label: "Offline qabullar", sub: "Klinikaga o‘zi kelganlar", count: queueCounts.OFFLINE, dot: "bg-violet-500" }] : []),
      ] as { value: string; label: string; sub: string; count: number; dot: string }[]).map((card) => {
        const active = queueType === card.value;
        return <button key={card.value} onClick={() => setQueueType(card.value)} aria-pressed={active} className={`rounded-2xl border bg-white p-4 text-left transition ${active ? "border-primary-400 bg-primary-50/50 ring-1 ring-primary-400" : "border-line hover:border-primary-200"}`}>
          <span className="flex items-center gap-2 text-sm font-semibold text-ink-700"><span className={`h-2 w-2 rounded-full ${card.dot}`} />{card.label}</span>
          <span className="mt-2 block text-2xl font-bold tabular-nums text-ink-900">{card.count}</span>
          <span className="mt-1 block text-xs text-ink-400">{card.sub}</span>
        </button>;
      })}
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-xs font-semibold text-ink-500">Qabul holati<select value={status} onChange={(e)=>setStatus(e.target.value)} className="input mt-1"><option value="all">Barcha holatlar</option><option value="ARRIVED">Klinikaga kelgan</option><option value="PENDING">Tasdiqlash kutilmoqda</option><option value="ACCEPTED">Qabulga tayyor</option><option value="COMPLETED">Yakunlangan</option><option value="CANCELLED">Bekor qilingan</option><option value="NO_SHOW">Qabulga kelmagan</option></select></label>
      <label className="min-w-56 text-xs font-semibold text-ink-500">Shifokor<select value={doctor} onChange={(e)=>setDoctor(e.target.value)} className="input mt-1"><option value="all">Barcha shifokorlar</option>{doctors.map((item:any)=><option key={item.id} value={item.id}>{item.firstName} {item.lastName}</option>)}</select></label>
      <button onClick={()=>void load()} className="mb-0.5 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold"><RefreshCw className="h-4 w-4" />Yangilash</button><span className="ml-auto pb-2 text-sm text-ink-400">Jami: <b>{visible.length}</b></span>
      {canCheckIn && mode !== "ONLINE" ? <button onClick={()=>setOfflineOpen(true)} className="flex items-center gap-2 rounded-xl bg-primary-400 px-4 py-2.5 text-sm font-bold text-ink-950 hover:bg-primary-500"><Plus className="h-4 w-4"/>Offline bemorni qo‘shish</button> : null}
    </div>
    <div className="space-y-2">{visible.map((row) => {
      const paid = row.paymentStatus === "PAID"; const arrived = !!row.checkedInAt;
      const closed = ["CANCELLED", "COMPLETED"].includes(row.status);
      const paymentClosed = closed || row.status === "NO_SHOW";
      return <article key={row.id} className={`rounded-2xl border bg-white p-4 ${closed ? "border-line opacity-75" : arrived && paid ? "border-emerald-200" : arrived ? "border-blue-200" : "border-amber-200"}`}><div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center"><div><div className="flex flex-wrap items-center gap-2"><b>{row.user?.firstName || row.patientName} {row.user?.lastName || ""}</b><span className="text-xs text-ink-300"><Phone className="mr-1 inline h-3 w-3" />{row.user?.phone || row.patientPhone}</span><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${row.bookingSource === "OFFLINE" ? "bg-violet-50 text-violet-700" : "bg-cyan-50 text-cyan-700"}`}>{row.bookingSource === "OFFLINE" ? "OFFLINE" : "ONLINE"}</span><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${arrived ? "bg-blue-50 text-blue-700" : "bg-ink-100/70 text-ink-400"}`}>{arrived ? "KLINIKAGA KELDI" : "HALI KELMADI"}</span><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${paid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{paid ? "TO‘LOV TASDIQLANGAN" : "TO‘LOV KUTILMOQDA"}</span><span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-800">{row.visitType === "FOLLOW_UP" ? "QAYTA KO‘RUV" : "BIRINCHI KO‘RUV"}</span>{row.discountPercent ? <span className="rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-700">OILAVIY −{row.discountPercent}%</span> : null}{row.patientPnfl ? <span className="rounded-full bg-ink-100/70 px-2 py-1 font-mono text-[11px] text-ink-500">JSHSHR: {row.patientPnfl}</span> : null}</div><div className="mt-2 flex flex-wrap gap-3 text-sm text-ink-400"><span><Stethoscope className="mr-1 inline h-4 w-4" />{row.doctor?.firstName} {row.doctor?.lastName} · {row.doctor?.specialty?.nameUz}</span><span><CalendarCheck className="mr-1 inline h-4 w-4" />{new Date(row.date).toLocaleDateString("uz-UZ")}</span><span><Clock className="mr-1 inline h-4 w-4" />{row.startTime}—{row.endTime}</span>{arrived ? <span className="font-semibold text-blue-600"><CheckCircle2 className="mr-1 inline h-4 w-4" />{new Date(row.checkedInAt).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })} da keldi</span> : null}</div>{row.referralNote ? <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700"><b>Yo‘llanma:</b> {row.referralNote}</p> : null}</div><div className="flex flex-wrap items-center gap-2">{row.discountPercent && row.basePrice ? <span className="text-sm text-ink-300 line-through">{row.basePrice.toLocaleString()} so‘m</span> : null}<span className="mr-1 whitespace-nowrap text-lg font-bold text-ink-800"><Banknote className="mr-1 inline h-5 w-5 text-emerald-500" />{(row.finalPrice ?? row.doctor?.price ?? 0).toLocaleString()} so‘m</span>{closed ? <span className={`rounded-xl px-3 py-2 text-xs font-bold ${row.status === "CANCELLED" ? "bg-red-50 text-red-700" : "bg-ink-100/70 text-ink-500"}`}>{row.status === "CANCELLED" ? "BEKOR QILINGAN" : "YAKUNLANGAN"}</span> : null}{!arrived && !closed && canCheckIn ? <button disabled={checkingIn === row.id} onClick={()=>void checkIn(row)} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"><DoorOpen className="h-4 w-4" />{checkingIn === row.id ? "Belgilanmoqda..." : "Bemor keldi"}</button> : null}{!paid && !paymentClosed && canPay ? <button disabled={paying === row.id} onClick={()=>void pay(row)} className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-50"><CreditCard className="h-4 w-4" />{paying === row.id ? "Tasdiqlanmoqda..." : "To‘lovni tasdiqlash"}</button> : null}</div></div></article>;
    })}{!visible.length ? <div className="rounded-2xl border border-dashed py-14 text-center text-sm text-ink-300">Navbatlar topilmadi</div> : null}</div>
    {offlineOpen ? <OfflineQueueModal onClose={()=>setOfflineOpen(false)} patientQuery={patientQuery} setPatientQuery={setPatientQuery} searchPatient={searchPatient} patients={patients} selectedPatient={selectedPatient} setSelectedPatient={setSelectedPatient} newPatient={newPatient} setNewPatient={setNewPatient} createPatient={createPatient} doctors={doctorsList} form={offlineForm} setForm={setOfflineForm} createQueue={createOffline} creating={creatingOffline} familyGroupId={familyGroupId} familyCount={familyCount} startFamily={()=>{setFamilyGroupId(crypto.randomUUID());setFamilyCount(0);}} stopFamily={()=>{setFamilyGroupId("");setFamilyCount(0);}} /> : null}
  </div>;
}
