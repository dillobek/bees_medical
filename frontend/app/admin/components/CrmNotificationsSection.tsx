"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, ImagePlus, Send, X } from "lucide-react";
import toast from "react-hot-toast";
import { createFounderCrmNotification, getFounderCrmNotifications } from "../../../lib/api";
import { Button, Field, fieldClass, formatDateTime, textareaClass } from "../../../components/panel/kit";
import { Card, CardHeader, EmptyState } from "../../../components/panel/ui";

export default function CrmNotificationsSection() {
  const [rows, setRows] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(() => getFounderCrmNotifications().then((response) => setRows(response.data || [])), []);
  useEffect(() => { void load().catch(() => toast.error("CRM xabarlari yuklanmadi")); }, [load]);

  const selectImage = (file?: File) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) { toast.error("JPG, PNG yoki WEBP rasm tanlang (5 MB gacha)"); return; }
    setImage(file);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const send = async () => {
    if (!title.trim() || !body.trim() || !image) { toast.error("Rasm, sarlavha va xabar matnini kiriting"); return; }
    setSending(true);
    try {
      const data = new FormData();
      data.append("title", title.trim()); data.append("body", body.trim()); data.append("image", image);
      await createFounderCrmNotification(data);
      setTitle(""); setBody(""); setImage(null); setPreview("");
      toast.success("Xabar barcha klinika CRM kabinetlariga yuborildi");
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Xabar yuborilmadi"); }
    finally { setSending(false); }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <CardHeader icon={BellRing} title="Yangi xabar" subtitle="Barcha klinika CRM kabinetlarida qo‘ng‘iroqcha orqali ko‘rinadi." />
        <div className="mt-5 space-y-4">
          <Field label="Rasm" required hint="JPG, PNG yoki WEBP, 5 MB gacha">
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => selectImage(e.target.files?.[0])} className="hidden" id="crm-notification-image" />
            <span onClick={() => document.getElementById("crm-notification-image")?.click()}
              className="relative flex min-h-40 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-ink-50/60 transition hover:border-primary-300">
              {preview ? <img src={preview} alt="Xabar rasmi" className="h-52 w-full object-cover" /> : <span className="flex flex-col items-center gap-2 text-sm text-ink-400"><ImagePlus className="h-7 w-7" />Rasm tanlash</span>}
            </span>
          </Field>
          {preview && <button onClick={() => { setImage(null); setPreview(""); }} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"><X className="h-3.5 w-3.5" />Rasmni olib tashlash</button>}
          <Field label="Sarlavha" required><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Masalan: Yangi imkoniyat qo‘shildi" className={fieldClass} /></Field>
          <Field label="Xabar matni" required hint={`${body.length} / 2000`}><textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={6} placeholder="O‘zgarish haqida batafsil…" className={textareaClass} /></Field>
          <Button icon={Send} disabled={sending} onClick={() => void send()} className="w-full">{sending ? "Yuborilmoqda…" : "Barcha klinikalarga yuborish"}</Button>
        </div>
      </Card>

      <Card padded={false} className="overflow-hidden">
        <CardHeader className="px-5 pt-5 sm:px-6" icon={BellRing} title="Yuborilgan xabarlar" subtitle="Oxirgi 50 ta bildirishnoma" />
        {rows.length ? (
          <ul className="mt-4 divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id} className="flex gap-4 px-5 py-4 sm:px-6">
                {row.imageUrl ? <img src={row.imageUrl} alt="" className="h-20 w-28 shrink-0 rounded-xl object-cover" /> : <span className="grid h-20 w-28 shrink-0 place-items-center rounded-xl bg-ink-50 text-ink-300"><BellRing className="h-5 w-5" /></span>}
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">{row.title}</p>
                  <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-ink-500">{row.body}</p>
                  <time className="mt-2 block text-xs tabular-nums text-ink-400">{formatDateTime(row.createdAt)}</time>
                </div>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={BellRing} title="Hali xabar yuborilmagan" text="Birinchi xabarni chap tomondagi forma orqali yuboring." />}
      </Card>
    </div>
  );
}
