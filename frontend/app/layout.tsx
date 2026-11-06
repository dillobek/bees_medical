import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import './globals.css';

// A single premium, geometric sans across the whole app instead of the
// system-font default — this alone lifts the perceived quality of every
// screen that already uses Tailwind's font-sans utility.
const premiumFont = Plus_Jakarta_Sans({
  subsets: ['latin', 'cyrillic-ext'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-premium',
  display: 'swap',
});

export const metadata: Metadata = {
  title: "Bee's Medical — shifokorga navbat Telegramda",
  description: "Hudud, klinika, shifokor va bo'sh vaqtni tanlang — navbat bir daqiqada. Bemorlar, shifokorlar va klinikalar uchun platforma.",
  icons: {
    icon: '/logo.jpg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={premiumFont.variable}>
      <head>
        <meta charSet="utf-8" />
      </head>
      <body className="font-sans">
        <Toaster position="top-right" />
        {children}
      </body>
    </html>
  );
}
