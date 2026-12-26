"use client";

import { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

interface AuthShellProps {
  badge?: string;
  title?: string;
  subtitle?: string;
  accentClass?: string;
  children: ReactNode;
  onBack?: () => void;
  domainHint?: string;
  formOnly?: boolean;
}

export default function AuthShell({
  children,
  onBack,
  domainHint,
  badge,
  title,
  subtitle,
  accentClass,
  formOnly,
}: AuthShellProps) {
  if (formOnly) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-4 py-8 sm:px-8">
        <div className="w-full max-w-[380px]">
          {domainHint && (
            <p className="mb-5 text-center text-[11px] font-medium uppercase tracking-wider text-ink-300">
              {domainHint}
            </p>
          )}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-ink-950">Xush kelibsiz</h1>
            <p className="mt-1 text-sm text-ink-300">Hisobingizga kiring</p>
          </div>
          {children}
        </div>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-50 p-4 sm:p-6 lg:p-8">
      {/* Outer wrapper — full width on mobile, capped on larger screens */}
      <div className="w-full max-w-[400px] sm:max-w-[440px] lg:max-w-[960px] xl:max-w-[1080px]">

        {/* On desktop: side-by-side card. On mobile: single column */}
        <div className="overflow-hidden rounded-[28px] bg-white shadow-premium-lg sm:rounded-[32px] lg:flex lg:min-h-[560px]">

          {/* ── LEFT PANEL (branding) — hidden on mobile, visible md+ ── */}
          <div className="relative hidden overflow-hidden bg-ink-gradient p-10 lg:flex lg:w-[46%] lg:flex-col lg:justify-between xl:w-[44%] xl:p-12">
            {/* Decorative glow */}
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_320px_at_10%_0%,rgba(245,184,0,0.16),transparent_60%)]" />
            <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-primary-400/10" />
            <div className="absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-primary-400/8" />

            {/* Logo */}
            <div className="relative z-10 flex items-center gap-3">
              <svg width="40" height="46" viewBox="0 0 44 50" fill="none" xmlns="http://www.w3.org/2000/svg">
                <ellipse cx="28" cy="12" rx="10" ry="12" fill="#f5b800" />
                <ellipse cx="16" cy="37" rx="13" ry="13" fill="white" />
              </svg>
              <div className="flex flex-col leading-none">
                <span className="text-[28px] font-black leading-none tracking-tight text-white">
                  Bee<span className="text-primary-400">'</span>s
                </span>
                <span className="mt-0.5 text-[12px] font-semibold tracking-[0.14em] text-white/60">
                  medical
                </span>
              </div>
            </div>

            {/* Middle content */}
            <div className="relative z-10 space-y-6">
              <div>
                <h2 className="text-2xl font-bold leading-snug text-white xl:text-3xl">
                  {title || "Klinika boshqaruvi"}<br />
                  <span className="text-primary-400">{badge || "bir joyda"}</span>
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/50">
                  {subtitle || "Shifokorlar, navbatlar, bemorlar va statistika — barchasi tez va qulay."}
                </p>
              </div>

              {/* Feature pills */}
              <div className="flex flex-col gap-2">
                {(accentClass ? ["Obunalarni boshqarish", "Tibbiy ma'lumotlar", "Premium support"] : ["Navbatlar boshqaruvi", "Bemor tarixi", "Statistika & hisobotlar"]).map((f) => (
                  <div key={f} className="flex items-center gap-2.5">
                    <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-400" />
                    <span className="text-sm text-white/70">{f}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom badge */}
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2">
                <div className="h-2 w-2 rounded-full bg-primary-400" />
                <span className="text-xs font-medium text-white/80">Bee's Medical Platform</span>
              </div>
            </div>
          </div>

          {/* ── RIGHT PANEL (form) ── */}
          <div className="relative flex flex-1 flex-col justify-center px-7 py-9 sm:px-10 sm:py-10 lg:px-12 lg:py-12 xl:px-16">

            {/* Back button */}
            {onBack && (
              <button
                onClick={onBack}
                className="ring-focus absolute left-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-ink-50 text-ink-900 transition hover:bg-ink-100 lg:left-8 lg:top-8"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}

            {/* Domain hint */}
            {domainHint && (
              <p className="mb-4 text-center text-[11px] font-medium uppercase tracking-wider text-ink-300">
                {domainHint}
              </p>
            )}

            {/* Mobile logo (hidden on desktop) */}
            <div className="mb-8 flex justify-center lg:hidden">
              <div className="flex items-center gap-3">
                <svg width="40" height="46" viewBox="0 0 44 50" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <ellipse cx="28" cy="12" rx="10" ry="12" fill="#f5b800" />
                  <ellipse cx="16" cy="37" rx="13" ry="13" fill="#171613" />
                </svg>
                <div className="flex flex-col leading-none">
                  <span className="text-[28px] font-black leading-none tracking-tight text-ink-950">
                    Bee<span className="text-primary-400">'</span>s
                  </span>
                  <span className="mt-0.5 text-[12px] font-semibold tracking-[0.12em] text-ink-950">
                    medical
                  </span>
                </div>
              </div>
            </div>

            {/* Heading on tablet/desktop */}
            <div className="mb-7 hidden sm:block lg:mb-8">
              <h1 className="text-2xl font-bold text-ink-950">Xush kelibsiz</h1>
              <p className="mt-1 text-sm text-ink-300">Hisobingizga kiring</p>
            </div>

            {/* Form */}
            <div className="mx-auto w-full max-w-[380px] lg:mx-0">
              {children}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
