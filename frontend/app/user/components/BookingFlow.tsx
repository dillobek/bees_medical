import { useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  Award,
  Banknote,
  Building2,
  Calendar,
  CheckCircle,
  Clock,
  DoorOpen,
  MapPin,
  Stethoscope,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  createAppointment,
  createAppointmentClickPayment,
  getBookingPolicy,
  getClinicSpecialties,
  getClinicsByRegion,
  getDoctorSlots,
  getDoctorsByClinicAndSpecialty,
  getPublicRegions,
} from '../../../lib/api';

type BookStep =
  | 'region'
  | 'clinic'
  | 'specialty'
  | 'doctor'
  | 'doctorDetail'
  | 'patient'
  | 'date'
  | 'confirm';

interface BookingFlowProps {
  user: any;
  lang: 'UZ' | 'RU';
  onBack: () => void;
  initialSelection?: {
    clinic: any;
    specialty?: any;
    doctor?: any;
  } | null;
}

function getTg(): any {
  if (typeof window !== 'undefined' && (window as any).Telegram?.WebApp) {
    return (window as any).Telegram.WebApp;
  }

  return null;
}

function getTashkentDate(dayOffset = 0) {
  const date = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tashkent' }));
  date.setDate(date.getDate() + dayOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTashkentMinutes() {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tashkent' }));
  return now.getHours() * 60 + now.getMinutes();
}

function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export default function BookingFlow({
  user,
  lang,
  onBack,
  initialSelection = null,
}: BookingFlowProps) {
  const [step, setStep] = useState<BookStep>('region');
  const [regions, setRegions] = useState<any[]>([]);
  const [clinics, setClinics] = useState<any[]>([]);
  const [specialties, setSpecialties] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [slots, setSlots] = useState<any[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<any>(null);
  const [selectedClinic, setSelectedClinic] = useState<any>(null);
  const [selectedSpecialty, setSelectedSpecialty] = useState<any>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [loading, setLoading] = useState(false);
  const [regionsLoading, setRegionsLoading] = useState(true);
  const [regionsError, setRegionsError] = useState(false);
  const [openedFromSearch, setOpenedFromSearch] = useState(false);
  const [bookingPolicy, setBookingPolicy] = useState<any>({ noShowCount: 0, noShowLimit: 1, remainingPayAtClinic: 1, canPayAtClinic: true });
  const [paymentMethod, setPaymentMethod] = useState<'PAY_AT_CLINIC'|'BECOIN'|'CLICK'>('PAY_AT_CLINIC');
  const [patientRelation, setPatientRelation] = useState<'SELF'|'CHILD'|'FAMILY'|'OTHER'>('SELF');
  const [patientPnfl, setPatientPnfl] = useState(String(user?.pnfl || ''));
  const [patientName, setPatientName] = useState(`${user?.firstName || ''} ${user?.lastName || ''}`.trim());
  const [visitType, setVisitType] = useState<'FIRST'|'FOLLOW_UP'>('FIRST');
  const [selectedExtraServiceIds, setSelectedExtraServiceIds] = useState<string[]>([]);

  const nm = (item: any) => (lang === 'UZ' ? item?.nameUz : item?.nameRu) || item?.name || '';
  const sp = (doctor: any) =>
    (lang === 'UZ' ? doctor?.specialtyUz : doctor?.specialtyRu) ||
    (lang === 'UZ' ? doctor?.specialty?.nameUz : doctor?.specialty?.nameRu) ||
    doctor?.specialty?.nameUz ||
    doctor?.specialty?.nameRu ||
    '';
  const visitPrice = selectedDoctor
    ? (visitType === 'FOLLOW_UP' ? (selectedDoctor.followUpPrice || selectedDoctor.price || 0) : (selectedDoctor.firstVisitPrice || selectedDoctor.price || 0))
    : 0;
  const selectedExtraServices = (selectedDoctor?.extraServices || []).filter((service: any) => selectedExtraServiceIds.includes(service.id));
  const selectedExtraServicesTotal = selectedExtraServices.reduce((sum: number, service: any) => sum + Number(service.price || 0), 0);
  const totalPrice = visitPrice + selectedExtraServicesTotal;

  useEffect(() => {
    getPublicRegions().then(({ data }) => { setRegions(data || []); setRegionsError(false); }).catch(() => setRegionsError(true)).finally(() => setRegionsLoading(false));
    getBookingPolicy(user.id).then(({ data }) => { setBookingPolicy(data); if (!data.canPayAtClinic) setPaymentMethod('BECOIN'); }).catch(() => undefined);
  }, [user.id]);

  useEffect(() => {
    const setupInitialSelection = async () => {
      if (!initialSelection?.clinic) return;

      setSelectedClinic(initialSelection.clinic);
      if (!initialSelection.doctor || !initialSelection.specialty) {
        try {
          const { data } = await getClinicSpecialties(initialSelection.clinic.id);
          setSpecialties(data || []);
        } catch { setSpecialties([]); }
        setStep('specialty');
        return;
      }
      setSelectedSpecialty(initialSelection.specialty);
      setSelectedDoctor(initialSelection.doctor);
      setSelectedExtraServiceIds([]);
      setSelectedDate('');
      setSelectedSlot('');
      setSlots([]);
      setOpenedFromSearch(true);

      try {
        const { data } = await getDoctorsByClinicAndSpecialty(
          initialSelection.clinic.id,
          initialSelection.specialty.id,
        );
        setDoctors(data || []);
      } catch {
        setDoctors([initialSelection.doctor]);
      }

      setStep('doctorDetail');
    };

    setupInitialSelection();
  }, [initialSelection]);

  const pickRegion = async (region: any) => {
    setOpenedFromSearch(false);
    setSelectedRegion(region);
    const { data } = await getClinicsByRegion(region.id);
    setClinics(data || []);
    setStep('clinic');
  };

  const pickClinic = async (clinic: any) => {
    setSelectedClinic(clinic);
    try {
      const { data } = await getClinicSpecialties(clinic.id);
      setSpecialties(data || []);
    } catch {
      setSpecialties([]);
    }
    setStep('specialty');
  };

  const pickSpecialty = async (specialty: any) => {
    setSelectedSpecialty(specialty);
    const { data } = await getDoctorsByClinicAndSpecialty(selectedClinic.id, specialty.id);
    setDoctors(data || []);
    setStep('doctor');
  };

  const pickDoctor = (doctor: any) => {
    setSelectedDoctor(doctor);
    setSelectedExtraServiceIds([]);
    setSelectedDate('');
    setSelectedSlot('');
    setSlots([]);
    setStep('doctorDetail');
  };

  const loadSlots = async (date: string) => {
    setSelectedDate(date);
    setSelectedSlot('');

    try {
      const { data } = await getDoctorSlots(selectedDoctor.id, date);
      let availableSlots = Array.isArray(data)
        ? data.filter((slot: any) => slot.available !== false)
        : data || [];

      if (date === getTashkentDate()) {
        const earliestTime = getTashkentMinutes() + 60;
        availableSlots = availableSlots.filter((slot: any) => {
          const startTime = typeof slot === 'string' ? slot.split('-')[0].trim() : slot.startTime;
          return toMinutes(startTime) >= earliestTime;
        });
      }

      setSlots(availableSlots);
    } catch {
      setSlots([]);
    }
  };

  const confirmBooking = async () => {
    if (!selectedSlot) {
      toast.error(lang === 'UZ' ? 'Vaqtni tanlang' : 'Выберите время');
      return;
    }
    if (!/^\d{14}$/.test(patientPnfl)) {
      toast.error(lang === 'UZ' ? 'JSHSHR 14 ta raqamdan iborat bo‘lishi shart' : 'ПИНФЛ должен состоять из 14 цифр');
      return;
    }
    if (patientRelation !== 'SELF' && patientName.trim().length < 3) {
      toast.error(lang === 'UZ' ? 'Bemor F.I.O sini kiriting' : 'Введите Ф.И.О. пациента');
      return;
    }
    setLoading(true);
    try {
      const [startTime, endTime] = selectedSlot.split('-');
      const appointmentResponse = await createAppointment({
        userId: user.id,
        doctorId: selectedDoctor.id,
        date: selectedDate,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        patientName: patientName.trim(),
        patientPnfl,
        patientRelation,
        visitType,
        extraServiceIds: selectedExtraServiceIds,
        paymentMethod,
      });

      if (paymentMethod === 'CLICK') {
        const paymentResponse = await createAppointmentClickPayment({
          appointmentId: appointmentResponse.data.id,
          userId: user.id,
          returnUrl: window.location.href,
        });
        const paymentUrl = paymentResponse.data?.data?.paymentUrl;
        if (!paymentUrl) throw new Error('Click to‘lov havolasi olinmadi');
        const telegram = getTg();
        if (telegram?.openLink) telegram.openLink(paymentUrl);
        else window.location.href = paymentUrl;
        return;
      }

      toast.success(lang === 'UZ' ? 'Navbat olindi!' : 'Запись создана!');
      onBack();
    } catch (error) {
      toast.error(lang === 'UZ' ? 'Xatolik' : 'Ошибка');
      console.log(error);
    }
    setLoading(false);
  };

  const goBack = useCallback(() => {
    if (openedFromSearch) {
      onBack();
      return;
    }

    if (step === 'clinic') setStep('region');
    else if (step === 'specialty') setStep('clinic');
    else if (step === 'doctor') setStep('specialty');
    else if (step === 'doctorDetail') setStep('doctor');
    else if (step === 'patient') setStep('doctorDetail');
    else if (step === 'date') setStep('patient');
    else if (step === 'confirm') setStep('date');
    else onBack();
  }, [onBack, openedFromSearch, step]);

  useEffect(() => {
    const tg = getTg();
    if (!tg) return;

    tg.BackButton.show();
    tg.BackButton.onClick(goBack);

    return () => {
      tg.BackButton.offClick(goBack);
      tg.BackButton.hide();
    };
  }, [goBack]);

  const today = getTashkentDate();
  const tomorrow = getTashkentDate(1);
  const dateFormatter = new Intl.DateTimeFormat(lang === 'UZ' ? 'uz-UZ' : 'ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const todayLabel = dateFormatter.format(new Date(`${today}T12:00:00`));
  const tomorrowLabel = new Intl.DateTimeFormat(lang === 'UZ' ? 'uz-UZ' : 'ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${tomorrow}T12:00:00`));
  const allSteps: BookStep[] = ['region', 'clinic', 'specialty', 'doctor', 'doctorDetail', 'patient', 'date', 'confirm'];
  const idx = allSteps.indexOf(step);
  const doctorPhoto = selectedDoctor?.photoUrl || selectedDoctor?.photo;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4">
        <div className="flex gap-1">
          {allSteps.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i <= idx ? 'bg-amber-400' : 'bg-slate-200'}`}
            />
          ))}
        </div>
        <p className="mt-1 text-center text-xs text-gray-400">
          {idx + 1}/{allSteps.length}
        </p>
      </div>

      <button
        onClick={goBack}
        className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-[17px] font-medium text-[#f7b500] transition active:bg-[#fff7df]"
      >
        <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
        {lang === 'UZ' ? 'Orqaga' : 'Назад'}
      </button>

      {step === 'region' && (
        <div>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <MapPin className="h-6 w-6 text-amber-500" />
            {lang === 'UZ' ? 'Hududni tanlang' : 'Выберите регион'}
          </h2>
          <div className="space-y-2">
            {regionsLoading && <div className="rounded-2xl border border-dashed border-amber-200 bg-amber-50 p-6 text-center text-sm text-slate-500">Hududlar yuklanmoqda...</div>}
            {regionsError && <button onClick={()=>window.location.reload()} className="w-full rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold">Hududlar yuklanmadi. Qayta urinish</button>}
            {regions.map((region: any) => (
              <button
                key={region.id}
                onClick={() => pickRegion(region)}
                className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left font-medium transition hover:border-amber-400 hover:bg-amber-50"
              >
                {nm(region)}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'clinic' && (
        <div>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <Building2 className="h-6 w-6 text-green-600" />
            {lang === 'UZ' ? 'Klinikani tanlang' : 'Выберите клинику'}
          </h2>
          <div className="space-y-2">
            {clinics.map((clinic: any) => (
              <button
                key={clinic.id}
                onClick={() => pickClinic(clinic)}
                className="w-full rounded-lg border bg-white p-4 text-left transition hover:border-green-400 hover:shadow-sm"
              >
                <div className="font-medium">{nm(clinic)}</div>
                {clinic.address && (
                  <div className="mt-1 text-sm text-gray-400">
                    <MapPin className="inline h-3 w-3" /> {clinic.address}
                  </div>
                )}
              </button>
            ))}
            {clinics.length === 0 && (
              <p className="py-8 text-center text-gray-400">
                {lang === 'UZ' ? 'Klinikalar topilmadi' : 'Клиники не найдены'}
              </p>
            )}
          </div>
        </div>
      )}

      {step === 'specialty' && (
        <div>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <Award className="h-6 w-6 text-purple-600" />
            {lang === 'UZ' ? 'Mutaxassislikni tanlang' : 'Выберите специальность'}
          </h2>
          <div className="space-y-2">
            {specialties.map((specialty: any) => (
              <button
                key={specialty.id}
                onClick={() => pickSpecialty(specialty)}
                className="w-full rounded-lg border bg-white p-4 text-left font-medium transition hover:border-purple-400 hover:shadow-sm"
              >
                {nm(specialty)}
              </button>
            ))}
            {specialties.length === 0 && (
              <p className="py-8 text-center text-gray-400">
                {lang === 'UZ' ? 'Mutaxassisliklar topilmadi' : 'Специальности не найдены'}
              </p>
            )}
          </div>
        </div>
      )}

      {step === 'doctor' && (
        <div>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <Stethoscope className="h-6 w-6 text-teal-600" />
            {lang === 'UZ' ? 'Shifokorni tanlang' : 'Выберите врача'}
          </h2>
          <div className="space-y-3">
            {doctors.map((doctor: any) => (
              <button
                key={doctor.id}
                onClick={() => pickDoctor(doctor)}
                className="w-full rounded-lg border bg-white p-4 text-left transition hover:border-teal-400 hover:shadow-sm"
              >
                <div className="font-bold text-gray-800">
                  {doctor.firstName} {doctor.lastName}
                </div>
                <div className="mt-1 flex flex-wrap gap-3 text-sm text-gray-500">
                  <span className="flex items-center gap-1">
                    <Award className="h-3 w-3" /> {sp(doctor)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {doctor.experienceYears} {lang === 'UZ' ? 'yil' : 'лет'}
                  </span>
                  <span className="flex items-center gap-1">
                    <Banknote className="h-3 w-3" /> {doctor.price?.toLocaleString()} {lang === 'UZ' ? "so'm" : 'сум'}
                  </span>
                </div>
              </button>
            ))}
            {doctors.length === 0 && (
              <p className="py-8 text-center text-gray-400">
                {lang === 'UZ' ? 'Shifokorlar topilmadi' : 'Врачи не найдены'}
              </p>
            )}
          </div>
        </div>
      )}

      {step === 'doctorDetail' && selectedDoctor && (
        <div>
          <h2 className="mb-4 text-2xl font-black tracking-tight text-slate-950">
            {lang === 'UZ' ? 'Shifokor' : 'Врач'}
          </h2>

          <div className="overflow-hidden rounded-[30px] border border-amber-200 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.10)]">
            <div className="relative overflow-hidden bg-[linear-gradient(145deg,#fffdf6_0%,#fff8d8_52%,#ffc900_100%)] px-5 pb-6 pt-5 sm:px-6 sm:pt-6">
              <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-white/35 blur-2xl" />

              <div className="relative mb-4 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-white shadow-sm">
                  {sp(selectedDoctor)}
                </span>
                {selectedDoctor.room && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm">
                    <DoorOpen className="h-3.5 w-3.5 text-amber-600" />
                    {selectedDoctor.room}-xona
                  </span>
                )}
              </div>

              <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-[26px] border border-white/80 bg-white/90 p-4 shadow-[0_18px_50px_rgba(120,82,0,0.14)] sm:min-h-[370px] sm:p-6">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(255,255,255,1),_rgba(255,251,235,0.94)_65%,_rgba(254,243,199,0.82)_100%)]" />
                <div className="relative flex h-full w-full items-center justify-center">
                  {doctorPhoto ? (
                    <img
                      src={doctorPhoto}
                      alt={`${selectedDoctor.firstName} ${selectedDoctor.lastName}`}
                      className="max-h-[300px] w-auto max-w-full object-contain drop-shadow-[0_18px_32px_rgba(15,23,42,0.18)] sm:max-h-[350px]"
                    />
                  ) : (
                    <div className="flex h-full min-h-[260px] w-full items-center justify-center rounded-[24px] bg-gradient-to-br from-amber-100 via-yellow-50 to-white text-amber-600">
                      <User className="h-20 w-20" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white px-5 pb-6 pt-5 sm:px-6 sm:pb-7">
              <div className="mb-5">
                <h3 className="text-[28px] font-bold leading-tight text-slate-900">
                  {selectedDoctor.firstName} {selectedDoctor.lastName}
                </h3>
                <p className="mt-1 text-base text-slate-500">{sp(selectedDoctor)}</p>
              </div>

              <div className="mb-5 grid grid-cols-3 gap-3">
                <div className="rounded-[22px] bg-amber-50 px-3 py-4 text-center ring-1 ring-amber-200">
                  <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-amber-500 shadow-sm">
                    <Award className="h-5 w-5" />
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {selectedDoctor.experienceYears || 0}+
                  </div>
                  <div className="text-xs text-slate-500">
                    {lang === 'UZ' ? 'Tajriba' : 'Опыт'}
                  </div>
                </div>

                <div className="rounded-[22px] bg-yellow-50 px-3 py-4 text-center ring-1 ring-yellow-200">
                  <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-amber-600 shadow-sm">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {selectedDoctor.avgServiceMin || 0}
                  </div>
                  <div className="text-xs text-slate-500">
                    {lang === 'UZ' ? 'Daqiqa' : 'Минут'}
                  </div>
                </div>

                <div className="rounded-[22px] bg-amber-50 px-3 py-4 text-center ring-1 ring-amber-200">
                  <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-amber-500 shadow-sm">
                    <Banknote className="h-5 w-5" />
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {(selectedDoctor.firstVisitPrice || selectedDoctor.price || 0).toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500">
                    {lang === 'UZ' ? "So'm" : 'Сум'}
                  </div>
                </div>
              </div>

              {(selectedDoctor.biouz || selectedDoctor.bioru) && (
                <div className="mb-6 rounded-[22px] bg-amber-50/70 px-4 py-4 ring-1 ring-amber-100">
                  <h4 className="mb-2 text-lg font-bold text-slate-900">
                    {lang === 'UZ' ? 'Shifokor haqida' : 'О враче'}
                  </h4>
                  <p className="text-sm leading-7 text-slate-600">
                    {lang === 'UZ'
                      ? selectedDoctor.biouz || selectedDoctor.bioru
                      : selectedDoctor.bioru || selectedDoctor.biouz}
                  </p>
                </div>
              )}

              <button
                onClick={() => {
                  setStep('patient');
                }}
                className="w-full rounded-[22px] bg-amber-400 px-6 py-4 text-lg font-black text-white shadow-[0_14px_28px_rgba(245,158,11,0.24)] transition hover:-translate-y-0.5 hover:bg-amber-500 hover:shadow-[0_18px_34px_rgba(245,158,11,0.3)]"
              >
                {lang === 'UZ' ? 'Navbat olish' : 'Записаться'}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'patient' && selectedDoctor && (
        <div>
          <h2 className="mb-2 text-xl font-bold">{lang === 'UZ' ? 'Kim uchun navbat olyapsiz?' : 'Для кого вы записываетесь?'}</h2>
          <p className="mb-4 text-sm text-slate-500">{lang === 'UZ' ? 'Kasallik tarixi JSHSHR orqali bir bemorga biriktiriladi.' : 'История болезни привязывается к пациенту по ПИНФЛ.'}</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['SELF', "O‘zim uchun", 'Для себя'],
              ['CHILD', 'Farzandim uchun', 'Для ребёнка'],
              ['FAMILY', "Oila a’zom uchun", 'Для члена семьи'],
              ['OTHER', 'Boshqa odam uchun', 'Для другого человека'],
            ].map(([value, uz, ru]) => <button key={value} type="button" onClick={()=>{setPatientRelation(value as any);if(value==='SELF'){setPatientPnfl(String(user?.pnfl||''));setPatientName(`${user?.firstName||''} ${user?.lastName||''}`.trim())}else{setPatientPnfl('');setPatientName('')}}} className={`rounded-2xl border p-4 text-left text-sm font-bold ${patientRelation===value?'border-amber-400 bg-amber-50 ring-2 ring-amber-100':'border-slate-200 bg-white'}`}>{lang==='UZ'?uz:ru}</button>)}
          </div>
          <div className="mt-4 space-y-3 rounded-2xl border bg-white p-4">
            {patientRelation !== 'SELF' ? <label className="block text-sm font-bold">{lang==='UZ'?'Bemor F.I.O':'Ф.И.О. пациента'}<input value={patientName} onChange={e=>setPatientName(e.target.value)} className="input mt-1" placeholder="Ism Familiya" /></label> : null}
            <label className="block text-sm font-bold">JSHSHR<input inputMode="numeric" value={patientPnfl} onChange={e=>setPatientPnfl(e.target.value.replace(/\D/g,'').slice(0,14))} className="input mt-1 font-mono tracking-widest" placeholder="14 xonali JSHSHR" /><span className="mt-1 block text-right text-xs font-normal text-slate-400">{patientPnfl.length}/14</span></label>
            <div><span className="text-sm font-bold">{lang==='UZ'?'Qabul turi':'Тип приёма'}</span><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={()=>setVisitType('FIRST')} className={`rounded-xl border p-3 text-sm font-bold ${visitType==='FIRST'?'border-amber-400 bg-amber-50':'border-slate-200'}`}>{lang==='UZ'?'Birinchi ko‘ruv':'Первичный приём'}</button><button type="button" onClick={()=>setVisitType('FOLLOW_UP')} className={`rounded-xl border p-3 text-sm font-bold ${visitType==='FOLLOW_UP'?'border-amber-400 bg-amber-50':'border-slate-200'}`}>{lang==='UZ'?'Qayta ko‘ruv':'Повторный приём'}</button></div></div>
            {(selectedDoctor.extraServices || []).length > 0 && <div className="border-t border-slate-100 pt-3"><span className="text-sm font-bold">{lang==='UZ'?'Qo‘shimcha xizmatlar':'Дополнительные услуги'}</span><p className="mt-1 text-xs text-slate-500">{lang==='UZ'?'Ko‘ruv narxiga kirmaydi, xohlasangiz qo‘shing.':'Не входят в стоимость приёма, выберите при необходимости.'}</p><div className="mt-2 space-y-2">{selectedDoctor.extraServices.map((service:any)=><label key={service.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 ${selectedExtraServiceIds.includes(service.id)?'border-amber-400 bg-amber-50':'border-slate-200 bg-white'}`}><span className="flex items-center gap-3"><input type="checkbox" checked={selectedExtraServiceIds.includes(service.id)} onChange={(e)=>setSelectedExtraServiceIds((ids)=>e.target.checked?[...ids,service.id]:ids.filter((id)=>id!==service.id))} className="h-4 w-4 accent-amber-500"/><span className="text-sm font-semibold">{lang==='UZ'?service.nameUz:(service.nameRu||service.nameUz)}</span></span><b className="whitespace-nowrap text-sm text-emerald-600">+{Number(service.price||0).toLocaleString()} {lang==='UZ'?"so'm":'сум'}</b></label>)}</div></div>}
          </div>
          <button type="button" onClick={()=>{if(!/^\d{14}$/.test(patientPnfl))return toast.error('JSHSHR 14 ta raqam bo‘lishi kerak');if(patientRelation!=='SELF'&&patientName.trim().length<3)return toast.error('Bemor F.I.O sini kiriting');setStep('date');void loadSlots(today)}} className="btn-primary mt-4 w-full">{lang==='UZ'?'Davom etish':'Продолжить'}</button>
        </div>
      )}

      {step === 'date' && (
        <div>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <Calendar className="h-6 w-6 text-indigo-600" />
            {lang === 'UZ' ? 'Sana va vaqt' : 'Дата и время'}
          </h2>
          <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4">
            <div className="font-semibold text-gray-900">
              {selectedDoctor?.firstName} {selectedDoctor?.lastName}
            </div>
            <div className="mt-1 text-sm text-gray-500">{sp(selectedDoctor)}</div>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3">
            {[
              { date: today, label: lang === 'UZ' ? 'Bugun' : 'Сегодня', detail: todayLabel },
              { date: tomorrow, label: lang === 'UZ' ? 'Ertaga' : 'Завтра', detail: tomorrowLabel },
            ].map((option) => (
              <button
                key={option.date}
                type="button"
                onClick={() => void loadSlots(option.date)}
                className={`rounded-2xl border p-4 text-left transition ${selectedDate === option.date ? 'border-[#f7b500] bg-[#fff9e7] ring-2 ring-[#f7b500]/15' : 'border-slate-200 bg-white'}`}
              >
                <span className="block text-sm font-bold text-slate-950">{option.label}</span>
                <span className="mt-1 block text-xs capitalize text-slate-500">{option.detail}</span>
              </button>
            ))}
          </div>

          {selectedDate === today && <p className="-mt-2 mb-4 text-xs text-slate-500">{lang === 'UZ' ? 'Bugungi qabul uchun kamida 1 soat keyingi vaqtni tanlang.' : 'На сегодня можно выбрать время не ранее чем через 1 час.'}</p>}

          {selectedDate && (
            <div>
              <p className="mb-2 text-sm text-gray-600">
                {lang === 'UZ' ? "Bo'sh vaqtlar" : 'Свободные слоты'}:
              </p>
              {slots.length > 0 ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots.map((slot: any) => {
                    const label = typeof slot === 'string' ? slot : `${slot.startTime}-${slot.endTime}`;
                    return (
                      <button
                        key={label}
                        onClick={() => {
                          setSelectedSlot(label);
                          setStep('confirm');
                        }}
                        className={`rounded-lg border p-2 text-sm font-medium transition ${
                          selectedSlot === label
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'bg-white hover:border-blue-400'
                        }`}
                      >
                        <Clock className="mr-1 inline h-3 w-3" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-center">
                  <p className="text-sm font-medium text-red-600">
                    {lang === 'UZ' ? 'Dam olish kuni' : 'Выходной'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {step === 'confirm' && selectedDoctor && (
        <div>
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <CheckCircle className="h-6 w-6 text-green-600" />
            {lang === 'UZ' ? 'Tasdiqlash' : 'Подтверждение'}
          </h2>

          <div className="mb-4 space-y-3 rounded-lg border bg-white p-5">
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">{lang === 'UZ' ? 'Shifokor' : 'Врач'}</span>
              <span className="text-right font-medium">
                {selectedDoctor.firstName} {selectedDoctor.lastName}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">{lang === 'UZ' ? 'Mutaxassislik' : 'Специальность'}</span>
              <span className="text-right font-medium">{sp(selectedDoctor)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">{lang === 'UZ' ? 'Klinika' : 'Клиника'}</span>
              <span className="text-right font-medium">{nm(selectedClinic)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">{lang === 'UZ' ? 'Sana' : 'Дата'}</span>
              <span className="text-right font-medium">{selectedDate}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">{lang === 'UZ' ? 'Vaqt' : 'Время'}</span>
              <span className="text-right font-medium">{selectedSlot}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">{lang === 'UZ' ? 'Narx' : 'Стоимость'}</span>
              <span className="text-right font-bold text-green-600">
                {totalPrice.toLocaleString()} {lang === 'UZ' ? "so'm" : 'сум'}
              </span>
            </div>
            {selectedExtraServices.map((service: any) => <div key={service.id} className="flex justify-between gap-4 text-sm"><span className="text-gray-500">+ {lang === 'UZ' ? service.nameUz : (service.nameRu || service.nameUz)}</span><span className="text-right font-medium">{Number(service.price || 0).toLocaleString()} {lang === 'UZ' ? "so'm" : 'сум'}</span></div>)}
          </div>

          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold">To‘lov usuli</h3>
            <p className="mt-1 text-xs text-slate-500">Kelmagan navbatlar: {bookingPolicy.noShowCount}/{bookingPolicy.noShowLimit}. Borganda to‘lash imkoniyati: {bookingPolicy.remainingPayAtClinic} ta qoldi.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <button type="button" disabled={!bookingPolicy.canPayAtClinic} onClick={()=>setPaymentMethod('PAY_AT_CLINIC')} className={`rounded-xl border p-3 text-left text-sm ${paymentMethod==='PAY_AT_CLINIC'?'border-yellow-400 bg-yellow-50':'border-slate-200'} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}><b className="block">Klinikada to‘lash</b><span className="text-xs">Qabulga borganda</span></button>
              <button type="button" onClick={()=>setPaymentMethod('BECOIN')} className={`rounded-xl border p-3 text-left text-sm ${paymentMethod==='BECOIN'?'border-yellow-400 bg-yellow-50':'border-slate-200'}`}><b className="block">Oldindan to‘lash</b><span className="text-xs">BeCoin orqali</span></button>
              <button type="button" onClick={()=>setPaymentMethod('CLICK')} className={`rounded-xl border p-3 text-left text-sm ${paymentMethod==='CLICK'?'border-yellow-400 bg-yellow-50':'border-slate-200'}`}><b className="block">Karta orqali</b><span className="text-xs">Click xavfsiz to‘lovi</span></button>
            </div>
            {!bookingPolicy.canPayAtClinic&&<p className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">Oldingi navbatga kelinmagani sababli endi faqat BeCoin yoki karta orqali oldindan to‘lov mumkin.</p>}
          </div>

          <button
            onClick={confirmBooking}
            disabled={loading}
            className="btn-primary w-full"
          >
            {loading ? '...' : lang === 'UZ' ? 'Tasdiqlash' : 'Подтвердить'}
          </button>
        </div>
      )}
    </div>
  );
}
