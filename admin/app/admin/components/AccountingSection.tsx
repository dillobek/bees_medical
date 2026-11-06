"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Calculator, RefreshCw, Stethoscope, WalletCards } from "lucide-react";
import { getClinicAccounting } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";

const money = (value: number) => `${Math.round(value || 0).toLocaleString("uz-UZ")} so‘m`;

export default function AccountingSection({ clinicId: _clinicId }: { clinicId: string }) {
  const [data, setData] = useState<any>();
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { setData((await getClinicAccounting()).data); setError(""); } catch (e) { setError(getErrorMsg(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const doctors = data?.doctors || [];
  if (error) return <div className="crm-panel p-10 text-center text-red-500">{error}</div>;
  if (!data) return <div className="crm-panel p-16 text-center text-sm text-ink-300">Hisobot yuklanmoqda...</div>;
  return <div className="space-y-5">
    <section className="rounded-2xl bg-ink-900 p-6 text-white"><div className="flex items-center justify-between"><div><p className="text-xs font-bold text-primary-600">Buxgalteriya</p><h2 className="mt-2 text-2xl font-bold">Klinika hisob-kitoblari</h2><p className="mt-1 text-sm text-ink-300">Faqat tasdiqlangan to‘lovlar asosida hisoblanadi.</p></div><button onClick={()=>void load()} className="rounded-xl border border-white/15 p-3"><RefreshCw className="h-5 w-5"/></button></div><div className="mt-6 grid gap-3 sm:grid-cols-3">{[["Jami tushum",money(data.totalRevenue),Banknote],["Shifokorlar ulushi",money(data.doctorTotal),Stethoscope],["Klinikada qoladi",money(data.clinicTotal),WalletCards]].map(([label,value,Icon]:any)=><article key={label} className="rounded-2xl bg-white/10 p-4"><Icon className="h-5 w-5 text-primary-600"/><p className="mt-4 text-xs text-ink-300">{label}</p><b className="text-xl">{value}</b></article>)}</div></section>
    <section className="crm-panel overflow-hidden"><div className="border-b p-5"><h3 className="crm-title"><Calculator className="h-5 w-5 text-amber-600"/>Shifokorlar hisoboti</h3><p className="crm-subtitle">Qabul tushumi va shifokor bilan kelishilgan ulush</p></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-ink-50 text-xs text-ink-300"><tr><th className="px-5 py-3">Shifokor</th><th>Qabullar</th><th>Jami tushum</th><th>Ulushi</th><th>Shifokor haqi</th><th>Klinika ulushi</th></tr></thead><tbody className="divide-y">{doctors.map((row:any)=><tr key={row.id}><td className="px-5 py-4"><b>{row.name}</b><p className="text-xs text-ink-300">{row.specialty}</p></td><td>{row.appointments}</td><td className="font-semibold">{money(row.revenue)}</td><td><span className="rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-800">{row.percent}%</span></td><td className="font-bold text-emerald-700">{money(row.doctorAmount)}</td><td className="font-semibold">{money(row.clinicAmount)}</td></tr>)}{!doctors.length&&<tr><td colSpan={6} className="p-12 text-center text-ink-300">Shifokorlar hisoboti yo‘q</td></tr>}</tbody></table></div></section>
  </div>;
}
