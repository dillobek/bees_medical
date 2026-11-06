"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Clock3, HousePlus, MapPin, Phone, Search, UserRound, X } from "lucide-react";
import toast from "react-hot-toast";
import { getClinicHomeVisits, updateClinicHomeVisit } from "../../../lib/api";

type Filter = "ALL" | "NEW" | "ACCEPTED" | "REJECTED";
const acceptedStatuses = new Set(["CONFIRMED", "ON_THE_WAY", "COMPLETED"]);
const statusLabels: Record<string, string> = { NEW: "Yangi", CONFIRMED: "Qabul qilindi", ON_THE_WAY: "Yo'lda", COMPLETED: "Bajarildi", CANCELLED: "Rad etildi" };
const statusStyles: Record<string, string> = { NEW: "bg-amber-50 text-amber-700 ring-amber-200", CONFIRMED: "bg-blue-50 text-blue-700 ring-blue-200", ON_THE_WAY: "bg-violet-50 text-violet-700 ring-violet-200", COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-200", CANCELLED: "bg-red-50 text-red-600 ring-red-200" };

export default function HomeVisitsSection() {
  const [requests, setRequests] = useState<any[]>([]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try { setRequests((await getClinicHomeVisits()).data || []); }
    catch (error: any) { if (!quiet) toast.error(error?.response?.data?.message || "Uyga chaqiruvlar yuklanmadi"); }
    finally { if (!quiet) setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  const counts = useMemo(() => requests.reduce((result, item) => {
    result.ALL += 1;
    if (item.status === "NEW") result.NEW += 1;
    else if (item.status === "CANCELLED") result.REJECTED += 1;
    else if (acceptedStatuses.has(item.status)) result.ACCEPTED += 1;
    return result;
  }, { ALL: 0, NEW: 0, ACCEPTED: 0, REJECTED: 0 } as Record<Filter, number>), [requests]);

  const visibleRequests = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("uz");
    return requests.filter((item) => {
      const statusMatches = filter === "ALL" || (filter === "NEW" && item.status === "NEW") || (filter === "REJECTED" && item.status === "CANCELLED") || (filter === "ACCEPTED" && acceptedStatuses.has(item.status));
      if (!statusMatches) return false;
      if (!query) return true;
      return [item.user?.firstName, item.user?.lastName, item.user?.phone, item.address, item.service].filter(Boolean).join(" ").toLocaleLowerCase("uz").includes(query);
    });
  }, [filter, requests, search]);

  const updateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    try {
      await updateClinicHomeVisit(id, { status });
      setRequests((current) => current.map((item) => item.id === id ? { ...item, status } : item));
      toast.success(status === "CANCELLED" ? "So'rov rad etildi" : "So'rov holati yangilandi");
    } catch (error: any) { toast.error(error?.response?.data?.message || "So'rov yangilanmadi"); }
    finally { setUpdatingId(null); }
  };

  const filters: Array<{ key: Filter; label: string }> = [{ key: "ALL", label: "Barchasi" }, { key: "NEW", label: "Yangilar" }, { key: "ACCEPTED", label: "Qabul qilinganlar" }, { key: "REJECTED", label: "Rad etilganlar" }];

  return <section className="space-y-5">
    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-400"><HousePlus className="h-5 w-5" /></span><div><h3 className="text-2xl font-bold">Uyga chaqiruvlar</h3><p className="text-sm text-ink-400">Hamshira chaqirish so'rovlarini qabul qiling va kuzating.</p></div></div>
      <label className="flex h-12 w-full items-center gap-2 rounded-2xl border border-line bg-white px-4 lg:w-[360px]"><Search className="h-4 w-4 text-ink-300"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Bemor, telefon yoki manzil..." className="w-full bg-transparent text-sm outline-none"/></label>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{filters.map((item) => <button key={item.key} onClick={() => setFilter(item.key)} className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${filter === item.key ? "border-amber-300 bg-amber-50 shadow-sm" : "border-line bg-white hover:border-amber-200"}`}><span className="text-sm font-bold text-ink-600">{item.label}</span><span className={`grid h-8 min-w-8 place-items-center rounded-xl px-2 text-sm font-bold ${filter === item.key ? "bg-primary-400 text-ink-950" : "bg-ink-100/70 text-ink-400"}`}>{counts[item.key]}</span></button>)}</div>
    <div className="space-y-3">
      {loading ? <div className="rounded-2xl border border-line bg-white p-12 text-center text-sm text-ink-300">So'rovlar yuklanmoqda...</div> : visibleRequests.map((item) => {
        const fullName = [item.user?.firstName, item.user?.lastName].filter(Boolean).join(" ") || "Noma'lum bemor";
        return <article key={item.id} className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-100"><div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="text-base font-bold">{fullName}</h4><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${statusStyles[item.status] || "bg-ink-50 text-ink-500 ring-line"}`}>{statusLabels[item.status] || item.status}</span></div><p className="mt-1 text-sm font-semibold text-ink-600">{item.service || "Uyga hamshira xizmati"}</p><div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-400"><span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5"/>{item.user?.phone || "Telefon yo'q"}</span><span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5"/>{item.address}</span><span className="flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5"/>{item.preferredAt ? new Date(item.preferredAt).toLocaleString("uz-UZ") : "Vaqt kelishiladi"}</span></div>{item.note ? <p className="mt-3 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-500">Izoh: {item.note}</p> : null}</div><div className="flex shrink-0 flex-wrap gap-2">{item.status === "NEW" ? <><button disabled={updatingId === item.id} onClick={() => void updateStatus(item.id, "CONFIRMED")} className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Check className="h-4 w-4"/>Qabul qilish</button><button disabled={updatingId === item.id} onClick={() => void updateStatus(item.id, "CANCELLED")} className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 disabled:opacity-50"><X className="h-4 w-4"/>Rad etish</button></> : null}{item.status === "CONFIRMED" ? <button disabled={updatingId === item.id} onClick={() => void updateStatus(item.id, "ON_THE_WAY")} className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Yo'lga chiqdi</button> : null}{item.status === "ON_THE_WAY" ? <button disabled={updatingId === item.id} onClick={() => void updateStatus(item.id, "COMPLETED")} className="rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Bajarildi</button> : null}</div></div></article>;
      })}
      {!loading && !visibleRequests.length ? <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-14 text-center"><UserRound className="mx-auto h-9 w-9 text-ink-200"/><p className="mt-3 text-sm font-semibold text-ink-400">Bu bo'limda so'rovlar topilmadi.</p></div> : null}
    </div>
  </section>;
}
