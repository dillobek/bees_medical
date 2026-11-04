'use client';

import { useCallback, useEffect, useState } from 'react';
import { MessageCircleQuestion, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { getDoctorQuestions, replyDoctorQuestion } from '../../../lib/api';

export default function DoctorQuestionsTab({ doctor }: { doctor: any }) {
  const doctorId = doctor.doctorId || doctor.id;
  const [questions, setQuestions] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [reply, setReply] = useState('');
  const selected = questions.find((item) => item.id === selectedId);
  const load = useCallback(async (silent = false) => { try { setQuestions((await getDoctorQuestions(doctorId)).data || []); } catch { if (!silent) toast.error('Savollar yuklanmadi'); } }, [doctorId]);
  useEffect(() => { void load(); const timer = setInterval(() => void load(true), 5000); return () => clearInterval(timer); }, [load]);
  const send = async () => { if (!selected || reply.trim().length < 2) return; try { await replyDoctorQuestion(doctorId, selected.id, reply); setReply(''); await load(true); } catch { toast.error('Javob yuborilmadi'); } };

  return <div className="grid min-h-[610px] overflow-hidden rounded-2xl border lg:grid-cols-[350px_1fr]"><aside className="border-r bg-ink-50"><div className="border-b p-4"><h3 className="font-bold">Bepul savollar</h3><p className="text-xs text-ink-400">Pullik shaxsiy chatdan alohida</p></div>{questions.map((question) => <button key={question.id} onClick={() => setSelectedId(question.id)} className={`w-full border-b p-4 text-left ${selectedId === question.id ? 'bg-white' : ''}`}><b className="block truncate text-sm">{question.user?.firstName} {question.user?.lastName}</b><p className="truncate text-xs text-ink-400">{question.subject}</p></button>)}</aside><main className="flex flex-col">{selected ? <><header className="border-b p-4"><b>{selected.user?.firstName} {selected.user?.lastName}</b><p className="text-xs text-ink-400">{selected.subject}</p></header><div className="flex-1 space-y-3 bg-ink-50 p-4">{selected.messages?.map((message: any) => <div key={message.id} className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${message.sender === 'DOCTOR' ? 'ml-auto bg-primary-400' : 'bg-white shadow-sm'}`}>{message.message}</div>)}</div><div className="flex gap-2 border-t p-3"><textarea value={reply} onChange={(event) => setReply(event.target.value)} className="min-h-11 flex-1 resize-none rounded-xl border px-3 py-2" placeholder="Javob yozing..."/><button onClick={() => void send()} className="rounded-xl bg-primary-400 px-4"><Send className="h-4 w-4"/></button></div></> : <div className="grid flex-1 place-items-center text-ink-300"><div className="text-center"><MessageCircleQuestion className="mx-auto h-10 w-10"/><p className="mt-2 text-sm">Savolni tanlang</p></div></div>}</main></div>;
}
