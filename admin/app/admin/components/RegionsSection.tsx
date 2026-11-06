"use client";

import { useState, useEffect } from "react";
import { Globe, Pencil, Trash2, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { getRegions, createRegion, updateRegion, deleteRegion } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";

export default function RegionsSection() {
  const [list, setList] = useState<any[]>([]);
  const [nameUz, setNameUz] = useState("");
  const [nameRu, setNameRu] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  const load = async () => {
    const { data } = await getRegions();
    setList(data);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!nameUz || !nameRu) return toast.error("Barcha maydonlarni to'ldiring");
    try {
      if (editId) {
        await updateRegion(editId, { nameUz, nameRu });
        toast.success("Yangilandi");
      } else {
        await createRegion({ nameUz, nameRu });
        toast.success("Qo'shildi");
      }
      setNameUz(""); setNameRu(""); setEditId(null);
      load();
    } catch (e) { toast.error(getErrorMsg(e)); }
  };

  const remove = async (id: string) => {
    if (!confirm("O'chirilsinmi?")) return;
    try {
      await deleteRegion(id);
      toast.success("O'chirildi");
      load();
    } catch (e) { toast.error(getErrorMsg(e)); }
  };

  return (
    <div>
      <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
        <Globe className="w-6 h-6 text-blue-600" /> Hududlar
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <input value={nameUz} onChange={(e) => setNameUz(e.target.value)} placeholder="Nom (UZ)" className="input" />
        <input value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder="Название (RU)" className="input" />
        <button onClick={save} className="btn-primary flex items-center justify-center gap-2">
          {editId ? <><Pencil className="w-4 h-4" /> Yangilash</> : <><Plus className="w-4 h-4" /> Qo&#39;shish</>}
        </button>
      </div>

      {editId && (
        <button onClick={() => { setEditId(null); setNameUz(""); setNameRu(""); }} className="text-sm text-ink-400 mb-3 hover:underline">
          Bekor qilish
        </button>
      )}

      <div className="space-y-2">
        {list.map((r: any) => (
          <div key={r.id} className="flex items-center justify-between p-3 bg-ink-50 rounded-lg">
            <div>
              <span className="font-medium">{r.nameUz}</span>
              <span className="text-ink-300 mx-1">/</span>
              <span className="text-ink-400">{r.nameRu}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setEditId(r.id); setNameUz(r.nameUz); setNameRu(r.nameRu); }} className="text-blue-500 hover:text-blue-700">
                <Pencil className="w-4 h-4" />
              </button>
              <button onClick={() => remove(r.id)} className="text-red-500 hover:text-red-700">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {list.length === 0 && <p className="text-ink-300 text-sm text-center py-4">Hududlar topilmadi</p>}
      </div>
    </div>
  );
}