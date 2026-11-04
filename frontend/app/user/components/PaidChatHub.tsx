'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Coins, Mic, Paperclip, Send, Square, Stethoscope, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { consultationMediaUrl, createUserConsultation, getPaidChatOfferings, getUserConsultations, purchasePaidChat, replyUserConsultation, uploadUserConsultationMedia } from '../../../lib/api';

export default function PaidChatHub({ user, lang }: { user: any; lang: 'UZ' | 'RU' }) {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [threads, setThreads] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [openingId, setOpeningId] = useState<string>();
  const [reply, setReply] = useState('');
  const [tab, setTab] = useState<'mine' | 'discover'>('mine');
  const [loaded, setLoaded] = useState(false);
  const selected = threads.find((thread) => thread.id === selectedId);
  const t = lang === 'RU'
    ? { title: 'Мои личные чаты', mine: 'Мои чаты', discover: 'Найти врача', empty: 'У вас пока нет активных личных чатов', unavailable: 'Личные чаты пока недоступны', open: 'Открыть', subscribe: 'Подписаться', waiting: 'Загрузка...', included: 'Включено в подписку', chats: 'Чаты', chat: 'Личный чат', placeholder: 'Сообщение...' }
    : { title: 'Shaxsiy chatlarim', mine: 'Mening chatlarim', discover: 'Shifokor topish', empty: 'Sotib olingan yoki faol shaxsiy chatlar hali yo‘q', unavailable: 'Hozircha shaxsiy chat xizmati mavjud emas', open: 'Kirish', subscribe: 'Obuna bo‘lish', waiting: 'Kutilmoqda...', included: 'Oylik obuna ichida · bepul', chats: 'Chatlar', chat: 'Shaxsiy chat', placeholder: 'Xabar yozing...' };
  const load = useCallback(async () => {
    const [offerings, chats] = await Promise.all([getPaidChatOfferings(user.id), getUserConsultations(user.id)]);
    setDoctors(offerings.data || []);
    setThreads(chats.data || []);
  }, [user.id]);
  useEffect(() => {
    void load().catch(() => toast.error(lang === 'UZ' ? 'Shaxsiy chatlar yuklanmadi' : 'Не удалось загрузить чаты')).finally(() => setLoaded(true));
    const timer = setInterval(() => void load().catch(() => undefined), 4000);
    return () => clearInterval(timer);
  }, [lang, load]);
  const subscribe = async (doctor: any) => {
    setOpeningId(doctor.id);
    try { await purchasePaidChat(user.id, doctor.id); await load(); setTab('mine'); toast.success(lang === 'UZ' ? 'Pullik chat ochildi' : 'Платный чат подключён'); }
    catch (error: any) { toast.error(error?.response?.data?.message || (lang === 'UZ' ? 'Konsultatsiya ochilmadi' : 'Не удалось открыть консультацию')); }
    finally { setOpeningId(undefined); }
  };
  const openChat = async (doctor: any) => {
    const existing = threads.find((thread) => thread.doctorId === doctor.id);
    if (existing) return setSelectedId(existing.id);
    try {
      const response = await createUserConsultation(user.id, { doctorId: doctor.id, subject: 'Shaxsiy chat', message: 'Assalomu alaykum, shaxsiy chatni boshladim.' });
      await load(); setSelectedId(response.data.id);
    } catch (error: any) { toast.error(error?.response?.data?.message || (lang === 'UZ' ? 'Chat ochilmadi' : 'Не удалось открыть чат')); }
  };
  const send = async () => {
    if (!selected || reply.trim().length < 2) return;
    try { await replyUserConsultation(user.id, selected.id, reply); setReply(''); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.message || (lang === 'UZ' ? 'Xabar yuborilmadi' : 'Сообщение не отправлено')); }
  };
  const sendMedia = async (file: File) => {
    if (!selected) return;
    try { await uploadUserConsultationMedia(user.id, selected.id, file); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.message || (lang === 'UZ' ? 'Media yuborilmadi' : 'Медиа не отправлено')); }
  };
  if (selected) return <div className="paid-chat-shell mx-auto h-full max-w-3xl"><Chat thread={selected} actorId={user.id} reply={reply} setReply={setReply} send={send} sendMedia={sendMedia} close={() => setSelectedId(undefined)} t={t} /></div>;
  const visible = tab === 'mine' ? doctors.filter((doctor) => doctor.hasActiveChat) : doctors;
  return <div className="-mx-4 -mb-4 min-h-full bg-[#f2f2f7] px-4 pb-7 pt-4 dark:bg-slate-950"><section className="mx-auto max-w-xl"><h1 className="px-1 text-[25px] font-bold tracking-[-0.035em] text-slate-950 dark:text-white">{t.title}</h1><div className="mt-3 grid grid-cols-2 rounded-[14px] bg-[#e9eaee] p-1 dark:bg-slate-800"><button onClick={() => setTab('mine')} className={`rounded-[11px] px-2 py-2 text-[13px] font-semibold transition ${tab === 'mine' ? 'bg-white text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.13)] dark:bg-slate-700 dark:text-white' : 'text-slate-500'}`}>{t.mine}</button><button onClick={() => setTab('discover')} className={`rounded-[11px] px-2 py-2 text-[13px] font-semibold transition ${tab === 'discover' ? 'bg-white text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.13)] dark:bg-slate-700 dark:text-white' : 'text-slate-500'}`}>{t.discover}</button></div><div className="mt-4 overflow-hidden rounded-[18px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-slate-800">{visible.map((doctor) => <DoctorChatCard key={doctor.id} doctor={doctor} opening={openingId === doctor.id} t={t} onSubscribe={() => void subscribe(doctor)} onOpen={() => void openChat(doctor)} />)}{loaded && !visible.length && <div className="px-6 py-12 text-center text-sm leading-6 text-slate-400">{tab === 'mine' ? t.empty : t.unavailable}</div>}</div></section></div>;
}

function DoctorChatCard({ doctor, opening, t, onSubscribe, onOpen }: { doctor: any; opening: boolean; t: any; onSubscribe: () => void; onOpen: () => void }) {
  const action = doctor.hasActiveChat ? onOpen : onSubscribe;
  return <article className="border-b border-slate-100 px-4 py-3.5 last:border-b-0 dark:border-slate-700"><div className="flex items-center gap-3"><div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-50">{doctor.photo ? <img src={doctor.photo} alt="" className="h-full w-full object-cover" /> : <Stethoscope className="h-6 w-6 text-primary-600" />}</div><div className="min-w-0 flex-1"><b className="block truncate text-[16px] text-slate-950 dark:text-white">{doctor.firstName} {doctor.lastName}</b><p className="mt-0.5 truncate text-[13px] text-slate-500">{doctor.specialty?.nameUz} · {doctor.clinic?.nameUz}</p>{doctor.chatIncludedInSubscription ? <p className="mt-1 truncate text-xs font-medium text-emerald-600">{t.included}</p> : <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#d99f00]"><Coins className="h-3.5 w-3.5" />{doctor.effectiveChatPrice?.toLocaleString()} BeCoin / oy</p>}</div><button disabled={opening} onClick={action} className={`shrink-0 rounded-[13px] px-3 py-2 text-[13px] font-semibold transition active:scale-[0.97] disabled:opacity-50 ${doctor.hasActiveChat ? 'bg-[#e7f3ff] text-[#2385cf] dark:bg-sky-400/15 dark:text-sky-300' : 'bg-[#f7b500] text-slate-950 shadow-[0_4px_12px_rgba(247,181,0,0.17)]'}`}>{opening ? t.waiting : doctor.hasActiveChat ? t.open : t.subscribe}</button></div></article>;
}

function Chat({ thread, actorId, reply, setReply, send, sendMedia, close, t }: any) {
  const [recording, setRecording] = useState(false); const [recorder, setRecorder] = useState<MediaRecorder | null>(null); const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => { if (recorder?.state === 'recording') recorder.stop(); }, [recorder]);
  const startVoice = async () => { try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks: Blob[] = []; const next = new MediaRecorder(stream); next.ondataavailable = (event) => event.data.size && chunks.push(event.data); next.onstop = () => { stream.getTracks().forEach((track) => track.stop()); const blob = new Blob(chunks, { type: next.mimeType || 'audio/webm' }); void sendMedia(new File([blob], `voice-${Date.now()}.webm`, { type: blob.type })); }; next.start(); setRecorder(next); setRecording(true); } catch { toast.error('Mikrofonga ruxsat berilmadi'); } };
  const stopVoice = () => { recorder?.stop(); setRecorder(null); setRecording(false); };
  const name = `${thread.doctor?.firstName || ''} ${thread.doctor?.lastName || ''}`.trim(); const photo = thread.doctor?.photoUrl || thread.doctor?.photo;
  useEffect(() => { const box = document.querySelector('.paid-chat-messages'); if (box) box.scrollTop = box.scrollHeight; }, [thread.messages?.length]);
  return <section className="flex h-full min-h-0 flex-col bg-[#f2f5f8] dark:bg-[#080f1d]"><header className="flex min-h-16 items-center border-b border-slate-200 bg-white px-3 dark:border-[#2c3b55] dark:bg-[#121c2e]"><button onClick={close} className="-ml-1 flex min-h-11 items-center gap-0.5 rounded-lg px-1.5 text-[16px] font-medium text-[#f7b500] active:bg-[#fff7df] dark:active:bg-[#f7b500]/15"><ChevronLeft className="h-6 w-6 stroke-[2.2]" />{t.chats}</button><div className="ml-2 flex min-w-0 flex-1 items-center gap-2"><div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 dark:bg-[#23324a]">{photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <Stethoscope className="h-4 w-4 text-slate-400" />}</div><div className="min-w-0"><b className="block truncate text-[15px] text-slate-950 dark:text-white">{name}</b><span className="block truncate text-[11px] text-slate-400 dark:text-[#aab8cc]">{t.chat}</span></div></div></header><div className="paid-chat-messages flex-1 space-y-2.5 overflow-y-auto px-3 py-4">{thread.messages?.map((message: any) => <div key={message.id} className={`max-w-[82%] rounded-[19px] px-3.5 py-2.5 text-[15px] leading-5 shadow-[0_1px_1px_rgba(15,23,42,0.05)] ${message.sender === 'USER' ? 'ml-auto rounded-br-[5px] bg-[#e6f3ff] text-slate-900 dark:bg-[#2563c7] dark:text-white' : 'rounded-bl-[5px] bg-white text-slate-900 dark:bg-[#1a2740] dark:text-white'}`}>{message.mediaType === 'IMAGE' && <button type="button" onClick={() => setPreview(consultationMediaUrl(message.id, 'USER', actorId))} className="mb-2 block overflow-hidden rounded-[13px]"><img src={consultationMediaUrl(message.id, 'USER', actorId)} alt="Chat rasmi" className="max-h-72 rounded-[13px] object-contain" /></button>}{message.mediaType === 'AUDIO' && <audio controls preload="metadata" src={consultationMediaUrl(message.id, 'USER', actorId)} className="mb-2 w-full max-w-[260px]" />}{!message.hasMedia && message.message}<span className="ml-2 mt-1 inline-block text-[10px] text-slate-400 dark:text-blue-100/75">{new Date(message.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</span></div>)}</div><div className="border-t border-slate-200 bg-white px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 dark:border-[#2c3b55] dark:bg-[#121c2e]"><div className="flex h-10 items-center gap-2"><label className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-slate-500 dark:text-[#aab8cc] active:bg-slate-100 dark:active:bg-[#1a2740]"><Paperclip className="h-5 w-5" /><input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void sendMedia(file); event.currentTarget.value = ''; }} /></label><input value={reply} onChange={(event) => setReply(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void send(); } }} className="h-10 min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-3.5 text-[15px] outline-none placeholder:text-slate-400 focus:border-sky-300 dark:border-[#33445f] dark:bg-[#1a2740] dark:text-white dark:placeholder:text-[#8ea0ba]" placeholder={t.placeholder} /><button onClick={recording ? stopVoice : startVoice} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition ${recording ? 'bg-red-500 text-white' : 'text-slate-500 dark:text-[#aab8cc] active:bg-slate-100 dark:active:bg-[#1a2740]'}`}>{recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}</button><button onClick={() => void send()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f7b500] text-slate-950 shadow-[0_4px_12px_rgba(247,181,0,0.22)] active:scale-95"><Send className="h-4 w-4" /></button></div></div>{preview && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setPreview(null)}><button type="button" aria-label="Yopish" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white" onClick={() => setPreview(null)}><X className="h-6 w-6" /></button><img src={preview} alt="Kattalashtirilgan rasm" className="max-h-[92vh] max-w-[96vw] rounded-xl object-contain" onClick={(event) => event.stopPropagation()} /></div>}</section>;
}
