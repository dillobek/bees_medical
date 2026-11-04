"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BellRing, Check } from "lucide-react";
import { getCrmNotifications, markCrmNotificationRead } from "../../../lib/api";
import ImageLightbox from "../../../components/ImageLightbox";

export default function CrmNotificationBell() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [selectedImage, setSelectedImage] = useState<{ url: string; title: string } | null>(null);

  const load = useCallback(() => {
    return getCrmNotifications()
      .then((response) => setRows(response.data || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const unread = useMemo(() => rows.filter((row) => !row.isRead).length, [rows]);

  const read = async (row: any) => {
    if (row.isRead) return;
    setRows((current) => current.map((item) => (
      item.id === row.id
        ? { ...item, isRead: true, readAt: new Date().toISOString() }
        : item
    )));
    await markCrmNotificationRead(row.id).catch(() => void load());
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((value) => {
          if (!value) void load();
          return !value;
        })}
        aria-label="Bildirishnomalar"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-500"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid min-h-5 min-w-5 place-items-center rounded-full bg-primary-400 px-1 text-[11px] font-bold text-ink-950">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <section className="absolute right-0 top-12 z-50 w-[min(420px,calc(100vw-32px))] overflow-hidden rounded-2xl border bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h3 className="font-bold text-ink-950">Bildirishnomalar</h3>
              <p className="text-xs text-ink-400">{unread} ta o‘qilmagan xabar</p>
            </div>
            <BellRing className="h-5 w-5 text-primary-600" />
          </div>

          <div className="max-h-[520px] overflow-y-auto">
            {rows.map((row) => (
              <article
                key={row.id}
                className={`border-b p-4 transition hover:bg-ink-50 ${row.isRead ? "bg-white" : "bg-amber-50/70"}`}
              >
                {row.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      void read(row);
                      setSelectedImage({ url: row.imageUrl, title: row.title });
                    }}
                    className="group relative mb-3 block w-full overflow-hidden rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400"
                    aria-label={`${row.title} rasmini kattalashtirish`}
                  >
                    <img src={row.imageUrl} alt={row.title} className="aspect-[16/7] w-full object-cover transition duration-200 group-hover:scale-[1.02]" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8 text-left text-xs font-bold text-white">
                      Rasmni kattalashtirish
                    </span>
                  </button>
                )}
                <button type="button" onClick={() => void read(row)} className="flex w-full items-start gap-2 text-left">
                  <div className="min-w-0 flex-1">
                    <b className="text-sm text-ink-950">{row.title}</b>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-ink-500">{row.body}</p>
                    <time className="mt-2 block text-[11px] text-ink-300">
                      {new Date(row.createdAt).toLocaleString("uz-UZ")}
                    </time>
                  </div>
                  {row.isRead && <Check className="h-4 w-4 shrink-0 text-emerald-500" />}
                </button>
              </article>
            ))}
            {!rows.length && (
              <div className="p-10 text-center">
                <Bell className="mx-auto h-7 w-7 text-ink-200" />
                <p className="mt-2 text-sm text-ink-400">Hozircha xabar yo‘q</p>
              </div>
            )}
          </div>
        </section>
      )}

      <ImageLightbox image={selectedImage} onClose={() => setSelectedImage(null)} />
    </div>
  );
}
