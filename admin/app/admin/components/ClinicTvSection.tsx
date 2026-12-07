"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, ExternalLink, Film, ImageIcon, MonitorPlay, RefreshCw, Trash2, Tv, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { deleteClinicTvAd, getClinicTv, getClinicTvAds, pairClinicTv, resetClinicTv, updateClinicTvAd, uploadClinicTvAd } from "../../../lib/api";

type Ad = { id: string; title: string | null; mediaUrl: string; mediaType: "IMAGE" | "VIDEO"; durationSec: number; sortOrder: number; isActive: boolean };

/**
 * Zal tablosi: registratura/kutish zalidagi televizorda klinikaning barcha shifokorlari
 * va ularning hozirgi navbat raqami jonli ko'rinadi (tv.bees.uz/c/<kod>).
 */
export default function ClinicTvSection() {
  const [info, setInfo] = useState<{ url: string | null; pairUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    getClinicTv().then((r) => setInfo(r.data)).catch((e) => toast.error(e?.response?.data?.message || "Ma'lumot yuklanmadi"));
  }, []);

  const pair = async () => {
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) return toast.error("Televizordagi 6 xonali kodni kiriting");
    setBusy("pair");
    try {
      const { data } = await pairClinicTv(clean);
      setInfo((prev) => ({ pairUrl: prev?.pairUrl || "https://tv.bees.uz", url: data.url }));
      setCode("");
      toast.success("Televizor ulandi — ekran bir necha soniyada ochiladi");
    } catch (e: any) { toast.error(e?.response?.data?.message || "Ulab bo‘lmadi"); }
    finally { setBusy(""); }
  };

  const reset = async () => {
    if (!confirm("Barcha ulangan zal televizorlari uziladi. Davom etasizmi?")) return;
    setBusy("reset");
    try { const { data } = await resetClinicTv(); setInfo(data); toast.success("Eski televizorlar uzildi"); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Xatolik"); }
    finally { setBusy(""); }
  };

  const copy = async () => {
    if (!info?.url) return;
    try { await navigator.clipboard.writeText(info.url); toast.success("Havola nusxalandi"); }
    catch { toast.error("Nusxalab bo‘lmadi"); }
  };

  return <div className="space-y-5">
    <section className="overflow-hidden rounded-2xl bg-ink-900 p-6 text-white">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-400 text-ink-950"><MonitorPlay className="h-6 w-6" /></div>
      <h2 className="mt-4 text-2xl font-bold">Zal tablosi (TV)</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-300">Kutish zalidagi televizorda barcha shifokorlar, xonalar va hozirgi navbat raqamlari jonli ko‘rinadi. Shifokor raqam chaqirganda ekranda katta animatsiya chiqadi va ovozli e’lon qilinadi.</p>
    </section>

    <section className="rounded-2xl border border-line bg-white p-6">
      <h3 className="text-lg font-bold text-ink-950">Televizorni ulash</h3>
      <ol className="mt-2 max-w-2xl list-decimal space-y-1 pl-5 text-sm text-ink-500">
        <li>Televizor brauzerida <b>tv.bees.uz</b> ni oching — ekranda 6 xonali kod chiqadi.</li>
        <li>Kodni pastga kiriting va “Ulash” ni bosing.</li>
        <li>Ovoz uchun televizor pultida bir marta <b>OK</b> tugmasini bosing.</li>
      </ol>
      <div className="mt-5 flex max-w-xl flex-col gap-2 sm:flex-row">
        <input inputMode="numeric" autoComplete="off" maxLength={7} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} onKeyDown={(e) => e.key === "Enter" && void pair()} placeholder="Masalan: 482 913" className="h-12 flex-1 rounded-xl border border-line px-4 text-center text-lg font-bold tracking-[0.2em] outline-none focus:border-primary-400" />
        <button disabled={!!busy} onClick={() => void pair()} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary-400 px-6 font-bold text-ink-950 hover:bg-primary-500 disabled:opacity-50"><Tv className="h-4 w-4" />{busy === "pair" ? "Ulanmoqda…" : "Ulash"}</button>
      </div>
      <p className="mt-3 max-w-2xl text-xs text-ink-400">Har bir shifokor eshigi tepasidagi televizorni shifokorning o‘zi ulaydi: Shifokor paneli → Sozlamalar → “Eshik tepasidagi televizor”.</p>
    </section>

    {info?.url && <section className="rounded-2xl border border-line bg-white p-6">
      <h3 className="text-lg font-bold text-ink-950">Tablo havolasi</h3>
      <p className="mt-1 text-sm text-ink-400">Kodsiz ochish uchun (masalan, kompyuter monitorida).</p>
      <div className="mt-3 flex max-w-2xl items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-ink-50 px-3 py-2.5 text-xs">{info.url}</code>
        <button onClick={() => void copy()} className="grid h-10 w-10 place-items-center rounded-xl border text-ink-500 hover:bg-ink-50" aria-label="Nusxalash"><Copy className="h-4 w-4" /></button>
        <a href={info.url} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-xl border text-ink-500 hover:bg-ink-50" aria-label="Ochish"><ExternalLink className="h-4 w-4" /></a>
      </div>
      <button disabled={!!busy} onClick={() => void reset()} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-rose-600 disabled:opacity-50"><RefreshCw className="h-4 w-4" />Barcha televizorlarni uzish (yangi havola)</button>
    </section>}
    <TvAdsManager />
  </div>;
}

/** Reklamalar: klinikaning barcha TV larida (zal + shifokor eshiklari) aylanadi. */
function TvAdsManager() {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [duration, setDuration] = useState(10);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    try { const { data } = await getClinicTvAds(); setAds(data); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Reklamalar yuklanmadi"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) return toast.error("Fayl 24 MB dan katta. Videoni siqib (720p) qayta yuklang");
    const form = new FormData();
    form.append("file", file);
    form.append("durationSec", String(duration));
    if (title.trim()) form.append("title", title.trim());
    setProgress(0);
    try {
      await uploadClinicTvAd(form, setProgress);
      setTitle("");
      toast.success("Reklama qo‘shildi — televizorlarda darhol ko‘rinadi");
      await load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Yuklab bo‘lmadi"); }
    finally { setProgress(null); if (fileRef.current) fileRef.current.value = ""; }
  };

  const patch = async (ad: Ad, data: Partial<Ad>) => {
    try { await updateClinicTvAd(ad.id, data as any); await load(); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Saqlanmadi"); }
  };

  const move = async (index: number, dir: -1 | 1) => {
    const other = ads[index + dir];
    const ad = ads[index];
    if (!other) return;
    try {
      await Promise.all([updateClinicTvAd(ad.id, { sortOrder: other.sortOrder }), updateClinicTvAd(other.id, { sortOrder: ad.sortOrder === other.sortOrder ? ad.sortOrder + dir : ad.sortOrder })]);
      await load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Saqlanmadi"); }
  };

  const remove = async (ad: Ad) => {
    if (!confirm("Reklama o‘chirilsinmi? Fayl ham o‘chadi.")) return;
    try { await deleteClinicTvAd(ad.id); toast.success("O‘chirildi"); await load(); }
    catch (e: any) { toast.error(e?.response?.data?.message || "O‘chirib bo‘lmadi"); }
  };

  return <section className="rounded-2xl border border-line bg-white p-6">
    <h3 className="text-lg font-bold text-ink-950">Reklamalar</h3>
    <p className="mt-1 max-w-2xl text-sm text-ink-400">Klinikaning barcha televizorlarida aylanadi: shifokor eshigi ekranida chap tomonda (navbat raqami o‘ngda doim ko‘rinadi), zal tablosida esa tablo bilan almashinib. Rasm (JPG, PNG, WEBP) yoki video (MP4, 24 MB gacha). Video ovozsiz o‘ynaydi — navbat e’lonlari bilan aralashmaydi. Navbat chaqirilganda reklama to‘xtab, raqam ko‘rsatiladi.</p>

    <div className="mt-5 grid max-w-3xl gap-3 sm:grid-cols-[1fr_auto_auto]">
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Nomi (ixtiyoriy), masalan: Bolalar allergologiyasi" className="h-12 rounded-xl border border-line px-4 outline-none focus:border-primary-400" />
      <label className="flex h-12 items-center gap-2 rounded-xl border border-line px-3 text-sm text-ink-500" title="Rasm necha soniya turadi (video oxirigacha o‘ynaydi)">Rasm:
        <input type="number" min={3} max={120} value={duration} onChange={(e) => setDuration(Math.min(120, Math.max(3, Number(e.target.value) || 10)))} className="w-14 bg-transparent text-center font-bold text-ink-900 outline-none" /> soniya
      </label>
      <button disabled={progress !== null} onClick={() => fileRef.current?.click()} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary-400 px-5 font-bold text-ink-950 hover:bg-primary-500 disabled:opacity-60">
        <Upload className="h-4 w-4" />{progress !== null ? `Yuklanmoqda… ${progress}%` : "Rasm yoki video yuklash"}
      </button>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
    </div>

    <div className="mt-5 space-y-2">
      {loading ? <p className="text-sm text-ink-400">Yuklanmoqda…</p> : ads.length === 0 ? <p className="rounded-xl bg-ink-50 px-4 py-6 text-center text-sm text-ink-400">Hali reklama yo‘q. Reklama bo‘lmasa, televizorlarda faqat navbat ko‘rinadi.</p> : ads.map((ad, index) => (
        <div key={ad.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${ad.isActive ? "border-line" : "border-dashed border-line opacity-60"}`}>
          <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-black">
            {ad.mediaType === "VIDEO"
              ? <video src={ad.mediaUrl} muted playsInline preload="metadata" className="h-full w-full object-contain" />
              : <img src={ad.mediaUrl} alt="" className="h-full w-full object-contain" />}
            <span className="absolute left-1 top-1 rounded bg-black/60 p-0.5 text-white">{ad.mediaType === "VIDEO" ? <Film className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink-900">{ad.title || (ad.mediaType === "VIDEO" ? "Video" : "Rasm")}</p>
            <p className="text-xs text-ink-400">{ad.mediaType === "VIDEO" ? "Oxirigacha o‘ynaydi" : <>Ekranda <input type="number" min={3} max={120} defaultValue={ad.durationSec} onBlur={(e) => { const v = Math.min(120, Math.max(3, Number(e.target.value) || 10)); if (v !== ad.durationSec) void patch(ad, { durationSec: v }); }} className="w-12 rounded border border-line text-center" /> soniya</>}{!ad.isActive && " · o‘chirilgan"}</p>
          </div>
          <div className="flex items-center gap-1">
            <button disabled={index === 0} onClick={() => void move(index, -1)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-ink-50 disabled:opacity-30" aria-label="Yuqoriga"><ArrowUp className="h-4 w-4" /></button>
            <button disabled={index === ads.length - 1} onClick={() => void move(index, 1)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-ink-50 disabled:opacity-30" aria-label="Pastga"><ArrowDown className="h-4 w-4" /></button>
            <button onClick={() => void patch(ad, { isActive: !ad.isActive })} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-ink-50" aria-label={ad.isActive ? "Vaqtincha o‘chirish" : "Yoqish"} title={ad.isActive ? "Vaqtincha o‘chirish" : "Yoqish"}>{ad.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
            <button onClick={() => void remove(ad)} className="grid h-9 w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" aria-label="O‘chirish"><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
      ))}
    </div>
  </section>;
}
