"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, BarChart3, CreditCard, PieChart, Plus, RefreshCw, Stethoscope, TrendingUp, Users } from "lucide-react";
import { getClinicStats } from "../../../lib/api";
import { getErrorMsg } from "../lib/helpers";
import {
  Card, CardHeader, EmptyState, ErrorState, GlassStat, HeroBanner, HeroButton, Pill, SkeletonGrid,
  compactMoney, formatDayTitle, formatMoney, formatNumber, initials,
} from "../../../components/panel/ui";
import { BarList, CHART, ColumnChart, DonutChart, LineChart } from "../../../components/panel/charts";

export default function OwnerDashboard({ clinicId, onNavigate, availableTabs }: { clinicId: string; onNavigate?: (key: string) => void; availableTabs?: string[] }) {
  // Faqat foydalanuvchi roli ochishi mumkin bo'lgan bo'limlarga havola beramiz.
  const link = (key: string) => (onNavigate && (!availableTabs || availableTabs.includes(key)) ? () => onNavigate(key) : undefined);
  const [stats, setStats] = useState<any>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (silent = false) => {
    silent ? setRefreshing(true) : setLoading(true);
    try {
      setStats((await getClinicStats(clinicId)).data);
      setError("");
    } catch (e) {
      setError(getErrorMsg(e, "Statistika yuklanmadi"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [clinicId]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <SkeletonGrid />;
  if (error || !stats) return <ErrorState message={error} onRetry={() => void load()} />;

  const totalAppointments = stats.appointments?.length || stats.todayAppointments || 0;
  const pending = stats.pendingAppointments || 0;
  const completed = stats.completedAppointments || stats.approvedAppointments || Math.max(totalAppointments - pending, 0);
  const cancelled = stats.cancelledAppointments || 0;
  const recent = (stats.appointments || []).slice(0, 6);
  const visits = stats.visitBreakdown || {};
  const days: any[] = stats.dailyRevenue || [];
  const doctors = [...(stats.doctorPerformance || [])].sort((a: any, b: any) => (b.revenue || 0) - (a.revenue || 0)).slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Kun xulosasi */}
      <HeroBanner
        eyebrow={formatDayTitle()}
        title={<>Bugun {formatNumber(stats.todayAppointments || 0)} ta qabul</>}
        subtitle={pending > 0 ? `${formatNumber(pending)} tasi tasdiq kutmoqda. Ko‘rsatkichni bosib tegishli bo‘limga o‘ting.` : "Kutilayotgan qabullar yo‘q — hammasi ko‘rib chiqilgan."}
        actions={<>
          <HeroButton active={false} onClick={() => void load(true)} disabled={refreshing} label="Yangilash">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> <span className="hidden sm:inline">Yangilash</span>
          </HeroButton>
          {link("offline-appointments") && <HeroButton onClick={link("offline-appointments")}><Plus className="h-4 w-4" /> Offline qabul</HeroButton>}
        </>}
      >
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <GlassStat label="Bugungi tushum" value={compactMoney(stats.todayRevenue)} hint={formatMoney(stats.todayRevenue)} />
          <GlassStat label="Bugungi qabullar" value={formatNumber(stats.todayAppointments || 0)} hint={pending ? `${pending} ta tasdiq kutilmoqda` : "Barchasi ko‘rib chiqilgan"} onClick={link("appointments")} />
          <GlassStat label="Jami bemorlar" value={formatNumber(stats.totalPatients || 0)} hint="Klinika bazasida" onClick={link("patients")} />
          <GlassStat label="Shifokorlar" value={formatNumber(stats.totalDoctors || 0)} hint="Faol mutaxassislar" onClick={link("doctors")} />
        </div>
      </HeroBanner>

      {/* Tushum (chiziqli) + qabullar holati (doira) */}
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader icon={TrendingUp} title="Kunlik tushum" subtitle={`Oxirgi 7 kunda ${formatMoney(stats.totalRevenue)}`} />
          <div className="mt-5">
            {days.length
              ? <LineChart labels={days.map((d) => d.label)} series={[{ name: "Tushum", color: CHART.yellow, values: days.map((d) => d.revenue || 0) }]} format={formatMoney} height={260} />
              : <EmptyState title="Tushum hali yo‘q" text="To‘lovlar qabul qilinganda grafik shu yerda paydo bo‘ladi." />}
          </div>
        </Card>
        <Card>
          <CardHeader icon={PieChart} title="Qabullar holati" subtitle="Bugungi navbatlar taqsimoti" />
          <div className="mt-5">
            <DonutChart centerLabel="qabul" parts={[
              { label: "Kutilmoqda", value: pending, color: CHART.yellow },
              { label: "Yakunlangan", value: completed, color: CHART.black },
              { label: "Bekor qilingan", value: cancelled, color: CHART.gray },
            ]} />
          </div>
        </Card>
      </div>

      {/* Bemorlar (ustunli) + to'lov usuli + ko'ruv turi (doira) */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader icon={BarChart3} title="Kunlik bemorlar" subtitle="Bugungi kun sariq rangda" />
          <div className="mt-5">
            {days.length
              ? <ColumnChart data={days.map((d) => ({ key: d.date, label: d.label, value: d.patients || 0 }))} format={(v) => `${formatNumber(v)} bemor`} />
              : <EmptyState title="Ma’lumot yo‘q" />}
          </div>
        </Card>
        <Card>
          <CardHeader icon={CreditCard} title="To‘lov usuli" subtitle={`${formatNumber((stats.paymentBreakdown?.cashCount || 0) + (stats.paymentBreakdown?.cardCount || 0))} ta tasdiqlangan to‘lov`} />
          <div className="mt-5">
            <DonutChart centerLabel="so‘m" format={compactMoney} parts={[
              { label: "Naqd", value: stats.paymentBreakdown?.cashAmount || 0, color: CHART.yellow },
              { label: "Karta va Click", value: stats.paymentBreakdown?.cardAmount || 0, color: CHART.black },
            ]} />
          </div>
        </Card>
        <Card className="md:col-span-2 xl:col-span-1">
          <CardHeader icon={PieChart} title="Ko‘ruv turi" subtitle="Online va offline qabullar" />
          <div className="mt-5">
            <DonutChart centerLabel="ko‘ruv" parts={[
              { label: "Online ko‘ruv", value: visits.online || 0, color: CHART.yellow },
              { label: "Offline ko‘ruv", value: visits.offline || 0, color: CHART.black },
            ]} />
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
            {[["Birinchi", visits.first], ["Qayta", visits.followUp], ["Chegirmali", visits.discounted]].map(([label, value]) => (
              <div key={String(label)}><dt className="text-xs text-ink-400">{label}</dt><dd className="mt-0.5 text-lg font-bold tabular-nums text-ink-900">{formatNumber(Number(value) || 0)}</dd></div>
            ))}
          </dl>
          {(visits.discountAmount || 0) > 0 && <p className="mt-3 text-center text-xs text-ink-400">Oilaviy chegirmalar jami: <b className="text-ink-700">{formatMoney(visits.discountAmount)}</b></p>}
        </Card>
      </div>

      {/* Shifokorlar (gorizontal ustunlar) + oxirgi qabullar */}
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader icon={Stethoscope} title="Shifokorlar samaradorligi" subtitle="Tushum bo‘yicha, eng yuqoridan" />
          <div className="mt-5">
            {doctors.length
              ? <BarList format={compactMoney} rows={doctors.map((d: any) => ({ key: String(d.id), label: d.name, sub: `${d.appointments} qabul · ${d.patients} bemor`, value: d.revenue || 0 }))} />
              : <EmptyState title="Ma’lumot yo‘q" text="Shifokorlar qabul o‘tkazgach, samaradorlik shu yerda ko‘rinadi." />}
          </div>
        </Card>

        <Card padded={false} className="overflow-hidden">
          <CardHeader
            className="px-5 pt-5 sm:px-6"
            icon={Users}
            title="Oxirgi qabullar"
            subtitle="Yaqinda yozilgan bemorlar"
            action={link("appointments") && <button onClick={link("appointments")} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700 hover:text-ink-900">Barchasi <ArrowRight className="h-4 w-4" /></button>}
          />
          {recent.length ? (
            <ul className="mt-3 divide-y divide-line">
              {recent.map((appointment: any, index: number) => {
                const name = appointment.user?.fullName || appointment.patientName || appointment.user?.phone || "Bemor";
                return (
                  <li key={appointment.id || index} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-100 text-xs font-bold text-primary-800">{initials(name)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-900">{name}</p>
                      <p className="truncate text-xs text-ink-400">{appointment.doctor?.name || appointment.doctorName || "Shifokor"}</p>
                    </div>
                    <Pill tone="neutral" className="tabular-nums">{appointment.startTime || appointment.time || "—"}</Pill>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="Hozircha qabullar yo‘q" text="Bemor navbat olishi bilan shu ro‘yxatda paydo bo‘ladi." />}
        </Card>
      </div>
    </div>
  );
}
