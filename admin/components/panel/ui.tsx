"use client";

import { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";

/* Panel bo'limlari uchun kichik, qayta ishlatiladigan bloklar. */

/** 4 850 000 — brauzer ICU'siga bog'liq bo'lmagan guruhlash. */
export const formatNumber = (value: number) => {
  const n = Math.round(Number(value) || 0);
  return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
};

const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
export const UZ_WEEKDAYS_SHORT = ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"];

/** "Chorshanba, 4-noyabr" */
export const formatDayTitle = (date: Date = new Date()) => `${UZ_WEEKDAYS[date.getDay()]}, ${date.getDate()}-${UZ_MONTHS[date.getMonth()]}`;

/** Mahalliy vaqt bo'yicha YYYY-MM-DD (toISOString UTC'ga o'tkazib, ertalab 05:00 gacha kechagi sanani berardi). */
export const localDateKey = (date: Date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const formatMoney = (value: number) => `${formatNumber(value)} so‘m`;

/** Katta pul summalarini qisqa ko'rinishda: 12,4 mln */
export const compactMoney = (value: number) => {
  const v = value || 0;
  if (Math.abs(v) >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1).replace(".", ",")} mlrd`;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(".", ",")} mln`;
  if (Math.abs(v) >= 10_000) return `${Math.round(v / 1000)} ming`;
  return formatNumber(v);
};

export function Card({ children, className = "", padded = true }: { children: ReactNode; className?: string; padded?: boolean }) {
  return <section className={`min-w-0 rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${padded ? "p-5 sm:p-6" : ""} ${className}`}>{children}</section>;
}

export function CardHeader({ title, subtitle, icon: Icon, action, className = "" }: {
  title: ReactNode; subtitle?: ReactNode; icon?: LucideIcon; action?: ReactNode; className?: string;
}) {
  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-ink-900">
          {Icon && <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-50 text-primary-500"><Icon className="h-4 w-4" /></span>}{title}
        </h3>
        {subtitle && <p className="mt-0.5 text-sm text-ink-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatTile({ label, value, hint, icon: Icon, tone = "default", onClick }: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; tone?: "default" | "honey" | "positive" | "warning"; onClick?: () => void;
}) {
  const iconTone = {
    default: "bg-sky-50 text-sky-600",
    honey: "bg-primary-50 text-primary-500",
    positive: "bg-positive-50 text-positive-600",
    warning: "bg-orange-50 text-orange-600",
  }[tone];
  const Tag: any = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`min-w-0 rounded-2xl border border-line bg-surface p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 ${onClick ? "transition hover:border-primary-200 hover:shadow-[0_6px_20px_-10px_rgba(16,185,129,0.35)]" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-medium text-ink-500">{label}</p>
        {Icon && <span className={`hidden h-9 w-9 shrink-0 place-items-center rounded-xl sm:grid ${iconTone}`}><Icon className="h-4 w-4" /></span>}
      </div>
      <p className="mt-3 truncate text-[22px] font-bold leading-none tracking-tight text-ink-900 tabular-nums sm:text-[26px]">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink-400">{hint}</p>}
    </Tag>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, size = "md" }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void; size?: "sm" | "md";
}) {
  return (
    <div className="inline-flex rounded-xl border border-line bg-surface p-1" role="tablist">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button key={String(option.value)} role="tab" aria-selected={active} onClick={() => onChange(option.value)}
            className={`rounded-lg font-semibold transition ${size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm"} ${active ? "bg-primary-50 text-primary-600 ring-1 ring-inset ring-primary-100" : "text-ink-500 hover:text-ink-900"}`}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ title, text, icon: Icon = Inbox, action }: { title: string; text?: string; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary-50 text-primary-400"><Icon className="h-5 w-5" /></span>
      <p className="mt-3 text-sm font-semibold text-ink-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-400">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="text-center">
      <div className="flex flex-col items-center py-8">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-red-50 text-red-500"><AlertTriangle className="h-5 w-5" /></span>
        <p className="mt-3 font-semibold text-ink-900">Ma’lumot yuklanmadi</p>
        <p className="mt-1 max-w-md text-sm text-ink-400">{message || "Server javob bermadi. Internetni tekshirib, qayta urinib ko‘ring."}</p>
        {onRetry && <button onClick={onRetry} className="btn-secondary mt-5 text-sm"><RefreshCw className="h-4 w-4" /> Qayta yuklash</button>}
      </div>
    </Card>
  );
}

export function SkeletonGrid({ tiles = 4 }: { tiles?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Yuklanmoqda">
      <div className={`grid grid-cols-2 gap-3 ${tiles > 4 ? "xl:grid-cols-3 2xl:grid-cols-6" : "xl:grid-cols-4"}`}>
        {Array.from({ length: tiles }).map((_, i) => <div key={i} className="h-[118px] animate-pulse rounded-2xl border border-line bg-surface" />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />
        <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    </div>
  );
}

/** Oddiy ustunli grafik — tashqi kutubxonasiz. */
export function BarChart({ data, height = 220, format = formatNumber, highlightLast = true }: {
  data: { key: string; label: string; value: number; sub?: string }[]; height?: number; format?: (v: number) => string; highlightLast?: boolean;
}) {
  const max = niceCeil(Math.max(...data.map((d) => d.value), 1));
  const ticks = [1, 0.5, 0];
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height }}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${(1 - t) * 100}%` }}>
            <span className="w-10 shrink-0 -translate-y-1/2 text-right text-[11px] tabular-nums text-ink-300">{t === 0 ? "0" : compactMoneyless(max * t)}</span>
            <span className="h-px flex-1 -translate-y-1/2 bg-line" />
          </div>
        ))}
      </div>
      <div className="flex items-end gap-1.5 pl-12 sm:gap-2.5" style={{ height }}>
        {data.map((d, i) => {
          const pct = (d.value / max) * 100;
          const isLast = highlightLast && i === data.length - 1;
          return (
            <div key={d.key} className="group relative flex h-full w-0 min-w-0 flex-1 flex-col justify-end">
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-900 px-2 py-1 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100" style={{ bottom: `${Math.max(pct, 2)}%` }}>
                {format(d.value)}
              </div>
              <div className={`mx-auto w-full max-w-[44px] rounded-t-md transition-colors ${isLast ? "bg-gradient-to-t from-primary-500 to-teal-400" : "bg-gradient-to-t from-primary-300/45 to-primary-200/50 group-hover:from-primary-300/70 group-hover:to-primary-200/80"}`} style={{ height: `${Math.max(pct, d.value ? 3 : 1)}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5 pl-12 sm:gap-2.5">
        {data.map((d) => (
          <div key={d.key} className="w-0 min-w-0 flex-1 text-center">
            <p className="truncate text-[11px] font-medium text-ink-500">{d.label}</p>
            {d.sub && <p className="hidden truncate text-[10px] text-ink-300 sm:block">{d.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Eng yaqin "chiroyli" yuqori chegara (masalan 5,2 mln → 6 mln). */
function niceCeil(v: number) {
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  return (steps.find((step) => f <= step) || 10) * exp;
}

function compactMoneyless(v: number) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(".", ",")}m`;
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(".0", "").replace(".", ",")}k`;
  return String(Math.round(v));
}

/** Bitta gorizontal chiziqda bo'laklarga ajratilgan taqsimot. */
export function StackedBar({ parts }: { parts: { label: string; value: number; className: string }[] }) {
  const total = Math.max(parts.reduce((s, p) => s + p.value, 0), 1);
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-ink-50">
        {parts.map((p) => p.value > 0 && <div key={p.label} className={`${p.className} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${(p.value / total) * 100}%` }} title={`${p.label}: ${p.value}`} />)}
      </div>
      <ul className="mt-4 space-y-2.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-3 text-sm">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.className}`} />
            <span className="flex-1 text-ink-600">{p.label}</span>
            <span className="font-semibold tabular-nums text-ink-900">{formatNumber(p.value)}</span>
            <span className="w-10 text-right text-xs tabular-nums text-ink-400">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MeterRow({ label, value, max, suffix }: { label: string; value: number; max: number; suffix?: string }) {
  return (
    <div className="grid grid-cols-[64px_1fr_48px] items-center gap-3 text-sm">
      <span className="text-ink-500">{label}</span>
      <div className="h-2 rounded-full bg-ink-50"><div className="h-full rounded-full bg-gradient-to-r from-primary-400 to-sky-400" style={{ width: `${Math.max((value / Math.max(max, 1)) * 100, value ? 2 : 0)}%` }} /></div>
      <span className="text-right font-semibold tabular-nums text-ink-800">{formatNumber(value)}{suffix}</span>
    </div>
  );
}

const pillTones: Record<string, string> = {
  neutral: "bg-ink-50 text-ink-600",
  honey: "bg-amber-50 text-amber-700",
  brand: "bg-primary-50 text-primary-600",
  positive: "bg-positive-50 text-positive-700",
  info: "bg-sky-50 text-sky-700",
  violet: "bg-violet-50 text-violet-700",
  danger: "bg-red-50 text-red-700",
  warning: "bg-orange-50 text-orange-700",
};

export function Pill({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: keyof typeof pillTones | string; className?: string }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${pillTones[tone] || pillTones.neutral} ${className}`}>{children}</span>;
}

export function initials(name?: string) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "B") + (parts[1]?.[0] || "")).toUpperCase();
}

/** Gradientli sarlavha banneri — "Statistika" va "Kalendar" uslubida. */
export function HeroBanner({ eyebrow, title, subtitle, actions, children }: {
  eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode;
}) {
  return (
    <section className="panel-hero relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_18px_40px_-22px_rgba(28,28,28,0.6)] sm:p-7">
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <p className="text-sm text-primary-300">{eyebrow}</p>}
          <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-[30px] sm:leading-tight">{title}</h2>
          {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-white/70">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {children && <div className="relative mt-6">{children}</div>}
    </section>
  );
}

/** Banner ichidagi shaffof ko'rsatkich kartasi. */
export function GlassStat({ label, value, hint, onClick }: { label: string; value: ReactNode; hint?: ReactNode; onClick?: () => void }) {
  const Tag: any = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`panel-glass min-w-0 p-4 text-left ${onClick ? "transition hover:border-primary-400/50 hover:bg-white/10" : ""}`}>
      <p className="truncate text-[13px] font-medium text-white/65">{label}</p>
      <p className="mt-2 truncate text-[24px] font-bold leading-none tabular-nums sm:text-[28px]">{value}</p>
      {hint && <p className="mt-2 truncate text-xs text-white/55">{hint}</p>}
    </Tag>
  );
}

/** Banner ustidagi oq "pill" tugma (Maxsus / Tungi uslubida). */
export function HeroButton({ children, onClick, disabled, active = true, label }: { children: ReactNode; onClick?: () => void; disabled?: boolean; active?: boolean; label?: string }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-60 ${active ? "bg-primary-400 hover:bg-primary-300" : "border border-white/20 text-white hover:bg-white/10"}`}>
      {children}
    </button>
  );
}
