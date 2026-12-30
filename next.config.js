// Google sign-in loads a script from apis.google.com and a frame from the Firebase auth domain.
// Only the cockpit uses it, so only the cockpit allows them.
const FIREBASE_AUTH_DOMAIN = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '').replace(/['"]/g, '').trim()
const COCKPIT_SIGN_IN = {
  script: ' https://apis.google.com',
  frame: ` https://apis.google.com https://${FIREBASE_AUTH_DOMAIN || '*.firebaseapp.com'}`,
}

function contentSecurityPolicy(extra = { script: '', frame: '' }) {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://*.google-analytics.com https://va.vercel-scripts.com https://identitytoolkit.googleapis.com${extra.script}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://www.googletagmanager.com https://*.google-analytics.com https://images.unsplash.com",
    "connect-src 'self' https://*.supabase.co https://api.postcodes.io https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://va.vercel-scripts.com",
    `frame-src 'self' https://www.googletagmanager.com${extra.frame}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join('; ')
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  trailingSlash: true,
  images: { unoptimized: true },
  async redirects() {
    return [
      // Canonical domain enforcement: www → non-www (301)
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.settlementcheck.co.uk' }],
        destination: 'https://settlementcheck.co.uk/:path*',
        permanent: true,
      },
      // /#calculator anchor links (from old CTAs, backlinks, bookmarks)
      {
        source: '/',
        has: [{ type: 'query', key: 'anchor', value: 'calculator' }],
        destination: '/calculator/',
        permanent: true,
      },
      // Merged December 2026: the "how much" guide duplicated the average payout guide
      // (published July/October 2026, indexed). See data/PERFORMANCE_LOG.md 2026-12-19.
      {
        source: '/guides/settlement-agreement-how-much/',
        destination: '/guides/average-settlement-agreement-payout-uk/',
        permanent: true,
      },
      // Retired December 2026: the compromise agreement "calculator" guide was not a calculator
      // and never ranked for its target term; the homepage does (published and indexed since
      // October 2026). See data/PERFORMANCE_LOG.md.
      {
        source: '/guides/compromise-agreement-calculator-uk/',
        destination: '/',
        permanent: true,
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: contentSecurityPolicy(),
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
      {
        // Listed after '/:path*' because the last match wins for a repeated header.
        source: '/cockpit/:path*',
        headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy(COCKPIT_SIGN_IN) }],
      },
      {
        source: '/data/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/:asset(widget\\.js|widget\\.css|icon\\.svg|og-image\\.png)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ]
  },
}

module.exports = nextConfig
