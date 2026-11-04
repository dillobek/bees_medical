/** @type {import('next').NextConfig} */
const nextConfig = {
  // The production Docker image runs Next's self-contained server bundle.
  output: 'standalone',
  // The lightweight production image does not include the native sharp module.
  images: { unoptimized: true },
  allowedDevOrigins: ['ad.localhost', 'ham.localhost', 'sir.localhost', 'mis.localhost'],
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
