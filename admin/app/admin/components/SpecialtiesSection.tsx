"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { getSpecialties, createSpecialty, updateSpecialty, deleteSpecialty } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import { Button, DataTable, Drawer, Field, IconButton, Toolbar, fieldClass } from "../../../components/panel/kit";

export default function SpecialtiesSection() {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [nameUz, setNameUz] = useState("");
  const [nameRu, setNameRu] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = async () => {
    try { const { data } = await getSpecialties(); setList(data || []); } catch { toast.error("Mutaxassisliklar yuklanmadi"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const close = () => { setOpen(false); setEditId(null); setNameUz(""); setNameRu(""); };
  const save = async () => {
    if (!nameUz || !nameRu) return toast.error("Barcha maydonlarni to'ldiring");
    try {
      if (editId) { await updateSpecialty(editId, { nameUz, nameRu }); toast.success("Yangilandi"); }
      else { await createSpecialty({ nameUz, nameRu }); toast.success("Qo'shildi"); }
      close(); void load();
    } catch (e) { toast.error(getErrorMsg(e)); }
  };
  const remove = async (id: string) => {
    if (!confirm("O'chirilsinmi?")) return;
    try { await deleteSpecialty(id); toast.success("O'chirildi"); void load(); }
    catch (e) { toast.error(getErrorMsg(e)); }
  };

  const filtered = list.filter((s) => `${s.nameUz} ${s.nameRu}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="space-y-4">
      <Toolbar search={query} onSearch={setQuery} placeholder="Mutaxassislik nomi" count={`${filtered.length} ta`}
        actions={<Button icon={Plus} onClick={() => { close(); setOpen(true); }}>Qo‘shish</Button>} />
      <DataTable loading={loading} rows={filtered} rowKey={(s) => s.id}
        empty={{ title: "Mutaxassisliklar topilmadi", icon: Tag }}
        columns={[
          { key: "uz", header: "Nomi (o‘zbekcha)", render: (s) => (
            <div className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-100 text-primary-800"><Tag className="h-4 w-4" /></span><span className="font-semibold text-ink-900">{s.nameUz}</span></div>
          ) },
          { key: "ru", header: "Nomi (ruscha)", render: (s) => s.nameRu },
          { key: "doctors", header: "Shifokorlar", align: "right", hideBelow: "md", render: (s) => <span className="tabular-nums">{s._count?.doctors ?? "—"}</span> },
          { key: "actions", header: <span className="sr-only">Amallar</span>, align: "right", render: (s) => (
            <div className="flex justify-end gap-0.5">
              <IconButton icon={Pencil} label="Tahrirlash" onClick={() => { setEditId(s.id); setNameUz(s.nameUz); setNameRu(s.nameRu); setOpen(true); }} />
              <IconButton icon={Trash2} label="O‘chirish" tone="danger" onClick={() => void remove(s.id)} />
            </div>
          ) },
        ]}
      />
      <Drawer open={open} onClose={close} width="max-w-md" title={editId ? "Mutaxassislikni tahrirlash" : "Yangi mutaxassislik"}
        footer={<><Button variant="secondary" onClick={close}>Bekor qilish</Button><Button icon={editId ? Pencil : Plus} onClick={() => void save()}>{editId ? "Saqlash" : "Qo‘shish"}</Button></>}>
        <Field label="Nomi (o‘zbekcha)" required><input value={nameUz} onChange={(e) => setNameUz(e.target.value)} placeholder="Stomatolog" className={fieldClass} /></Field>
        <Field label="Nomi (ruscha)" required><input value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder="Стоматолог" className={fieldClass} /></Field>
      </Drawer>
    </div>
  );
}
