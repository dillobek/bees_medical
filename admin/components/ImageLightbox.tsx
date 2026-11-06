"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, X } from "lucide-react";

type ImageLightboxProps = {
  image: { url: string; title?: string } | null;
  onClose: () => void;
};

export default function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!image) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [image, onClose]);

  if (!image || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.title || "Rasmni ko‘rish"}
      onClick={onClose}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-6"
    >
      <section
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-[0_30px_100px_rgba(0,0,0,.55)]"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white sm:px-5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-400">Rasm ko‘rinishi</p>
            <h3 className="truncate text-sm font-bold sm:text-base">{image.title || "Yuborilgan rasm"}</h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={image.url}
              target="_blank"
              rel="noreferrer"
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-white transition hover:bg-white/10"
              aria-label="Rasmni yangi oynada ochish"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-950 transition hover:bg-amber-400"
              aria-label="Rasmni yopish"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[radial-gradient(circle_at_center,rgba(255,255,255,.08),transparent_60%)] p-3 sm:p-6">
          <img
            src={image.url}
            alt={image.title || "Kattalashtirilgan rasm"}
            className="max-h-[calc(94dvh-100px)] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      </section>
    </div>,
    document.body,
  );
}
