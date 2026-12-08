"use client";

import { useEffect, useMemo, useState } from "react";
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserCog } from "lucide-react";
import toast from "react-hot-toast";
import { createCrmAccount, deleteCrmAccount, getClinics, getCrmAccounts, updateCrmAccount } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import { Badge, Button, ChipCheck, DataTable, Drawer, Field, FilterSelect, FormSection, IconButton, PersonCell, Toggle, Toolbar, fieldClass, formatDateTime } from "../../../components/panel/kit";

const roles: Record<string, string> = { CLINIC_ADMIN: "Boshqaruvchi", DIRECTOR: "Direktor", ACCOUNTANT: "Buxgalter", RECEPTIONIST: "Qabulxona xodimi", CASHIER: "Kassir", NURSE: "Hamshira", DOCTOR: "Shifokor" };
const permissionOptions: Record<string, string> = { dashboard: "Statistika", accounting: "Buxgalteriya", prescriptions: "Retseptlar", doctors: "Shifokorlar", nurses: "Hamshiralar", appointments: "Qabullar va kassa", patients: "Bemorlar", laboratory: "Laboratoriya", "bot-integration": "Botni ulash", "website-integration": "Website ulash", "social-media": "Ijtimoiy tarmoqlar", settings: "Sozlamalar" };
const empty = { clinicId: "", firstName: "", lastName: "", phone: "", username: "", password: "", role: "RECEPTIONIST", permissions: ["appointments", "patients"], isActive: true };

export default function CrmAccountsSection() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [clinics, setClinics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<any>(empty);
  const [editId, setEditId] = useState<string>();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [clinic, setClinic] = useState("");
  const [role, setRole] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try { const [a, c] = await Promise.all([getCrmAccounts(), getClinics()]); setAccounts(a.data || []); setClinics(c.data || []); }
    catch { toast.error("CRM kabinetlari yuklanmadi"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const visible = useMemo(() => accounts.filter((a) =>
    `${a.username} ${a.firstName} ${a.lastName || ""} ${a.phone || ""} ${a.clinic?.nameUz || ""}`.toLowerCase().includes(query.trim().toLowerCase())
    && (!clinic || a.clinicId === clinic) && (!role || a.role === role)), [accounts, query, clinic, role]);
  const set = (key: string, value: any) => setForm((f: any) => ({ ...f, [key]: value }));
  const close = () => { setOpen(false); setForm(empty); setEditId(undefined); };
  const save = async () => {
    if (!form.clinicId || !form.firstName.trim() || !form.username.trim() || (!editId && !form.password)) return toast.error("Klinika, ism, username va parolni kiriting");
    setSaving(true);
    try {
      const payload = { ...form, password: form.password || undefined };
      if (editId) await updateCrmAccount(editId, payload); else await createCrmAccount(payload);
      toast.success(editId ? "Kabinet yangilandi" : "Yangi kabinet yaratildi"); close(); await load();
    } catch (e) { toast.error(getErrorMsg(e)); } finally { setSaving(false); }
  };
  const edit = (a: any) => {
    setEditId(a.id);
    setForm({ clinicId: a.clinicId, firstName: a.firstName, lastName: a.lastName || "", phone: a.phone || "", username: a.username, password: "", role: a.role, permissions: Array.isArray(a.permissions) ? a.permissions : [], isActive: a.isActive });
    setOpen(true);
  };
  const remove = async (a: any) => {
    if (!confirm(`${a.username} kabinetini o‘chirishni tasdiqlaysizmi?`)) return;
    try { await deleteCrmAccount(a.id); toast.success("Kabinet o‘chirildi"); await load(); } catch (e) { toast.error(getErrorMsg(e)); }
  };
  const togglePermission = (key: string, on: boolean) => set("permissions", on ? [...(form.permissions || []), key] : (form.permissions || []).filter((x: string) => x !== key));

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-500">Asosiy CRM paneli uchun har klinikada ko‘pi bilan 2 ta faol Boshqaruvchi yoki Direktor hisobi bo‘lishi mumkin.</p>
      <Toolbar search={query} onSearch={setQuery} placeholder="Ism, username, telefon yoki klinika"
        filters={<>
          <FilterSelect label="Klinika" value={clinic} onChange={setClinic} options={[{ value: "", label: "Barcha klinikalar" }, ...clinics.map((c) => ({ value: c.id, label: c.nameUz }))]} />
          <FilterSelect label="Lavozim" value={role} onChange={setRole} options={[{ value: "", label: "Barcha lavozimlar" }, ...Object.entries(roles).map(([value, label]) => ({ value, label }))]} />
        </>}
        count={`${visible.length} ta`}
        actions={<Button icon={Plus} onClick={() => { close(); setOpen(true); }}>Kabinet yaratish</Button>} />

      <DataTable loading={loading} rows={visible} rowKey={(a) => a.id} minWidth={900}
        rowClassName={(a) => (a.isActive ? "" : "opacity-60")}
        empty={{ title: "Kabinet topilmadi", text: "Har bir xodim uchun alohida login yarating — amallar Audit’da o‘z nomi bilan saqlanadi.", icon: UserCog }}
        columns={[
          { key: "name", header: "Xodim", render: (a) => <PersonCell name={`${a.firstName} ${a.lastName || ""}`.trim()} sub={a.phone || "Telefon kiritilmagan"} /> },
          { key: "clinic", header: "Klinika", hideBelow: "md", render: (a) => <span className="block max-w-[200px] truncate">{a.clinic?.nameUz || "—"}</span> },
          { key: "role", header: "Lavozim", render: (a) => <Badge tone={a.role === "CLINIC_ADMIN" || a.role === "DIRECTOR" ? "brand" : "neutral"} dot={false}>{roles[a.role] || a.role}</Badge> },
          { key: "username", header: "Login", render: (a) => <span className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-700"><KeyRound className="h-3.5 w-3.5 text-ink-400" />{a.username}</span> },
          { key: "last", header: "Oxirgi kirish", hideBelow: "lg", render: (a) => a.lastLoginAt ? <span className="tabular-nums">{formatDateTime(a.lastLoginAt)}</span> : <span className="text-ink-300">Hali kirmagan</span> },
          { key: "status", header: "Holat", render: (a) => a.isActive ? <Badge tone="success">Faol</Badge> : <Badge tone="neutral">Faolsiz</Badge> },
          { key: "actions", header: <span className="sr-only">Amallar</span>, align: "right", render: (a) => (
            <div className="flex justify-end gap-0.5">
              <IconButton icon={Pencil} label="Tahrirlash" onClick={() => edit(a)} />
              <IconButton icon={Trash2} label="O‘chirish" tone="danger" onClick={() => void remove(a)} />
            </div>
          ) },
        ]}
      />

      <Drawer open={open} onClose={close} title={editId ? "CRM kabinetini tahrirlash" : "Yangi CRM kabineti"}
        subtitle="Har bir xodimga alohida login — barcha amallar Audit’da o‘z nomi bilan saqlanadi."
        footer={<><Button variant="secondary" onClick={close}>Bekor qilish</Button><Button icon={editId ? Pencil : Plus} disabled={saving} onClick={() => void save()}>{saving ? "Saqlanmoqda…" : editId ? "Saqlash" : "Kabinet yaratish"}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Klinika" required><select value={form.clinicId} onChange={(e) => set("clinicId", e.target.value)} className={fieldClass}><option value="">Tanlang</option>{clinics.map((c) => <option key={c.id} value={c.id}>{c.nameUz}</option>)}</select></Field>
          <Field label="Lavozim" required><select value={form.role} onChange={(e) => set("role", e.target.value)} className={fieldClass}>{Object.entries(roles).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Ism" required><input value={form.firstName} onChange={(e) => set("firstName", e.target.value)} className={fieldClass} placeholder="Dilnoza" /></Field>
          <Field label="Familiya"><input value={form.lastName} onChange={(e) => set("lastName", e.target.value)} className={fieldClass} placeholder="Karimova" /></Field>
          <Field label="Telefon" className="sm:col-span-2"><input value={form.phone} onChange={(e) => set("phone", e.target.value)} className={fieldClass} placeholder="+998..." /></Field>
        </div>
        <FormSection icon={KeyRound} title="Kirish ma’lumotlari">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username" required><input value={form.username} onChange={(e) => set("username", e.target.value)} className={fieldClass} placeholder="bees.reception.01" /></Field>
            <Field label={editId ? "Yangi parol (ixtiyoriy)" : "Vaqtinchalik parol"} required={!editId}><input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} className={fieldClass} placeholder="Kamida 8 belgi" /></Field>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-ink-50 px-3.5 py-3">
            <span className="text-sm font-medium text-ink-700">Kabinet faol</span>
            <Toggle checked={!!form.isActive} onChange={(v) => set("isActive", v)} label="Kabinet faol" />
          </div>
        </FormSection>
        <FormSection icon={ShieldCheck} title="Kabinet ruxsatlari" text="Xodim menyusida faqat belgilangan bo‘limlar ko‘rinadi.">
          <div className="flex flex-wrap gap-2">
            {Object.entries(permissionOptions).map(([key, label]) => <ChipCheck key={key} checked={form.permissions?.includes(key) || false} onChange={(on) => togglePermission(key, on)}>{label}</ChipCheck>)}
          </div>
        </FormSection>
      </Drawer>
    </div>
  );
}
