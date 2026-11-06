"use client";

import { useState, useEffect } from "react";
import { User, Phone, Pencil, Trash2, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { getOwners, createOwner, updateOwner, deleteOwner, getClinics } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";

export default function OwnersSection() {
  const [list, setList] = useState<any[]>([]);
  const [clinics, setClinics] = useState<any[]>([]);
  const [form, setForm] = useState({ phone: "", password: "", clinicId: "" });
  const [editId, setEditId] = useState<string | null>(null);

  const load = async () => {
    const [o, c] = await Promise.all([getOwners(), getClinics()]);
    setList(o.data); setClinics(c.data);
  };

  useEffect(() => { load(); }, []);

  const upd = (k: string, v: string) => setForm({ ...form, [k]: v });

  const save = async () => {
    if (!form.phone || !form.clinicId) return toast.error("Maydonlarni to'ldiring");
    try {
      if (editId) { await updateOwner(editId, form); toast.success("Yangilandi"); }
      else {
        if (!form.password) return toast.error("Parol kiriting");
        await createOwner({ phone: form.phone, password: form.password, clinicId: form.clinicId });
        toast.success("Qo'shildi");
      }
      setForm({ phone: "", password: "", clinicId: "" });
      setEditId(null); load();
    } catch (e) { toast.error(getErrorMsg(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm("O'chirilsinmi?")) return;
    try { await deleteOwner(id); toast.success("O'chirildi"); load(); }
    catch (e) { toast.error(getErrorMsg(e)); }
  };

  return (
    <div>
      <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
        <User className="w-6 h-6 text-orange-600" /> Klinika Egalari
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <input value={form.phone} onChange={(e) => upd("phone", e.target.value)} placeholder="Telefon" className="input" />
        <input type="password" value={form.password} onChange={(e) => upd("password", e.target.value)} placeholder={editId ? "Yangi parol (ixtiyoriy)" : "Parol"} className="input" />
        <select value={form.clinicId} onChange={(e) => upd("clinicId", e.target.value)} className="input">
          <option value="">Klinika tanlang</option>
          {clinics.map((c: any) => <option key={c.id} value={c.id}>{c.nameUz}</option>)}
        </select>
        <button onClick={save} className="btn-primary flex items-center justify-center gap-2">
          {editId ? <><Pencil className="w-4 h-4" /> Yangilash</> : <><Plus className="w-4 h-4" /> Qo&#39;shish</>}
        </button>
      </div>

      {editId && (
        <button onClick={() => { setEditId(null); setForm({ phone: "", password: "", clinicId: "" }); }} className="text-sm text-ink-400 mb-3 hover:underline">
          Bekor qilish
        </button>
      )}

      <div className="space-y-2">
        {list.map((o: any) => (
          <div key={o.id} className="flex items-center justify-between p-3 bg-ink-50 rounded-lg">
            <div>
              <Phone className="w-3 h-3 inline text-ink-300" />
              <span className="font-medium ml-1">{o.phone}</span>
              <span className="text-ink-300 text-sm ml-2">{o.clinic?.nameUz || "—"}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setEditId(o.id); setForm({ phone: o.phone, password: "", clinicId: o.clinicId }); }} className="text-blue-500 hover:text-blue-700">
                <Pencil className="w-4 h-4" />
              </button>
              <button onClick={() => remove(o.id)} className="text-red-500 hover:text-red-700"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        {list.length === 0 && <p className="text-ink-300 text-sm text-center py-4">Egalar topilmadi</p>}
      </div>
    </div>
  );
}