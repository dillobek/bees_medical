/** @type {import('next').NextConfig} */

// web.bees.uz — Telegram Mini App. web.telegram.org ichida iframe sifatida ochiladi — faqat unga ruxsat.
const TELEGRAM_FRAME = "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org";

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  { key: 'Content-Security-Policy', value: `${TELEGRAM_FRAME}; object-src 'none'; base-uri 'self'` },
];

const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  images: { unoptimized: true },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  // /api/* so'rovlari app/api/[...path]/route.ts orqali API kaliti bilan API'ga uzatiladi.
};

export default nextConfig;
