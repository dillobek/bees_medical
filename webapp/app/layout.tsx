import type { Metadata } from 'next';
import { Jost } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import './globals.css';

// Bee's Medical brend shrifti — logotip va landing bilan bir xil (Jost).
const premiumFont = Jost({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-premium',
  display: 'swap',
});

export const metadata: Metadata = {
  title: "Bee's Medical",
  description: 'Online tibbiy navbat olish tizimi',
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
