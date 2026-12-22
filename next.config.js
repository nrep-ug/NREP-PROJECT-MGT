/** @type {import('next').NextConfig} */
const nextConfig = {
  headers: async () => [
    {
      // Every page except the public map refuses to be shown inside another site.
      source: '/((?!map/).*)',
      headers: [{ key: 'X-Frame-Options', value: 'DENY' }],
    },
    {
      // The public map may be embedded on NREP's own websites only.
      source: '/map/:path*',
      headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self' https://nrep.ug https://*.nrep.ug" }],
    },
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-DNS-Prefetch-Control', value: 'on' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
  env: {
    NEXT_PUBLIC_APPWRITE_ENDPOINT: process.env.APPWRITE_ENDPOINT,
    NEXT_PUBLIC_APPWRITE_PROJECT_ID: process.env.APPWRITE_PROJECT_ID,
  },
};

module.exports = nextConfig;
