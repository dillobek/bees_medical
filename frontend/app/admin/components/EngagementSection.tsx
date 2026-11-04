'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Image as ImageIcon, MessageCircle, Percent, Plus, Save, Send, Trash2, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { broadcastNotification, createFounderBanner, deleteFounderBanner, getFounderBanners, getPaidChatSettings, updateDoctorPaidChat, updateDoctorPersonalSubscription, updateFounderBanner, updatePaidChatShares } from '../../../lib/api';
import { Badge, Button, DataTable, Field, IconButton, PersonCell, SummaryStrip, Toggle, fieldClass, textareaClass } from '../../../components/panel/kit';
import { Card, CardHeader, EmptyState, Segmented, formatNumber } from '../../../components/panel/ui';

export default function EngagementSection({ mode = 'all' }: { mode?: 'all' | 'banners' | 'paidchat' }) {
  const [banners, setBanners] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({ clinics: [], doctors: [] });
  const [form, setForm] = useState({ imageUrl: '', targetType: 'doctor', targetId: '', isActive: true });
  const [news, setNews] = useState({ title: '', message: '', channel: 'IN_APP' as 'IN_APP' | 'BOT' | 'BOTH' });
  const [sending, setSending] = useState(false);
  const [doctorShare, setDoctorShare] = useState(40);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const [b, s] = await Promise.all([getFounderBanners(), getPaidChatSettings()]);
      setBanners(b.data || []); setSettings(s.data || { clinics: [], doctors: [] }); setDoctorShare(Number(s.data?.doctorSharePercent ?? 40));
    } catch { toast.error('Ma’lumotlar yuklanmadi'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const targets = useMemo(() => form.targetType === 'doctor' ? settings.doctors || [] : settings.clinics || [], [form.targetType, settings]);
  const targetName = (item: any) => form.targetType === 'doctor' ? `${item.firstName} ${item.lastName} · ${item.clinic?.nameUz || ''}` : item.nameUz;
  const bannerTargetName = (banner: any) => {
    const [type, id] = String(banner.actionUrl || '').split(':');
    const item = type === 'doctor' ? settings.doctors?.find((x: any) => x.id === id) : settings.clinics?.find((x: any) => x.id === id);
    return item ? (type === 'doctor' ? `${item.firstName} ${item.lastName}` : item.nameUz) : 'Yo‘nalish topilmadi';
  };

  const create = async () => {
    if (!form.imageUrl.trim()) return toast.error('Banner rasmi URL manzilini kiriting');
    if (!form.targetId) return toast.error('Klinika yoki shifokorni tanlang');
    const selected = targets.find((item: any) => item.id === form.targetId);
    await createFounderBanner({ titleUz: selected ? targetName(selected) : 'Banner', imageUrl: form.imageUrl.trim(), actionUrl: `${form.targetType}:${form.targetId}`, isActive: true });
    setForm({ imageUrl: '', targetType: 'doctor', targetId: '', isActive: true });
    await load();
    toast.success('Banner qo‘shildi');
  };

  const saveChat = async (item: any) => { await updateDoctorPaidChat(item.id, { enabled: item.paidChatEnabled, reject: item.paidChatApplicationStatus === 'REJECTED', price: item.subscriptionPrice || 10000 }); toast.success('Narx saqlandi'); await load(); };
  const sendNews = async () => { if (news.title.trim().length < 3 || news.message.trim().length < 3) return toast.error('Sarlavha va yangilik matnini kiriting'); setSending(true); try { const { data } = await broadcastNotification(news); toast.success(`${data.recipients} foydalanuvchiga yuborildi`); setNews({ title: '', message: '', channel: 'IN_APP' }); } catch (e: any) { toast.error(e?.response?.data?.message || 'Yuborilmadi'); } finally { setSending(false); } };
  const togglePaid = async (doctor: any, enabled: boolean, approve = false) => { await updateDoctorPaidChat(doctor.id, { enabled, price: doctor.subscriptionPrice || 10000 }); toast.success(enabled ? (approve ? 'Ariza tasdiqlandi' : 'Ruxsat berildi') : 'Ruxsat o‘chirildi'); await load(); };
  const setPrice = (doctor: any, price: number) => setSettings({ ...settings, doctors: settings.doctors.map((item: any) => item.id === doctor.id ? { ...item, subscriptionPrice: price } : item) });

  const doctors: any[] = settings.doctors || [];
  const pending = doctors.filter((d) => d.paidChatApplicationStatus === 'PENDING');
  const active = doctors.filter((d) => d.paidChatEnabled);
  const personal = doctors.filter((d) => d.personalSubscriptionApplicationStatus === 'PENDING' || d.personalSubscriptionEnabled);

  const priceCell = (d: any) => (
    <div className="flex items-center justify-end gap-2">
      <div className="relative w-36"><input type="number" min="1000" className={`${fieldClass} h-9 pr-16 text-right tabular-nums`} value={d.subscriptionPrice || 10000} onChange={(e) => setPrice(d, Number(e.target.value))} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-400">BeCoin</span></div>
      <IconButton icon={Save} label="Narxni saqlash" onClick={() => void saveChat(d)} />
    </div>
  );

  return <div className="space-y-4">
    {mode !== 'paidchat' && <>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader icon={Bell} title="Yangilik yuborish" subtitle="WebApp ichiga, Telegram bot orqali yoki ikkalasiga birdan." />
          <div className="mt-5 space-y-4">
            <Field label="Kanal">
              <div><Segmented value={news.channel} onChange={(v) => setNews({ ...news, channel: v })} options={[{ value: 'IN_APP', label: 'Ilova' }, { value: 'BOT', label: 'Telegram bot' }, { value: 'BOTH', label: 'Ikkalasi' }]} /></div>
            </Field>
            <Field label="Sarlavha" required><input className={fieldClass} value={news.title} onChange={(e) => setNews({ ...news, title: e.target.value })} placeholder="Masalan: Yangi klinika qo‘shildi" /></Field>
            <Field label="Matn" required><textarea rows={5} className={textareaClass} value={news.message} onChange={(e) => setNews({ ...news, message: e.target.value })} placeholder="Yangilik matni…" /></Field>
            <Button variant="dark" icon={Send} disabled={sending} onClick={() => void sendNews()}>{sending ? 'Yuborilmoqda…' : 'Barcha foydalanuvchilarga yuborish'}</Button>
          </div>
        </Card>
        <Card>
          <CardHeader icon={ImageIcon} title="Yangi banner" subtitle="Bannerda faqat rasm ko‘rinadi. Bosilganda tanlangan klinika yoki shifokor ochiladi." />
          <div className="mt-5 space-y-4">
            <Field label="Rasm havolasi (URL)" required><input className={fieldClass} placeholder="https://…" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Qayerga olib boradi"><select className={fieldClass} value={form.targetType} onChange={(e) => setForm({ ...form, targetType: e.target.value, targetId: '' })}><option value="doctor">Shifokor sahifasi</option><option value="clinic">Klinika sahifasi</option></select></Field>
              <Field label={form.targetType === 'doctor' ? 'Shifokor' : 'Klinika'} required><select className={fieldClass} value={form.targetId} onChange={(e) => setForm({ ...form, targetId: e.target.value })}><option value="">Tanlang</option>{targets.map((item: any) => <option key={item.id} value={item.id}>{targetName(item)}</option>)}</select></Field>
            </div>
            {form.imageUrl && <img src={form.imageUrl} alt="Banner ko‘rinishi" className="aspect-[16/6] w-full rounded-2xl border border-line object-cover" />}
            <Button icon={Plus} onClick={() => void create()}>Banner qo‘shish</Button>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader icon={ImageIcon} title="WebApp bannerlari" subtitle={`${banners.length} ta banner · ${banners.filter((b) => b.isActive).length} tasi faol`} />
        {banners.length ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {banners.map((b) => (
              <div key={b.id} className={`overflow-hidden rounded-2xl border border-line ${b.isActive ? '' : 'opacity-60'}`}>
                <img src={b.imageUrl} alt={b.titleUz || 'Banner'} className="aspect-[16/6] w-full bg-ink-50 object-cover" />
                <div className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink-900">{bannerTargetName(b)}</p><p className="text-xs text-ink-400">{b.isActive ? 'Ilovada ko‘rinmoqda' : 'Yashirilgan'}</p></div>
                  <Toggle checked={!!b.isActive} label={b.isActive ? 'Yashirish' : 'Ko‘rsatish'} onChange={async () => { await updateFounderBanner(b.id, { isActive: !b.isActive }); await load(); }} />
                  <IconButton icon={Trash2} label="O‘chirish" tone="danger" onClick={async () => { if (confirm('Bannerni o‘chirasizmi?')) { await deleteFounderBanner(b.id); await load(); } }} />
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState icon={ImageIcon} title="Hali banner yo‘q" text="Yuqoridagi forma orqali birinchi bannerni qo‘shing." />}
      </Card>
    </>}

    {mode !== 'banners' && <>
      <SummaryStrip items={[
        { label: 'Kutilayotgan arizalar', value: pending.length, dot: '#f59e0b' },
        { label: 'Pullik chat faol', value: active.length, dot: 'var(--chart-1)' },
        { label: 'Shaxsiy obuna', value: doctors.filter((d) => d.personalSubscriptionEnabled).length, dot: 'var(--chart-2)' },
        { label: 'Shifokor ulushi', value: `${doctorShare}%` },
      ]} />

      <Card>
        <CardHeader icon={Percent} title="Daromad ulushlari" subtitle="Pullik chatdan tushgan BeCoin shifokor va loyiha o‘rtasida shu nisbatda bo‘linadi." />
        <div className="mt-5 flex flex-wrap items-end gap-4">
          <Field label="Shifokor ulushi (%)"><input type="number" min="0" max="100" value={doctorShare} onChange={(e) => setDoctorShare(Math.min(100, Math.max(0, Number(e.target.value))))} className={`${fieldClass} w-32`} /></Field>
          <div className="min-w-[220px] flex-1 pb-1">
            <div className="flex h-3 overflow-hidden rounded-full bg-ink-50"><div className="h-full bg-primary-400" style={{ width: `${doctorShare}%` }} /><div className="h-full flex-1" style={{ background: 'var(--chart-2)' }} /></div>
            <div className="mt-2 flex justify-between text-xs text-ink-500"><span>Shifokor: <b className="text-ink-900">{doctorShare}%</b></span><span>Loyiha: <b className="text-ink-900">{100 - doctorShare}%</b></span></div>
          </div>
          <Button icon={Save} onClick={async () => { await updatePaidChatShares(doctorShare); toast.success('Daromad ulushlari saqlandi'); await load(); }}>Saqlash</Button>
        </div>
      </Card>

      <div className="space-y-2">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><MessageCircle className="h-4 w-4 text-ink-400" />Kutilayotgan arizalar <Badge tone="warning" dot={false}>{pending.length}</Badge></h3>
        <DataTable loading={loading} rows={pending} rowKey={(d) => d.id} minWidth={720} empty={{ title: 'Yangi ariza yo‘q', text: 'Shifokorlar pullik chatga ariza yuborganda shu yerda ko‘rinadi.', icon: MessageCircle }}
          columns={[
            { key: 'doctor', header: 'Shifokor', render: (d) => <PersonCell name={`${d.firstName} ${d.lastName}`} sub={d.clinic?.nameUz} /> },
            { key: 'price', header: 'Oylik narx', align: 'right', render: priceCell },
            { key: 'actions', header: <span className="sr-only">Amallar</span>, align: 'right', render: (d) => <Button size="sm" icon={UserCheck} onClick={() => void togglePaid(d, true, true)}>Tasdiqlash</Button> },
          ]} />
      </div>

      <div className="space-y-2">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><MessageCircle className="h-4 w-4 text-ink-400" />Pullik chat faol shifokorlar <Badge tone="brand" dot={false}>{active.length}</Badge></h3>
        <DataTable loading={loading} rows={active} rowKey={(d) => d.id} minWidth={720} empty={{ title: 'Hali faol shifokor yo‘q', icon: MessageCircle }}
          columns={[
            { key: 'doctor', header: 'Shifokor', render: (d) => <PersonCell name={`${d.firstName} ${d.lastName}`} sub={d.clinic?.nameUz} /> },
            { key: 'price', header: 'Oylik narx', align: 'right', render: priceCell },
            { key: 'toggle', header: 'Ruxsat', align: 'right', render: (d) => <div className="flex justify-end"><Toggle checked={!!d.paidChatEnabled} label="Pullik chat ruxsati" onChange={(v) => void togglePaid(d, v)} /></div> },
          ]} />
      </div>

      <div className="space-y-2">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><UserCheck className="h-4 w-4 text-ink-400" />Shaxsiy oylik obuna <span className="text-sm font-normal text-ink-400">— 1 oy davomida takroriy ko‘rik, pullik chatdan alohida</span></h3>
        <DataTable loading={loading} rows={personal} rowKey={(d) => d.id} minWidth={720} empty={{ title: 'Shaxsiy obuna arizalari yo‘q', icon: UserCheck }}
          columns={[
            { key: 'doctor', header: 'Shifokor', render: (d) => <PersonCell name={`${d.firstName} ${d.lastName}`} sub={d.clinic?.nameUz} /> },
            { key: 'price', header: 'Narx', align: 'right', render: (d) => <span className="tabular-nums">{formatNumber(d.subscriptionPrice || 10000)} BeCoin / oy</span> },
            { key: 'status', header: 'Holat', render: (d) => d.personalSubscriptionEnabled ? <Badge tone="success">Faol</Badge> : <Badge tone="warning">Ariza</Badge> },
            { key: 'actions', header: <span className="sr-only">Amallar</span>, align: 'right', render: (d) => (
              <Button size="sm" variant={d.personalSubscriptionEnabled ? 'danger' : 'primary'} onClick={async () => { await updateDoctorPersonalSubscription(d.id, { enabled: !d.personalSubscriptionEnabled, price: d.subscriptionPrice || 10000 }); toast.success(d.personalSubscriptionEnabled ? 'Oylik obuna ruxsati o‘chirildi' : 'Oylik obuna tasdiqlandi'); await load(); }}>
                {d.personalSubscriptionEnabled ? 'Ruxsatni o‘chirish' : 'Tasdiqlash'}
              </Button>
            ) },
          ]} />
      </div>
    </>}
  </div>;
}
