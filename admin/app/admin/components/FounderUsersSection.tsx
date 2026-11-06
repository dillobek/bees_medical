"use client";

import { useEffect, useMemo, useState } from "react";
import { Ban, CheckCircle2, Coins, Pencil, Users } from "lucide-react";
import toast from "react-hot-toast";
import { adjustBeCoin, getUsers, setFounderUserBlocked, updateFounderUser } from "../../../lib/api";
import { Badge, Button, DataTable, Drawer, Field, FilterSelect, FormSection, IconButton, PersonCell, SummaryStrip, Toolbar, fieldClass, formatDate, textareaClass } from "../../../components/panel/kit";
import { formatNumber } from "../../../components/panel/ui";

export default function FounderUsersSection() {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | "active" | "blocked" | "telegram">("");
  const [lang, setLang] = useState("");
  const [selected, setSelected] = useState<any>();
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", coin: "", reason: "" });
  const [saving, setSaving] = useState(false);
  const [blockReason, setBlockReason] = useState("");

  const load = async () => {
    try { const { data } = await getUsers(); setList(data || []); }
    catch { toast.error("Foydalanuvchilar yuklanmadi"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const openEdit = (user: any) => {
    setSelected(user);
    setForm({ firstName: user.firstName || "", lastName: user.lastName || "", phone: user.phone || "", coin: "", reason: "" });
    setBlockReason(user.blockedReason || "");
  };

  const toggleBlocked = async () => {
    if (!selected) return;
    if (!selected.isBlocked && blockReason.trim().length < 3) return toast.error("Bloklash sababini yozing");
    setSaving(true);
    try {
      await setFounderUserBlocked(selected.id, !selected.isBlocked, blockReason.trim());
      toast.success(selected.isBlocked ? "Foydalanuvchi blokdan chiqarildi" : "Foydalanuvchi bloklandi");
      setSelected(undefined); await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Amal bajarilmadi"); }
    finally { setSaving(false); }
  };

  const save = async () => {
    if (!selected) return;
    const coin = Math.trunc(Number(form.coin || 0));
    if (coin && form.reason.trim().length < 3) { toast.error("Coin berish sababini yozing"); return; }
    setSaving(true);
    try {
      await updateFounderUser(selected.id, { firstName: form.firstName, lastName: form.lastName, phone: form.phone });
      if (coin) await adjustBeCoin({ userId: selected.id, amount: coin, description: form.reason.trim() });
      toast.success(coin ? "Ma’lumotlar saqlandi va BeCoin qo‘shildi" : "Ma’lumotlar saqlandi");
      setSelected(undefined); await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Saqlashda xatolik"); }
    finally { setSaving(false); }
  };

  const filtered = useMemo(() => list.filter((user: any) => {
    const q = search.trim().toLowerCase();
    if (q && !`${user.firstName || ""} ${user.lastName || ""} ${user.phone}`.toLowerCase().includes(q)) return false;
    if (status === "active" && user.isBlocked) return false;
    if (status === "blocked" && !user.isBlocked) return false;
    if (status === "telegram" && !user.telegramId) return false;
    if (lang && (user.language || "UZ") !== lang) return false;
    return true;
  }), [list, search, status, lang]);

  const blocked = list.filter((u) => u.isBlocked).length;
  const telegram = list.filter((u) => u.telegramId).length;

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Jami foydalanuvchilar", value: formatNumber(list.length), onClick: () => setStatus(""), active: status === "" },
        { label: "Faol", value: formatNumber(list.length - blocked), dot: "#10b981", onClick: () => setStatus("active"), active: status === "active" },
        { label: "Telegram orqali", value: formatNumber(telegram), dot: "#0ea5e9", onClick: () => setStatus("telegram"), active: status === "telegram" },
        { label: "Bloklangan", value: formatNumber(blocked), dot: "#ef4444", onClick: () => setStatus("blocked"), active: status === "blocked" },
      ]} />

      <Toolbar search={search} onSearch={setSearch} placeholder="Ism yoki telefon raqami"
        filters={<FilterSelect label="Til" value={lang} onChange={setLang} options={[{ value: "", label: "Barcha tillar" }, { value: "UZ", label: "O‘zbekcha" }, { value: "RU", label: "Ruscha" }]} />}
        count={`${formatNumber(filtered.length)} ta`} />

      <DataTable loading={loading} rows={filtered} rowKey={(u) => u.id} minWidth={820} pageSize={30} onRowClick={openEdit}
        empty={{ title: "Foydalanuvchi topilmadi", text: "Qidiruv yoki filtrni o‘zgartirib ko‘ring.", icon: Users }}
        columns={[
          { key: "name", header: "Foydalanuvchi", render: (u) => <PersonCell name={`${u.firstName || ""} ${u.lastName || ""}`.trim() || "Ism kiritilmagan"} sub={u.phone} /> },
          { key: "lang", header: "Til", hideBelow: "md", render: (u) => u.language || "UZ" },
          { key: "tg", header: "Telegram", hideBelow: "md", render: (u) => u.telegramId ? <Badge tone="info" dot={false}>Ulangan</Badge> : <span className="text-ink-300">—</span> },
          { key: "date", header: "Ro‘yxatdan o‘tgan", hideBelow: "lg", render: (u) => <span className="tabular-nums">{formatDate(u.createdAt)}</span> },
          { key: "coin", header: "BeCoin", align: "right", render: (u) => <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-ink-900"><Coins className="h-3.5 w-3.5 text-primary-500" />{formatNumber(u.beCoinWallet?.balance || 0)}</span> },
          { key: "status", header: "Holat", render: (u) => u.isBlocked ? <Badge tone="danger">Bloklangan</Badge> : <Badge tone="success">Faol</Badge> },
          { key: "actions", header: <span className="sr-only">Amallar</span>, align: "right", render: (u) => <IconButton icon={Pencil} label="Tahrirlash" onClick={() => openEdit(u)} /> },
        ]}
      />

      <Drawer open={!!selected} onClose={() => setSelected(undefined)}
        title="Foydalanuvchini tahrirlash"
        subtitle={selected ? `Balans: ${formatNumber(selected.beCoinWallet?.balance || 0)} BeCoin` : undefined}
        footer={<><Button variant="secondary" onClick={() => setSelected(undefined)}>Bekor qilish</Button><Button onClick={() => void save()} disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlash"}</Button></>}>
        {selected && <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ismi"><input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className={fieldClass} /></Field>
            <Field label="Familiyasi"><input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className={fieldClass} /></Field>
            <Field label="Telefon raqami" className="sm:col-span-2"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={fieldClass} /></Field>
          </div>
          <FormSection tone="brand" icon={Coins} title="Qo‘shimcha BeCoin berish" text="Berilgan coin va sabab tranzaksiya hamda audit tarixida saqlanadi.">
            <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
              <input type="number" min="0" value={form.coin} onChange={(e) => setForm({ ...form, coin: e.target.value })} placeholder="Miqdor" className={fieldClass} />
              <input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Sabab: kelmagan navbat uchun qaytarish" className={fieldClass} />
            </div>
          </FormSection>
          <FormSection tone={selected.isBlocked ? "plain" : "danger"} icon={selected.isBlocked ? CheckCircle2 : Ban}
            title={selected.isBlocked ? "Blokdan chiqarish" : "Foydalanuvchini bloklash"}
            text={selected.isBlocked ? `Sabab: ${selected.blockedReason || "ko‘rsatilmagan"}` : "Bloklangan foydalanuvchi navbat ola olmaydi va ilovaga kira olmaydi."}>
            {!selected.isBlocked && <textarea value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="Bloklash sababi" rows={3} className={textareaClass} />}
            <Button variant={selected.isBlocked ? "secondary" : "danger"} icon={selected.isBlocked ? CheckCircle2 : Ban} onClick={() => void toggleBlocked()} disabled={saving} className="mt-3 w-full">
              {selected.isBlocked ? "Blokdan chiqarish" : "Butunlay bloklash"}
            </Button>
          </FormSection>
        </>}
      </Drawer>
    </div>
  );
}
