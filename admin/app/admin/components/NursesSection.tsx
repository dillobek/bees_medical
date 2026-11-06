"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, Bot, Building2, Pencil, Phone, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import toast from "react-hot-toast";
import { createNurse, deleteNurse, getClinics, getNurses, getTelegramStaffCandidates, updateNurse } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";

interface Props { clinicId?: string; readOnly?: boolean; }

const emptyForm = (clinicId = "") => ({ fullName: "", phone: "+998", username: "", password: "", telegramUserId: "", clinicId });

export default function NursesSection({ clinicId, readOnly = false }: Props) {
  const [list, setList] = useState<any[]>([]);
  const [clinics, setClinics] = useState<any[]>([]);
  const [form, setForm] = useState(emptyForm(clinicId));
  const [editId, setEditId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [telegramUsers, setTelegramUsers] = useState<any[]>([]);
  const [telegramSearch, setTelegramSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const [nursesRes, clinicsRes, candidatesRes] = await Promise.all([getNurses(), getClinics(), getTelegramStaffCandidates()]);
      const nurses = nursesRes.data || [];
      setList(clinicId ? nurses.filter((n: any) => n.clinicId === clinicId) : nurses);
      setClinics(clinicsRes.data || []);
      setTelegramUsers(candidatesRes.data || []);
    } catch (error) { toast.error(getErrorMsg(error, "Hamshiralarni yuklab bo'lmadi")); }
  }, [clinicId]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item: any) => [item.firstName, item.lastName, item.phone, item.username, item.clinic?.nameUz].filter(Boolean).join(" ").toLowerCase().includes(q));
  }, [list, search]);

  const set = (key: keyof ReturnType<typeof emptyForm>, value: string) => {
    if (key === "phone") {
      let next = value.replace(/[^0-9+]/g, "");
      if (!next.startsWith("+998")) next = "+998";
      setForm((current) => ({ ...current, phone: next.slice(0, 13) }));
      return;
    }
    setForm((current) => ({ ...current, [key]: value }));
  };

  const closeForm = () => { setForm(emptyForm(clinicId)); setEditId(null); setTelegramSearch(""); setFormOpen(false); };
  const openCreate = () => { setForm(emptyForm(clinicId)); setEditId(null); setTelegramSearch(""); setFormOpen(true); };

  const save = async () => {
    const nameParts = form.fullName.trim().split(/\s+/).filter(Boolean);
    if (!nameParts.length || !form.phone.trim() || !form.username.trim() || !form.clinicId || (!editId && !form.telegramUserId)) return toast.error("Bot foydalanuvchisi, F.I.O, raqam va username kiriting");
    if (!editId && !form.password.trim()) return toast.error("Parol kiriting");
    if (form.password && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,72}$/.test(form.password)) return toast.error("Parol 12+ belgi, katta-kichik harf, raqam va maxsus belgidan iborat bo'lsin");
    setSaving(true);
    try {
      const payload: any = { firstName: nameParts[0], lastName: nameParts.slice(1).join(" ") || undefined, phone: form.phone.trim(), username: form.username.trim().toLowerCase(), telegramUserId: form.telegramUserId || undefined, clinicId: form.clinicId };
      if (form.password.trim()) payload.password = form.password.trim();
      if (editId) { await updateNurse(editId, payload); toast.success("Hamshira yangilandi"); }
      else { await createNurse(payload); toast.success("Hamshira qo'shildi"); }
      closeForm(); await load();
    } catch (error) { toast.error(getErrorMsg(error, "Saqlashda xatolik")); }
    finally { setSaving(false); }
  };

  const startEdit = (nurse: any) => {
    setEditId(nurse.id);
    setForm({ fullName: [nurse.firstName, nurse.lastName].filter(Boolean).join(" "), phone: nurse.phone || "+998", username: nurse.username || "", password: "", telegramUserId: nurse.telegramUserId || "", clinicId: nurse.clinicId || nurse.clinic?.id || clinicId || "" });
    setFormOpen(true);
  };

  const remove = async (id: string) => {
    if (!confirm("Hamshira o'chirilsinmi?")) return;
    try { await deleteNurse(id); toast.success("Hamshira o'chirildi"); await load(); }
    catch (error) { toast.error(getErrorMsg(error, "O'chirishda xatolik")); }
  };

  const telegramMatches = useMemo(() => {
    const query = telegramSearch.trim().toLowerCase().replace(/^@/, "");
    if (!query) return telegramUsers;
    return telegramUsers.filter((user) =>
      `${user.name || ""} ${user.phone || ""} ${user.telegramUsername || ""}`
        .toLowerCase()
        .includes(query),
    );
  }, [telegramSearch, telegramUsers]);

  return <div className="space-y-6">
    {formOpen && !editId && !form.telegramUserId ? <div className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-900/55 p-4 backdrop-blur-sm"><section className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-600"><Bot className="h-5 w-5"/></span><h3 className="mt-4 text-xl font-bold">Hamshirani Bee&apos;s botdan tanlang</h3><p className="mt-1 text-sm text-ink-400">Telefon raqami, ism yoki Telegram username orqali qidiring.</p></div><button onClick={closeForm} className="rounded-xl p-2 text-ink-300 hover:bg-ink-100/70"><X className="h-5 w-5"/></button></div><label className="mt-5 flex h-12 items-center gap-2 rounded-xl border border-line px-4 focus-within:border-primary-400"><Search className="h-4 w-4 shrink-0 text-ink-300"/><input autoFocus value={telegramSearch} onChange={(event)=>setTelegramSearch(event.target.value)} placeholder="Telefon, F.I.O yoki @username" className="min-w-0 flex-1 text-sm outline-none"/></label><div className="mt-3 max-h-80 space-y-2 overflow-y-auto">{telegramMatches.map((user)=><button key={user.id} onClick={()=>{setForm((current)=>({...current,telegramUserId:user.id,fullName:user.name,phone:user.phone}));setTelegramSearch("")}} className="flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition hover:border-amber-300 hover:bg-amber-50"><BadgeCheck className="h-5 w-5 shrink-0 text-emerald-600"/><span className="min-w-0 flex-1"><b className="block truncate text-sm">{user.name}</b><span className="text-xs text-ink-400">{user.phone}{user.telegramUsername?` · @${user.telegramUsername}`:""}</span></span><span className="text-xs font-bold text-amber-700">Tanlash</span></button>)}{!telegramMatches.length?<p className="rounded-2xl border border-dashed p-8 text-center text-sm text-ink-400">Mos foydalanuvchi topilmadi. Xodim avval @BeesUz_bot botiga /start bosib telefonini yuborsin.</p>:null}</div></section></div>:null}
    <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div><h2 className="flex items-center gap-2 text-xl font-bold text-ink-950"><UserRound className="h-6 w-6 text-primary-600" />Hamshiralar</h2><p className="mt-1 text-sm text-ink-400">{readOnly ? "Barcha hamshiralar ro'yxati." : "Hamshiralarni yaratish va boshqarish."}</p></div>
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row lg:w-auto">
        {!readOnly && <button onClick={openCreate} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-primary-400 px-5 text-sm font-bold text-ink-950 transition hover:bg-primary-500"><Plus className="h-4 w-4" />Hamshira qo'shish</button>}
        <label className="relative block w-full lg:w-80"><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ism, telefon yoki klinika bo'yicha qidiring" className="h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-4 text-sm outline-none transition focus:border-primary-400" /></label>
      </div>
    </header>

    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h3 className="font-bold text-ink-900">Hamshiralar ro'yxati</h3><p className="mt-0.5 text-xs text-ink-400">Jami {filtered.length} ta hamshira</p></div></div>
      <div className="divide-y divide-line">{filtered.map((nurse: any) => <article key={nurse.id} className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><UserRound className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="font-bold text-ink-950">{[nurse.firstName, nurse.lastName].filter(Boolean).join(" ") || "Hamshira"}</h4><span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">FAOL</span></div><div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-400"><span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{nurse.phone || "Telefon yo'q"}</span><span>@{nurse.username || "username yo'q"}</span><span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />{nurse.clinic?.nameUz || "Klinika"}</span></div></div>
        {!readOnly && <div className="flex gap-2"><button onClick={() => startEdit(nurse)} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold text-ink-500 hover:bg-ink-50"><Pencil className="h-4 w-4" />Tahrirlash</button><button onClick={() => void remove(nurse.id)} className="rounded-xl border border-red-200 p-2 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button></div>}
      </article>)}{!filtered.length && <div className="py-16 text-center"><UserRound className="mx-auto h-9 w-9 text-ink-200" /><p className="mt-3 font-bold text-ink-400">{search ? "Qidiruv bo'yicha hamshira topilmadi" : "Hamshiralar topilmadi"}</p>{!readOnly && !search && <button onClick={openCreate} className="mt-3 text-sm font-bold text-amber-700">Birinchi hamshirani qo'shish</button>}</div>}</div>
    </section>

    {!readOnly && formOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/45 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) closeForm(); }}><section role="dialog" aria-modal="true" aria-label={editId ? "Hamshirani tahrirlash" : "Hamshira qo'shish"} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-4"><div><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><UserRound className="h-5 w-5" /></div><h3 className="mt-4 text-xl font-bold text-ink-950">{editId ? "Hamshirani tahrirlash" : "Hamshira qo'shish"}</h3><p className="mt-1 text-sm text-ink-400">Hamshira va tizimga kirish ma'lumotlarini kiriting.</p></div><button onClick={closeForm} className="rounded-xl p-2 text-ink-300 hover:bg-ink-100/70" aria-label="Yopish"><X className="h-5 w-5" /></button></div>
      <div className="mt-6 space-y-4"><label className="block text-sm font-bold text-ink-600">F.I.O *<input autoFocus value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Ism Familiya" className="input mt-1.5" /></label><label className="block text-sm font-bold text-ink-600">Raqam *<input type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+998 90 123 45 67" className="input mt-1.5" /></label><label className="block text-sm font-bold text-ink-600">Username *<input value={form.username} onChange={(e) => set("username", e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="hamshira.username" className="input mt-1.5" autoComplete="off" /></label><label className="block text-sm font-bold text-ink-600">{editId ? "Yangi parol (ixtiyoriy)" : "Parol *"}<input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} placeholder="Kamida 12 belgi" className="input mt-1.5" /></label>{!clinicId && <label className="block text-sm font-bold text-ink-600">Klinika *<select value={form.clinicId} onChange={(e) => set("clinicId", e.target.value)} className="input mt-1.5"><option value="">Klinika tanlang</option>{clinics.map((clinic: any) => <option key={clinic.id} value={clinic.id}>{clinic.nameUz}</option>)}</select></label>}</div>
      <div className="mt-7 grid grid-cols-2 gap-3"><button onClick={closeForm} className="rounded-xl border px-4 py-3 text-sm font-bold text-ink-500 hover:bg-ink-50">Bekor qilish</button><button onClick={() => void save()} disabled={saving} className="rounded-xl bg-primary-400 px-4 py-3 text-sm font-bold text-ink-950 hover:bg-primary-500 disabled:opacity-50">{saving ? "Saqlanmoqda..." : editId ? "Saqlash" : "Qo'shish"}</button></div>
    </section></div>}
  </div>;
}
