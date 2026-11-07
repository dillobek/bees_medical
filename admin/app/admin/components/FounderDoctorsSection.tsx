"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Stethoscope, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { deleteDoctor, getClinics, getDoctors, getSpecialties, setDoctorActive, updateDoctorPaidChat, updateDoctorPersonalSubscription } from "../../../lib/api";
import FounderDoctorForm from "./FounderDoctorForm";
import { getErrorMsg } from "../lib/helpers";
import { Badge, Button, DataTable, FilterSelect, IconButton, PersonCell, SummaryStrip, Toggle, Toolbar } from "../../../components/panel/kit";
import { formatNumber } from "../../../components/panel/ui";

export default function FounderDoctorsSection() {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [clinic, setClinic] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [status, setStatus] = useState<"" | "active" | "inactive" | "paid" | "pending">("");
  const [allClinics, setAllClinics] = useState<any[]>([]);
  const [allSpecialties, setAllSpecialties] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const load = async () => {
    try { const { data } = await getDoctors(); setList(data || []); } catch { toast.error("Shifokorlar yuklanmadi"); }
    setLoading(false);
  };
  useEffect(() => {
    void load();
    getClinics().then(({ data }) => setAllClinics(Array.isArray(data) ? data : [])).catch(() => undefined);
    getSpecialties().then(({ data }) => setAllSpecialties(Array.isArray(data) ? data : [])).catch(() => undefined);
  }, []);
  const openEdit = (doctor: any) => { setEditing(doctor); setFormOpen(true); };
  const openCreate = () => { setEditing(null); setFormOpen(true); };

  const remove = async (doctor: any) => {
    const fullName = `${doctor.firstName} ${doctor.lastName}`.trim();
    if (!window.confirm(`${fullName} shifokorini o‘chirmoqchimisiz?\n\nShifokor akkaunti va unga bog‘langan qabul ma’lumotlari ham o‘chadi.`)) return;
    try { await deleteDoctor(doctor.id); toast.success(`${fullName} o‘chirildi`); await load(); }
    catch (error) { toast.error(getErrorMsg(error)); }
  };
  const toggleActive = async (doctor: any) => {
    const next = doctor.isActive === false;
    try { await setDoctorActive(doctor.id, next); toast.success(next ? "Shifokor faollashtirildi" : "Shifokor faolsizlantirildi"); await load(); }
    catch (error) { toast.error(getErrorMsg(error)); }
  };
  const togglePaidChat = async (doctor: any) => {
    const enabled = !doctor.paidChatEnabled;
    try { await updateDoctorPaidChat(doctor.id, { enabled, ...(enabled && !doctor.paidChatPrice ? { price: 10000 } : {}) }); toast.success(enabled ? "Pullik chatga ruxsat berildi" : "Pullik chat ruxsati o‘chirildi"); await load(); }
    catch (error) { toast.error(getErrorMsg(error)); }
  };
  const togglePersonalSubscription = async (doctor: any) => {
    const enabled = !doctor.personalSubscriptionEnabled;
    try { await updateDoctorPersonalSubscription(doctor.id, { enabled, ...(enabled && !doctor.subscriptionPrice ? { price: 100000 } : {}) }); toast.success(enabled ? "Shaxsiy obuna faollashtirildi" : "Shaxsiy obuna o‘chirildi"); await load(); }
    catch (error) { toast.error(getErrorMsg(error)); }
  };

  const clinics = useMemo(() => Array.from(new Map(list.filter((d) => d.clinic).map((d) => [d.clinic.id || d.clinicId, d.clinic.nameUz])).entries()), [list]);
  const specialties = useMemo(() => Array.from(new Map(list.filter((d) => d.specialty).map((d) => [d.specialty.id || d.specialtyId, d.specialty.nameUz])).entries()), [list]);

  const filtered = list.filter((d: any) => {
    const q = search.trim().toLowerCase();
    if (q && !`${d.firstName} ${d.lastName} ${d.phone} ${d.specialty?.nameUz || ""}`.toLowerCase().includes(q)) return false;
    if (clinic && (d.clinic?.id || d.clinicId) !== clinic) return false;
    if (specialty && (d.specialty?.id || d.specialtyId) !== specialty) return false;
    if (status === "active" && d.isActive === false) return false;
    if (status === "inactive" && d.isActive !== false) return false;
    if (status === "paid" && !d.paidChatEnabled) return false;
    if (status === "pending" && d.paidChatApplicationStatus !== "PENDING") return false;
    return true;
  });

  const active = list.filter((d) => d.isActive !== false).length;
  const paid = list.filter((d) => d.paidChatEnabled).length;
  const pending = list.filter((d) => d.paidChatApplicationStatus === "PENDING").length;

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Jami shifokorlar", value: list.length, onClick: () => setStatus(""), active: status === "" },
        { label: "Faol", value: active, dot: "#10b981", onClick: () => setStatus("active"), active: status === "active" },
        { label: "Pullik chat yoqilgan", value: paid, dot: "var(--chart-1)", onClick: () => setStatus("paid"), active: status === "paid" },
        { label: "Ariza kutilmoqda", value: pending, dot: "#f59e0b", onClick: () => setStatus("pending"), active: status === "pending" },
      ]} />

      <Toolbar
        search={search} onSearch={setSearch} placeholder="Ism, telefon yoki mutaxassislik"
        filters={<>
          <FilterSelect label="Klinika" value={clinic} onChange={setClinic} options={[{ value: "", label: "Barcha klinikalar" }, ...clinics.map(([id, name]) => ({ value: String(id), label: String(name) }))]} />
          <FilterSelect label="Mutaxassislik" value={specialty} onChange={setSpecialty} options={[{ value: "", label: "Barcha yo‘nalishlar" }, ...specialties.map(([id, name]) => ({ value: String(id), label: String(name) }))]} />
        </>}
        count={`${filtered.length} ta`}
        actions={<Button icon={Plus} onClick={openCreate}>Yangi shifokor</Button>}
      />

      <DataTable
        loading={loading} rows={filtered} rowKey={(d) => d.id} minWidth={1040} onRowClick={openEdit}
        rowClassName={(d) => (d.isActive === false ? "opacity-60" : "")}
        empty={{ title: "Shifokor topilmadi", text: "Qidiruv yoki filtrni o‘zgartirib ko‘ring.", icon: Stethoscope }}
        columns={[
          { key: "name", header: "Shifokor", render: (d) => <PersonCell name={`${d.firstName} ${d.lastName}`} sub={d.phone} avatarUrl={d.photoUrl || d.photo} /> },
          { key: "specialty", header: "Mutaxassislik", render: (d) => d.specialty?.nameUz || "—" },
          { key: "clinic", header: "Klinika", hideBelow: "lg", render: (d) => <span className="block max-w-[200px] truncate">{d.clinic?.nameUz || "—"}</span> },
          { key: "exp", header: "Tajriba", align: "right", hideBelow: "xl", render: (d) => `${d.experienceYears || 0} yil` },
          { key: "price", header: "Narx", align: "right", hideBelow: "md", render: (d) => <span className="whitespace-nowrap tabular-nums">{formatNumber(d.firstVisitPrice || d.price || 0)} so‘m</span> },
          { key: "chat", header: "Pullik chat", render: (d) => (
            <div className="flex items-center gap-2">
              <Toggle checked={!!d.paidChatEnabled} onChange={() => void togglePaidChat(d)} label="Pullik chat" />
              {d.paidChatApplicationStatus === "PENDING" ? <Badge tone="warning">Ariza</Badge> : d.paidChatEnabled ? <span className="text-xs tabular-nums text-ink-400">{formatNumber(d.paidChatPrice || 0)} BeCoin</span> : null}
            </div>
          ) },
          { key: "sub", header: "Shaxsiy obuna", render: (d) => (
            <div className="flex items-center gap-2">
              <Toggle checked={!!d.personalSubscriptionEnabled} onChange={() => void togglePersonalSubscription(d)} label="Shaxsiy obuna" />
              {d.personalSubscriptionApplicationStatus === "PENDING" ? <Badge tone="warning">Ariza</Badge> : d.personalSubscriptionEnabled ? <span className="text-xs tabular-nums text-ink-400">{formatNumber(d.subscriptionPrice || 0)} so‘m</span> : null}
            </div>
          ) },
          { key: "active", header: "Faol", render: (d) => <Toggle checked={d.isActive !== false} onChange={() => void toggleActive(d)} label={d.isActive === false ? "Faollashtirish" : "Faolsizlantirish"} /> },
          { key: "actions", header: <span className="sr-only">Amallar</span>, align: "right", render: (d) => (
            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <IconButton icon={Pencil} label="Tahrirlash" onClick={() => openEdit(d)} />
              <IconButton icon={Trash2} label="O‘chirish" tone="danger" onClick={() => void remove(d)} />
            </div>
          ) },
        ]}
      />

      <FounderDoctorForm
        open={formOpen}
        doctor={editing}
        clinics={allClinics}
        specialties={allSpecialties}
        onClose={() => setFormOpen(false)}
        onSaved={() => { setFormOpen(false); void load(); }}
      />
    </div>
  );
}
