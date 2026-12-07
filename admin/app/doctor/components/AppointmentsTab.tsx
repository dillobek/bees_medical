import { useState, useEffect, useCallback, useRef } from 'react';
import { Clock, Check, X, CheckCircle, XCircle, AlertCircle, Phone, FileText, Pill, Banknote, BellRing, Megaphone, Plus, Trash2, Search, History, UserRound, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDayTitle, localDateKey } from '../../../components/panel/ui';
import { getDoctorAppointments, updateAppointmentStatus, callDoctorAppointment, callNextDoctorAppointment, cancelDoctorAppointment, createDoctorPrescription, resolveAppointmentPatient, searchDoctorPatients, getDoctorPatientHistory, attachAppointmentPatient } from '../../../lib/api';

const emptyMedicine = () => ({ name: '', dosage: '', frequency: '', duration: '' });

interface AppointmentsTabProps {
  doctor: any;
}

export default function AppointmentsTab({ doctor }: AppointmentsTabProps) {
  const [list, setList] = useState<any[]>([]);
  const [queueType, setQueueType] = useState<'ALL'|'ONLINE'|'OFFLINE'>('ALL');
  const [sortMode, setSortMode] = useState<'time'|'new'>('time');
  const [date, setDate] = useState(localDateKey());
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [callingId, setCallingId] = useState('');
  const [lastNewAppointment, setLastNewAppointment] = useState<any>(null);
  const seenAppointmentIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  /* ── Complete modal state ── */
  const [completeModal, setCompleteModal] = useState<any>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [medications, setMedications] = useState([emptyMedicine()]);
  const [instructions, setInstructions] = useState('');
  const [finalPrice, setFinalPrice] = useState('');
  const [completing, setCompleting] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [patientHistory, setPatientHistory] = useState<any>(null);
  const [patientBusy, setPatientBusy] = useState(false);
  const today = localDateKey();
  const isTodaySelected = date === today;
  const shiftDate = (days: number) => {
    const next = new Date(`${date}T12:00:00`);
    next.setDate(next.getDate() + days);
    setDate(localDateKey(next));
  };

  const load = useCallback(async (options?: { silent?: boolean; notify?: boolean }) => {
    if (!options?.silent) setLoading(true);
    try { 
      const { data } = await getDoctorAppointments(doctor.id, date); 
      // Sort by createdAt descending (newest first)
      const sorted = data.sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA; // Newest first
      });

      const knownIds = seenAppointmentIdsRef.current;
      if (!initializedRef.current) {
        sorted.forEach((item: any) => knownIds.add(item.id));
        initializedRef.current = true;
      } else if (options?.notify) {
        const newItems = sorted.filter((item: any) => !knownIds.has(item.id));
        if (newItems.length > 0) {
          const newestItem = newItems[0];
          setLastNewAppointment(newestItem);
          toast.success(
            `${newestItem.user ? `${newestItem.user.firstName || ''} ${newestItem.user.lastName || ''}`.trim() : newestItem.patientName || 'Yangi bemor'} ${newestItem.startTime} ga navbat oldi`,
            { duration: 5000 }
          );
          newItems.forEach((item: any) => knownIds.add(item.id));
        }
      }

      sorted.forEach((item: any) => knownIds.add(item.id));
      setList(sorted); 
    }
    catch { toast.error('Xatolik'); }
    finally {
      if (!options?.silent) setLoading(false);
    }
  }, [doctor.id, date]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    initializedRef.current = false;
    seenAppointmentIdsRef.current = new Set();
    setLastNewAppointment(null);
  }, [date, doctor.id]);

  useEffect(() => {
    if (!isTodaySelected) return;

    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      load({ silent: true, notify: true });
    }, 900000);

    return () => clearInterval(interval);
  }, [isTodaySelected, load]);

  const changeStatus = async (appId: string, status: string) => {
    if (updatingId) return;
    setUpdatingId(appId);
    try {
      await updateAppointmentStatus(doctor.id, appId, { status });
      toast.success('Holat yangilandi');
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Holatni yangilab bo‘lmadi');
    } finally {
      setUpdatingId('');
    }
  };

  /* ── Navbatni chaqirish: Telegram guruhga va bemorga xabar ── */
  const reportCall = (data: any) => {
    const no = data?.queueNumber ? `№${data.queueNumber}` : 'Navbat';
    const sent = data?.sent || {};
    const targets = [sent.group && 'guruhga', sent.patient && 'bemorga'].filter(Boolean);
    if (targets.length) toast.success(`${no} chaqirildi — ${targets.join(' va ')} xabar yuborildi`);
    else if (!sent.groupLinked) toast(`${no} chaqirildi. Telegram guruh ulanmagan — Sozlamalar bo‘limidan ulang`, { icon: '⚠️' });
    else toast(`${no} chaqirildi, lekin Telegram xabari yuborilmadi`, { icon: '⚠️' });
  };

  const callPatient = async (appId: string) => {
    if (callingId) return;
    setCallingId(appId);
    try {
      const { data } = await callDoctorAppointment(doctor.id, appId);
      reportCall(data);
      await load({ silent: true });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Navbatni chaqirib bo‘lmadi');
    } finally {
      setCallingId('');
    }
  };

  const callNext = async () => {
    if (callingId) return;
    setCallingId('next');
    try {
      const { data } = await callNextDoctorAppointment(doctor.id);
      reportCall(data);
      await load({ silent: true });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Keyingi navbatni chaqirib bo‘lmadi');
    } finally {
      setCallingId('');
    }
  };

  const cancel = async (appId: string) => {
    if (!confirm("Bekor qilinsinmi?")) return;
    try { await cancelDoctorAppointment(doctor.id, appId); toast.success('Bekor qilindi'); load(); }
    catch { toast.error('Xatolik'); }
  };

  const openCompleteModal = (appointment: any) => {
    setCompleteModal(appointment);
    setDiagnosis(appointment.diagnosis?.description || '');
    setMedications([emptyMedicine()]);
    setInstructions('');
    setFinalPrice(appointment.finalPrice?.toString() || doctor.price?.toString() || '');
    setSelectedPatient(appointment.user || null);
    setPatientQuery(appointment.user ? '' : (appointment.patientName || appointment.patientPhone || ''));
    setPatientResults([]);
    setPatientHistory(null);
  };

  const searchPatients = async () => {
    if (patientQuery.trim().length < 2) return toast.error('Kamida 2 ta belgi kiriting');
    setPatientBusy(true);
    try {
      const { data } = await searchDoctorPatients(doctor.id, patientQuery.trim());
      setPatientResults(Array.isArray(data) ? data : []);
      if (!data?.length) toast.error('Bemor topilmadi');
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Qidirishda xatolik'); }
    finally { setPatientBusy(false); }
  };

  const loadPatientHistory = async () => {
    if (!selectedPatient?.id) return toast.error('Avval bemorni tanlang');
    setPatientBusy(true);
    try { const { data } = await getDoctorPatientHistory(doctor.id, selectedPatient.id); setPatientHistory(data); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Kasallik tarixini olib bo‘lmadi'); }
    finally { setPatientBusy(false); }
  };

  const submitComplete = async () => {
    if (!diagnosis.trim()) return toast.error("Tashxisni kiriting");
    const filledMedications = medications.filter((medicine) => medicine.name.trim());
    setCompleting(true);
    try {
      let patient = selectedPatient;
      if (!patient?.id) {
        // Navbatdagi PNFL/telefon bo'yicha bemorni avtomatik topamiz yoki yaratamiz
        try {
          const { data } = await resolveAppointmentPatient(doctor.id, completeModal.id);
          if (data?.id) { patient = data; setSelectedPatient(data); }
        } catch { /* quyida ko'rib chiqiladi */ }
      }
      if (patient?.id && completeModal.user?.id !== patient.id) {
        await attachAppointmentPatient(doctor.id, completeModal.id, patient.id);
      }
      const prescriptionText = filledMedications.map((medicine) => [medicine.name, medicine.dosage, medicine.frequency, medicine.duration].filter(Boolean).join(' — ')).join('\n');
      await updateAppointmentStatus(doctor.id, completeModal.id, {
        status: 'COMPLETED',
        diagnosis: diagnosis.trim(),
        prescription: prescriptionText || undefined,
        finalPrice: finalPrice ? parseInt(finalPrice) : undefined,
      });
      let rxSent = false;
      if (filledMedications.length > 0 && patient?.id) {
        await createDoctorPrescription(doctor.id, { userId: patient.id, appointmentId: completeModal.id, diagnosis: diagnosis.trim(), medications: filledMedications, instructions: instructions.trim() || undefined });
        rxSent = true;
      }
      if (filledMedications.length > 0 && !rxSent) toast('Qabul tugallandi. Bemor profili topilmagani uchun retsept tashxis bilan saqlandi, elektron retsept yuborilmadi', { icon: '⚠️' });
      else toast.success(rxSent ? 'Qabul tugallandi va retsept bemorga yuborildi' : 'Qabul tugallandi');
      setCompleteModal(null);
      setDiagnosis('');
      setMedications([emptyMedicine()]);
      setInstructions('');
      setFinalPrice('');
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Saqlashda xatolik'); }
    finally { setCompleting(false); }
  };

  const statusBadge = (s: string) => {
    const map: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
      PENDING: { color: 'bg-amber-50 text-amber-700', icon: <AlertCircle className="w-3 h-3" />, label: 'Kutilmoqda' },
      ACCEPTED: { color: 'bg-sky-50 text-sky-700', icon: <CheckCircle className="w-3 h-3" />, label: 'Qabulda' },
      COMPLETED: { color: 'bg-emerald-50 text-emerald-700', icon: <CheckCircle className="w-3 h-3" />, label: 'Yakunlandi' },
      CANCELLED: { color: 'bg-red-50 text-red-700', icon: <XCircle className="w-3 h-3" />, label: 'Bekor qilingan' },
      NO_SHOW: { color: 'bg-orange-50 text-orange-700', icon: <XCircle className="w-3 h-3" />, label: 'Kelmadi' },
    };
    const b = map[s] || map.PENDING;
    return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${b.color}`}>{b.icon} {b.label}</span>;
  };

  const sourceOf = (item: any) => item.bookingSource || 'ONLINE';
  const patientName = (a: any) => (a.user ? `${a.user.firstName || ''} ${a.user.lastName || ''}`.trim() : a.patientName) || "Noma'lum bemor";
  const visible = list
    .filter((item: any) => queueType === 'ALL' || sourceOf(item) === queueType)
    .slice()
    .sort((a: any, b: any) => sortMode === 'time'
      ? String(a.startTime || '').localeCompare(String(b.startTime || ''))
      : new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const counts = {
    pending: list.filter((a: any) => a.status === 'PENDING').length,
    accepted: list.filter((a: any) => a.status === 'ACCEPTED').length,
    completed: list.filter((a: any) => a.status === 'COMPLETED').length,
    missed: list.filter((a: any) => a.status === 'CANCELLED' || a.status === 'NO_SHOW').length,
  };
  const dateTitle = formatDayTitle(new Date(`${date}T12:00:00`));
  const nowHm = new Date().toTimeString().slice(0, 5);
  const nextUp = isTodaySelected ? list.filter((a: any) => (a.status === 'PENDING' || a.status === 'ACCEPTED') && String(a.startTime || '') >= nowHm).sort((a: any, b: any) => String(a.startTime).localeCompare(String(b.startTime)))[0] : null;
  const ghostBtn = 'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink-600 transition hover:bg-ink-50 disabled:opacity-50';

  return (
    <div className="min-w-0 space-y-4">
      {/* Sana va filtr */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shiftDate(-1)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink-600 hover:bg-ink-50" title="Oldingi kun" aria-label="Oldingi kun"><ChevronLeft className="h-5 w-5" /></button>
          <label className="relative flex h-10 min-w-0 flex-1 cursor-pointer items-center rounded-xl border border-line bg-white px-3 sm:w-[260px] sm:flex-none">
            <span className="truncate text-sm font-semibold text-ink-900">{isTodaySelected ? `Bugun, ${dateTitle.split(", ")[1]}` : dateTitle}</span>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" title="Sanani tanlash" aria-label="Sanani tanlash" />
          </label>
          <button type="button" onClick={() => shiftDate(1)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink-600 hover:bg-ink-50" title="Keyingi kun" aria-label="Keyingi kun"><ChevronRight className="h-5 w-5" /></button>
          {!isTodaySelected && <button type="button" onClick={() => setDate(today)} className="h-10 shrink-0 rounded-xl px-3 text-sm font-semibold text-primary-600 hover:bg-primary-50">Bugun</button>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-line">
            {([['ALL', 'Barchasi'], ['ONLINE', 'Online'], ['OFFLINE', 'Offline']] as const).map(([value, label]) => {
              const n = value === 'ALL' ? list.length : list.filter((item: any) => sourceOf(item) === value).length;
              return <button key={value} onClick={() => setQueueType(value)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${queueType === value ? 'bg-primary-400' : 'text-ink-500 hover:text-ink-900'}`}>{label} <span className={`tabular-nums ${queueType === value ? 'text-[#1c1c1c]/60' : 'text-ink-300'}`}>{n}</span></button>;
            })}
          </div>
          <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-line" title="Tartiblash">
            {([['time', 'Vaqt bo‘yicha'], ['new', 'Yangi yozilganlar']] as const).map(([value, label]) => (
              <button key={value} onClick={() => setSortMode(value)} className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${sortMode === value ? 'bg-ink-50 text-ink-900' : 'text-ink-400 hover:text-ink-900'}`}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Kun xulosasi */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
        {[
          ['Kutilmoqda', counts.pending, 'bg-amber-400'],
          ['Qabulda', counts.accepted, 'bg-sky-500'],
          ['Yakunlangan', counts.completed, 'bg-emerald-500'],
          ['Kelmadi / bekor', counts.missed, 'bg-ink-300'],
        ].map(([label, value, dot]) => (
          <div key={String(label)} className="bg-white px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-ink-500"><span className={`h-2 w-2 rounded-full ${dot}`} />{label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-ink-900">{value as number}</p>
          </div>
        ))}
      </div>

      {isTodaySelected && counts.pending > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-4 py-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink-900">Navbatni chaqirish</p>
            <p className="text-xs text-ink-400">Telegram guruhga va bemorning o‘ziga bot orqali xabar boradi.</p>
          </div>
          <button type="button" disabled={!!callingId} onClick={() => void callNext()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-ink-900 px-4 text-sm font-bold text-white hover:bg-ink-800 disabled:opacity-60"><Megaphone className="h-4 w-4" /> {callingId === 'next' ? 'Chaqirilmoqda…' : 'Keyingi navbat'}</button>
        </div>
      )}

      {nextUp && (
        <div className="panel-hero flex flex-col gap-3 rounded-2xl px-5 py-4 text-white shadow-[0_14px_30px_-18px_rgba(28,28,28,0.6)] sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-white/75">Navbatdagi bemor · {nextUp.startTime}</p>
            <p className="truncate text-base font-bold">{patientName(nextUp)}</p>
          </div>
          {nextUp.status === 'PENDING'
            ? <button disabled={updatingId === nextUp.id} onClick={() => changeStatus(nextUp.id, 'ACCEPTED')} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-400 px-4 text-sm font-bold hover:bg-primary-300 disabled:opacity-60"><Check className="h-4 w-4" /> Qabul qilish</button>
            : <button onClick={() => openCompleteModal(nextUp)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-400 px-4 text-sm font-bold hover:bg-primary-300"><CheckCircle className="h-4 w-4" /> Qabulni tugatish</button>}
        </div>
      )}

      {lastNewAppointment && (
        <div className="flex items-start gap-3 rounded-2xl border border-positive-100 bg-positive-50 px-4 py-3 text-sm text-positive-700">
          <BellRing className="mt-0.5 h-4 w-4 flex-none" />
          <p><b>Yangi navbat:</b> {patientName(lastNewAppointment)} — {lastNewAppointment.startTime}–{lastNewAppointment.endTime}</p>
          <button onClick={() => setLastNewAppointment(null)} className="ml-auto text-positive-700/70 hover:text-positive-700" aria-label="Yopish"><X className="h-4 w-4" /></button>
        </div>
      )}

      {!isTodaySelected && (
        <p className="text-xs text-ink-400">Yangi navbat haqida avtomatik xabar faqat bugungi kun uchun ishlaydi.</p>
      )}

      {/* Navbatlar ro'yxati */}
      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-[92px] animate-pulse rounded-2xl border border-line bg-white" />)}</div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink-50 text-ink-400"><Clock className="h-5 w-5" /></span>
          <p className="mt-3 text-sm font-semibold text-ink-800">{list.length ? 'Bu filtr bo‘yicha navbat yo‘q' : 'Bu kunda navbatlar yo‘q'}</p>
          <p className="mt-1 text-sm text-ink-400">Boshqa kunni tanlang yoki bemorni qo‘lda qo‘shing.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((a: any) => {
            const phone = a.patientPhone || a.user?.phone;
            const done = a.status === 'COMPLETED' || a.status === 'CANCELLED' || a.status === 'NO_SHOW';
            return (
              <li key={a.id} className={`rounded-2xl border bg-white transition ${a.status === 'ACCEPTED' ? 'border-sky-200 ring-1 ring-sky-100' : 'border-line'} ${done ? 'opacity-90' : ''}`}>
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex shrink-0 items-center gap-3 sm:w-[92px] sm:flex-col sm:items-start sm:gap-0">
                    {a.queueNumber != null && <p className="text-xs font-bold tabular-nums text-primary-600">№{a.queueNumber}</p>}
                    <p className={`text-lg font-bold tabular-nums leading-tight ${done ? 'text-ink-400' : 'text-ink-900'}`}>{a.startTime}</p>
                    <p className="text-xs tabular-nums text-ink-400">{a.endTime ? `${a.endTime} gacha` : ''}</p>
                  </div>
                  <div className="hidden h-10 w-px bg-line sm:block" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`truncate font-semibold ${done ? 'text-ink-500' : 'text-ink-900'}`}>{patientName(a)}</p>
                      {statusBadge(a.status)}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                      <span className={sourceOf(a) === 'OFFLINE' ? 'text-violet-700' : 'text-sky-700'}>{sourceOf(a) === 'OFFLINE' ? 'Offline' : 'Online'}</span>
                      <span>{a.visitType === 'FOLLOW_UP' ? 'Qayta ko‘ruv' : 'Birinchi ko‘ruv'}</span>
                      <span className={a.paymentStatus === 'PAID' ? 'font-semibold text-emerald-700' : ''}>{a.paymentStatus === 'PAID' ? 'To‘langan' : 'To‘lanmagan'}</span>
                      {a.userId && a.personalSubscription && <span className="font-semibold text-amber-700">Shaxsiy obuna</span>}
                      {phone && <a href={`tel:${phone}`} className="inline-flex items-center gap-1 font-medium text-ink-700 hover:underline"><Phone className="h-3 w-3" />{phone}</a>}
                      {a.patientPnfl && <span className="tabular-nums">JSHSHIR {a.patientPnfl}</span>}
                    </div>
                  </div>
                  {(a.status === 'PENDING' || a.status === 'ACCEPTED') && (
                    <div className="flex flex-wrap items-center gap-1 sm:justify-end">
                      {a.status === 'PENDING'
                        ? <button disabled={updatingId === a.id} onClick={() => changeStatus(a.id, 'ACCEPTED')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary-400 px-3.5 text-sm font-semibold hover:bg-primary-500 disabled:opacity-50"><Check className="h-4 w-4" /> {updatingId === a.id ? 'Saqlanmoqda…' : 'Qabul qilish'}</button>
                        : <button onClick={() => openCompleteModal(a)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink-900 px-3.5 text-sm font-semibold text-white hover:bg-ink-800"><CheckCircle className="h-4 w-4" /> Tugatish</button>}
                      {isTodaySelected && <button type="button" disabled={!!callingId} onClick={() => void callPatient(a.id)} className={`${ghostBtn} text-primary-700 hover:bg-primary-50`} title="Guruhga va bemorga Telegram xabar"><Megaphone className="h-4 w-4" /> {callingId === a.id ? 'Chaqirilmoqda…' : 'Chaqirish'}</button>}
                      <button disabled={!!updatingId} onClick={() => confirm('Bemor kelmaganini tasdiqlaysizmi?') && changeStatus(a.id, 'NO_SHOW')} className={ghostBtn} title="Bemor kelmadi">Kelmadi</button>
                      <button onClick={() => cancel(a.id)} className={`${ghostBtn} hover:bg-red-50 hover:text-red-600`} title="Bekor qilish"><X className="h-4 w-4" /> Bekor</button>
                    </div>
                  )}
                </div>
                {a.status === 'COMPLETED' && a.diagnosis && (
                  <div className="grid gap-1 border-t border-line bg-canvas/50 px-4 py-3 text-sm text-ink-700 sm:pl-[124px]">
                    <p><FileText className="mr-1.5 inline h-3.5 w-3.5 text-ink-400" /><b>Tashxis:</b> {a.diagnosis.description}</p>
                    {a.diagnosis.prescription && <p className="whitespace-pre-line"><Pill className="mr-1.5 inline h-3.5 w-3.5 text-ink-400" /><b>Dorilar:</b> {a.diagnosis.prescription}</p>}
                    {a.finalPrice != null && <p><Banknote className="mr-1.5 inline h-3.5 w-3.5 text-ink-400" /><b>Narx:</b> {a.finalPrice.toLocaleString()} so&apos;m</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* ═══ COMPLETE MODAL ═══ */}
      {completeModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/50 p-0 sm:items-center sm:p-4" onClick={() => setCompleteModal(null)}>
          <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-premium-lg sm:rounded-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-1 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-positive-600" /> Qabulni tugatish
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Bemor: <strong>{completeModal.user ? `${completeModal.user.firstName || ''} ${completeModal.user.lastName || ''}` : completeModal.patientName || "Noma'lum"}</strong>
              {' · '}{completeModal.startTime} - {completeModal.endTime}
            </p>
            {completeModal.userId && (completeModal.personalSubscription ? (
              <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <strong>Shaxsiy obuna faol.</strong> Amal qilish muddati: {new Date(completeModal.personalSubscription.nextPaymentDate).toLocaleDateString('uz-UZ')}. Bu qabul obuna xizmatiga kiradi.
              </div>
            ) : (
              <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                Bu bemorda sizning faol shaxsiy obunangiz yo‘q.
              </div>
            ))}

            <div className="space-y-4">
              <section className="rounded-2xl border border-line bg-canvas/60 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-bold text-ink-800"><UserRound className="h-4 w-4 text-ink-400" /> Bemor tibbiy kartasi</div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && searchPatients()} placeholder="Ism, familiya, PNFL yoki pasport seriyasi" className="input min-w-0 flex-1 bg-white" />
                  <button type="button" onClick={searchPatients} disabled={patientBusy} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink-900 px-4 text-sm font-bold text-white hover:bg-ink-800 disabled:opacity-50"><Search className="h-4 w-4" /> Qidirish</button>
                </div>
                {patientResults.length > 0 ? <div className="mt-3 max-h-44 space-y-2 overflow-y-auto">
                  {patientResults.map((patient) => <button type="button" key={patient.id} onClick={() => { setSelectedPatient(patient); setPatientResults([]); setPatientHistory(null); }} className="flex w-full items-center justify-between rounded-xl border border-amber-100 bg-white p-3 text-left hover:border-amber-400">
                    <span><b className="block text-sm">{patient.firstName} {patient.lastName}</b><span className="text-xs text-gray-500">{patient.pnfl || patient.passportSeries || 'Hujjat kiritilmagan'} · {patient.phone}</span></span><Check className="h-4 w-4 text-amber-600" />
                  </button>)}
                </div> : null}
                {selectedPatient ? <div className="mt-3 rounded-xl border border-green-200 bg-green-50 p-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div><div className="text-xs font-semibold text-green-700">Tanlangan bemor</div><div className="font-bold text-gray-900">{selectedPatient.firstName} {selectedPatient.lastName}</div><div className="text-xs text-gray-600">{selectedPatient.pnfl ? `PNFL: ${selectedPatient.pnfl}` : `Pasport: ${selectedPatient.passportSeries || '—'}`}</div></div>
                    <button type="button" onClick={loadPatientHistory} disabled={patientBusy} className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-bold text-amber-700"><History className="h-4 w-4" /> Kasallik tarixini olish</button>
                  </div>
                </div> : null}
                {patientHistory ? <div className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-white p-3">
                  <div className="text-sm font-bold">Kasallik tarixi ({patientHistory.appointments?.length || 0})</div>
                  {patientHistory.appointments?.map((visit: any) => <article key={visit.id} className="border-l-2 border-amber-400 py-1 pl-3"><div className="text-xs text-gray-500">{new Date(visit.date).toLocaleDateString('uz-UZ')} · Dr. {visit.doctor?.firstName} {visit.doctor?.lastName} · {visit.doctor?.clinic?.nameUz}</div><div className="mt-1 text-sm font-semibold">{visit.diagnosis?.description || 'Tashxis kiritilmagan'}</div>{visit.diagnosis?.prescription ? <div className="mt-1 whitespace-pre-line text-xs text-gray-600">{visit.diagnosis.prescription}</div> : null}</article>)}
                  {!patientHistory.appointments?.length ? <p className="py-4 text-center text-sm text-gray-400">Oldingi kasallik tarixi topilmadi</p> : null}
                </div> : null}
              </section>

              {/* Diagnosis */}
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                  <FileText className="w-4 h-4 text-blue-500" /> Tashxis <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="Masalan: ARVI, Bronxit ..."
                  rows={3}
                  className="input w-full resize-none"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-1 text-sm font-semibold text-gray-700"><Pill className="h-4 w-4 text-purple-500" /> Retsept yozish</label>
                  <button type="button" onClick={() => setMedications((rows) => [...rows, emptyMedicine()])} className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700"><Plus className="h-4 w-4" /> Dori qo‘shish</button>
                </div>
                {medications.map((medicine, index) => <div key={index} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                  <input value={medicine.name} onChange={(event) => setMedications((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} placeholder="Dori nomi" className="input" />
                  <input value={medicine.dosage} onChange={(event) => setMedications((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, dosage: event.target.value } : row))} placeholder="Dozasi (masalan 500 mg)" className="input" />
                  <input value={medicine.frequency} onChange={(event) => setMedications((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, frequency: event.target.value } : row))} placeholder="Qabul qilish tartibi" className="input" />
                  <div className="flex gap-2"><input value={medicine.duration} onChange={(event) => setMedications((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, duration: event.target.value } : row))} placeholder="Davomiyligi" className="input min-w-0 flex-1" /><button type="button" aria-label="Dorini o‘chirish" onClick={() => setMedications((rows) => rows.length === 1 ? [emptyMedicine()] : rows.filter((_, rowIndex) => rowIndex !== index))} className="rounded-lg border border-red-200 bg-white px-3 text-red-500"><Trash2 className="h-4 w-4" /></button></div>
                </div>)}
                <textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} rows={2} placeholder="Qo‘shimcha tavsiya" className="input w-full resize-none" />
                <p className="text-xs text-slate-500">Dori kiritilsa, elektron retsept saqlanadi va bemorga PDF yuboriladi.</p>
              </div>

              {/* Final Price */}
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                  <Banknote className="w-4 h-4 text-green-500" /> Qabul narxi (so&apos;m)
                </label>
                <input
                  type="number"
                  value={finalPrice}
                  onChange={(e) => setFinalPrice(e.target.value)}
                  placeholder={`Standart: ${doctor.price?.toLocaleString() || 0}`}
                  min="0"
                  className="input w-full"
                />
              </div>
            </div>

            <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 flex gap-3 border-t border-line bg-white px-5 pb-5 pt-4 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
              <button onClick={() => setCompleteModal(null)} className="h-11 flex-1 rounded-xl border border-line font-semibold text-ink-600 transition hover:bg-ink-50">
                Bekor qilish
              </button>
              <button onClick={submitComplete} disabled={completing} className="h-11 flex-1 rounded-xl bg-primary-400 font-bold transition hover:bg-primary-500 disabled:opacity-50">
                {completing ? 'Saqlanmoqda...' : 'Qabulni tugatish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
