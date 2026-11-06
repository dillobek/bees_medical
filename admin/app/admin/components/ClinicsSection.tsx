"use client";
import { useEffect, useMemo, useState } from "react";
import { Building2, KeyRound, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { createClinic, createCrmAccount, deleteClinic, getClinics, getCrmAccounts, getRegions, setClinicActive, updateClinic, updateCrmAccount } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import { Badge, Button, DataTable, Drawer, Field, FilterSelect, FormSection, IconButton, SummaryStrip, Toggle, Toolbar, fieldClass } from "../../../components/panel/kit";
import { CHART } from "../../../components/panel/charts";

const empty = { nameUz: "", nameRu: "", address: "", phone: "", mapUrl: "", regionId: "", crmUsername: "", crmPassword: "" };

export default function ClinicsSection() {
  const [list, setList] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<any>(empty);
  const [editId, setEditId] = useState<string>();
  const [drawer, setDrawer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("");
  const [status, setStatus] = useState<"" | "active" | "inactive">("");

  const load = async () => {
    try {
      const [c, r, a] = await Promise.all([getClinics(), getRegions(), getCrmAccounts()]);
      setList(c.data || []); setRegions(r.data || []); setAccounts(a.data || []);
    } catch { toast.error("Klinikalar yuklanmadi"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const adminOf = (clinicId: string) => accounts.find((a) => a.clinicId === clinicId && a.role === "CLINIC_ADMIN");
  const close = () => { setDrawer(false); setForm(empty); setEditId(undefined); };
  const openNew = () => { setForm(empty); setEditId(undefined); setDrawer(true); };
  const edit = (c: any) => {
    setEditId(c.id);
    setForm({ nameUz: c.nameUz || "", nameRu: c.nameRu || "", address: c.address || "", phone: c.phone || "", mapUrl: c.mapUrl || "", regionId: c.regionId || "", crmUsername: adminOf(c.id)?.username || "", crmPassword: "" });
    setDrawer(true);
  };

  const save = async () => {
    if (form.nameUz.trim().length < 2) return toast.error("Klinika nomini kiriting");
    if (!form.regionId) return toast.error("Hududni tanlang");
    if (form.crmUsername && !editId && form.crmPassword.length < 8) return toast.error("CRM paroli kamida 8 belgi bo‘lsin");
    setSaving(true);
    try {
      const payload = { nameUz: form.nameUz.trim(), nameRu: form.nameRu.trim() || form.nameUz.trim(), address: form.address.trim(), phone: form.phone.trim(), regionId: form.regionId, ...(form.mapUrl.trim() ? { mapUrl: form.mapUrl.trim() } : {}) };
      let clinicId = editId;
      if (editId) await updateClinic(editId, payload); else clinicId = (await createClinic(payload)).data.id;
      const current = accounts.find((a) => a.clinicId === clinicId && a.role === "CLINIC_ADMIN");
      if (form.crmUsername.trim()) {
        const data: any = { clinicId, firstName: `${form.nameUz.trim()} Admin`, username: form.crmUsername.trim(), role: "CLINIC_ADMIN", isActive: true };
        if (form.crmPassword) data.password = form.crmPassword;
        if (current) await updateCrmAccount(current.id, data); else await createCrmAccount(data);
      }
      toast.success(editId ? "Klinika va CRM kirishi yangilandi" : "Klinika va CRM kabineti yaratildi");
      close(); await load();
    } catch (e) { toast.error(getErrorMsg(e)); } finally { setSaving(false); }
  };
  const remove = async (c: any) => {
    if (!confirm(`${c.nameUz} klinikasi va unga tegishli barcha ma’lumotlarni butunlay o‘chirishni tasdiqlaysizmi?`)) return;
    try { await deleteClinic(c.id); toast.success("Klinika o‘chirildi"); await load(); } catch (e) { toast.error(getErrorMsg(e)); }
  };
  const toggle = async (c: any) => {
    try { await setClinicActive(c.id, c.isActive === false); toast.success(c.isActive === false ? "Klinika faollashtirildi" : "Klinika faolsizlantirildi"); await load(); } catch (e) { toast.error(getErrorMsg(e)); }
  };

  const filtered = useMemo(() => list.filter((c) => {
    const q = query.trim().toLowerCase();
    if (q && !`${c.nameUz} ${c.nameRu || ""} ${c.phone || ""} ${c.address || ""}`.toLowerCase().includes(q)) return false;
    if (region && c.regionId !== region) return false;
    if (status === "active" && c.isActive === false) return false;
    if (status === "inactive" && c.isActive !== false) return false;
    return true;
  }), [list, query, region, status]);

  const activeCount = list.filter((c) => c.isActive !== false).length;
  const doctorTotal = list.reduce((s, c) => s + (c._count?.doctors || 0), 0);

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Jami klinikalar", value: list.length, onClick: () => setStatus(""), active: status === "" },
        { label: "Faol", value: activeCount, dot: "#10b981", onClick: () => setStatus("active"), active: status === "active" },
        { label: "Faolsiz", value: list.length - activeCount, dot: CHART.gray, onClick: () => setStatus("inactive"), active: status === "inactive" },
        { label: "Shifokorlar", value: doctorTotal },
      ]} />

      <Toolbar
        search={query} onSearch={setQuery} placeholder="Klinika nomi, telefon yoki manzil"
        filters={<FilterSelect label="Hudud" value={region} onChange={setRegion} options={[{ value: "", label: "Barcha hududlar" }, ...regions.map((r) => ({ value: r.id, label: r.nameUz }))]} />}
        count={`${filtered.length} ta`}
        actions={<Button icon={Plus} onClick={openNew}>Klinika qo‘shish</Button>}
      />

      <DataTable
        loading={loading} rows={filtered} rowKey={(c) => c.id} minWidth={860}
        rowClassName={(c) => (c.isActive === false ? "opacity-60" : "")}
        empty={{ title: "Klinika topilmadi", text: query || region ? "Qidiruv yoki filtrni o‘zgartirib ko‘ring." : "Birinchi klinikani qo‘shing.", icon: Building2, action: !query && !region ? <Button icon={Plus} onClick={openNew}>Klinika qo‘shish</Button> : undefined }}
        columns={[
          { key: "name", header: "Klinika", render: (c) => (
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800"><Building2 className="h-4 w-4" /></span>
              <div className="min-w-0"><p className="truncate font-semibold text-ink-900">{c.nameUz}</p>{c.address && <p className="truncate text-xs text-ink-400"><MapPin className="mr-1 inline h-3 w-3" />{c.address}</p>}</div>
            </div>
          ) },
          { key: "region", header: "Hudud", hideBelow: "lg", render: (c) => c.region?.nameUz || "—" },
          { key: "phone", header: "Telefon", hideBelow: "md", render: (c) => c.phone ? <a href={`tel:${c.phone}`} className="tabular-nums hover:underline">{c.phone}</a> : "—" },
          { key: "doctors", header: "Shifokor", align: "right", render: (c) => <span className="tabular-nums">{c._count?.doctors || 0}</span> },
          { key: "patients", header: "Bemor", align: "right", hideBelow: "md", render: (c) => <span className="tabular-nums">{c._patientCount || 0}</span> },
          { key: "crm", header: "CRM login", hideBelow: "xl", render: (c) => adminOf(c.id)?.username ? <span className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-600"><KeyRound className="h-3.5 w-3.5 text-ink-400" />{adminOf(c.id).username}</span> : <span className="text-xs text-ink-300">Yaratilmagan</span> },
          { key: "status", header: "Holat", render: (c) => (
            <div className="flex items-center gap-2.5">
              <Toggle checked={c.isActive !== false} onChange={() => void toggle(c)} label={c.isActive === false ? "Faollashtirish" : "Faolsizlantirish"} />
              <Badge tone={c.isActive === false ? "neutral" : "success"}>{c.isActive === false ? "Faolsiz" : "Faol"}</Badge>
            </div>
          ) },
          { key: "actions", header: <span className="sr-only">Amallar</span>, align: "right", render: (c) => (
            <div className="flex justify-end gap-0.5">
              <IconButton icon={Pencil} label="Tahrirlash" onClick={() => edit(c)} />
              <IconButton icon={Trash2} label="O‘chirish" tone="danger" onClick={() => void remove(c)} />
            </div>
          ) },
        ]}
      />

      <Drawer open={drawer} onClose={close}
        title={editId ? "Klinikani tahrirlash" : "Yangi klinika"}
        subtitle="Klinika ma’lumotlari va uning asosiy CRM kabineti"
        footer={<><Button variant="secondary" onClick={close}>Bekor qilish</Button><Button icon={editId ? Pencil : Plus} onClick={() => void save()} disabled={saving}>{saving ? "Saqlanmoqda…" : editId ? "O‘zgarishlarni saqlash" : "Klinika yaratish"}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Klinika nomi" required className="sm:col-span-2"><input value={form.nameUz} onChange={(e) => set("nameUz", e.target.value)} className={fieldClass} placeholder="Bees Medical" /></Field>
          <Field label="Ruscha nom"><input value={form.nameRu} onChange={(e) => set("nameRu", e.target.value)} className={fieldClass} placeholder="Bees Medical" /></Field>
          <Field label="Telefon"><input value={form.phone} onChange={(e) => set("phone", e.target.value)} className={fieldClass} placeholder="+998..." /></Field>
          <Field label="Hudud" required><select value={form.regionId} onChange={(e) => set("regionId", e.target.value)} className={fieldClass}><option value="">Tanlang</option>{regions.map((r) => <option key={r.id} value={r.id}>{r.nameUz}</option>)}</select></Field>
          <Field label="Manzil"><input value={form.address} onChange={(e) => set("address", e.target.value)} className={fieldClass} placeholder="Ko‘cha, uy" /></Field>
          <Field label="Xaritadagi joylashuv (havola)"><input value={form.mapUrl} onChange={(e) => set("mapUrl", e.target.value)} className={fieldClass} placeholder="https://yandex.uz/maps/... yoki https://maps.app.goo.gl/..." inputMode="url" /></Field>
        </div>
        <FormSection tone="brand" icon={KeyRound} title="CRM kabineti — Glavni admin" text="Klinika egasi shu login bilan kiradi va keyin parolini o‘zi o‘zgartiradi.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username"><input value={form.crmUsername} onChange={(e) => set("crmUsername", e.target.value)} className={fieldClass} placeholder="bees.medical.admin" /></Field>
            <Field label={editId ? "Yangi parol (ixtiyoriy)" : "Vaqtinchalik parol"}><input type="password" value={form.crmPassword} onChange={(e) => set("crmPassword", e.target.value)} className={fieldClass} placeholder="Kamida 8 belgi" /></Field>
          </div>
        </FormSection>
      </Drawer>
    </div>
  );
}
