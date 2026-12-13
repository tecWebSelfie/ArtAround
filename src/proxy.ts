/**
 * Next proxy (middleware): 404 for URLs with broken percent escapes, i18n language
 * redirects, and museum mode for printed QR codes (`?museum=<id>` becomes the
 * `aa-museum` cookie and is dropped). API routes only get the escape check.
 */

import { createProxy } from 'next-i18next/proxy'
import { NextResponse, type NextRequest } from 'next/server'
import i18nConfig from '../i18n.config'
import {
  MUSEUM_COOKIE_OPTIONS,
  MUSEUM_MODE_COOKIE,
  OBJECT_ID,
} from './features/museums/lib/museum-cookie'

// Language detection & routing (next-i18next `createProxy`, see
// https://github.com/i18next/next-i18next): bare URLs (/navigator,
// /marketplace, /museum/123…) are redirected to /{lng}/… negotiating the
// locale (cookie → Accept-Language → fallback), while localized URLs pass
// through with the language header set.
const i18nProxy = createProxy(i18nConfig)

/**
 * The pages a printed code opens (`printedCodeUrl`, `src/features/qr/lib/qr-museum.ts`):
 * a tour, a work, a content or a museum's page, language-free or already
 * localized. Other
 * pages carry their own `?museum=` (the tour editor's `/tour/new?museum=`,
 * the pickers' `/search/contents?pick=tour&museum=`), which must reach them.
 */
const PRINTED_CODE_PATH = /^(?:\/[a-z]{2})?\/(?:tour|object|content|museum)\/[a-f0-9]{24}\/?$/

/**
 * Printed QR codes (downloaded by museum staff, `ShareButton`) end with
 * `?museum=<id>`: whoever scans one is standing in that museum, so the app
 * opens in museum mode (cookie `aa-museum`, as the museum switch sets it).
 * The parameter is dropped with a redirect, so the address bar and any link
 * shared from there are the plain URL: museum mode is never forced on someone
 * who only received a link. An unknown id behaves like global mode
 * (`museumScope`). Only on the pages printed codes open (`PRINTED_CODE_PATH`).
 *
 * Printed codes are language-free, so the i18n proxy redirects them to
 * `/{lng}/…` anyway: that redirect drops the parameter too, so a scan costs a
 * single redirect.
 */
export function proxy(request: NextRequest) {
  // A path with a broken percent escape (`%ff`, `%zz`, a truncated `%E0%A4%A`)
  // makes Next's param decoding throw a bare 500 on every dynamic page and
  // API route (N28, N58): no such URL can name anything, so it is a 404.
  if (!decodesAsUri(request.nextUrl.pathname)) {
    return new NextResponse('Not found', { status: 404 })
  }
  // API routes pass through this proxy only for the check above.
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next()
  const response = i18nProxy(request)
  const museum = request.nextUrl.searchParams.get('museum')
  if (museum === null || !PRINTED_CODE_PATH.test(request.nextUrl.pathname)) return response

  const location = response.headers.get('location')
  const target = new URL(location ?? request.nextUrl.href, request.url)
  target.searchParams.delete('museum')
  const redirect = NextResponse.redirect(target, location ? response.status : 307)
  // Keep whatever the i18n proxy set (its language cookie).
  for (const cookie of response.headers.getSetCookie())
    redirect.headers.append('set-cookie', cookie)
  if (OBJECT_ID.test(museum)) {
    redirect.cookies.set(MUSEUM_MODE_COOKIE, museum, MUSEUM_COOKIE_OPTIONS)
  }
  return redirect
}

function decodesAsUri(pathname: string) {
  try {
    decodeURIComponent(pathname)
    return true
  } catch {
    return false
  }
}

export const config = {
  // The next-i18next README matcher plus `.*\..*`, so static files
  // (/compass.svg, /mockServiceWorker.js, /media/*.jpg, …) are never
  // locale-redirected (createProxy's extension skip-list has no .txt/.json).
  matcher: [
    '/((?!api|_next/static|_next/image|assets|favicon.ico|sw.js|site.webmanifest|.*\\..*).*)',
    // Only for the malformed-escape guard: the i18n proxy never handles the API.
    // Uploads (multipart) skip the proxy: Next buffers every body that passes
    // through it and silently truncates one over `proxyClientMaxBodySize`
    // (10 MB), which corrupted larger pictures and model files.
    {
      source: '/api/:path*',
      missing: [{ type: 'header', key: 'content-type', value: 'multipart/form-data.*' }],
    },
  ],
}
