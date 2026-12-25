"use client";

// Click to'lov sozlamalari (faqat Founder). Asosiy manba — serverdagi yagona .env (CLICK_*):
// u to'ldirilgan bo'lsa forma faqat o'qish uchun. Aks holda kalitlar API bazasida saqlanadi.
// Maxfiy kalit hech qachon to'liq qaytarilmaydi — faqat oxirgi 4 belgisi.

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, CreditCard, KeyRound, Link2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { getClickSettings, updateClickSettings } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import { Button, Field, FormSection, fieldClass } from "../../../components/panel/kit";

export default function ClickSettingsSection() {
  const [view, setView] = useState<any>(null);
  const [form, setForm] = useState({ serviceId: "", merchantId: "", merchantUserId: "", secretKey: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const apply = (data: any) => {
    setView(data);
    setForm({ serviceId: data?.serviceId || "", merchantId: data?.merchantId || "", merchantUserId: data?.merchantUserId || "", secretKey: "" });
  };

  useEffect(() => {
    getClickSettings().then(({ data }) => apply(data)).catch((e) => toast.error(getErrorMsg(e, "Sozlamalar yuklanmadi"))).finally(() => setLoading(false));
  }, []);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: k === "secretKey" ? v : v.replace(/\D/g, "") }));

  const save = async () => {
    if (!form.serviceId || !form.merchantId) return toast.error("Service ID va Merchant ID ni kiriting");
    if (!view?.secretKeySet && !form.secretKey.trim()) return toast.error("Secret key ni kiriting");
    setSaving(true);
    try {
      const { data } = await updateClickSettings({
        serviceId: form.serviceId,
        merchantId: form.merchantId,
        merchantUserId: form.merchantUserId,
        ...(form.secretKey.trim() ? { secretKey: form.secretKey.trim() } : {}),
      });
      apply(data);
      toast.success("Click sozlamalari saqlandi");
    } catch (e) {
      toast.error(getErrorMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const copy = (text: string) => { void navigator.clipboard?.writeText(text); toast.success("Nusxa olindi"); };

  const locked = view?.source === "env";

  if (loading) return <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />;

  return (
    <div className="max-w-2xl space-y-4">
      <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${view?.configured ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
        {view?.configured ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <XCircle className="h-5 w-5 shrink-0" />}
        <p className="text-sm font-semibold">{view?.configured ? "Click ulangan — Mini App'da Click to'lovi ishlaydi." : "Click hali sozlanmagan — Mini App'da Click tugmasi \"Tez orada\" holatida."}</p>
      </div>

      {locked && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          Kalitlar serverdagi yagona sozlamalar faylida (<code>/opt/bees/.env</code>, <code>CLICK_*</code>) saqlangan. O‘zgartirish uchun o‘sha faylni tahrirlab, <code>docker compose up -d</code> qiling.
        </div>
      )}

      <FormSection title="Click kabineti ma'lumotlari" text="merchant.click.uz → Sozlamalar bo'limidan oling." icon={CreditCard}>
        <fieldset disabled={locked} className="grid gap-3 disabled:opacity-70 sm:grid-cols-2">
          <Field label="Service ID" required><input value={form.serviceId} onChange={(e) => set("serviceId", e.target.value)} className={fieldClass} inputMode="numeric" placeholder="12345" /></Field>
          <Field label="Merchant ID" required><input value={form.merchantId} onChange={(e) => set("merchantId", e.target.value)} className={fieldClass} inputMode="numeric" placeholder="12345" /></Field>
          <Field label="Merchant user ID" hint="Ixtiyoriy"><input value={form.merchantUserId} onChange={(e) => set("merchantUserId", e.target.value)} className={fieldClass} inputMode="numeric" placeholder="12345" /></Field>
          <Field label="Secret key" required={!view?.secretKeySet} hint={view?.secretKeySet ? `Saqlangan: ${view.secretKeyHint}. O'zgartirmasangiz bo'sh qoldiring.` : "Faqat shu yerda kiritiladi, hech qayerda ko'rsatilmaydi."}>
            <input value={form.secretKey} onChange={(e) => set("secretKey", e.target.value)} className={fieldClass} type="password" autoComplete="new-password" placeholder={view?.secretKeySet ? "••••••••" : "Secret key"} />
          </Field>
        </fieldset>
        {!locked && <div className="mt-4 flex justify-end">
          <Button icon={KeyRound} onClick={() => void save()} disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlash"}</Button>
        </div>}
      </FormSection>

      <FormSection title="Click kabinetiga kiritiladigan manzillar" text="Click kabinetida Prepare va Complete URL maydonlariga aynan shularni qo'ying." icon={Link2} tone="brand">
        {[["Prepare URL", view?.prepareUrl], ["Complete URL", view?.completeUrl]].map(([label, url]) => (
          <div key={label} className="mb-2 flex items-center gap-2 last:mb-0">
            <span className="w-28 shrink-0 text-xs font-semibold text-ink-500">{label}</span>
            <code className="min-w-0 flex-1 truncate rounded-lg bg-surface px-3 py-2 text-xs text-ink-800 ring-1 ring-line">{url}</code>
            <button type="button" onClick={() => copy(url)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-50" aria-label="Nusxa olish"><Copy className="h-4 w-4" /></button>
          </div>
        ))}
      </FormSection>
    </div>
  );
}
