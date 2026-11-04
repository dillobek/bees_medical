"use client";

import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, CornerDownLeft, LogOut, Menu, Moon, Search, Sun, X } from "lucide-react";

/* ────────────────────────────────────────────────────────────────────────────
   Bee's Medical — umumiy panel qobig'i (Founder, Klinika CRM, Shifokor).
   Oq yon menyu ochiladigan guruhlar bilan, yo'l ko'rsatkichli (breadcrumb)
   yuqori panel, "Tungi" rejim, Ctrl+K tezkor o'tish va mobil menyu.
   Har bir panel faqat menyu ro'yxati va kontentni beradi.
   ──────────────────────────────────────────────────────────────────────────── */

export interface PanelNavItem<K extends string = string> {
  key: K;
  label: string;
  icon: LucideIcon;
  description?: string;
  badge?: ReactNode;
}

export interface PanelNavGroup<K extends string = string> {
  label: string;
  /** Guruh sarlavhasi ikonkasi. Bitta bo'limli guruh to'g'ridan-to'g'ri havola bo'lib chiqadi. */
  icon?: LucideIcon;
  items: PanelNavItem<K>[];
}

export interface PanelFooterAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}

interface PanelShellProps<K extends string> {
  roleLabel: string;
  groups: PanelNavGroup<K>[];
  active: K;
  onSelect: (key: K) => void;
  user: { name: string; subtitle?: string; avatarUrl?: string };
  context?: { title: string; lines?: ReactNode[] };
  headerRight?: ReactNode;
  footerActions?: PanelFooterAction[];
  onLogout: () => void;
  children: ReactNode;
}

const COLLAPSE_KEY = "bees-panel-collapsed";
const THEME_KEY = "bees-panel-theme";

function readPref(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writePref(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode */ }
}

export function BeesMark({ className = "h-8 w-7", body = "currentColor" }: { className?: string; body?: string }) {
  return (
    <svg className={className} viewBox="0 0 44 50" fill="none" aria-hidden>
      <ellipse cx="28" cy="12" rx="10" ry="12" fill="#f5b800" />
      <ellipse cx="16" cy="37" rx="13" ry="13" fill={body} />
    </svg>
  );
}

function Avatar({ name, url, size = "h-9 w-9" }: { name: string; url?: string; size?: string }) {
  if (url) return <img src={url} alt="" className={`${size} shrink-0 rounded-full object-cover`} />;
  const parts = (name || "B").trim().split(/\s+/);
  return (
    <span className={`${size} grid shrink-0 place-items-center rounded-full bg-primary-400 text-xs font-bold`}>
      {((parts[0]?.[0] || "B") + (parts[1]?.[0] || "")).toUpperCase()}
    </span>
  );
}

export default function PanelShell<K extends string>({
  roleLabel, groups, active, onSelect, user, context, headerRight, footerActions = [], onLogout, children,
}: PanelShellProps<K>) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());

  useEffect(() => {
    setCollapsed(readPref(COLLAPSE_KEY) === "1");
    setDark(readPref(THEME_KEY) === "dark");
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const flatItems = useMemo(() => groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label, groupSize: group.items.length }))), [groups]);
  const current = flatItems.find((item) => item.key === active) || flatItems[0];

  // Ochiq bo'lim joylashgan guruh doim ochiq turadi.
  useEffect(() => {
    if (!current) return;
    setOpenGroups((prev) => (prev.has(current.group) ? prev : new Set(prev).add(current.group)));
  }, [current]);

  const select = useCallback((key: K) => {
    onSelect(key);
    setMobileOpen(false);
    setPaletteOpen(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, [onSelect]);

  const toggleGroup = (label: string) => setOpenGroups((prev) => {
    const next = new Set(prev);
    next.has(label) ? next.delete(label) : next.add(label);
    return next;
  });
  const toggleCollapsed = () => setCollapsed((value) => { writePref(COLLAPSE_KEY, value ? "0" : "1"); return !value; });
  const toggleDark = () => setDark((value) => { writePref(THEME_KEY, value ? "light" : "dark"); return !value; });

  const itemButton = (item: PanelNavItem<K>, nested: boolean, narrow: boolean) => {
    const isActive = item.key === active;
    const Icon = item.icon;
    return (
      <button
        key={item.key}
        onClick={() => select(item.key)}
        title={narrow ? item.label : undefined}
        aria-current={isActive ? "page" : undefined}
        className={`group relative flex w-full items-center gap-3 rounded-xl text-[14px] transition-colors
          ${narrow ? "h-10 justify-center" : nested ? "h-10 pl-[30px] pr-3" : "h-11 px-3"}
          ${isActive
            ? `bg-primary-50 font-semibold text-ink-900 ${nested && !narrow ? "before:absolute before:left-[16px] before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-primary-400" : "ring-1 ring-inset ring-primary-200"}`
            : "font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-900"}`}
      >
        <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-primary-600" : "text-ink-500 group-hover:text-ink-700"}`} />
        {!narrow && <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>}
        {!narrow && item.badge}
      </button>
    );
  };

  const sidebar = (isMobile: boolean) => {
    const narrow = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        <div className={`flex h-16 shrink-0 items-center gap-2 ${narrow ? "justify-center px-2" : "px-4"}`}>
          {!narrow && (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <BeesMark className="h-8 w-7 shrink-0 text-ink-900" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[18px] font-extrabold tracking-tight text-ink-900">Bee&apos;s <span className="font-semibold text-ink-500">medical</span></p>
                <p className="truncate text-xs text-ink-400">{roleLabel}</p>
              </div>
            </div>
          )}
          {isMobile ? (
            <button onClick={() => setMobileOpen(false)} className="grid h-9 w-9 place-items-center rounded-xl bg-ink-50 text-ink-500 hover:text-ink-900" aria-label="Menyuni yopish"><X className="h-4 w-4" /></button>
          ) : (
            <button onClick={toggleCollapsed} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink-50 text-ink-500 transition hover:bg-ink-100/70 hover:text-ink-900" aria-label={narrow ? "Menyuni kengaytirish" : "Menyuni yig‘ish"} title={narrow ? "Menyuni kengaytirish" : "Menyuni yig‘ish"}>
              {narrow ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          )}
        </div>

        <nav className={`flex-1 overflow-y-auto pb-4 pt-2 ${narrow ? "px-2" : "px-3"}`} aria-label="Asosiy menyu">
          {narrow ? (
            <div className="space-y-1">
              {groups.map((group, index) => (
                <div key={group.label} className="space-y-1">
                  {index > 0 && <div className="mx-auto my-2 h-px w-6 bg-line" />}
                  {group.items.map((item) => itemButton(item, false, true))}
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-1">
              {groups.map((group) => {
                if (group.items.length === 1) return <li key={group.label}>{itemButton(group.items[0], false, false)}</li>;
                const open = openGroups.has(group.label);
                const containsActive = group.items.some((item) => item.key === active);
                const GroupIcon = group.icon || group.items[0].icon;
                return (
                  <li key={group.label}>
                    <button
                      onClick={() => toggleGroup(group.label)}
                      aria-expanded={open}
                      className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-[14px] transition-colors ${containsActive ? "font-semibold text-ink-900" : "font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-900"}`}
                    >
                      <GroupIcon className={`h-[18px] w-[18px] shrink-0 ${containsActive ? "text-primary-600" : "text-ink-500"}`} />
                      <span className="min-w-0 flex-1 truncate text-left">{group.label}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""} ${containsActive ? "text-ink-700" : "text-ink-400"}`} />
                    </button>
                    {open && <div className="mt-1 space-y-0.5">{group.items.map((item) => itemButton(item, true, false))}</div>}
                  </li>
                );
              })}
            </ul>
          )}

          {context && !narrow && (
            <div className="mt-6 rounded-xl border border-line bg-ink-50/60 p-3">
              <p className="text-sm font-semibold text-ink-900">{context.title}</p>
              {context.lines?.map((line, index) => <div key={index} className="mt-1 text-xs leading-5 text-ink-500">{line}</div>)}
            </div>
          )}
        </nav>

        <div className={`shrink-0 border-t border-line ${narrow ? "p-2" : "p-3"}`}>
          {footerActions.map((action) => (
            <button key={action.label} onClick={action.onClick} title={narrow ? action.label : undefined} className={`mb-1 flex h-10 w-full items-center gap-3 rounded-xl text-sm font-medium text-ink-600 transition hover:bg-ink-50 hover:text-ink-900 ${narrow ? "justify-center" : "px-3"}`}>
              <action.icon className="h-[18px] w-[18px]" />{!narrow && action.label}
            </button>
          ))}
          <button onClick={onLogout} title={narrow ? "Chiqish" : undefined} className={`flex h-10 w-full items-center gap-3 rounded-xl text-sm font-semibold text-red-600 transition hover:bg-red-50 ${narrow ? "justify-center" : "px-3"}`}>
            <LogOut className="h-[18px] w-[18px]" />{!narrow && "Chiqish"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={`panel-root flex min-h-screen bg-canvas text-ink-900 ${dark ? "panel-dark" : ""}`}>
      {/* Desktop yon menyu */}
      <aside className={`sticky top-0 hidden h-screen shrink-0 border-r border-line bg-surface transition-[width] duration-200 lg:block ${collapsed ? "w-[76px]" : "w-[248px]"}`}>
        {sidebar(false)}
      </aside>

      {/* Mobil menyu */}
      <div className={`fixed inset-0 z-40 lg:hidden ${mobileOpen ? "" : "pointer-events-none"}`} aria-hidden={!mobileOpen}>
        <div className={`absolute inset-0 bg-ink-950/40 transition-opacity ${mobileOpen ? "opacity-100" : "opacity-0"}`} onClick={() => setMobileOpen(false)} />
        <aside className={`absolute inset-y-0 left-0 w-[284px] max-w-[85vw] bg-surface shadow-2xl transition-transform duration-200 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
          {sidebar(true)}
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
          <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6">
            <button onClick={() => setMobileOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-700 hover:bg-ink-50 lg:hidden" aria-label="Menyu">
              <Menu className="h-5 w-5" />
            </button>
            <nav className="flex min-w-0 flex-1 items-center gap-1.5 text-sm" aria-label="Yo‘l">
              <span className="hidden shrink-0 text-ink-400 sm:inline">Boshqaruv paneli</span>
              {current && current.groupSize > 1 && <><ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-ink-300 sm:block" /><span className="hidden shrink-0 text-ink-400 md:inline">{current.group}</span></>}
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-ink-300 sm:block" />
              <span className="truncate font-semibold text-ink-800">{current?.label}</span>
            </nav>
            <button onClick={() => setPaletteOpen(true)} className="flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm text-ink-500 transition hover:bg-ink-50 hover:text-ink-900" aria-label="Bo‘lim qidirish" title="Bo‘limga o‘tish (Ctrl+K)">
              <Search className="h-4 w-4" />
              <kbd className="hidden text-[11px] text-ink-400 xl:inline">Ctrl K</kbd>
            </button>
            <button onClick={toggleDark} className="flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-medium text-ink-600 transition hover:bg-ink-50 hover:text-ink-900" aria-pressed={dark} title={dark ? "Kunduzgi rejim" : "Tungi rejim"}>
              {dark ? <Sun className="h-4 w-4 text-primary-500" /> : <Moon className="h-4 w-4 text-ink-700" />}
              <span className="hidden sm:inline">{dark ? "Kunduzgi" : "Tungi"}</span>
            </button>
            {headerRight}
            <div className="relative">
              <button onClick={() => setMenuOpen((v) => !v)} className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-line transition hover:ring-primary-300" aria-label="Profil menyusi" aria-expanded={menuOpen}>
                <Avatar name={user.name} url={user.avatarUrl} />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-surface shadow-premium-lg">
                    <div className="flex items-center gap-3 border-b border-line p-4">
                      <Avatar name={user.name} url={user.avatarUrl} size="h-10 w-10" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
                        {user.subtitle && <p className="truncate text-xs text-ink-400">{user.subtitle}</p>}
                      </div>
                    </div>
                    <div className="p-2">
                      {footerActions.map((action) => (
                        <button key={action.label} onClick={() => { setMenuOpen(false); action.onClick(); }} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-ink-700 hover:bg-ink-50"><action.icon className="h-4 w-4" />{action.label}</button>
                      ))}
                      <button onClick={onLogout} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />Chiqish</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-[1480px]">
            <div className="mb-6">
              <h1 className="text-[22px] font-bold tracking-tight text-ink-900 sm:text-[26px]">{current?.label}</h1>
              {current?.description && <p className="mt-1 max-w-3xl text-sm text-ink-400">{current.description}</p>}
            </div>
            <div key={String(active)} className="panel-enter min-w-0">{children}</div>
          </div>
        </main>
      </div>

      {paletteOpen && <CommandPalette items={flatItems} active={active} onClose={() => setPaletteOpen(false)} onSelect={select} />}
    </div>
  );
}

function CommandPalette<K extends string>({ items, active, onClose, onSelect }: {
  items: (PanelNavItem<K> & { group: string })[]; active: K; onClose: () => void; onSelect: (key: K) => void;
}) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => `${item.label} ${item.group} ${item.description || ""}`.toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => { setCursor(0); }, [query]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") onClose();
    if (event.key === "ArrowDown") { event.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    if (event.key === "Enter" && results[cursor]) onSelect(results[cursor].key);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink-950/40 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-premium-lg" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Bo‘limga o‘tish">
        <div className="p-3">
          <label className="panel-search">
            <Search className="h-5 w-5 text-ink-400" />
            <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} placeholder="Bo‘lim nomini yozing…" />
            <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink-400">Esc</kbd>
          </label>
        </div>
        <ul ref={listRef} className="max-h-[50vh] overflow-y-auto px-2 pb-2">
          {results.map((item, index) => {
            const Icon = item.icon;
            const highlighted = index === cursor;
            return (
              <li key={item.key}>
                <button data-index={index} onMouseEnter={() => setCursor(index)} onClick={() => onSelect(item.key)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${highlighted ? "bg-primary-50" : ""}`}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${highlighted ? "bg-primary-400" : "bg-ink-50 text-ink-500"}`}><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink-900">{item.label}</span>
                    <span className="block truncate text-xs text-ink-400">{item.group}{item.key === active ? " — hozir ochiq" : ""}</span>
                  </span>
                  {highlighted && <CornerDownLeft className="h-4 w-4 text-ink-300" />}
                </button>
              </li>
            );
          })}
          {!results.length && <li className="px-3 py-10 text-center text-sm text-ink-400">“{query}” bo‘yicha bo‘lim topilmadi</li>}
        </ul>
      </div>
    </div>
  );
}
