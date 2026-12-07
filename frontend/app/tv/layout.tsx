import type { Metadata, Viewport } from 'next';
import './tv.css';

export const metadata: Metadata = {
  title: "Bee's Medical — navbat ekrani",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#111110',
};

export default function TvLayout({ children }: { children: React.ReactNode }) {
  return <div className="tv-root">{children}</div>;
}
