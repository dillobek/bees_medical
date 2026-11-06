"use client";

import { useEffect, useState } from "react";
import { Bot, CheckCircle2, FileClock, FlaskConical, KeyRound, ListChecks, Plus, Stethoscope, Trash2, Upload, UserRoundCheck, Users } from "lucide-react";
import toast from "react-hot-toast";
import { createClinicWebappService, deleteClinicWebappService, getClinicWebappServices, getClinicWorkspaceSettings, updateClinicWorkspaceSettings, uploadClinicLogoData } from "../../../lib/api";

export default function BotIntegrationSection() {
  const [data, setData] = useState<any>(null);
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [services,setServices]=useState<any[]>([]);
  const [serviceForm,setServiceForm]=useState({name:"",description:"",price:""});
  const load = async () => { const [settings, catalog] = await Promise.all([getClinicWorkspaceSettings(), getClinicWebappServices()]); setData(settings.data || {}); setServices(catalog.data || []); };
  useEffect(() => { void load().catch(() => toast.error("Bot sozlamalari yuklanmadi")); }, []);

  const save = async () => {
    if (!token) return toast.error("BotFather tokenini kiriting");
    setSaving(true);
    try {
      const response = await updateClinicWorkspaceSettings({ telegramBotToken: token });
      setData(response.data || {});
      setToken("");
      toast.success("Bot tekshirildi va ishga tushirildi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Bot ulanmagan");
    } finally { setSaving(false); }
  };

  const uploadLogo = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Faqat PNG, JPG yoki WEBP rasm tanlang");
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d"); if (!context) throw new Error("Rasmni tayyorlab bo‘lmadi");
      context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      const response = await uploadClinicLogoData(canvas.toDataURL("image/jpeg", 0.86));
      setData((current: any) => ({ ...current, logoUrl: `${response.data.logoUrl}?v=${Date.now()}` }));
      toast.success("Klinika logosi saqlandi");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "Logo yuklanmadi");
    } finally { setUploading(false); }
  };

  const toggleFeature = async (key: string, enabled: boolean) => {
    const next = { ...(data.botWebappSettings || {}), [key]: enabled };
    setData((current: any) => ({ ...current, botWebappSettings: next }));
    try {
      const response = await updateClinicWorkspaceSettings({ botWebappSettings: next });
      setData(response.data || {});
      toast.success("Webapp bo‘limlari yangilandi");
    } catch (error: any) {
      await load();
      toast.error(error?.response?.data?.message || "Sozlama saqlanmadi");
    }
  };

  if (!data) return <div className="rounded-2xl border bg-white p-8 text-center text-sm text-ink-300">Yuklanmoqda...</div>;
  if (!data.botAccessEnabled) return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center"><Bot className="mx-auto h-10 w-10 text-amber-600"/><h3 className="mt-3 text-xl font-bold">Bot ulash uchun ruxsat kerak</h3><p className="mt-2 text-sm text-ink-500">Asosiy admin “Klinika botlari” bo‘limidan ruxsat berishi kerak.</p></section>;

  return <section className="rounded-2xl border bg-white p-6">
    <h3 className="text-xl font-bold">Klinikaning rasmiy boti</h3>
    <p className="text-sm text-ink-400">Bot va webapp faqat klinikangiz ma’lumotlarini ko‘rsatadi.</p>
    <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl bg-ink-50 p-4">
      <div className="grid h-20 w-28 place-items-center overflow-hidden rounded-xl bg-white">{data.logoUrl ? <img src={data.logoUrl} alt="Klinika logosi" className="h-full w-full object-contain"/> : <Bot className="h-8 w-8 text-ink-200"/>}</div>
      <label className={`cursor-pointer rounded-xl px-4 py-3 text-sm font-bold ${uploading ? "bg-ink-100 text-ink-400" : "bg-primary-400"}`}><Upload className="mr-2 inline h-4 w-4"/>{uploading ? "Yuklanmoqda..." : "Klinika logosini yuklash"}<input disabled={uploading} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { void uploadLogo(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label>
    </div>
    {data.telegramBotConnected && <div className="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-700"><CheckCircle2 className="h-5 w-5"/><b>{data.telegramBotUsername || "Bot ulangan"}</b><span className="ml-auto flex items-center gap-1 text-sm"><Users className="h-4 w-4"/>{data.botUsersCount || 0} bemor</span></div>}
    <label className="mt-5 block text-sm font-semibold">BotFather tokeni<div className="relative"><KeyRound className="absolute left-3 top-4 h-4 w-4 text-ink-300"/><input disabled={saving} type="password" value={token} onChange={event => setToken(event.target.value)} className="mt-1 w-full rounded-xl border py-3 pl-10 pr-4" placeholder="123456:ABC..."/></div></label>
    <div className="mt-4 flex gap-3"><button disabled={saving} onClick={() => void save()} className="rounded-xl bg-primary-400 px-5 py-3 font-bold disabled:opacity-60">{saving ? "Tekshirilmoqda..." : "Botni ulash"}</button>{data.telegramBotConnected && <button disabled={saving} onClick={async () => { setSaving(true); try { setData((await updateClinicWorkspaceSettings({telegramBotToken:"",disconnectBot:true})).data); toast.success("Bot uzildi"); } finally { setSaving(false); } }} className="rounded-xl border border-red-200 px-5 py-3 font-bold text-red-600">Uzish</button>}</div>
    <div className="mt-7 border-t pt-6">
      <h4 className="text-lg font-bold">Bot webapp bo‘limlari</h4>
      <p className="mt-1 text-sm text-ink-400">Faqat klinikangizga tegishli ma’lumotlar ko‘rsatiladi. Kerakli xizmatlarni yoqing yoki o‘chiring.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[
          ["doctors", "Shifokorlar", "Faqat klinika shifokorlari", Stethoscope],
          ["services", "Xizmatlar", "Klinika mutaxassislik va xizmatlari", ListChecks],
          ["appointments", "Navbatlar", "Qabulga yozilish va navbatlar", UserRoundCheck],
          ["medicalHistory", "Kasallik tarixi", "Tashxis, retsept va ko‘riklar", FileClock],
          ["labResults", "Analiz natijalari", "Laboratoriya, rentgen va UZI", FlaskConical],
          ["homeNurse", "Uyga hamshira", "Uyga hamshira chaqirish", Users],
        ].map(([key, title, description, Icon]: any) => {
          const enabled = data.botWebappSettings?.[key] !== false;
          return <article key={key} className={`rounded-2xl border p-4 ${enabled ? "border-amber-200 bg-amber-50/60" : "border-line bg-ink-50"}`}>
            <div className="flex items-start gap-3"><span className={`grid h-10 w-10 place-items-center rounded-xl ${enabled ? "bg-primary-400 text-ink-950" : "bg-ink-100 text-ink-400"}`}><Icon className="h-5 w-5"/></span><div className="min-w-0 flex-1"><b className="text-sm">{title}</b><p className="mt-1 text-xs leading-5 text-ink-400">{description}</p></div><button type="button" role="switch" aria-checked={enabled} onClick={() => void toggleFeature(key, !enabled)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? "bg-emerald-500" : "bg-slate-300"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${enabled ? "left-6" : "left-1"}`}/></button></div>
          </article>;
        })}
      </div>
    </div>
    <div className="mt-7 border-t pt-6">
      <h4 className="text-lg font-bold">Klinika xizmatlari katalogi</h4><p className="mt-1 text-sm text-ink-400">Bot webappida faqat shu ro‘yxatdagi xizmatlar ko‘rinadi.</p>
      <div className="mt-4 grid gap-3 rounded-2xl bg-ink-50 p-4 md:grid-cols-[1fr_1.3fr_180px_auto]"><input value={serviceForm.name} onChange={e=>setServiceForm({...serviceForm,name:e.target.value})} placeholder="Xizmat nomi" className="input"/><input value={serviceForm.description} onChange={e=>setServiceForm({...serviceForm,description:e.target.value})} placeholder="Qisqa izoh" className="input"/><input type="number" min="0" value={serviceForm.price} onChange={e=>setServiceForm({...serviceForm,price:e.target.value})} placeholder="Narxi" className="input"/><button onClick={async()=>{if(!serviceForm.name.trim())return toast.error('Xizmat nomini kiriting');try{await createClinicWebappService({...serviceForm,price:Number(serviceForm.price||0)});setServiceForm({name:"",description:"",price:""});await load();toast.success('Xizmat qo‘shildi')}catch(error:any){toast.error(error?.response?.data?.message||'Xizmat qo‘shilmadi')}}} className="flex items-center justify-center gap-2 rounded-xl bg-ink-900 px-4 py-3 text-sm font-bold text-white"><Plus className="h-4 w-4"/>Qo‘shish</button></div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">{services.map(item=><article key={item.id} className="flex items-center gap-3 rounded-2xl border p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50"><ListChecks className="h-5 w-5 text-amber-600"/></span><div className="min-w-0 flex-1"><b className="block truncate text-sm">{item.name}</b><p className="truncate text-xs text-ink-400">{item.description||'Klinika xizmati'} · {Number(item.price||0).toLocaleString()} so‘m</p></div><button onClick={async()=>{if(confirm('Xizmat o‘chirilsinmi?')){await deleteClinicWebappService(item.id);await load()}}} className="rounded-xl border border-red-200 p-2 text-red-500"><Trash2 className="h-4 w-4"/></button></article>)}</div>
    </div>
  </section>;
}
