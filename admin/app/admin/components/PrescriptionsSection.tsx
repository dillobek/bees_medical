"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, FileText, Printer, Stethoscope } from "lucide-react";
import { getAdminPrescriptions } from "../../../lib/api";
import { Button, DataTable, PersonCell, Toolbar, formatDateTime } from "../../../components/panel/kit";
import { Card, EmptyState } from "../../../components/panel/ui";

const prescriptionCode = (token: string) => `RX-${String(token || "").replace(/-/g, "").slice(0, 12).toUpperCase()}`;

export default function PrescriptionsSection() {
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      getAdminPrescriptions(q).then(({ data }) => { setItems(data || []); setError(""); }).catch((reason) => { if (reason?.response?.status !== 401) setError(reason?.response?.data?.message || "Retseptlar arxivini yuklab bo‘lmadi"); }).finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  const doctors = useMemo(() => {
    const grouped = new Map<string, any>();
    items.forEach((item) => {
      const doctor = item.doctor;
      if (doctor?.id && !grouped.has(doctor.id)) grouped.set(doctor.id, { ...doctor, clinic: item.clinic, count: 0 });
      if (doctor?.id) grouped.get(doctor.id).count += 1;
    });
    return Array.from(grouped.values()).sort((a, b) => b.count - a.count);
  }, [items]);
  const selectedDoctor = doctors.find((d) => d.id === selectedDoctorId);
  const visible = selectedDoctorId ? items.filter((item) => item.doctorId === selectedDoctorId) : [];

  return (
    <div className="space-y-4">
      <Toolbar search={q} onSearch={setQ} placeholder="Bemor, shifokor yoki RX kodi"
        count={loading ? "Yuklanmoqda…" : `${items.length} ta retsept`}
        actions={selectedDoctor ? <Button variant="secondary" icon={ChevronLeft} onClick={() => setSelectedDoctorId(undefined)}>Shifokorlar ro‘yxati</Button> : undefined} />

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {!selectedDoctorId ? (
        loading && !items.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-2xl border border-line bg-surface" />)}</div>
        ) : doctors.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {doctors.map((doctor) => (
              <button key={doctor.id} onClick={() => setSelectedDoctorId(doctor.id)} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-primary-300">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800"><Stethoscope className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><b className="block truncate text-ink-900">{doctor.firstName} {doctor.lastName}</b><span className="block truncate text-xs text-ink-400">{doctor.specialty?.nameUz} · {doctor.clinic?.nameUz}</span></span>
                <span className="rounded-full bg-ink-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-ink-600">{doctor.count}</span>
              </button>
            ))}
          </div>
        ) : !error ? <Card><EmptyState icon={FileText} title="Retseptlar topilmadi" text={q ? "Boshqa so‘z bilan qidirib ko‘ring." : "Shifokorlar retsept yozganda shu yerda paydo bo‘ladi."} /></Card> : null
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-100 text-primary-800"><Stethoscope className="h-5 w-5" /></span>
            <div><p className="font-semibold text-ink-900">{selectedDoctor?.firstName} {selectedDoctor?.lastName}</p><p className="text-xs text-ink-400">{selectedDoctor?.specialty?.nameUz} · {selectedDoctor?.clinic?.nameUz} · {visible.length} ta retsept</p></div>
          </div>
          <DataTable rows={visible} rowKey={(x) => x.id} minWidth={860} empty={{ title: "Retsept yo‘q", icon: FileText }}
            columns={[
              { key: "code", header: "Kod", render: (x) => <code className="rounded-lg bg-ink-50 px-2 py-1 font-mono text-xs font-semibold text-ink-700">{prescriptionCode(x.publicToken)}</code> },
              { key: "patient", header: "Bemor", render: (x) => <PersonCell name={`${x.user?.firstName || ""} ${x.user?.lastName || ""}`.trim() || "—"} sub={x.user?.phone} /> },
              { key: "diagnosis", header: "Tashxis", render: (x) => <span className="line-clamp-2 max-w-xs">{x.diagnosis}</span> },
              { key: "date", header: "Sana", hideBelow: "md", render: (x) => <span className="whitespace-nowrap tabular-nums text-ink-500">{formatDateTime(x.createdAt)}</span> },
              { key: "pdf", header: <span className="sr-only">PDF</span>, align: "right", render: (x) => (
                <a href={`/api/doctor-panel/prescriptions/public/${x.publicToken}/pdf`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-[13px] font-semibold text-ink-700 hover:bg-ink-50"><Printer className="h-4 w-4" />PDF</a>
              ) },
            ]} />
        </>
      )}
    </div>
  );
}
