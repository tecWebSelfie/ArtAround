/**
 * A `?next=`-style return address reduced to a path on this site, or null.
 *
 * Checking the raw string's prefix is not enough: browsers drop tabs and line
 * breaks from URLs, so `/<TAB>/evil.example` (sent as `?next=/%09/evil.example`)
 * passes a "starts with one slash" test and still navigates to another host.
 * The value is parsed as a URL against a placeholder origin instead, and only
 * kept when it stays on that origin; what is returned is the parsed path, the
 * form the router will actually follow.
 */
const BASE = 'https://app.invalid'

export function sameSitePath(value: string | null | undefined): string | null {
  if (!value?.startsWith('/')) return null
  try {
    const url = new URL(value, BASE)
    if (url.origin !== BASE) return null
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return null
  }
}
