/**
 * AI translation / i18n: `isSupportedLanguage` (guard for untrusted route and cookie
 * values) and `requestLanguage`, the visitor's UI language for server-written
 * messages (Payload's own `req.i18n` only knows the admin languages).
 */

import i18nConfig from '../../../../i18n.config'
import type { PayloadRequest } from 'payload'
import { parseCookies } from 'payload/shared'

/**
 * True for one of the app's languages. Route segments, cookies and action
 * inputs are untrusted: the i18n proxy skips paths with a dot, so `[lng]` can
 * be anything (`/evil.com`), and an unknown code must never reach a
 * `Location` header, a stored attempt or a translation request.
 */
export function isSupportedLanguage(code: unknown): code is string {
  return (
    typeof code === 'string' &&
    ((i18nConfig.supportedLngs || []) as readonly string[]).includes(code)
  )
}

/**
 * The visitor's UI language for a message the server writes itself (a
 * Payload validation error a form shows as is): the language they browse in
 * (the `i18next` cookie the i18n proxy sets), else their browser's first
 * supported language, else English. Payload's own `req.i18n` only knows the
 * admin panel's languages, not all of the app's.
 */
export function requestLanguage(req: Pick<PayloadRequest, 'headers'>): string {
  const cookie = req.headers ? parseCookies(req.headers).get('i18next') : undefined
  if (isSupportedLanguage(cookie)) return cookie
  const accepted = (req.headers?.get('accept-language') ?? '')
    .split(',')
    .map((part) => part.split(';')[0]?.trim().toLowerCase().split('-')[0])
    .find(isSupportedLanguage)
  return accepted ?? String(i18nConfig.fallbackLng ?? 'en')
}
