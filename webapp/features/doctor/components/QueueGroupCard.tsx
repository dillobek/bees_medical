import { useCallback, useEffect, useRef, useState } from 'react';
import { Megaphone, Send, Unlink, Link2, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { createDoctorQueueGroupLink, getDoctorQueueGroup, testDoctorQueueGroup, unlinkDoctorQueueGroup } from '../../../lib/api';

/**
 * Shifokor navbatni chaqirganda xabar boradigan Telegram guruh.
 * Ulash: bir martalik havola -> Telegram guruh tanlanadi -> bot qo'shiladi va avtomatik bog'lanadi.
 */
export default function QueueGroupCard({ doctorId }: { doctorId: string | null }) {
  const [group, setGroup] = useState<{ linked: boolean; title: string | null; pending?: boolean } | null>(null);
  const [link, setLink] = useState<{ url: string; command: string; expiresInMinutes: number } | null>(null);
  const [busy, setBusy] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    if (!doctorId) return null;
    try {
      const { data } = await getDoctorQueueGroup(doctorId);
      setGroup(data);
      return data;
    } catch {
      return null;
    }
  }, [doctorId]);

  useEffect(() => {
    void load();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [load]);

  const stopPolling = () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };

  const openTelegram = (url: string) => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, '_blank', 'noopener');
  };

  const startLink = async () => {
    if (!doctorId) return;
    setBusy('link');
    try {
      const { data } = await createDoctorQueueGroupLink(doctorId);
      setLink(data);
      openTelegram(data.url);
      // Guruh ulanganini kutamiz (bot kodni qabul qilganda holat o'zgaradi).
      stopPolling();
      const startedAt = Date.now();
      pollRef.current = setInterval(async () => {
        const state = await load();
        if (state && !state.pending && state.linked) {
          stopPolling();
          setLink(null);
          toast.success('Telegram guruh ulandi');
        } else if (state && !state.pending) {
          // Havola eskirdi yoki bekor bo'ldi
          stopPolling();
          setLink(null);
        } else if (Date.now() - startedAt > data.expiresInMinutes * 60_000) stopPolling();
      }, 4000);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Havolani olib bo‘lmadi');
    } finally {
      setBusy('');
    }
  };

  const test = async () => {
    if (!doctorId) return;
    setBusy('test');
    try { await testDoctorQueueGroup(doctorId); toast.success('Guruhga sinov xabari yuborildi'); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Sinov xabari yuborilmadi'); }
    finally { setBusy(''); }
  };

  const unlink = async () => {
    if (!doctorId || !confirm('Telegram guruh uzilsinmi? Navbat xabarlari guruhga bormaydi.')) return;
    setBusy('unlink');
    try { const { data } = await unlinkDoctorQueueGroup(doctorId); setGroup(data); toast.success('Guruh uzildi'); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Uzib bo‘lmadi'); }
    finally { setBusy(''); }
  };

  const copyCommand = async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link.command); toast.success('Buyruq nusxalandi'); }
    catch { toast.error('Nusxalab bo‘lmadi'); }
  };

  const btn = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-60';

  return (
    <div className="rounded-2xl border border-line p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-600"><Megaphone className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink-900">Navbat guruhi (Telegram)</h3>
          <p className="mt-1 text-sm text-ink-400">“Chaqirish” yoki “Keyingi navbat” bosilganda bot shu guruhga navbat raqamini yuboradi. Bemorning o‘ziga ham bot orqali xabar boradi.</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-canvas/60 px-4 py-3 text-sm">
        {group === null ? <span className="text-ink-400">Yuklanmoqda…</span>
          : group.linked ? <span className="text-emerald-700">✅ Ulangan: <b>{group.title || 'Telegram guruh'}</b></span>
          : <span className="text-ink-500">Guruh ulanmagan</span>}
      </div>

      {link && (
        <div className="mt-3 space-y-2 rounded-xl border border-dashed border-line px-4 py-3 text-sm text-ink-600">
          <p>Telegramda guruhni tanlang va botni qo‘shing — guruh avtomatik ulanadi. Havola {link.expiresInMinutes} daqiqa amal qiladi.</p>
          <p className="text-xs text-ink-400">Bot allaqachon guruhda bo‘lsa, quyidagi buyruqni guruhga yuboring:</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2 py-1.5 text-xs ring-1 ring-line">{link.command}</code>
            <button type="button" onClick={() => void copyCommand()} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-50" aria-label="Nusxalash"><Copy className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={!doctorId || !!busy} onClick={() => void startLink()} className={`${btn} bg-ink-900 text-white hover:bg-ink-800`}>
          <Link2 className="h-4 w-4" /> {busy === 'link' ? 'Kuting…' : group?.linked ? 'Boshqa guruhga ulash' : 'Guruhni ulash'}
        </button>
        {group?.linked && (
          <>
            <button type="button" disabled={!!busy} onClick={() => void test()} className={`${btn} bg-white text-ink-700 ring-1 ring-line hover:bg-ink-50`}><Send className="h-4 w-4" /> {busy === 'test' ? 'Yuborilmoqda…' : 'Sinov xabari'}</button>
            <button type="button" disabled={!!busy} onClick={() => void unlink()} className={`${btn} text-rose-600 hover:bg-rose-50`}><Unlink className="h-4 w-4" /> Uzish</button>
          </>
        )}
      </div>
    </div>
  );
}
