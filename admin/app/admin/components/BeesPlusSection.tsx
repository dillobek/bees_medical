'use client';

import { useCallback, useEffect, useState } from 'react';
import { Crown, Headphones, Send, UserCheck, UserMinus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getFounderBeesPlus,
  getNurseBeesPlus,
  replyFounderSupport,
  replyNurseBeesPlusSupport,
  updateInsurancePurchaseStatus,
} from '../../../lib/api';

export default function BeesPlusSection({ mode = 'founder' }: { mode?: 'founder' | 'nurse' }) {
  const [data, setData] = useState<any>({ stats: {}, purchases: [], support: [] });
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string>();
  const [updating, setUpdating] = useState<string>();

  const load = useCallback(async () => {
    try {
      const response = mode === 'founder' ? await getFounderBeesPlus() : await getNurseBeesPlus();
      setData(response.data || { stats: {}, purchases: [], support: [] });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Bee's Plus ma'lumotlari yuklanmadi");
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => { void load(); }, [load]);

  const send = async (ticketId: string) => {
    const message = String(reply[ticketId] || '').trim();
    if (message.length < 2) return;
    setSending(ticketId);
    try {
      if (mode === 'founder') await replyFounderSupport(ticketId, message);
      else await replyNurseBeesPlusSupport(ticketId, message);
      setReply((current) => ({ ...current, [ticketId]: '' }));
      await load();
      toast.success('Javob yuborildi');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Javob yuborilmadi');
    } finally {
      setSending(undefined);
    }
  };

  const updateStatus = async (purchaseId: string, status: 'ACTIVE' | 'REJECTED') => {
    setUpdating(purchaseId);
    try {
      const today = new Date();
      const endDate = new Date(today);
      endDate.setFullYear(endDate.getFullYear() + 1);
      await updateInsurancePurchaseStatus(purchaseId, {
        status,
        ...(status === 'ACTIVE' ? { startDate: today.toISOString(), endDate: endDate.toISOString() } : {}),
      });
      await load();
      toast.success(status === 'ACTIVE' ? "Bee's Plus faollashtirildi" : 'Ariza rad etildi');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Holat yangilanmadi');
    } finally {
      setUpdating(undefined);
    }
  };

  if (loading) return <div className="rounded-2xl border bg-white p-12 text-center text-sm text-ink-300">Yuklanmoqda...</div>;

  const cards = [
    { label: 'Barcha foydalanuvchilar', value: data.stats?.totalUsers || 0, icon: Users, color: 'bg-ink-900 text-white' },
    { label: 'Obunadorlar', value: data.stats?.subscribers || 0, icon: UserCheck, color: 'bg-primary-400 text-black' },
    { label: "Obuna bo'lmaganlar", value: data.stats?.nonSubscribers || 0, icon: UserMinus, color: 'bg-white text-ink-900' },
  ];

  return <div className="space-y-6">
    <header className="rounded-2xl bg-gradient-to-br from-yellow-300 to-yellow-500 p-6 text-black">
      <div className="flex items-center gap-3"><Crown className="h-8 w-8"/><div><h2 className="text-2xl font-bold">Bee&apos;s Plus</h2><p className="text-sm opacity-70">Tasdiqlangan tibbiy obunalar va maxsus support</p></div></div>
    </header>
    <div className="grid gap-4 md:grid-cols-3">{cards.map(({label,value,icon:Icon,color})=><article key={label} className={`rounded-2xl border p-5 shadow-sm ${color}`}><Icon className="h-6 w-6"/><p className="mt-5 text-sm opacity-65">{label}</p><b className="mt-1 block text-3xl">{value}</b></article>)}</div>
    <section className="rounded-2xl border bg-white p-5 shadow-sm">
      <h3 className="text-lg font-bold">Obunalar</h3>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="text-xs text-ink-300"><tr><th className="pb-3">Foydalanuvchi</th><th className="pb-3">Klinika</th><th className="pb-3">Paket</th><th className="pb-3">Holat</th><th className="pb-3">Tugash sanasi</th><th className="pb-3">Amal</th></tr></thead><tbody>{(data.purchases || []).map((item:any)=><tr key={item.id} className="border-t"><td className="py-3 font-medium">{item.user?.firstName || item.holderFirstName} {item.user?.lastName || item.holderLastName}<span className="block text-xs font-normal text-ink-300">{item.user?.phone || item.holderPhone}</span></td><td>{item.plan?.clinic?.nameUz || '—'}</td><td>{item.plan?.nameUz || "Bee's Plus"}</td><td><span className={`rounded-full px-2 py-1 text-xs font-bold ${item.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-ink-100/70 text-ink-500'}`}>{item.status}</span></td><td>{item.endDate ? new Date(item.endDate).toLocaleDateString('uz-UZ') : '—'}</td><td><div className="flex gap-2">{item.status !== 'ACTIVE'&&<button disabled={updating===item.id} onClick={()=>void updateStatus(item.id,'ACTIVE')} className="rounded-lg bg-emerald-600 px-2 py-1 text-xs font-bold text-white disabled:opacity-50">Tasdiqlash</button>}{item.status !== 'REJECTED'&&<button disabled={updating===item.id} onClick={()=>void updateStatus(item.id,'REJECTED')} className="rounded-lg bg-rose-50 px-2 py-1 text-xs font-bold text-rose-600 disabled:opacity-50">Rad etish</button>}</div></td></tr>)}</tbody></table>{!data.purchases?.length&&<p className="py-10 text-center text-sm text-ink-300">Obunalar hali yo&apos;q</p>}</div>
    </section>
    <section className="rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2"><Headphones className="h-5 w-5 text-primary-600"/><h3 className="text-lg font-bold">Obunadorlar uchun support</h3></div>
      <div className="mt-4 space-y-4">{(data.support || []).map((ticket:any)=><article key={ticket.id} className="rounded-2xl border bg-ink-50 p-4"><div className="flex flex-wrap justify-between gap-2"><div><b>#{ticket.number} · {ticket.subject}</b><p className="text-xs text-ink-300">{ticket.user?.firstName} {ticket.user?.lastName} · {ticket.user?.phone}</p></div><span className="text-xs font-bold text-ink-400">{ticket.status}</span></div><div className="mt-3 space-y-2">{ticket.messages?.map((message:any)=><div key={message.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${message.sender === 'USER' ? 'bg-primary-100' : 'ml-auto bg-white shadow-sm'}`}>{message.message}</div>)}</div><div className="mt-3 flex gap-2"><input value={reply[ticket.id]||''} onChange={(event)=>setReply((current)=>({...current,[ticket.id]:event.target.value}))} placeholder="Javob yozing..." className="h-11 flex-1 rounded-xl border bg-white px-3 text-sm"/><button disabled={sending===ticket.id} onClick={()=>void send(ticket.id)} className="rounded-xl bg-primary-400 px-4 disabled:opacity-50"><Send className="h-4 w-4"/></button></div></article>)}{!data.support?.length&&<p className="rounded-2xl border border-dashed py-10 text-center text-sm text-ink-300">Faol obunadorlardan murojaat yo&apos;q</p>}</div>
    </section>
  </div>;
}
