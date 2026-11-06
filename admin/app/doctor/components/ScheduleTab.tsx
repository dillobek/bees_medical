import { useState, useEffect, useCallback } from 'react';
import { CalendarDays, Clock, Check, X, Pencil, Trash2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { getDoctorSchedule, upsertDoctorSchedule, deleteDoctorScheduleDay } from '../../../lib/api';

const DAY_NAMES = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

interface ScheduleTabProps { doctor: any; }

export default function ScheduleTab({ doctor }: ScheduleTabProps) {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [editDay, setEditDay] = useState<number | null>(null);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');

  const load = useCallback(async () => {
    try { const { data } = await getDoctorSchedule(doctor.id); setSchedules(data); }
    catch { toast.error('Xatolik'); }
  }, [doctor.id]);

  useEffect(() => { load(); }, [load]);

  const save = async (day: number) => {
    try {
      await upsertDoctorSchedule(doctor.id, day, { startTime, endTime });
      toast.success('Saqlandi'); setEditDay(null); load();
    } catch { toast.error('Xatolik'); }
  };

  const remove = async (day: number) => {
    if (!confirm("Dam olish kuni qilinsinmi?")) return;
    try { await deleteDoctorScheduleDay(doctor.id, day); toast.success("O'chirildi"); load(); }
    catch { toast.error('Xatolik'); }
  };

  const getSchedule = (day: number) => schedules.find((s: any) => s.dayOfWeek === day);

  return (
    <div>
      <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-ink-900">
        <CalendarDays className="w-5 h-5 text-primary-600" /> Ish jadvali
      </h2>
      <div className="space-y-2">
        {DAY_NAMES.map((name, i) => {
          const sch = getSchedule(i);
          const isEditing = editDay === i;
          return (
            <div key={i} className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-2 transition ${isEditing ? 'border-primary-400 bg-[#fffbf0]' : 'border-line bg-white'}`}>
              <div className="font-medium text-ink-900 w-28 shrink-0">{name}</div>

              {isEditing ? (
                <div className="flex items-center gap-2 flex-1 justify-end flex-wrap">
                  <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)}
                    className="h-9 rounded-lg border border-line px-2 text-sm outline-none focus:border-primary-400" title="Boshlanish" />
                  <span className="text-ink-400">—</span>
                  <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)}
                    className="h-9 rounded-lg border border-line px-2 text-sm outline-none focus:border-primary-400" title="Tugash" />
                  <button onClick={() => save(i)} className="w-8 h-8 rounded-lg bg-ink-900 text-white flex items-center justify-center hover:bg-[#333] transition" title="Saqlash">
                    <Check className="w-4 h-4" />
                  </button>
                  <button onClick={() => setEditDay(null)} className="w-8 h-8 rounded-lg bg-canvas text-ink-400 flex items-center justify-center hover:bg-[#e8e8e8] transition" title="Bekor">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : sch ? (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-ink-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-primary-600" /> {sch.startTime} — {sch.endTime}
                  </span>
                  <button onClick={() => { setEditDay(i); setStartTime(sch.startTime); setEndTime(sch.endTime); }}
                    className="w-7 h-7 rounded-lg bg-canvas text-ink-400 flex items-center justify-center hover:bg-[#e8e8e8] transition" title="Tahrirlash">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => remove(i)}
                    className="w-7 h-7 rounded-lg bg-red-50 text-red-400 flex items-center justify-center hover:bg-red-100 transition" title="O'chirish">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-ink-300">Dam olish kuni</span>
                  <button onClick={() => { setEditDay(i); setStartTime('09:00'); setEndTime('18:00'); }}
                    className="w-7 h-7 rounded-lg bg-primary-400/15 text-primary-600 flex items-center justify-center hover:bg-primary-400/25 transition" title="Qo'shish">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}