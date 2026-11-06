"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Globe2, Save } from "lucide-react";
import toast from "react-hot-toast";
import { getClinicWorkspaceSettings, updateClinicWorkspaceSettings } from "../../../lib/api";

export default function WebsiteIntegrationSection() {
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getClinicWorkspaceSettings()
      .then((response) => setWebsiteUrl(response.data?.websiteUrl || ""))
      .catch((error) => toast.error(error?.response?.data?.message || "Sayt ma'lumotlari yuklanmadi"))
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const response = await updateClinicWorkspaceSettings({ websiteUrl });
      setWebsiteUrl(response.data?.websiteUrl || "");
      toast.success(response.data?.websiteUrl ? "Klinika sayti ulandi" : "Sayt ulanishi olib tashlandi");
    } catch (error: any) { toast.error(error?.response?.data?.message || "Domen saqlanmadi"); }
    finally { setSaving(false); }
  };

  return <div className="space-y-5">
    <section className="overflow-hidden rounded-2xl bg-ink-900 p-6 text-white">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-400 text-ink-950"><Globe2 className="h-6 w-6" /></div>
      <h2 className="mt-4 text-2xl font-bold">Website ulash</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-300">Klinikaning rasmiy domenini Bee's CRM profiliga alohida ulang va boshqaring.</p>
    </section>

    <section className="rounded-2xl border border-line bg-white p-6">
      <h3 className="text-lg font-bold text-ink-950">Klinika domeni</h3>
      <p className="mt-1 max-w-2xl text-sm text-ink-400">Masalan: clinic.uz yoki https://clinic.uz. Domen faqat joriy klinikaga biriktiriladi.</p>
      <label className="mt-5 block max-w-2xl text-sm font-bold text-ink-600">Website manzili
        <input disabled={loading} value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} placeholder="clinic.uz yoki https://clinic.uz" className="mt-1.5 w-full rounded-xl border border-line px-4 py-3 outline-none transition focus:border-primary-400 disabled:bg-ink-50" />
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={loading || saving} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-primary-400 px-5 py-3 font-bold text-ink-950 hover:bg-primary-500 disabled:opacity-50"><Save className="h-4 w-4" />{saving ? "Saqlanmoqda..." : "Domenni ulash"}</button>
        {websiteUrl && <a href={websiteUrl.startsWith("http") ? websiteUrl : `https://${websiteUrl}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border px-5 py-3 font-bold text-ink-500 hover:bg-ink-50"><ExternalLink className="h-4 w-4" />Saytni ochish</a>}
      </div>
    </section>
  </div>;
}
