/**
 * Permissions: `readableOr404`, the 404 guard called from the layouts of detail
 * pages that have a `loading.tsx` (object, content, tour, museum), so a missing
 * or private id answers 404 before streaming starts. Must run in a layout, not
 * the page itself. Guide: docs/permissions-and-editing.md.
 */
import { notFound } from 'next/navigation'
import { NotFound } from 'payload'
import { cache } from 'react'
import { asViewer, getSession } from '@/features/auth/lib/session'

/**
 * 404 guard for the detail pages that stream a loading state.
 *
 * A `loading.tsx` makes the response start streaming (status 200) before the
 * page has read its document, so a `notFound()` from the page itself can no
 * longer change the status: a missing, malformed or someone else's private
 * id would answer 200. The page's folder therefore gets a layout that awaits
 * this first: layouts render above their folder's loading boundary, so the
 * 404 is decided before anything streams.
 *
 * Deliberately light (the id only, depth 0) and with the same access as the
 * pages' own reads (the visitor, `overrideAccess: false`): the skeleton still
 * shows while the pages run their heavy reads, and a prefetch of a link,
 * which renders down to the loading boundary, costs one small read.
 */
export const readableOr404 = cache(
  async (collection: 'tours' | 'contents' | 'objects' | 'museums', id: string) => {
    const [{ payload }, viewer] = await Promise.all([getSession(), asViewer()])
    await payload
      .findByID({ collection, id, depth: 0, select: {}, ...viewer })
      .catch((error: unknown) => {
        if (error instanceof NotFound) notFound()
        throw error
      })
  },
)
