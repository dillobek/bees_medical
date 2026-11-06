import { useState, useEffect, useCallback } from 'react';
import { Umbrella, Trash2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { getDoctorTimeOffs, createDoctorTimeOff, deleteDoctorTimeOff } from '../../../lib/api';

interface TimeOffTabProps { doctor: any; }

export default function TimeOffTab({ doctor }: TimeOffTabProps) {
  const [list, setList] = useState<any[]>([]);
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const today = new Date().toISOString().split('T')[0];

  const load = useCallback(async () => {
    try { const { data } = await getDoctorTimeOffs(doctor.id); setList(data); }
    catch { toast.error('Xatolik'); }
  }, [doctor.id]);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (!date) return toast.error('Sanani tanlang');
    setLoading(true);
    try {
      await createDoctorTimeOff(doctor.id, { date, startTime: startTime || undefined, endTime: endTime || undefined, reason: reason || undefined });
      toast.success("Dam olish qo'shildi");
      setDate(''); setStartTime(''); setEndTime(''); setReason(''); load();
    } catch { toast.error('Xatolik'); }
    setLoading(false);
  };

  const remove = async (id: string) => {
    if (!confirm("O'chirilsinmi?")) return;
    try { await deleteDoctorTimeOff(doctor.id, id); toast.success("O'chirildi"); load(); }
    catch { toast.error('Xatolik'); }
  };

  const inputCls = "w-full h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink-900 outline-none transition focus:border-primary-400";

  return (
    <div>
      <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-ink-900">
        <Umbrella className="w-5 h-5 text-primary-600" /> Dam olish kunlari
      </h2>

      {/* Add form */}
      <div className="bg-[#fafafa] rounded-2xl border border-line p-5 mb-6">
        <h3 className="font-semibold text-ink-900 mb-4 flex items-center gap-2">
          <Plus className="w-4 h-4 text-primary-600" /> Yangi dam olish
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-ink-400 mb-1.5 block">Sana</label>
            <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} title="Sana" />
          </div>
          <div>
            <label className="text-xs font-medium text-ink-400 mb-1.5 block">Sabab (ixtiyoriy)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sabab" className={inputCls} />
          </div>
          <div>
            <label className="text-xs font-medium text-ink-400 mb-1.5 block">Boshlanish (ixtiyoriy)</label>
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} title="Boshlanish" />
          </div>
          <div>
            <label className="text-xs font-medium text-ink-400 mb-1.5 block">Tugash (ixtiyoriy)</label>
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} title="Tugash" />
          </div>
        </div>
        <button onClick={submit} disabled={loading}
          className="mt-4 h-11 px-6 rounded-xl bg-primary-400 text-sm font-bold text-ink-900 hover:bg-primary-500 transition disabled:opacity-60">
          {loading ? 'Saqlanmoqda...' : "Qo'shish"}
        </button>
      </div>

      {/* List */}
      <div className="space-y-2">
        {list.map((t: any) => (
          <div key={t.id} className="flex items-center justify-between px-4 py-3 bg-white rounded-xl border border-line">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-semibold text-ink-900">{t.date?.split('T')[0]}</span>
              {t.startTime && t.endTime
                ? <span className="text-sm text-ink-400">{t.startTime} — {t.endTime}</span>
                : <span className="text-sm text-ink-300">Kun bo'yi</span>
              }
              {t.reason && <span className="text-sm text-ink-300">· {t.reason}</span>}
            </div>
            <button onClick={() => remove(t.id)}
              className="w-8 h-8 rounded-lg bg-red-50 text-red-400 flex items-center justify-center hover:bg-red-100 transition shrink-0" title="O'chirish">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {list.length === 0 && (
          <div className="text-center py-10 text-sm text-ink-300">Dam olish kunlari yo'q</div>
        )}
      </div>
    </div>
  );
}