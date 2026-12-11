import { withPayload } from '@payloadcms/next/withPayload'
import { withSentryConfig } from '@sentry/nextjs/config'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'
import i18nConfig from './i18n.config'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

// Every locale i18next accepts, as one regex alternation (`en|it`) used by the
// redirect below. Derived from i18n.config.ts — the single source of truth —
// so adding a language there extends this pattern automatically.
const lngPattern = i18nConfig.supportedLngs.join('|')

const nextConfig: NextConfig = {
  output: 'standalone',
  // Clickjacking: nothing stopped another site from framing ours (a purchase,
  // an account page) under a decoy. Only our own pages may frame it (Payload's
  // admin previews it), with the legacy header for old browsers. nosniff keeps
  // uploaded media from being sniffed into another type.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
  typedRoutes: true,
  // Set by `next upgrade --agent=security` (16.4.2 → 16.4.6): `next dev` and
  // `next build` nudge coding agents when this Next.js has a security
  // advisory. Same as Next's default, made explicit as the upgrade asks.
  // The Turbopack build cache (default-on since 16.3) can emit builds whose
  // HTML/manifests list chunk files that were never written to disk: the
  // 23 Nov 2026 deploy shipped 15 such chunks, leaving every page unhydrated
  // and the dynamic routes erroring (the restored-stale-read family,
  // vercel/next.js#100326). The dangerous shape is CI's: a cache restored
  // from a *different* commit beside a fresh checkout whose output folder is
  // empty. A warm build of the same local working tree is instead the
  // scenario the cache is designed for, so: warm locally, cold on CI
  // (GitHub sets CI=true), with the deploy guard in
  // .github/workflows/tests.yml as the net that catches a build naming
  // files it never wrote. Revisit when a stable release ships the cache
  // hardening PRs (canary as of Nov 2026).
  experimental: {
    agentUpgrade: 'security',
    turbopackFileSystemCacheForBuild: process.env.CI !== 'true',
  },
  // Load Payload's server packages with Node in production too, as
  // `withPayload` already does in development. Bundled by Turbopack,
  // evaluating payload.config.ts during `next build` threw "Cannot access 'vu'
  // before initialization" (module order inside @payloadcms/richtext-lexical's
  // prebuilt chunks), on a different route each run. These are the packages
  // withPayload externalizes in dev that this project uses.
  serverExternalPackages: [
    'payload',
    '@payloadcms/db-mongodb',
    '@payloadcms/graphql',
    '@payloadcms/plugin-redirects',
    // Printable QR sheets (src/app/api/qr-sheet): react-pdf runs in Node.
    '@react-pdf/renderer',
  ],
  // The PDF font (Latin Extended, Greek, Cyrillic: every app language) is read
  // from disk by the QR sheet route; standalone output must ship it.
  outputFileTracingIncludes: {
    '/api/qr-sheet': ['./public/fonts/**'],
    // sharp's native addon (`@img/sharp-<platform>/lib/*.node`) links libvips
    // dynamically, so the tracer copies the `.node` but not the libraries the
    // OS loader pulls in next to it (libvips-*.dll on Windows; the
    // `@img/sharp-libvips-<platform>/lib` .so files on Linux). Without them
    // `.next/standalone/server.js` fails with ERR_DLOPEN_FAILED as soon as
    // Payload or next/image loads sharp. Ship every `@img` package's `lib`.
    '/**': ['./node_modules/.pnpm/@img+sharp-*/node_modules/@img/sharp-*/lib/**'],
  },
  // Dev only: lets a phone on the same Wi-Fi load `/_next/*` and HMR from the
  // PC's LAN address (Next blocks non-localhost origins otherwise), and a
  // Tailscale name (`*.<tailnet>.ts.net`, the cloud preview: docs/cloud-preview.md).
  allowedDevOrigins: ['192.168.1.*', '**.ts.net'],
  redirects() {
    return [
      {
        source: `/:lng(${lngPattern})?`,
        destination: '/:lng*/navigator',
        permanent: false,
      },
      // Tour navigation lives at /:lng/museum/:museumId/navigation/tour/:tourId/…
      // (docs/tour-navigation.md). The old /:lng/tour/:tourId/navigation/… URLs
      // need the tour's museum, which a redirect here cannot know: the route
      // handler src/app/[lng]/(frontend)/tour/[id]/navigation/[[...rest]]/route.ts
      // looks it up and answers 308, keeping the rest of the path and the query.
    ]
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
      {
        pathname: '/icons/**',
      },
      // Subjects' Commons pictures, through our own route (src/lib/commons.ts).
      {
        pathname: '/api/commons/**',
      },
    ],
    // Pascal's official item-catalog CDN (thumbnails / models / floor-plans
    // hardcoded in @pascal-app/editor). Verified public 200s — without this,
    // any next/image render of a catalog thumbnail throws
    // "next-image-unconfigured-host" (cf. ARTAROUND-3F).
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'byrpxoiotywskoojsrzd.supabase.co',
        pathname: '/storage/v1/object/public/items/**',
      },
      // Commons thumbnails (catalog search results, src/lib/wikidata-artwork.ts).
      // Subjects' pictures go through /api/commons instead (src/lib/commons.ts):
      // Wikimedia answers 429 to the optimizer's own User-Agent on originals.
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
        pathname: '/wikipedia/commons/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
  // @pascal-app/editor ships raw TSX via exports (main=None), so ensure Next
  // transpiles it (otherwise Turbopack reports "Unknown module type").
  transpilePackages: [
    '@pascal-app/core',
    '@pascal-app/nodes',
    '@pascal-app/viewer',
    '@pascal-app/editor',
  ],
}

export default withSentryConfig(withPayload(nextConfig, { devBundleServerPackages: false }), {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: 'tecweb',

  project: 'artaround',

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: '/monitoring',

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
})
