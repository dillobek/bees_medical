"use client";
import { useEffect, useState } from "react";
import { Bot, Building2 } from "lucide-react";
import toast from "react-hot-toast";
import { getClinics, setClinicBotAccess } from "../../../lib/api";
import { Badge, DataTable, SummaryStrip, Toggle, Toolbar } from "../../../components/panel/kit";

export default function FounderBotAccessSection() {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"" | "on" | "off">("");
  const load = async () => setList((await getClinics()).data || []);
  useEffect(() => { void load().catch(() => toast.error("Klinikalar yuklanmadi")).finally(() => setLoading(false)); }, []);
  const toggle = async (clinic: any) => {
    const enabled = !clinic.botAccessEnabled;
    setBusyId(clinic.id);
    try {
      const response = await setClinicBotAccess(clinic.id, enabled);
      setList((current) => current.map((item) => item.id === clinic.id ? { ...item, ...response.data, botAccessEnabled: enabled } : item));
      toast.success(enabled ? "Bot ulashga ruxsat berildi" : "Bot ruxsati yopildi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Ruxsat o‘zgarmadi");
    } finally { setBusyId(null); }
  };
  const on = list.filter((c) => c.botAccessEnabled).length;
  const rows = list.filter((c) => c.nameUz?.toLowerCase().includes(query.trim().toLowerCase()) && (!filter || (filter === "on") === !!c.botAccessEnabled));
  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Jami klinikalar", value: list.length, onClick: () => setFilter(""), active: filter === "" },
        { label: "Bot ulashga ruxsat bor", value: on, dot: "var(--chart-1)", onClick: () => setFilter("on"), active: filter === "on" },
        { label: "Ruxsat yopiq", value: list.length - on, dot: "var(--chart-3)", onClick: () => setFilter("off"), active: filter === "off" },
      ]} />
      <Toolbar search={query} onSearch={setQuery} placeholder="Klinika nomi" count={`${rows.length} ta`} />
      <DataTable loading={loading} rows={rows} rowKey={(c) => c.id} empty={{ title: "Klinika topilmadi", icon: Bot }}
        columns={[
          { key: "name", header: "Klinika", render: (c) => <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-100 text-primary-800"><Building2 className="h-4 w-4" /></span><span className="font-semibold text-ink-900">{c.nameUz}</span></div> },
          { key: "status", header: "Holat", render: (c) => c.botAccessEnabled ? <Badge tone="success">Ruxsat berilgan</Badge> : <Badge tone="neutral">Ruxsat yopiq</Badge> },
          { key: "toggle", header: "Telegram botni ulash", align: "right", render: (c) => <div className="flex justify-end"><Toggle checked={!!c.botAccessEnabled} disabled={busyId === c.id} onChange={() => void toggle(c)} label="Bot ulashga ruxsat" /></div> },
        ]}
      />
    </div>
  );
}
