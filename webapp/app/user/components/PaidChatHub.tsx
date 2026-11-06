'use client';

// ─────────────────────────────────────────────────────────────────────────
// PaidChatHub — "Chat" tabi: shifokorlar bilan shaxsiy chatlar ro'yxati va
// suhbat oynasi (matn, rasm, ovozli xabar). Har 4 soniyada yangilanadi.
// ─────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, Coins, Mic, Paperclip, Search, Send, Square, Stethoscope, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDayMonth } from '../../../lib/uzDate';
import { consultationMediaUrl, createUserConsultation, getPaidChatOfferings, getUserConsultations, purchasePaidChat, replyUserConsultation, uploadUserConsultationMedia } from '../../../lib/api';

type Lang = 'UZ' | 'RU';
const TONES = ['bg-primary-400 text-[#1e1e1e]', 'bg-[#1e1e1e] text-primary-400', 'bg-[#f4f4f1] text-[#1e1e1e] dark:bg-slate-800 dark:text-white'];

const TEXT = {
  UZ: { title: 'Chat', mine: 'Mening chatlarim', discover: 'Shifokor topish', search: 'Shifokor qidirish', empty: 'Hali shaxsiy chatlar yo‘q', emptyHint: 'Shifokor topish bo‘limidan obuna bo‘ling', unavailable: 'Hozircha shaxsiy chat xizmati mavjud emas', open: 'Yozish', subscribe: 'Obuna bo‘lish', waiting: 'Kutilmoqda…', included: 'Obuna ichida · bepul', perMonth: 'BeCoin / oy', chat: 'Shaxsiy chat', placeholder: 'Xabar yozing…', today: 'Bugun', noMessages: 'Suhbatni boshlang', photo: 'Rasm', voice: 'Ovozli xabar', loadFail: 'Chatlar yuklanmadi', opened: 'Chat ochildi', openFail: 'Chat ochilmadi', sendFail: 'Xabar yuborilmadi', mediaFail: 'Fayl yuborilmadi', mic: 'Mikrofonga ruxsat berilmadi', back: 'Orqaga', attach: 'Rasm biriktirish', record: 'Ovozli xabar', stop: 'To‘xtatish', send: 'Yuborish', close: 'Yopish' },
  RU: { title: 'Чат', mine: 'Мои чаты', discover: 'Найти врача', search: 'Поиск врача', empty: 'Личных чатов пока нет', emptyHint: 'Подпишитесь во вкладке «Найти врача»', unavailable: 'Личные чаты пока недоступны', open: 'Написать', subscribe: 'Подписаться', waiting: 'Загрузка…', included: 'В подписке · бесплатно', perMonth: 'BeCoin / мес', chat: 'Личный чат', placeholder: 'Сообщение…', today: 'Сегодня', noMessages: 'Начните разговор', photo: 'Фото', voice: 'Голосовое', loadFail: 'Не удалось загрузить чаты', opened: 'Чат подключён', openFail: 'Не удалось открыть чат', sendFail: 'Сообщение не отправлено', mediaFail: 'Файл не отправлен', mic: 'Нет доступа к микрофону', back: 'Назад', attach: 'Прикрепить фото', record: 'Голосовое', stop: 'Остановить', send: 'Отправить', close: 'Закрыть' },
};

export default function PaidChatHub({ user, lang }: { user: any; lang: Lang }) {
  const t = TEXT[lang] || TEXT.UZ;
  const [doctors, setDoctors] = useState<any[]>([]);
  const [threads, setThreads] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [openingId, setOpeningId] = useState<string>();
  const [reply, setReply] = useState('');
  const [tab, setTab] = useState<'mine' | 'discover'>('mine');
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState(false);
  const selected = threads.find((thread) => thread.id === selectedId);

  const load = useCallback(async () => {
    const [offerings, chats] = await Promise.all([getPaidChatOfferings(user.id), getUserConsultations(user.id)]);
    setDoctors(offerings.data || []);
    setThreads(chats.data || []);
  }, [user.id]);

  useEffect(() => {
    void load().catch(() => toast.error(t.loadFail)).finally(() => setLoaded(true));
    const timer = setInterval(() => void load().catch(() => undefined), 4000);
    return () => clearInterval(timer);
  }, [load, t.loadFail]);

  const subscribe = async (doctor: any) => {
    setOpeningId(doctor.id);
    try { await purchasePaidChat(user.id, doctor.id); await load(); setTab('mine'); toast.success(t.opened); }
    catch (error: any) { toast.error(error?.response?.data?.message || t.openFail); }
    finally { setOpeningId(undefined); }
  };
  const openChat = async (doctor: any) => {
    const existing = threads.find((thread) => thread.doctorId === doctor.id);
    if (existing) return setSelectedId(existing.id);
    setOpeningId(doctor.id);
    try {
      const response = await createUserConsultation(user.id, { doctorId: doctor.id, subject: 'Shaxsiy chat', message: 'Assalomu alaykum, shaxsiy chatni boshladim.' });
      await load(); setSelectedId(response.data.id);
    } catch (error: any) { toast.error(error?.response?.data?.message || t.openFail); }
    finally { setOpeningId(undefined); }
  };
  const send = async () => {
    if (!selected || reply.trim().length < 2) return;
    try { await replyUserConsultation(user.id, selected.id, reply); setReply(''); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.message || t.sendFail); }
  };
  const sendMedia = async (file: File) => {
    if (!selected) return;
    try { await uploadUserConsultationMedia(user.id, selected.id, file); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.message || t.mediaFail); }
  };

  if (selected) {
    return <div className="paid-chat-shell mx-auto h-full max-w-3xl"><Chat thread={selected} actorId={user.id} reply={reply} setReply={setReply} send={send} sendMedia={sendMedia} close={() => setSelectedId(undefined)} t={t} lang={lang} /></div>;
  }

  const q = query.trim().toLowerCase();
  const visible = (tab === 'mine' ? doctors.filter((d) => d.hasActiveChat) : doctors)
    .filter((d) => !q || `${d.firstName} ${d.lastName} ${d.specialty?.nameUz || ''}`.toLowerCase().includes(q));
  const mineCount = doctors.filter((d) => d.hasActiveChat).length;

  return (
    <section className="mx-auto max-w-md px-5 pb-6 pt-4">
      <h1 className="text-[30px] font-bold tracking-[-0.03em]">{t.title}</h1>

      <div role="tablist" className="mt-4 flex gap-1.5">
        {([['mine', t.mine, mineCount], ['discover', t.discover, 0]] as const).map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`inline-flex h-[42px] items-center gap-1.5 rounded-[14px_14px_14px_4px] px-3.5 text-sm font-semibold transition ${tab === key ? 'bg-[#1e1e1e] text-white dark:bg-white dark:text-[#1e1e1e]' : 'bg-[#f4f4f1] text-[#1e1e1e] dark:bg-slate-900 dark:text-slate-200'}`}>
            {label}
            {count > 0 && <em className="grid h-5 min-w-5 place-items-center rounded-[10px_10px_10px_3px] bg-primary-400 px-1.5 text-xs not-italic text-[#1e1e1e]">{count}</em>}
          </button>
        ))}
      </div>

      {tab === 'discover' && (
        <label className="mt-4 flex h-12 items-center gap-2.5 rounded-[16px_16px_16px_5px] bg-[#f4f4f1] px-3.5 text-[#66665f] dark:bg-slate-900">
          <Search className="h-[18px] w-[18px]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-[15px] text-[#1e1e1e] outline-none placeholder:text-[#66665f] dark:text-white" />
        </label>
      )}

      <div className="mt-2">
        {!loaded && [0, 1, 2].map((i) => <div key={i} className="my-3 h-[60px] animate-pulse rounded-[18px] bg-[#f4f4f1] dark:bg-slate-900" />)}
        {visible.map((doctor, i) => {
          const thread = threads.find((th) => th.doctorId === doctor.id);
          const last = thread?.messages?.[thread.messages.length - 1];
          return (
            <ChatRow
              key={doctor.id}
              doctor={doctor}
              tone={TONES[i % TONES.length]}
              last={last}
              t={t}
              lang={lang}
              opening={openingId === doctor.id}
              onClick={() => void (doctor.hasActiveChat ? openChat(doctor) : subscribe(doctor))}
            />
          );
        })}
        {loaded && !visible.length && (
          <div className="mt-6 rounded-[22px_22px_22px_6px] bg-[#f4f4f1] px-6 py-10 text-center dark:bg-slate-900">
            <b className="block font-semibold">{tab === 'mine' ? t.empty : t.unavailable}</b>
            {tab === 'mine' && <button type="button" onClick={() => setTab('discover')} className="mt-3 h-11 rounded-[14px_14px_14px_4px] bg-primary-400 px-4 text-sm font-semibold text-[#1e1e1e]">{t.discover}</button>}
          </div>
        )}
      </div>
    </section>
  );
}

function initials(d: any) {
  return `${d?.firstName?.[0] || ''}${d?.lastName?.[0] || ''}` || '?';
}

function timeLabel(iso: string | undefined, t: any, lang: Lang) {
  if (!iso) return '';
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : formatDayMonth(d, lang, true);
}

function ChatRow({ doctor, tone, last, t, lang, opening, onClick }: { doctor: any; tone: string; last?: any; t: any; lang: Lang; opening: boolean; onClick: () => void }) {
  const photo = doctor.photoUrl || doctor.photo;
  const preview = last ? (last.mediaType === 'IMAGE' ? `📷 ${t.photo}` : last.mediaType === 'AUDIO' ? `🎤 ${t.voice}` : last.message) : null;
  const unreadFromDoctor = last && last.sender !== 'USER';
  return (
    <button type="button" onClick={onClick} disabled={opening} className="flex w-full items-center gap-3 border-b border-[#ebeae5] py-3.5 text-left last:border-b-0 disabled:opacity-60 dark:border-slate-800">
      <span className={`grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-[18px_18px_18px_5px] text-[17px] font-bold ${tone}`}>
        {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials(doctor)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <b className="truncate font-semibold">{doctor.firstName} {doctor.lastName}</b>
          {last && <span className="shrink-0 text-[12.5px] text-[#66665f] dark:text-slate-400">{timeLabel(last.createdAt, t, lang)}</span>}
        </span>
        {doctor.hasActiveChat ? (
          <span className={`mt-0.5 block truncate text-sm ${unreadFromDoctor ? 'font-medium text-[#1e1e1e] dark:text-white' : 'text-[#66665f] dark:text-slate-400'}`}>{preview || t.noMessages}</span>
        ) : (
          <span className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-[#66665f] dark:text-slate-400">
            {doctor.specialty?.nameUz}
            <span aria-hidden>·</span>
            {doctor.chatIncludedInSubscription ? <span className="font-semibold text-[#1f8a57]">{t.included}</span> : <span className="inline-flex items-center gap-1 font-semibold text-[#b88f00]"><Coins className="h-3.5 w-3.5" />{Number(doctor.effectiveChatPrice || 0).toLocaleString('ru-RU')} {t.perMonth}</span>}
          </span>
        )}
      </span>
      {!doctor.hasActiveChat && (
        <span className="shrink-0 rounded-[12px_12px_12px_3px] bg-primary-400 px-3 py-2 text-[13px] font-semibold text-[#1e1e1e]">{opening ? t.waiting : t.subscribe}</span>
      )}
    </button>
  );
}

function Chat({ thread, actorId, reply, setReply, send, sendMedia, close, t, lang }: any) {
  const [recording, setRecording] = useState(false);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => { if (recorder?.state === 'recording') recorder.stop(); }, [recorder]);
  useEffect(() => { if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight; }, [thread.messages?.length]);

  const startVoice = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const next = new MediaRecorder(stream);
      next.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: next.mimeType || 'audio/webm' });
        void sendMedia(new File([blob], `voice-${Date.now()}.webm`, { type: blob.type }));
      };
      next.start(); setRecorder(next); setRecording(true);
    } catch { toast.error(t.mic); }
  };
  const stopVoice = () => { recorder?.stop(); setRecorder(null); setRecording(false); };

  const doctor = thread.doctor || {};
  const name = `${doctor.firstName || ''} ${doctor.lastName || ''}`.trim();
  const photo = doctor.photoUrl || doctor.photo;
  const messages: any[] = thread.messages || [];

  return (
    <section className="flex h-full min-h-0 flex-col bg-white dark:bg-slate-950">
      <header className="flex min-h-[68px] items-center gap-3 border-b border-[#ebeae5] px-4 dark:border-slate-800">
        <button type="button" onClick={close} aria-label={t.back} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f4f4f1] dark:bg-slate-900"><ChevronLeft className="h-5 w-5" /></button>
        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[15px_15px_15px_4px] bg-primary-400 font-bold text-[#1e1e1e]">
          {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : initials(doctor) || <Stethoscope className="h-5 w-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[16px] font-semibold">{name}</b>
          <span className="block truncate text-[12.5px] text-[#66665f] dark:text-slate-400">{doctor.specialty?.nameUz ? `${doctor.specialty.nameUz} · ` : ''}{t.chat}</span>
        </span>
      </header>

      <div ref={boxRef} className="paid-chat-messages flex-1 space-y-2 overflow-y-auto bg-[#fafaf8] px-4 py-4 dark:bg-slate-950">
        {messages.map((message, i) => {
          const mine = message.sender === 'USER';
          const day = new Date(message.createdAt).toDateString();
          const showDay = i === 0 || new Date(messages[i - 1].createdAt).toDateString() !== day;
          const url = consultationMediaUrl(message.id, 'USER', actorId);
          return (
            <div key={message.id}>
              {showDay && <p className="my-2 text-center text-xs font-medium text-[#66665f]">{day === new Date().toDateString() ? t.today : formatDayMonth(new Date(message.createdAt), lang)}</p>}
              <div className={`max-w-[82%] px-3.5 py-2.5 text-[15px] leading-[1.4] ${mine ? 'ml-auto rounded-[18px_18px_5px_18px] bg-primary-400 text-[#1e1e1e]' : 'rounded-[18px_18px_18px_5px] bg-[#f0efea] text-[#1e1e1e] dark:bg-slate-800 dark:text-white'}`}>
                {message.mediaType === 'IMAGE' && (
                  <button type="button" onClick={() => setPreview(url)} className="mb-1.5 block overflow-hidden rounded-[13px]"><img src={url} alt="" className="max-h-72 rounded-[13px] object-contain" /></button>
                )}
                {message.mediaType === 'AUDIO' && <audio controls preload="metadata" src={url} className="mb-1.5 w-full max-w-[240px]" />}
                {!message.hasMedia && <span className="whitespace-pre-wrap break-words">{message.message}</span>}
                <span className={`ml-2 mt-0.5 inline-block text-[10.5px] ${mine ? 'text-[#5a4a00]' : 'text-[#66665f] dark:text-slate-400'}`}>{new Date(message.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
          );
        })}
        {!messages.length && <p className="pt-16 text-center text-sm text-[#66665f]">{t.noMessages}</p>}
      </div>

      <div className="border-t border-[#ebeae5] bg-white px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2.5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2">
          <label aria-label={t.attach} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[14px] bg-[#f4f4f1] dark:bg-slate-900">
            <Paperclip className="h-5 w-5" />
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void sendMedia(file); event.currentTarget.value = ''; }} />
          </label>
          <input
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void send(); } }}
            placeholder={t.placeholder}
            className="h-11 min-w-0 flex-1 rounded-[14px_14px_14px_4px] border-[1.5px] border-[#ebeae5] bg-white px-3.5 text-[15px] outline-none focus:border-[#1e1e1e] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          {reply.trim() ? (
            <button type="button" onClick={() => void send()} aria-label={t.send} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px_14px_14px_4px] bg-[#1e1e1e] text-primary-400 active:scale-95"><Send className="h-[18px] w-[18px]" /></button>
          ) : (
            <button type="button" onClick={recording ? stopVoice : startVoice} aria-label={recording ? t.stop : t.record} className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px_14px_14px_4px] active:scale-95 ${recording ? 'animate-pulse bg-[#e5484d] text-white' : 'bg-[#1e1e1e] text-primary-400'}`}>{recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}</button>
          )}
        </div>
      </div>

      {preview && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setPreview(null)}>
          <button type="button" aria-label={t.close} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white" onClick={() => setPreview(null)}><X className="h-6 w-6" /></button>
          <img src={preview} alt="" className="max-h-[92vh] max-w-[96vw] rounded-xl object-contain" onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </section>
  );
}
