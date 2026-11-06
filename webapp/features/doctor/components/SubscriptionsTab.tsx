import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeDollarSign, CalendarDays, CreditCard, Phone, Search, Users, X } from "lucide-react";
import toast from "react-hot-toast";
import { getDoctorSubscriptionChildren, getDoctorSubscriptionDetail, getDoctorSubscriptions } from "../../../lib/api";

interface SubscriptionsTabProps { doctor: any; }

const statusMap: Record<string, string> = { ACTIVE:"Faol", PAUSED:"Pauza", CANCELLED:"Bekor qilingan", EXPIRED:"Tugagan", PENDING:"Kutilmoqda", CONTACTED:"Bog'langan" };
const statusTone: Record<string, string> = { ACTIVE:"bg-emerald-100 text-emerald-700", PAUSED:"bg-amber-100 text-amber-700", CANCELLED:"bg-red-100 text-red-600", EXPIRED:"bg-canvas text-ink-400", PENDING:"bg-primary-100 text-primary-700", CONTACTED:"bg-sky-100 text-sky-700" };

const formatMoney = (v: any) => { const n=Number(v); return Number.isFinite(n) ? `${n.toLocaleString()} so'm` : null; };
const formatDate = (v: any) => { if (!v) return null; const d=new Date(v); return isNaN(d.getTime()) ? v : d.toLocaleDateString("uz-UZ"); };
const extractUserName = (item: any) => { const fn=item?.user?.firstName||item?.subscriber?.firstName||item?.patient?.firstName||item?.firstName; const ln=item?.user?.lastName||item?.subscriber?.lastName||item?.patient?.lastName||item?.lastName; return [fn,ln].filter(Boolean).join(' ').trim()||item?.user?.fullName||item?.subscriber?.fullName||item?.patientName||item?.fullName||"Noma'lum"; };
const extractPhone = (item: any) => item?.user?.phone||item?.subscriber?.phone||item?.patientPhone||item?.phone||null;
const extractPrice = (item: any) => item?.price??item?.subscriptionPrice??item?.amount??item?.monthlyPrice??item?.doctorSubscriptionPrice??null;

export default function SubscriptionsTab({ doctor }: SubscriptionsTabProps) {
  const [list, setList] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);
  const [children, setChildren] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const doctorId = doctor?.doctorId || doctor?.id;

  const load = useCallback(async () => {
    if (!doctorId) return; setLoading(true);
    try { const { data } = await getDoctorSubscriptions(doctorId); setList(Array.isArray(data) ? data : data?.items||data?.data||[]); }
    catch { toast.error("Obunalarni yuklab bo'lmadi"); }
    finally { setLoading(false); }
  }, [doctorId]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase(); if (!q) return list;
    return list.filter((item: any) => [extractUserName(item),extractPhone(item),item?.status,item?.pnfl,item?.passport,item?.user?.pnfl,item?.subscriptionNumber].filter(Boolean).join(' ').toLowerCase().includes(q));
  }, [list, search]);

  const openDetail = async (item: any) => {
    if (!doctorId) return; setDetailLoading(true); setSelected(item); setChildren([]);
    const sid = item?.subscriptionId||item?.id;
    try {
      const [d, c] = await Promise.all([getDoctorSubscriptionDetail(doctorId, sid), getDoctorSubscriptionChildren(doctorId, sid)]);
      setSelected(d.data||item); setChildren(Array.isArray(c.data) ? c.data : c.data?.items||c.data?.data||[]);
    } catch { toast.error("Obuna tafsilotini yuklab bo'lmadi"); }
    finally { setDetailLoading(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink-900">
            <Users className="h-5 w-5 text-primary-600" /> Shaxsiy obunalar
          </h2>
          <p className="mt-1 text-sm text-ink-400">1 oylik qabul va shaxsiy chat obunasini olgan bemorlar.</p>
        </div>
        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ism, telefon, status..."
            className="h-11 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm outline-none transition focus:border-primary-400" />
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { label:"Jami obunalar", value:list.length, cls:"border-line bg-white text-ink-900" },
          { label:"Faol", value:list.filter(i=>i?.status==="ACTIVE").length, cls:"border-emerald-100 bg-emerald-50 text-emerald-800" },
          { label:"Kutilmoqda", value:list.filter(i=>i?.status==="PENDING").length, cls:"border-line bg-amber-50 text-amber-800" },
          { label:"Filter natijalari", value:filtered.length, cls:"border-primary-400/30 bg-[#fffbf0] text-ink-900" },
        ].map((s) => (
          <div key={s.label} className={`rounded-2xl border px-4 py-3 ${s.cls}`}>
            <div className="text-xs text-current opacity-60">{s.label}</div>
            <div className="mt-1.5 text-2xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-ink-300">Obunalar yuklanmoqda...</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((item: any) => {
            const sid = item?.subscriptionId||item?.id;
            const badge = statusTone[item?.status]||"bg-canvas text-ink-400";
            return (
              <button key={sid} onClick={() => openDetail(item)}
                className="w-full rounded-2xl border border-line bg-white px-4 py-4 text-left transition hover:border-primary-400 hover:shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink-900">{extractUserName(item)}</h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge}`}>{statusMap[item?.status]||item?.status}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 text-sm text-ink-400">
                      {extractPhone(item) && <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-primary-600" />{extractPhone(item)}</span>}
                      {formatMoney(extractPrice(item)) && <span className="flex items-center gap-1.5"><BadgeDollarSign className="h-3.5 w-3.5 text-primary-600" />{formatMoney(extractPrice(item))}</span>}
                      {formatDate(item?.createdAt||item?.startDate) && <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-primary-600" />{formatDate(item?.createdAt||item?.startDate)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-ink-300">
                    <CreditCard className="h-3.5 w-3.5" />ID: {String(sid).slice(0, 8)}
                  </div>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-[#fafafa] py-12 text-center text-sm text-ink-300">
              Qidiruv bo'yicha obunador topilmadi.
            </div>
          )}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setSelected(null)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h3 className="text-lg font-bold text-ink-900">{extractUserName(selected)}</h3>
                <p className="text-sm text-ink-400 mt-0.5">Obuna tafsiloti</p>
              </div>
              <button onClick={() => setSelected(null)} className="w-8 h-8 rounded-lg bg-canvas text-ink-400 flex items-center justify-center hover:bg-[#e8e8e8] transition">
                <X className="h-4 w-4" />
              </button>
            </div>
            {detailLoading ? (
              <p className="py-8 text-center text-sm text-ink-300">Tafsilot yuklanmoqda...</p>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { label:"Telefon", value:extractPhone(selected)||"Ko'rsatilmagan" },
                    { label:"Status", value:statusMap[selected?.status]||selected?.status||"Noma'lum" },
                    { label:"Narx", value:formatMoney(extractPrice(selected))||"Ko'rsatilmagan" },
                    { label:"Sana", value:formatDate(selected?.createdAt||selected?.startDate)||"Ko'rsatilmagan" },
                  ].map((f) => (
                    <div key={f.label} className="rounded-xl bg-[#fafafa] border border-line p-3">
                      <div className="text-[11px] text-ink-300">{f.label}</div>
                      <div className="mt-1 text-sm font-medium text-ink-900">{f.value}</div>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-line p-4">
                  <h4 className="text-sm font-semibold text-ink-900 mb-3">Bog'langan farzandlar</h4>
                  <div className="space-y-2">
                    {children.map((child: any, idx: number) => (
                      <div key={child?.id||idx} className="rounded-xl bg-[#fafafa] px-3 py-2.5 text-sm">
                        <div className="font-medium text-ink-900">{child?.fullName||child?.name||`Farzand ${idx+1}`}</div>
                        <div className="text-xs text-ink-300 mt-0.5">{[child?.pnfl,child?.schoolInfo,child?.housingType].filter(Boolean).join(' · ')||'Qo\'shimcha ma\'lumot yo\'q'}</div>
                      </div>
                    ))}
                    {children.length === 0 && <p className="text-center text-sm text-ink-300 py-4">Farzandlar ro'yxati bo'sh.</p>}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
