import { useState, useEffect, useRef } from 'react';
import { Settings, ImagePlus, User, X, Phone, Award, DoorOpen, Clock, Save, KeyRound, MapPin, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { applyDoctorPaidChat, applyDoctorPersonalSubscription, changeDoctorPassword, getDoctorExtraServices, getDoctorPanelProfile, getDoctorPaidChatRevenue, getDoctorsByClinic, saveDoctorExtraServices, updateDoctorProfile, updateDoctorSettings } from '../../../lib/api';
import { useAuthStore } from '../../../lib/store';
import QueueGroupCard from './QueueGroupCard';
import TvPairCard from './TvPairCard';

interface SettingsTabProps { doctor: any; }

export default function SettingsTab({ doctor }: SettingsTabProps) {
  const { updateDoctorUser } = useAuthStore();
  const [doctorDetail, setDoctorDetail] = useState<any>(doctor ?? null);
  const [resolvedDoctorId, setResolvedDoctorId] = useState<string | null>(null);
  const [price, setPrice] = useState(0);
  const [firstVisitPrice, setFirstVisitPrice] = useState(0);
  const [followUpPrice, setFollowUpPrice] = useState(0);
  const [familyDiscountPercent, setFamilyDiscountPercent] = useState(10);
  const [extraServices, setExtraServices] = useState<any[]>([]);
  const [extraServicesLoading, setExtraServicesLoading] = useState(false);
  const [avgServiceMin, setAvgServiceMin] = useState(30);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [applicationLoading, setApplicationLoading] = useState(false);
  const [subscriptionPrice, setSubscriptionPrice] = useState(10000);
  const [paidChatPrice, setPaidChatPrice] = useState(10000);
  const [revenue, setRevenue] = useState<any>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwords, setPasswords] = useState({ current: '', next: '', repeat: '' });
  const [resolving, setResolving] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [room, setRoom] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [experienceYears, setExperienceYears] = useState(0);
  const [biouz, setBiouz] = useState('');
  const [bioru, setBioru] = useState('');
  const [specialtyName, setSpecialtyName] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resolvedKeyRef = useRef<string>('');

  useEffect(() => {
    setDoctorDetail(doctor ?? null);
    setResolvedDoctorId(doctor.doctorId || doctor.id || null);
    setFirstName(doctor.firstName || ''); setLastName(doctor.lastName || '');
    setPhone(doctor.phone || ''); setRoom(doctor.room || ''); setWorkLocation(doctor.workLocation || '');
    setExperienceYears(doctor.experienceYears || 0);
    setBiouz(doctor.biouz || ''); setBioru(doctor.bioru || '');
    setSpecialtyName(doctor.specialty?.nameUz || doctor.specialty?.nameRu || '');
    setPhotoPreview(doctor.photoUrl || doctor.photo || null);
    setPrice(doctor.price || 0); setFirstVisitPrice(doctor.firstVisitPrice || doctor.price || 0); setFollowUpPrice(doctor.followUpPrice || doctor.price || 0); setFamilyDiscountPercent(doctor.familyDiscountPercent ?? 10); setAvgServiceMin(doctor.avgServiceMin || 30); setSubscriptionPrice(doctor.subscriptionPrice || 10000); setPaidChatPrice(doctor.paidChatPrice || 10000);
  }, [doctor]);

  useEffect(() => {
    let cancelled = false;
    const resolveKey = [doctor.doctorId||'', doctor.id||'', doctor.clinicId||'', doctor.phone||'', doctor.firstName||'', doctor.lastName||''].join('|');
    if (resolvedKeyRef.current === resolveKey) return;
    resolvedKeyRef.current = resolveKey;

    const resolve = async () => {
      setResolving(true);
      for (const id of [doctor.doctorId, doctor.id].filter(Boolean)) {
        try {
          const { data } = await getDoctorPanelProfile(id); if (cancelled) return;
          setResolvedDoctorId(data.id || id); setDoctorDetail(data);
          setFirstName(data.firstName||''); setLastName(data.lastName||''); setPhone(data.phone||''); setRoom(data.room||''); setWorkLocation(data.workLocation||'');
          setExperienceYears(data.experienceYears||0); setBiouz(data.biouz||''); setBioru(data.bioru||'');
          setSpecialtyName(data.specialty?.nameUz || data.specialty?.nameRu||'');
          setPhotoPreview(data.photoUrl||data.photo||null); setPrice(data.price||0); setFirstVisitPrice(data.firstVisitPrice||data.price||0); setFollowUpPrice(data.followUpPrice||data.price||0); setFamilyDiscountPercent(data.familyDiscountPercent??10); setAvgServiceMin(data.avgServiceMin||30);
          setResolving(false); return;
        } catch {}
      }
      if (doctor.clinicId) {
        try {
          const { data } = await getDoctorsByClinic(doctor.clinicId); if (cancelled) return;
          const match = (data||[]).find((d:any) => (doctor.phone && d.phone===doctor.phone) || (d.firstName===doctor.firstName && d.lastName===doctor.lastName));
          if (match) {
            const { data: full } = await getDoctorPanelProfile(match.id); if (cancelled) return;
            setResolvedDoctorId(full.id||match.id); setDoctorDetail(full);
            setFirstName(full.firstName||''); setLastName(full.lastName||''); setPhone(full.phone||''); setRoom(full.room||''); setWorkLocation(full.workLocation||'');
            setExperienceYears(full.experienceYears||0); setBiouz(full.biouz||''); setBioru(full.bioru||'');
            setSpecialtyName(full.specialty?.nameUz||full.specialty?.nameRu||'');
            setPhotoPreview(full.photoUrl||full.photo||null); setPrice(full.price||0); setFirstVisitPrice(full.firstVisitPrice||full.price||0); setFollowUpPrice(full.followUpPrice||full.price||0); setFamilyDiscountPercent(full.familyDiscountPercent??10); setAvgServiceMin(full.avgServiceMin||30);
            setResolving(false); return;
          }
        } catch {}
      }
      if (!cancelled) { setResolvedDoctorId(doctor.doctorId || doctor.id || null); setResolving(false); }
    };
    resolve();
    return () => { cancelled = true; };
  }, [doctor.clinicId, doctor.doctorId, doctor.firstName, doctor.id, doctor.lastName, doctor.phone]);

  useEffect(() => { if (!resolvedDoctorId) return; getDoctorPaidChatRevenue(resolvedDoctorId).then(({data})=>{setRevenue(data);setSubscriptionPrice(data.subscriptionPrice||10000);setDoctorDetail((current:any)=>({...current,...data}))}).catch(()=>undefined); }, [resolvedDoctorId]);

  useEffect(() => {
    if (!resolvedDoctorId) return;
    getDoctorExtraServices(resolvedDoctorId).then(({ data }) => setExtraServices(data || [])).catch(() => undefined);
  }, [resolvedDoctorId]);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setPhotoFile(file); setPhotoPreview(URL.createObjectURL(file));
  };
  const clearPhoto = () => { setPhotoFile(null); setPhotoPreview(doctorDetail?.photoUrl||doctorDetail?.photo||null); if (fileInputRef.current) fileInputRef.current.value=''; };

  const buildFD = (overrides?: any) => {
    const fd = new FormData();
    const b = { firstName, lastName, phone, room, workLocation, experienceYears, price, avgServiceMin, biouz, bioru, ...overrides };
    fd.append('firstName', b.firstName||''); fd.append('lastName', b.lastName||'');
    if (typeof b.phone==='string' && b.phone!==(doctorDetail?.phone||'')) fd.append('phone', b.phone);
    fd.append('room', b.room||''); fd.append('workLocation', b.workLocation||''); fd.append('experienceYears', String(b.experienceYears??0));
    fd.append('price', String(b.price??0)); fd.append('avgServiceMin', String(b.avgServiceMin??30));
    fd.append('biouz', b.biouz||''); fd.append('bioru', b.bioru||'');
    if (doctorDetail?.specialtyId) fd.append('specialtyId', doctorDetail.specialtyId);
    if (doctorDetail?.clinicId) fd.append('clinicId', doctorDetail.clinicId);
    if (overrides?.photoFile) fd.append('photo', overrides.photoFile);
    return fd;
  };

  const saveSettings = async () => {
    if (!resolvedDoctorId) return toast.error('Shifokor ID topilmadi');
    if ([firstVisitPrice, followUpPrice, familyDiscountPercent, avgServiceMin].some((value) => !Number.isInteger(value) || value < 0)) return toast.error('Sozlama qiymatlarini tekshiring');
    setSettingsLoading(true);
    try {
      const { data } = await updateDoctorSettings(resolvedDoctorId, { firstVisitPrice, followUpPrice, familyDiscountPercent, avgServiceMin });
      if (data) { setDoctorDetail((current:any) => ({ ...current, ...data })); setPrice(data.price||0); setFirstVisitPrice(data.firstVisitPrice||0); setFollowUpPrice(data.followUpPrice||0); setFamilyDiscountPercent(data.familyDiscountPercent??10); setAvgServiceMin(data.avgServiceMin||30); updateDoctorUser(data); }
      toast.success('Qabul narxlari saqlandi');
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Sozlamalar saqlanmadi'); }
    setSettingsLoading(false);
  };

  const addExtraService = () => setExtraServices((items) => [...items, { nameUz: '', nameRu: '', price: 0, isActive: true }]);
  const updateExtraService = (index: number, changes: any) => setExtraServices((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item));
  const removeExtraService = (index: number) => setExtraServices((items) => items.filter((_, itemIndex) => itemIndex !== index));
  const saveExtraServices = async () => {
    if (!resolvedDoctorId) return toast.error('Shifokor ID topilmadi');
    if (extraServices.some((item) => !String(item.nameUz || '').trim() || !Number.isInteger(Number(item.price)) || Number(item.price) < 0)) return toast.error('Har bir xizmatning nomi va narxini kiriting');
    setExtraServicesLoading(true);
    try {
      const { data } = await saveDoctorExtraServices(resolvedDoctorId, extraServices);
      setExtraServices(data || []);
      toast.success('Qo‘shimcha xizmatlar saqlandi');
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Xizmatlar saqlanmadi'); }
    finally { setExtraServicesLoading(false); }
  };

  const saveProfile = async () => {
    if (!resolvedDoctorId) return toast.error('Shifokor ID topilmadi');
    setProfileLoading(true);
    try {
      const { data } = await updateDoctorProfile(resolvedDoctorId, buildFD({ firstName, lastName, room, workLocation, experienceYears, biouz, bioru, photoFile }));
      const next = data || { ...doctorDetail, firstName, lastName, room, workLocation, experienceYears, biouz, bioru, price, avgServiceMin, photoUrl: photoPreview };
      setDoctorDetail(next); setFirstName(next.firstName||''); setLastName(next.lastName||''); setRoom(next.room||''); setWorkLocation(next.workLocation||'');
      setExperienceYears(next.experienceYears||0); setBiouz(next.biouz||''); setBioru(next.bioru||'');
      setSpecialtyName(next.specialty?.nameUz||next.specialty?.nameRu||specialtyName);
      setPhotoPreview(next.photoUrl||next.photo||photoPreview); setPhotoFile(null);
      if (fileInputRef.current) fileInputRef.current.value='';
      updateDoctorUser(next); toast.success('Profil yangilandi');
    } catch { toast.error("Profilni saqlab bo'lmadi"); }
    setProfileLoading(false);
  };

  const applyForPersonalSubscription = async () => {
    if (!resolvedDoctorId) return toast.error('Shifokor ID topilmadi');
    setApplicationLoading(true);
    try {
      const { data } = await applyDoctorPersonalSubscription(resolvedDoctorId);
      setDoctorDetail(data); updateDoctorUser(data);
      toast.success('Shaxsiy oylik obuna arizasi adminga yuborildi');
    } catch (error: any) { toast.error(error?.response?.data?.message || 'Ariza yuborilmadi'); }
    finally { setApplicationLoading(false); }
  };

  const saveChatPrice = async () => {
    if (!resolvedDoctorId || subscriptionPrice < 1000) return toast.error('Narx kamida 1 000 BeCoin bo‘lsin');
    try { await updateDoctorSettings(resolvedDoctorId, { subscriptionPrice }); toast.success('Oylik obuna narxi yangilandi'); }
    catch (error:any) { toast.error(error?.response?.data?.message || 'Narx yangilanmadi'); }
  };

  const savePassword = async () => {
    if (passwords.next.length < 8) return toast.error('Yangi parol kamida 8 belgidan iborat bo‘lsin');
    if (passwords.next !== passwords.repeat) return toast.error('Yangi parollar bir xil emas');
    setPasswordLoading(true);
    try { await changeDoctorPassword(passwords.current, passwords.next); setPasswords({ current: '', next: '', repeat: '' }); toast.success('Parol xavfsiz yangilandi'); }
    catch (error: any) { toast.error(error?.response?.data?.message || 'Parol yangilanmadi'); }
    finally { setPasswordLoading(false); }
  };

  const inputCls = "w-full h-11 rounded-xl border border-line bg-white px-3 text-sm text-ink-900 outline-none transition focus:border-primary-400 disabled:bg-[#fafafa] disabled:text-ink-300";
  const labelCls = "text-xs font-medium text-ink-400 mb-1.5 block";

  return (
    <div>
      <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-ink-900">
        <Settings className="w-5 h-5 text-primary-600" /> Sozlamalar
      </h2>

      {!resolvedDoctorId && !resolving && (
        <div className="mb-4 rounded-xl border border-line bg-amber-50 px-4 py-3 text-sm text-amber-700">
          Shifokor profili uchun aniq ID topilmadi.
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr] gap-6">
        {/* Profile card */}
        <div className="rounded-2xl border border-line bg-[#fafafa] p-5">
          <div className="flex flex-col items-center text-center">
            {photoPreview ? (
              <img src={photoPreview} alt={firstName||'Doctor'} className="w-24 h-24 rounded-full object-cover border-4 border-white shadow" />
            ) : (
              <div className="w-24 h-24 rounded-full bg-primary-400/15 text-primary-600 flex items-center justify-center border-4 border-white shadow">
                <User className="w-9 h-9" />
              </div>
            )}
            <h3 className="mt-3 text-base font-bold text-ink-900">{[firstName,lastName].filter(Boolean).join(' ')||'Shifokor'}</h3>
            <p className="text-sm text-primary-600">{specialtyName||'Mutaxassislik ko\'rsatilmagan'}</p>
          </div>

          <div className="mt-4 space-y-2 text-sm text-ink-500">
            <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-primary-600" />{phone||'-'}</p>
            <p className="flex items-center gap-2"><DoorOpen className="w-4 h-4 text-primary-600" />Xona: {room||'-'}</p>
            {workLocation && <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" /><span>{workLocation}</span></p>}
            <p className="flex items-center gap-2"><Clock className="w-4 h-4 text-primary-600" />Tajriba: {experienceYears||0} yil</p>
            <p className="flex items-center gap-2"><Award className="w-4 h-4 text-primary-600" />Qabul: {avgServiceMin||0} min</p>
          </div>

          <div className="mt-5">
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={handlePhoto} className="hidden" id="doctor-settings-photo" />
            <label htmlFor="doctor-settings-photo"
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl border-2 border-dashed border-line text-sm text-ink-400 cursor-pointer hover:border-primary-400 hover:text-primary-600 transition">
              <ImagePlus className="w-4 h-4" /> Rasmni almashtirish
            </label>
            {(photoFile || photoPreview) && (
              <button type="button" onClick={clearPhoto}
                className="mt-2 w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl text-sm text-red-500 hover:bg-red-50 transition">
                <X className="w-4 h-4" /> Rasmni bekor qilish
              </button>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary-600"/><div><h3 className="font-bold">Kabinet xavfsizligi</h3><p className="text-xs text-ink-400">Username: <b>{doctor.username || doctorDetail?.username}</b></p></div></div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">{([['Joriy parol','current'],['Yangi parol','next'],['Takrorlang','repeat']] as const).map(([label,key])=><label key={key} className={labelCls}>{label}<input type="password" autoComplete={key==='current'?'current-password':'new-password'} value={passwords[key]} onChange={e=>setPasswords(p=>({...p,[key]:e.target.value}))} className={inputCls}/></label>)}</div>
            <button onClick={()=>void savePassword()} disabled={passwordLoading} className="mt-4 rounded-xl bg-ink-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{passwordLoading?'Yangilanmoqda...':'Parolni yangilash'}</button>
          </div>
          <div className="hidden">
            <h3 className="text-lg font-bold text-ink-900">Pullik xizmatlarni boshqarish</h3>
            <div className="mt-5">
            <h4 className="font-bold text-ink-900">Shaxsiy oylik obuna</h4>
            <p className="mt-1 text-sm text-ink-500">Obunachi 1 oy davomida qabulingizga qo‘shimcha to‘lovsiz qayta-qayta yozilishi mumkin. Pullik chat bu xizmatdan alohida.</p>
            <div className="mt-3 flex items-center justify-between gap-3"><span className="rounded-full bg-white px-3 py-1 text-xs font-bold">Holat: {doctorDetail?.personalSubscriptionApplicationStatus || 'NONE'}</span>{doctorDetail?.personalSubscriptionApplicationStatus !== 'APPROVED' && doctorDetail?.personalSubscriptionApplicationStatus !== 'PENDING' && <button onClick={() => void applyForPersonalSubscription()} disabled={applicationLoading} className="rounded-xl bg-ink-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{applicationLoading ? 'Yuborilmoqda...' : 'Ariza yuborish'}</button>}</div>
            {doctorDetail?.personalSubscriptionApplicationStatus === 'PENDING' && <p className="mt-3 text-xs font-semibold text-amber-700">Ariza asosiy admin tasdig‘ini kutmoqda.</p>}
            {doctorDetail?.personalSubscriptionApplicationStatus === 'APPROVED' && <p className="mt-3 text-xs font-semibold text-emerald-700">Shaxsiy oylik obuna tasdiqlangan: 1 oylik takroriy ko‘rik faol.</p>}
            {doctorDetail?.personalSubscriptionApplicationStatus === 'APPROVED' && <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2"><div><label className={labelCls}>Oylik narx (BeCoin)</label><div className="flex gap-2"><input type="number" min="1000" value={subscriptionPrice} onChange={e=>setSubscriptionPrice(Number(e.target.value))} className={inputCls}/><button onClick={()=>void saveChatPrice()} className="rounded-xl bg-ink-900 px-4 text-xs font-bold text-white">Saqlash</button></div><p className="mt-2 text-xs text-ink-400">Har bir obunadan sizga: <b>{Number(revenue?.projectedDoctorIncome||0).toLocaleString('uz-UZ')} BeCoin</b> · Faol obunachilar: <b>{revenue?.activeSubscribers||0}</b></p></div><div className="rounded-xl bg-white p-3"><span className="text-xs text-ink-400">Sizning ulushingiz</span><b className="mt-1 block text-2xl text-emerald-600">{Number(revenue?.doctorEarnings||0).toLocaleString('uz-UZ')} BeCoin</b><small className="text-ink-400">Jami tushum: {Number(revenue?.totalRevenue||0).toLocaleString('uz-UZ')} · Admin belgilagan ulush {revenue?.currentSharePercent??40}%</small></div></div>}
            </div>
            <div className="mt-5 border-t border-line pt-5">
            <h4 className="font-bold">Pullik chat konsultatsiyasi</h4>
            <p className="mt-1 text-sm text-ink-500">Oylik ko‘rik obunasidan alohida. Admin ruxsatidan keyin o‘zingiz yoqib yoki o‘chirishingiz mumkin.</p>
            <div className="mt-4 flex flex-wrap items-end gap-3"><label className={labelCls}>Narx (BeCoin)<input type="number" min="1000" value={paidChatPrice} onChange={e=>setPaidChatPrice(Number(e.target.value))} className={inputCls}/></label>{doctorDetail?.paidChatApplicationStatus==='APPROVED'?<button onClick={async()=>{if(!resolvedDoctorId)return;try{const {data}=await updateDoctorSettings(resolvedDoctorId,{paidChatPrice,paidChatEnabled:!doctorDetail?.paidChatEnabled});setDoctorDetail((x:any)=>({...x,...data}));updateDoctorUser(data);toast.success(data.paidChatEnabled?'Pullik chat yoqildi':'Pullik chat o‘chirildi')}catch(e:any){toast.error(e?.response?.data?.message||'Holat o‘zgarmadi')}}} className="rounded-xl bg-ink-900 px-5 py-3 text-sm font-bold text-white">{doctorDetail?.paidChatEnabled?'O‘chirish':'Yoqish'}</button>:<button onClick={async()=>{if(!resolvedDoctorId)return;try{const {data}=await applyDoctorPaidChat(resolvedDoctorId);setDoctorDetail(data);updateDoctorUser(data);toast.success('Pullik chat arizasi yuborildi')}catch(e:any){toast.error(e?.response?.data?.message||'Ariza yuborilmadi')}}} className="rounded-xl border border-blue-300 bg-white px-5 py-3 text-sm font-bold">Ruxsat uchun ariza</button>}</div>
            </div>
          </div>
          {/* Profile form */}
          <div className="rounded-2xl border border-line p-5">
            <h3 className="text-base font-bold text-ink-900 mb-4">Profil ma'lumotlari</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><label className={labelCls}>Ism</label><input value={firstName} onChange={(e) => setFirstName(e.target.value)} className={inputCls} placeholder="Ism" /></div>
              <div><label className={labelCls}>Familiya</label><input value={lastName} onChange={(e) => setLastName(e.target.value)} className={inputCls} placeholder="Familiya" /></div>
              <div><label className={labelCls}>Telefon</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="+998..." /></div>
              <div><label className={labelCls}>Xona</label><input value={room} onChange={(e) => setRoom(e.target.value)} className={inputCls} placeholder="101" /></div>
              <div className="md:col-span-2"><label className={labelCls}>Qabul manzili yoki Google Maps havolasi</label><input value={workLocation} onChange={(e) => setWorkLocation(e.target.value)} className={inputCls} placeholder="Masalan: Toshkent, Yunusobod 12 yoki https://maps.google.com/..." /></div>
              <div><label className={labelCls}>Tajriba (yil)</label><input type="number" value={experienceYears} onChange={(e) => setExperienceYears(+e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Mutaxassislik</label><input value={specialtyName} disabled className={inputCls} /></div>
              <div className="md:col-span-2"><label className={labelCls}>Bio (O'zbek)</label><textarea value={biouz} onChange={(e) => setBiouz(e.target.value)} rows={3} className={`${inputCls} h-auto py-3 resize-none`} placeholder="O'zingiz haqingizda..." /></div>
              <div className="md:col-span-2"><label className={labelCls}>Bio (Rus)</label><textarea value={bioru} onChange={(e) => setBioru(e.target.value)} rows={3} className={`${inputCls} h-auto py-3 resize-none`} placeholder="Краткая информация..." /></div>
            </div>
            <button onClick={saveProfile} disabled={profileLoading}
              className="mt-4 h-11 px-6 rounded-xl bg-ink-900 text-sm font-bold text-white hover:bg-[#333] transition disabled:opacity-60 flex items-center gap-2">
              <Save className="w-4 h-4" />{profileLoading ? 'Saqlanmoqda...' : 'Profilni saqlash'}
            </button>
          </div>

          {/* Settings form */}
          <QueueGroupCard doctorId={resolvedDoctorId || doctor.doctorId || doctor.id || null} />
          <TvPairCard doctorId={resolvedDoctorId || doctor.doctorId || doctor.id || null} />

          <div className="rounded-2xl border border-line p-5">
            <h3 className="text-base font-bold text-ink-900 mb-4">Qabul sozlamalari</h3>
            <p className="mb-4 text-sm text-ink-400">Bu narxlar bemor navbat olayotganda ko‘rinadi. Oilaviy qabulda chegirma faqat ko‘ruv narxiga qo‘llanadi.</p>
            <div className="grid gap-4 md:grid-cols-3">
              <div><label className={labelCls}>Birinchi ko‘ruv narxi (so‘m)</label><input type="number" min="0" step="1000" value={firstVisitPrice} onChange={(e) => setFirstVisitPrice(Number(e.target.value))} className={inputCls} /></div>
              <div><label className={labelCls}>Qayta ko‘ruv narxi (so‘m)</label><input type="number" min="0" step="1000" value={followUpPrice} onChange={(e) => setFollowUpPrice(Number(e.target.value))} className={inputCls} /></div>
              <div><label className={labelCls}>2 kishidan boshlab chegirma (%)</label><input type="number" min="0" max="100" value={familyDiscountPercent} onChange={(e) => setFamilyDiscountPercent(Number(e.target.value))} className={inputCls} /></div>
              <div><label className={labelCls}>O'rtacha xizmat vaqti (daqiqa)</label><input type="number" value={avgServiceMin} onChange={(e) => setAvgServiceMin(+e.target.value)} className={inputCls} /></div>
              <div className="flex items-end"><button onClick={saveSettings} disabled={settingsLoading}
                className="h-11 px-6 rounded-xl bg-primary-400 text-sm font-bold text-ink-900 hover:bg-primary-500 transition disabled:opacity-60">
                {settingsLoading ? '...' : 'Sozlamalarni saqlash'}
              </button></div>
            </div>
          </div>
          <div className="rounded-2xl border border-line p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-base font-bold text-ink-900">Qo‘shimcha pullik xizmatlar</h3><p className="mt-1 text-sm text-ink-400">Masalan: quloq yuvish, burun yuvish. Bu xizmatlar ko‘ruv narxiga kirmaydi va bemor tanlaganda alohida qo‘shiladi.</p></div>
              <button type="button" onClick={addExtraService} disabled={extraServices.length >= 20} className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-bold text-amber-800 disabled:opacity-50"><Plus className="h-4 w-4" /> Xizmat qo‘shish</button>
            </div>
            <div className="mt-4 space-y-3">
              {extraServices.map((service, index) => <div key={service.id || index} className="grid gap-3 rounded-xl border border-line bg-ink-50 p-3 md:grid-cols-[1.2fr_1.2fr_160px_auto] md:items-end"><label className={labelCls}>Nomi (o‘zbek)<input value={service.nameUz || ''} onChange={(e) => updateExtraService(index, { nameUz: e.target.value })} className={inputCls} placeholder="Quloq yuvish" /></label><label className={labelCls}>Nomi (ruscha, ixtiyoriy)<input value={service.nameRu || ''} onChange={(e) => updateExtraService(index, { nameRu: e.target.value })} className={inputCls} placeholder="Промывание уха" /></label><label className={labelCls}>Narxi (so‘m)<input type="number" min="0" step="1000" value={service.price ?? 0} onChange={(e) => updateExtraService(index, { price: Number(e.target.value) })} className={inputCls} /></label><button type="button" onClick={() => removeExtraService(index)} className="inline-flex h-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50" aria-label="Xizmatni o‘chirish"><Trash2 className="h-5 w-5" /></button></div>)}
              {!extraServices.length && <p className="rounded-xl border border-dashed border-line py-6 text-center text-sm text-ink-300">Hali qo‘shimcha xizmat yo‘q.</p>}
            </div>
            <button type="button" onClick={() => void saveExtraServices()} disabled={extraServicesLoading} className="mt-4 h-11 rounded-xl bg-ink-900 px-6 text-sm font-bold text-white disabled:opacity-60">{extraServicesLoading ? 'Saqlanmoqda...' : 'Xizmatlarni saqlash'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
