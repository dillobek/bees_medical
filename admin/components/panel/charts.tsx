"use client";

import { useEffect, useId, useRef, useState } from "react";

/* ────────────────────────────────────────────────────────────────────────────
   Bee's Medical panel grafiklari — tashqi kutubxonasiz, SVG.
   Ranglar logodan: --chart-1 sariq, --chart-2 qora (tungi rejimda och),
   --chart-3 kulrang, --chart-4 och sariq (globals.css).
   Qoidalar: bitta o'q, 2px chiziq, ~12% maydon "yuvilishi", 4px yumaloq ustun
   uchi, bo'laklar orasida 2px yuza oralig'i, har grafikda hover tooltip.
   ──────────────────────────────────────────────────────────────────────────── */

export const CHART = {
  yellow: "var(--chart-1)",
  black: "var(--chart-2)",
  gray: "var(--chart-3)",
  light: "var(--chart-4)",
};

const groupDigits = (n: number) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const defaultFormat = (v: number) => (v < 0 ? "-" : "") + groupDigits(v);

/** O'q belgilari uchun qisqa ko'rinish: 1 500 → 1,5k, 6 000 000 → 6m */
export const axisCompact = (v: number) => {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1).replace(".", ",")}m`;
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1).replace(".", ",")}k`;
  return String(Math.round(v));
};

/** 0 dan boshlanadigan "toza" o'q qadamlari. */
function niceTicks(max: number, count = 4) {
  const safe = Math.max(max, 1);
  const raw = safe / count;
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / exp;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
  const top = Math.ceil(safe / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return { ticks, top };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    setWidth(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-xs font-medium text-ink-500">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />{item.label}
        </li>
      ))}
    </ul>
  );
}

/* ─────────────────────────────── Chiziqli grafik ─────────────────────────────── */

export interface LineSeries { name: string; color: string; values: number[] }

export function LineChart({ labels, series, height = 240, format = defaultFormat, area = true }: {
  labels: string[]; series: LineSeries[]; height?: number; format?: (v: number) => string; area?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 44, r: 16, t: 14, b: 28 };
  const n = labels.length;
  const max = Math.max(...series.flatMap((s) => s.values), 0);
  const { ticks, top } = niceTicks(max);
  const innerW = Math.max(width - pad.l - pad.r, 10);
  const innerH = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.t + innerH - (v / (top || 1)) * innerH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 64))));
  const gradId = `lg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const onMove = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const px = clientX - rect.left - pad.l;
    const i = Math.round((px / innerW) * (n - 1));
    setHover(Math.min(Math.max(i, 0), n - 1));
  };

  const last = n - 1;
  return (
    <div className="space-y-3">
      {series.length > 1 && <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />}
      <div ref={ref} className="relative select-none" style={{ height }}
        onPointerMove={(e) => onMove(e.clientX)} onPointerDown={(e) => onMove(e.clientX)} onPointerLeave={() => setHover(null)}
        role="img" aria-label={`${series.map((s) => s.name).join(", ")} grafigi`}>
        {width > 0 && (
          <svg width={width} height={height} className="block overflow-visible">
            <defs>
              {series.map((s, si) => (
                <linearGradient key={si} id={`${gradId}-${si}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="rgb(var(--c-line))" strokeWidth={1} />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-400 text-[11px] tabular-nums">{axisCompact(t)}</text>
              </g>
            ))}
            {labels.map((label, i) => (i % labelEvery === 0 || i === last) && (i === last || last - i >= labelEvery / 2) ? (
              <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 && n > 1 ? "start" : i === last && n > 1 ? "end" : "middle"} className="fill-ink-400 text-[11px]">{label}</text>
            ) : null)}
            {series.map((s, si) => {
              const pts = s.values.map((v, i) => `${x(i)},${y(v)}`);
              return (
                <g key={s.name}>
                  {area && n > 1 && <path d={`M${x(0)},${y(0)} L${pts.join(" L")} L${x(last)},${y(0)} Z`} fill={`url(#${gradId}-${si})`} />}
                  <polyline points={pts.join(" ")} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {hover === null && <circle cx={x(last)} cy={y(s.values[last] || 0)} r={4.5} fill={s.color} stroke="rgb(var(--c-surface))" strokeWidth={2} />}
                </g>
              );
            })}
            {hover === null && series.length === 1 && n > 0 && (
              <text x={x(last)} y={y(series[0].values[last] || 0) - 12} textAnchor="end" className="fill-ink-900 text-[12px] font-semibold tabular-nums">{format(series[0].values[last] || 0)}</text>
            )}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} stroke="rgb(var(--c-ink-300))" strokeWidth={1} />
                {series.map((s) => <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] || 0)} r={5} fill={s.color} stroke="rgb(var(--c-surface))" strokeWidth={2} />)}
              </g>
            )}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <div className="pointer-events-none absolute z-10 min-w-[120px] rounded-xl border border-line bg-surface px-3 py-2 shadow-premium"
            style={{ left: Math.min(Math.max(x(hover) - 60, 0), width - 140), top: (() => { const py = y(Math.max(...series.map((s) => s.values[hover] || 0))); return py - 74 < 0 ? py + 14 : py - 74; })() }}>
            <p className="text-[11px] font-medium text-ink-400">{labels[hover]}</p>
            {series.map((s) => (
              <p key={s.name} className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-ink-900">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                <span className="tabular-nums">{format(s.values[hover] || 0)}</span>
                {series.length > 1 && <span className="text-xs font-normal text-ink-400">{s.name}</span>}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────── Ustunli grafik ─────────────────────────────── */

export function ColumnChart({ data, height = 220, format = defaultFormat, highlight = "last", color = CHART.yellow }: {
  data: { key: string; label: string; value: number; sub?: string }[];
  height?: number; format?: (v: number) => string; highlight?: "last" | "max" | "none"; color?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { ticks, top } = niceTicks(Math.max(...data.map((d) => d.value), 0));
  const hi = highlight === "last" ? data.length - 1 : highlight === "max" ? data.reduce((b, d, i) => (d.value > data[b].value ? i : b), 0) : -1;
  const plotH = height - 30;
  return (
    <div className="relative" style={{ height }}>
      <div className="absolute inset-x-0 top-0" style={{ height: plotH }}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${(t / (top || 1)) * 100}%` }}>
            <span className="w-9 translate-y-1/2 text-right text-[11px] tabular-nums text-ink-400">{axisCompact(t)}</span>
            <span className="h-px flex-1 translate-y-1/2 bg-line" />
          </div>
        ))}
      </div>
      <div className="absolute inset-y-0 left-11 right-0 flex gap-1">
        {data.map((d, i) => {
          const pct = (d.value / (top || 1)) * 100;
          const accent = i === hi || hover === i;
          return (
            <div key={d.key} className="relative flex h-full w-0 min-w-0 flex-1 flex-col items-center"
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onPointerDown={() => setHover(i)}>
              <div className="relative w-full flex-1" style={{ maxHeight: plotH }}>
                <div className="absolute bottom-0 left-1/2 w-full max-w-[24px] -translate-x-1/2 rounded-t-[4px] transition-colors"
                  style={{ height: `${Math.max(pct, d.value ? 2 : 0)}%`, background: accent ? color : "rgb(var(--c-ink-200))" }} />
                {(i === hi && hover === null) || hover === i ? (
                  <span className="absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-surface px-1.5 text-[11px] font-semibold tabular-nums text-ink-900" style={{ bottom: `calc(${pct}% + 4px)` }}>{format(d.value)}</span>
                ) : null}
              </div>
              <div className="h-[30px] w-full pt-1.5 text-center">
                <p className="truncate text-[11px] font-medium text-ink-500">{d.label}</p>
                {d.sub && <p className="hidden truncate text-[10px] text-ink-400 sm:block">{d.sub}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─────────────────────────────── Doira (donut) grafik ─────────────────────────────── */

export interface DonutPart { label: string; value: number; color: string }

export function DonutChart({ parts, size = 176, thickness = 22, centerLabel = "jami", format = defaultFormat, layout = "side" }: {
  parts: DonutPart[]; size?: number; thickness?: number; centerLabel?: string; format?: (v: number) => string; layout?: "side" | "stack";
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = parts.reduce((s, p) => s + Math.max(p.value, 0), 0);
  const r = (size - thickness) / 2 - 3;
  const c = 2 * Math.PI * r;
  const gap = parts.filter((p) => p.value > 0).length > 1 ? 2 : 0;
  let offset = 0;
  const active = hover !== null ? parts[hover] : null;
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);

  return (
    <div className={`flex items-center justify-center gap-x-6 gap-y-5 ${layout === "stack" ? "flex-col" : "flex-wrap"}`}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img"
          aria-label={parts.map((p) => `${p.label}: ${format(p.value)}`).join(", ")}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--c-ink-50))" strokeWidth={thickness} />
          {total > 0 && parts.map((p, i) => {
            if (p.value <= 0) return null;
            const len = (p.value / total) * c;
            const dash = Math.max(len - gap, 0.5);
            const el = (
              <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color}
                strokeWidth={hover === i ? thickness + 6 : thickness}
                strokeDasharray={`${dash} ${c - dash}`} strokeDashoffset={-offset}
                className="cursor-pointer transition-[stroke-width] duration-150"
                onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onPointerDown={() => setHover(i)} />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {total > 0 ? (
            <>
              <span className="text-[22px] font-bold leading-none text-ink-900">{active ? `${pct(active.value)}%` : format(total)}</span>
              <span className="mt-1 max-w-[100px] truncate text-xs text-ink-400">{active ? active.label : centerLabel}</span>
            </>
          ) : <span className="text-xs text-ink-400">Ma’lumot yo‘q</span>}
        </div>
      </div>
      <ul className="min-w-[200px] max-w-sm flex-1 space-y-1">
        {parts.map((p, i) => (
          <li key={p.label} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}
            className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors ${hover === i ? "bg-ink-50" : ""}`}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate text-ink-600">{p.label}</span>
            <span className="font-semibold tabular-nums text-ink-900">{format(p.value)}</span>
            <span className="w-10 text-right text-xs tabular-nums text-ink-400">{pct(p.value)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─────────────────────────────── Gorizontal ustunlar ─────────────────────────────── */

export function BarList({ rows, format = defaultFormat, color = CHART.yellow }: {
  rows: { key: string; label: string; sub?: string; value: number }[]; format?: (v: number) => string; color?: string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.key} className="group" title={`${row.label}: ${format(row.value)}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-medium text-ink-800">{row.label}{row.sub && <span className="ml-1.5 text-xs font-normal text-ink-400">{row.sub}</span>}</p>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-ink-900">{format(row.value)}</p>
          </div>
          <div className="h-2.5 rounded-full bg-ink-50">
            <div className="h-full rounded-full transition-opacity group-hover:opacity-80" style={{ width: `${Math.max((row.value / max) * 100, row.value ? 2 : 0)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
