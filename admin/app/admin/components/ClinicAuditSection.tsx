"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { getClinicAudit } from "../../../lib/api";

export default function ClinicAuditSection() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => { getClinicAudit().then((response) => setRows(response.data || [])).catch((error) => toast.error(error?.response?.data?.message || "Audit jurnali yuklanmadi")); }, []);
  const visible = useMemo(() => { const value = query.trim().toLowerCase(); return (rows || []).filter((item) => !value || `${item.actorName} ${item.actorRole} ${item.action} ${item.summary} ${item.ipAddress || ""}`.toLowerCase().includes(value)); }, [query, rows]);
  return <section className="space-y-5"><div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-400"><ShieldCheck className="h-5 w-5"/></span><div><h3 className="text-2xl font-bold">Audit jurnali</h3><p className="text-sm text-ink-400">Klinika xodimlarining kirishlari va muhim amallari.</p></div></div><label className="flex h-12 items-center gap-2 rounded-2xl border bg-white px-4 lg:w-96"><Search className="h-4 w-4 text-ink-300"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Xodim, amal yoki IP..." className="w-full bg-transparent text-sm outline-none"/></label></div><div className="overflow-x-auto rounded-2xl border bg-white"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-ink-50 text-xs text-ink-400"><tr>{["Sana", "Xodim", "Rol", "Amal", "Tafsilot", "IP"].map((title) => <th key={title} className="px-5 py-4">{title}</th>)}</tr></thead><tbody className="divide-y">{visible.map((item) => <tr key={item.id}><td className="whitespace-nowrap px-5 py-4 text-ink-400">{new Date(item.createdAt).toLocaleString("uz-UZ")}</td><td className="px-5 py-4 font-bold">{item.actorName}</td><td className="px-5 py-4 text-ink-400">{item.actorRole}</td><td className="px-5 py-4"><span className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">{item.action}</span></td><td className="px-5 py-4 text-ink-500">{item.summary}</td><td className="px-5 py-4 font-mono text-xs text-ink-300">{item.ipAddress || "—"}</td></tr>)}</tbody></table>{rows && !visible.length ? <p className="p-12 text-center text-sm text-ink-300">Audit yozuvlari topilmadi.</p> : null}{!rows ? <p className="p-12 text-center text-sm text-ink-300">Yuklanmoqda...</p> : null}</div></section>;
}
