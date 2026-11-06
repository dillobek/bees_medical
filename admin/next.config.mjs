/** @type {import('next').NextConfig} */

// admin.bees.uz, sir.bees.uz, my.bees.uz, ham.bees.uz, ai.* — xodimlar panellari.
// Hech qanday iframe ichida ochilmaydi (clickjacking himoyasi) va keshlanmaydi.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: 'Cache-Control', value: 'no-store' },
];

const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  images: { unoptimized: true },
  allowedDevOrigins: ['ad.localhost', 'ham.localhost', 'sir.localhost', 'mis.localhost', 'ai.localhost'],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  // /api/* so'rovlari app/api/[...path]/route.ts orqali API kaliti bilan API'ga uzatiladi.
};

export default nextConfig;
