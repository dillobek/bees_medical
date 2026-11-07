"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { EmptyState } from "./ui";

/* ────────────────────────────────────────────────────────────────────────────
   Ro'yxat sahifalari uchun umumiy bloklar: qidiruv paneli, filtrlar, jadval,
   o'ng tomondan chiqadigan forma (drawer), maydonlar va kalit (toggle).
   Founder, Klinika va Shifokor panellarining barcha bo'limlari shulardan
   foydalanadi — ko'rinish va xatti-harakat bir xil bo'ladi.
   ──────────────────────────────────────────────────────────────────────────── */

export const fieldClass =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink-900 outline-none transition placeholder:text-ink-300 focus:border-primary-400 focus:ring-4 focus:ring-primary-400/15 disabled:bg-ink-50 disabled:text-ink-400";
export const textareaClass =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink-900 outline-none transition placeholder:text-ink-300 focus:border-primary-400 focus:ring-4 focus:ring-primary-400/15";

const pad2 = (n: number) => String(n).padStart(2, "0");
/** 04.11.2026, 14:30 */
export const formatDateTime = (value?: string | Date | null) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
/** 04.11.2026 */
export const formatDate = (value?: string | Date | null) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

/* ─── Tugmalar ─── */

export function Button({ children, onClick, variant = "primary", icon: Icon, disabled, type = "button", className = "", size = "md" }: {
  children?: ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "dark" | "danger" | "ghost"; icon?: LucideIcon;
  disabled?: boolean; type?: "button" | "submit"; className?: string; size?: "sm" | "md";
}) {
  const tone = {
    primary: "bg-primary-400 hover:bg-primary-500 shadow-[0_6px_16px_-8px_rgba(241,193,0,0.7)]",
    secondary: "border border-line bg-surface text-ink-700 hover:bg-ink-50",
    dark: "bg-ink-900 text-white hover:bg-ink-800",
    danger: "border border-red-200 bg-surface text-red-600 hover:bg-red-50",
    ghost: "text-ink-600 hover:bg-ink-50 hover:text-ink-900",
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${size === "sm" ? "h-9 px-3 text-[13px]" : "h-11 px-4 text-sm"} ${tone} ${className}`}>
      {Icon && <Icon className="h-4 w-4" />}{children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, onClick, tone = "default", disabled }: {
  icon: LucideIcon; label: string; onClick?: () => void; tone?: "default" | "danger"; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition disabled:opacity-40 ${tone === "danger" ? "text-ink-400 hover:bg-red-50 hover:text-red-600" : "text-ink-400 hover:bg-ink-50 hover:text-ink-900"}`}>
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}

/* ─── Qidiruv paneli ─── */

export function Toolbar({ search, onSearch, placeholder = "Qidirish…", filters, actions, count, onEnter }: {
  search?: string; onSearch?: (value: string) => void; placeholder?: string; filters?: ReactNode; actions?: ReactNode; count?: ReactNode; onEnter?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-4 lg:flex-row lg:items-center">
      {onSearch && (
        <label className="panel-search min-w-0 lg:w-[380px] lg:flex-none">
          <Search className="h-[18px] w-[18px] shrink-0 text-ink-400" />
          <input value={search} onChange={(e) => onSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter?.()} placeholder={placeholder} aria-label={placeholder} />
          {search ? <button type="button" onClick={() => onSearch("")} className="text-ink-300 hover:text-ink-600" aria-label="Tozalash"><X className="h-4 w-4" /></button> : null}
        </label>
      )}
      {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
      <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
        {count !== undefined && <span className="px-1 text-sm text-ink-400">{count}</span>}
        {actions}
      </div>
    </div>
  );
}

export function FilterSelect<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (value: T) => void; options: { value: T; label: string }[]; label: string;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}
        className={`h-11 appearance-none rounded-2xl border-[1.5px] bg-surface pl-3.5 pr-9 text-sm font-medium outline-none transition focus:border-primary-400 ${value ? "border-primary-300 text-ink-900" : "border-line text-ink-600"}`}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
    </label>
  );
}

/* ─── Qisqa ko'rsatkichlar qatori ─── */

export function SummaryStrip({ items }: { items: { label: string; value: ReactNode; dot?: string; active?: boolean; onClick?: () => void }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((item) => {
        const Tag: any = item.onClick ? "button" : "div";
        return (
          <Tag key={item.label} onClick={item.onClick}
            className={`rounded-2xl border bg-surface px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition ${item.active ? "border-primary-400 ring-1 ring-primary-400" : "border-line"} ${item.onClick ? "hover:border-primary-300" : ""}`}>
            <p className="flex items-center gap-2 text-[13px] text-ink-500">{item.dot && <span className="h-2 w-2 rounded-full" style={{ background: item.dot }} />}{item.label}</p>
            <p className="mt-1 text-[22px] font-bold leading-tight text-ink-900">{item.value}</p>
          </Tag>
        );
      })}
    </div>
  );
}

/* ─── Jadval ─── */

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
  /** Kichik ekranlarda yashirish */
  hideBelow?: "md" | "lg" | "xl";
}

const hideClass = { md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" };

export function DataTable<T>({ columns, rows, rowKey, loading, empty, onRowClick, rowClassName, pageSize = 25, minWidth }: {
  columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; loading?: boolean;
  empty?: { title: string; text?: string; icon?: LucideIcon; action?: ReactNode };
  onRowClick?: (row: T) => void; rowClassName?: (row: T) => string; pageSize?: number; minWidth?: number;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => { if (page >= pages) setPage(0); }, [pages, page]);
  const visible = useMemo(() => rows.slice(page * pageSize, page * pageSize + pageSize), [rows, page, pageSize]);
  const alignClass = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* relative: jadval ichidagi sr-only (absolute) yozuvlar sahifani kengaytirib yubormasin */}
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm" style={minWidth ? { minWidth } : undefined}>
          <thead>
            <tr className="border-b border-line bg-ink-50">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-ink-800 ${alignClass(c.align)} ${c.hideBelow ? hideClass[c.hideBelow] : ""} ${c.className || ""}`}>{c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? Array.from({ length: 5 }).map((_, i) => (
              <tr key={i}>{columns.map((c) => <td key={c.key} className={`px-4 py-4 ${c.hideBelow ? hideClass[c.hideBelow] : ""}`}><div className="h-3.5 w-3/4 animate-pulse rounded bg-ink-50" /></td>)}</tr>
            )) : visible.map((row) => (
              <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors hover:bg-ink-50/60 ${onRowClick ? "cursor-pointer" : ""} ${rowClassName?.(row) || ""}`}>
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle text-ink-700 ${alignClass(c.align)} ${c.hideBelow ? hideClass[c.hideBelow] : ""} ${c.className || ""}`}>{c.render(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && rows.length === 0 && <EmptyState title={empty?.title || "Hech narsa topilmadi"} text={empty?.text} icon={empty?.icon} action={empty?.action} />}
      {!loading && pages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-500">
          <span>{page * pageSize + 1}–{Math.min((page + 1) * pageSize, rows.length)} / {rows.length}</span>
          <div className="flex items-center gap-1">
            <IconButton icon={ChevronLeft} label="Oldingi sahifa" onClick={() => setPage((p) => Math.max(p - 1, 0))} disabled={page === 0} />
            <span className="px-2 tabular-nums">{page + 1} / {pages}</span>
            <IconButton icon={ChevronRight} label="Keyingi sahifa" onClick={() => setPage((p) => Math.min(p + 1, pages - 1))} disabled={page >= pages - 1} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Jadvaldagi odam: bosh harflar + ism + qo'shimcha qator */
export function PersonCell({ name, sub, avatarUrl, tone = "yellow" }: { name: ReactNode; sub?: ReactNode; avatarUrl?: string; tone?: "yellow" | "neutral" }) {
  const text = String(typeof name === "string" ? name : "").trim();
  const parts = text.split(/\s+/).filter(Boolean);
  const ini = ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
  const [broken, setBroken] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatarUrl && !broken ? <img src={avatarUrl} alt="" onError={() => setBroken(true)} className="h-9 w-9 shrink-0 rounded-full object-cover" /> : (
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${tone === "yellow" ? "bg-primary-100 text-primary-800" : "bg-ink-50 text-ink-600"}`}>{ini}</span>
      )}
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink-900">{name}</p>
        {sub && <p className="truncate text-xs text-ink-400">{sub}</p>}
      </div>
    </div>
  );
}

/* ─── Holat belgisi ─── */

const badgeTones = {
  success: "bg-emerald-50 text-emerald-700",
  danger: "bg-red-50 text-red-600",
  warning: "bg-amber-50 text-amber-700",
  info: "bg-sky-50 text-sky-700",
  brand: "bg-primary-100 text-primary-800",
  neutral: "bg-ink-50 text-ink-500",
};
export function Badge({ children, tone = "neutral", dot = true }: { children: ReactNode; tone?: keyof typeof badgeTones; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${badgeTones[tone]}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{children}
    </span>
  );
}

/* ─── Kalit (on/off) ─── */

export function Toggle({ checked, onChange, label, disabled, showLabel = false }: {
  checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean; showLabel?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label} disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
      className="inline-flex items-center gap-2.5 disabled:opacity-50">
      <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-primary-400" : "bg-ink-200"}`}>
        <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </span>
      {showLabel && <span className="text-sm font-medium text-ink-700">{label}</span>}
    </button>
  );
}

/* ─── Forma maydoni ─── */

export function Field({ label, hint, required, children, className = "" }: { label: string; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-700">{label}{required && <span className="text-red-500"> *</span>}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-ink-400">{hint}</span>}
    </label>
  );
}

export function FormSection({ title, text, icon: Icon, children, tone = "plain" }: { title: string; text?: string; icon?: LucideIcon; children: ReactNode; tone?: "plain" | "brand" | "danger" }) {
  const box = { plain: "border-line", brand: "border-primary-200 bg-primary-50/50", danger: "border-red-200 bg-red-50/60" }[tone];
  return (
    <section className={`rounded-2xl border p-4 ${box}`}>
      <div className="mb-3 flex items-start gap-2.5">
        {Icon && <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface text-ink-600 ring-1 ring-line"><Icon className="h-4 w-4" /></span>}
        <div><p className="text-sm font-semibold text-ink-900">{title}</p>{text && <p className="mt-0.5 text-xs text-ink-400">{text}</p>}</div>
      </div>
      {children}
    </section>
  );
}

/* ─── O'ng tomondan chiqadigan forma ─── */

export function Drawer({ open, onClose, title, subtitle, children, footer, width = "max-w-xl" }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 !m-0 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink-950/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className={`panel-enter relative flex h-full w-full ${width} flex-col bg-surface shadow-2xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-ink-400">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Yopish" onClick={onClose} />
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>
  );
}

/** Tanlov "chip"lari (ruxsatlar va h.k.) */
export function ChipCheck({ checked, onChange, children }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} aria-pressed={checked}
      className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition ${checked ? "border-primary-400 bg-primary-50 text-ink-900" : "border-line bg-surface text-ink-500 hover:border-ink-200"}`}>
      <span className={`grid h-4 w-4 place-items-center rounded border text-[10px] ${checked ? "border-primary-500 bg-primary-400 text-[#1c1c1c]" : "border-ink-200"}`}>{checked ? "✓" : ""}</span>
      {children}
    </button>
  );
}
