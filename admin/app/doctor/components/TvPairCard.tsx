import { useEffect, useState } from 'react';
import { Copy, MonitorPlay, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { getDoctorTv, pairDoctorTv, resetDoctorTv } from '../../../lib/api';

/**
 * Eshik tepasidagi televizor: TV da tv.bees.uz ochiladi va 6 xonali kod chiqadi —
 * shifokor shu yerga kodni kiritadi, televizor uning navbat ekraniga aylanadi.
 */
export default function TvPairCard({ doctorId }: { doctorId: string | null }) {
  const [info, setInfo] = useState<{ url: string | null; pairUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!doctorId) return;
    getDoctorTv(doctorId).then(({ data }) => setInfo(data)).catch(() => undefined);
  }, [doctorId]);

  const pair = async () => {
    const clean = code.replace(/\D/g, '');
    if (!doctorId || clean.length !== 6) return toast.error('Televizordagi 6 xonali kodni kiriting');
    setBusy('pair');
    try {
      const { data } = await pairDoctorTv(doctorId, clean);
      setInfo((prev) => ({ pairUrl: prev?.pairUrl || 'https://tv.bees.uz', url: data.url }));
      setCode('');
      toast.success('Televizor ulandi — ekran bir necha soniyada ochiladi');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Ulab bo‘lmadi');
    } finally {
      setBusy('');
    }
  };

  const reset = async () => {
    if (!doctorId || !confirm('Barcha ulangan televizorlar uziladi va qayta ulash kerak bo‘ladi. Davom etasizmi?')) return;
    setBusy('reset');
    try {
      const { data } = await resetDoctorTv(doctorId);
      setInfo(data);
      toast.success('Eski televizorlar uzildi');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Xatolik');
    } finally {
      setBusy('');
    }
  };

  const copy = async () => {
    if (!info?.url) return;
    try { await navigator.clipboard.writeText(info.url); toast.success('Havola nusxalandi'); }
    catch { toast.error('Nusxalab bo‘lmadi'); }
  };

  const btn = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-60';

  return (
    <div className="rounded-2xl border border-line p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600"><MonitorPlay className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink-900">Eshik tepasidagi televizor</h3>
          <p className="mt-1 text-sm text-ink-400">Televizorda <b>tv.bees.uz</b> ni oching — ekranda 6 xonali kod chiqadi. Kodni shu yerga kiriting: televizorda navbatingiz jonli ko‘rinadi va chaqiruvlar ovozli e’lon qilinadi.</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && void pair()}
          placeholder="Masalan: 482 913"
          className="h-11 flex-1 rounded-xl border border-line bg-white px-4 text-center text-lg font-bold tracking-[0.2em] text-ink-900 outline-none focus:border-primary-400"
        />
        <button type="button" disabled={!!busy || !doctorId} onClick={() => void pair()} className={`${btn} bg-ink-900 text-white hover:bg-ink-800`}>
          {busy === 'pair' ? 'Ulanmoqda…' : 'Televizorni ulash'}
        </button>
      </div>

      {info?.url && (
        <div className="mt-3 space-y-2 rounded-xl bg-canvas/60 px-4 py-3 text-sm">
          <p className="text-ink-600">Ekran havolasi (kodsiz ochish uchun):</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2 py-1.5 text-xs ring-1 ring-line">{info.url}</code>
            <button type="button" onClick={() => void copy()} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-50" aria-label="Nusxalash"><Copy className="h-4 w-4" /></button>
          </div>
          <button type="button" disabled={!!busy} onClick={() => void reset()} className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 disabled:opacity-60">
            <RefreshCw className="h-3.5 w-3.5" /> Barcha televizorlarni uzish (yangi havola)
          </button>
        </div>
      )}
    </div>
  );
}
