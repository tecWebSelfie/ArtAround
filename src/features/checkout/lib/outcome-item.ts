import 'server-only'

import { normalizeLocale } from '@/features/translation/lib/localized'
import { asViewer } from '@/features/auth/lib/session'
import type { Payload } from 'payload'

/**
 * The tour or content a checkout was for: its title in the visitor's
 * language and its kind, for the outcome pages' receipt. Read as the
 * visitor, so a private tour's title never leaks through a shared success or
 * cancel URL; unreadable or deleted documents read as null and the pages
 * fall back to generic wording.
 */
export async function checkoutItem(
  payload: Payload,
  target: { collection: 'contents' | 'tours'; id: string } | undefined,
  lng: string,
): Promise<{ title: string; kind: 'tour' | 'content' } | null> {
  if (!target) return null
  const doc = await payload
    .findByID({
      collection: target.collection,
      id: target.id,
      depth: 0,
      select: { title: true },
      locale: normalizeLocale(lng) ?? 'en',
      ...(await asViewer()),
    })
    .catch(() => null)
  return doc?.title
    ? { title: doc.title, kind: target.collection === 'tours' ? 'tour' : 'content' }
    : null
}
