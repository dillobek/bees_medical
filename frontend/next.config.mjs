/** @type {import('next').NextConfig} */

// Telegram Mini App web.telegram.org ichida iframe sifatida ochiladi — faqat unga ruxsat.
const TELEGRAM_FRAME = "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org";

const baseHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
];

const nextConfig = {
  // The production Docker image runs Next's self-contained server bundle.
  output: 'standalone',
  // "X-Powered-By: Next.js" headerini olib tashlash.
  poweredByHeader: false,
  reactStrictMode: true,
  // The lightweight production image does not include the native sharp module.
  images: { unoptimized: true },
  allowedDevOrigins: ['ad.localhost', 'ham.localhost', 'sir.localhost', 'mis.localhost'],
  async headers() {
    return [
      {
        // Umumiy sahifalar (bemor Mini App ham) — faqat Telegram iframe'iga ruxsat.
        source: '/:path*',
        headers: [
          ...baseHeaders,
          { key: 'Content-Security-Policy', value: `${TELEGRAM_FRAME}; object-src 'none'; base-uri 'self'` },
        ],
      },
      ...['/admin', '/doctor', '/nurse', '/ai'].flatMap((prefix) => [prefix, `${prefix}/:path*`]).map((source) => ({
        // Xodimlar panellari hech qanday iframe ichida ochilmaydi (clickjacking himoyasi).
        source,
        headers: [
          ...baseHeaders,
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      })),
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.API_URL || 'http://localhost:4000'}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
