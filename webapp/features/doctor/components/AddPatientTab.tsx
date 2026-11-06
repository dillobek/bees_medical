import { useState } from 'react';
import { UserPlus, Clock, AlertCircle, Umbrella } from 'lucide-react';
import toast from 'react-hot-toast';
import { createManualAppointment, getDoctorSchedule, getDoctorTimeOffs, getDoctorPanelSlots } from '../../../lib/api';

interface AddPatientTabProps { doctor: any; }

export default function AddPatientTab({ doctor }: AddPatientTabProps) {
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<any[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [manualStart, setManualStart] = useState('');
  const [manualEnd, setManualEnd] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [pnfl, setPnfl] = useState('');
  const [passportSeries, setPassportSeries] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [patientDigits, setPatientDigits] = useState('');
  const [loading, setLoading] = useState(false);
  const [useManual, setUseManual] = useState(false);
  const [isDayOff, setIsDayOff] = useState(false);
  const today = new Date().toISOString().split('T')[0];

  const PREFIX = '+998';
  const patientPhone = PREFIX + patientDigits;

  const handlePatientPhone = (val: string) => {
    if (!val.startsWith(PREFIX)) { setPatientDigits(''); return; }
    const after = val.slice(PREFIX.length).replace(/\D/g, '').slice(0, 9);
    setPatientDigits(after);
  };

  const isPhoneValid = !patientDigits || patientDigits.length === 9;

  const loadSlots = async (d: string) => {
    setDate(d); setSelectedSlot(''); setIsDayOff(false);
    try {
      const dayOfWeek = new Date(d).getDay();
      const { data: schedules } = await getDoctorSchedule(doctor.id);
      if (!(schedules || []).some((s: any) => s.dayOfWeek === dayOfWeek)) { setIsDayOff(true); setSlots([]); return; }
      const { data: timeoffs } = await getDoctorTimeOffs(doctor.id);
      if ((timeoffs || []).some((t: any) => t.date?.split('T')[0] === d && !t.startTime && !t.endTime)) { setIsDayOff(true); setSlots([]); return; }
      const { data } = await getDoctorPanelSlots(doctor.id, d);
      const available = Array.isArray(data) ? data.filter((s: any) => s.available !== false) : [];
      setSlots(available); setUseManual(available.length === 0);
    } catch { setSlots([]); setUseManual(true); }
  };

  const submit = async () => {
    let startTime = '', endTime = '';
    if (useManual) {
      if (!date || !manualStart || !manualEnd || !firstName || !lastName || (!pnfl && !passportSeries) || !patientDigits) return toast.error("Majburiy maydonlarni to'ldiring");
      startTime = manualStart; endTime = manualEnd;
    } else {
      if (!date || !selectedSlot || !firstName || !lastName || (!pnfl && !passportSeries) || !patientDigits) return toast.error("Majburiy maydonlarni to'ldiring");
      const parts = selectedSlot.split('-');
      startTime = parts[0].trim(); endTime = parts[1].trim();
    }
    if (!isPhoneValid) return toast.error("Telefon formati noto'g'ri");
    if (pnfl && !/^\d{14}$/.test(pnfl)) return toast.error("JSHSHIR 14 ta raqamdan iborat bo'lishi kerak");
    if (!pnfl && !/^[A-Z]{2}\d{7}$/.test(passportSeries)) return toast.error("Pasport seriyasini AB1234567 formatida kiriting");
    if (telegramUsername && !/^@?[a-zA-Z0-9_]{5,32}$/.test(telegramUsername)) return toast.error("Telegram username noto'g'ri");

    setLoading(true);
    try {
      await createManualAppointment(doctor.id, {
        date, startTime, endTime,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        pnfl,
        passportSeries: passportSeries || undefined,
        patientPhone,
        telegramUsername: telegramUsername || undefined,
      });
      toast.success("Bemor qo'shildi!");
      setFirstName(''); setLastName(''); setPnfl(''); setPassportSeries(''); setPatientDigits(''); setTelegramUsername('');
      setSelectedSlot(''); setManualStart(''); setManualEnd('');
      if (date) loadSlots(date);
    } catch (e: any) { toast.error(e?.response?.data?.message || 'Xatolik'); }
    setLoading(false);
  };

  const inputCls = "w-full h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink-900 outline-none transition focus:border-primary-400";

  return (
    <div>
      <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-ink-900">
        <UserPlus className="w-5 h-5 text-primary-600" /> Bemor qo'shish
      </h2>

      <div className="space-y-4 max-w-lg">
        <div>
          <label className="text-xs font-medium text-ink-400 mb-1.5 block">Sana</label>
          <input type="date" min={today} value={date} onChange={(e) => loadSlots(e.target.value)} className={inputCls} title="Sana tanlang" />
        </div>

        {date && isDayOff && (
          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 flex items-center gap-2 text-sm text-red-600 font-medium">
            <Umbrella className="w-4 h-4 shrink-0" /> Bu kun dam olish kuni — bemor qo'shib bo'lmaydi
          </div>
        )}

        {date && !isDayOff && slots.length > 0 && !useManual && (
          <div>
            <label className="text-xs font-medium text-ink-400 mb-1.5 block">Bo'sh vaqtlar</label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {slots.map((s: any) => {
                const label = typeof s === 'string' ? s : `${s.startTime}-${s.endTime}`;
                return (
                  <button key={label} onClick={() => setSelectedSlot(label)}
                    className={`h-10 rounded-xl border text-sm font-medium transition ${
                      selectedSlot === label ? 'bg-primary-400 border-primary-400 text-ink-900' : 'border-line bg-white hover:border-primary-400 text-ink-500'
                    }`}>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {date && !isDayOff && slots.length === 0 && !useManual && (
          <div className="rounded-xl border border-line bg-amber-50 px-4 py-3 flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="w-4 h-4 shrink-0" /> Bo'sh vaqt yo'q. Jadval sozlanmagan yoki barcha vaqtlar band.
          </div>
        )}

        {date && !isDayOff && (
          <button type="button" onClick={() => { setUseManual(!useManual); setSelectedSlot(''); }}
            className="text-sm text-primary-600 font-medium flex items-center gap-1.5 hover:underline">
            <Clock className="w-3.5 h-3.5" />
            {useManual ? "Bo'sh vaqtlardan tanlash" : "Vaqtni qo'lda kiritish"}
          </button>
        )}

        {useManual && !isDayOff && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-ink-400 mb-1.5 block">Boshlanish</label>
              <input type="time" value={manualStart} onChange={(e) => setManualStart(e.target.value)} className={inputCls} title="Boshlanish" />
            </div>
            <div>
              <label className="text-xs font-medium text-ink-400 mb-1.5 block">Tugash</label>
              <input type="time" value={manualEnd} onChange={(e) => setManualEnd(e.target.value)} className={inputCls} title="Tugash" />
            </div>
          </div>
        )}

        {!isDayOff && (
          <>
            <div className="rounded-2xl border border-[#f5d98c] bg-[#fffaf0] p-4">
              <div className="mb-4">
                <p className="text-sm font-bold text-ink-900">Bemor ma'lumotlari</p>
                <p className="mt-1 text-xs text-ink-500">Tibbiy kartaga saqlanadigan shaxsiy ma'lumotlar</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-ink-500 mb-1.5 block">Ism <span className="text-red-500">*</span></label>
                  <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Ali" className={inputCls} autoComplete="given-name" />
                </div>
                <div>
                  <label className="text-xs font-medium text-ink-500 mb-1.5 block">Familiya <span className="text-red-500">*</span></label>
                  <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Valiyev" className={inputCls} autoComplete="family-name" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-ink-500 mb-1.5 block">JSHSHIR / PNFL yoki pasport <span className="text-red-500">*</span></label>
                  <input value={pnfl} onChange={(e) => setPnfl(e.target.value.replace(/\D/g, '').slice(0, 14))} placeholder="14 xonali raqam" inputMode="numeric" className={`${inputCls} ${pnfl && pnfl.length !== 14 ? 'border-red-400 focus:border-red-400' : ''}`} />
                  {pnfl && pnfl.length !== 14 ? <p className="text-xs text-red-500 mt-1">Yana {14 - pnfl.length} ta raqam kiriting</p> : null}
                  <div className="my-2 text-center text-[11px] font-semibold text-ink-400">YOKI</div>
                  <input value={passportSeries} onChange={(e) => setPassportSeries(e.target.value.replace(/\s/g, '').toUpperCase().slice(0, 9))} placeholder="AB1234567" className={inputCls} />
                </div>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-ink-400 mb-1.5 block">Telegram telefon raqami <span className="text-red-500">*</span></label>
              <input
                type="tel" value={patientPhone} onChange={(e) => handlePatientPhone(e.target.value)}
                inputMode="numeric" placeholder="+998"
                className={`${inputCls} ${patientDigits && !isPhoneValid ? 'border-red-400 focus:border-red-400' : ''}`}
              />
              {patientDigits && !isPhoneValid && <p className="text-xs text-red-500 mt-1">+998 dan keyin 9 ta raqam kiriting</p>}
            </div>
            <div>
              <label className="text-xs font-medium text-ink-400 mb-1.5 block">Telegram username (ixtiyoriy)</label>
              <input value={telegramUsername} onChange={(e) => setTelegramUsername(e.target.value.replace(/\s/g, ''))} placeholder="@username" autoCapitalize="none" spellCheck={false} className={inputCls} />
            </div>
            <button onClick={submit} disabled={loading}
              className="w-full h-12 rounded-xl bg-primary-400 text-sm font-bold text-ink-900 hover:bg-primary-500 transition disabled:opacity-60">
              {loading ? 'Saqlanmoqda...' : "Qo'shish"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
