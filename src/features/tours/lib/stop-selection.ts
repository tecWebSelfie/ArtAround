'use client'

/**
 * Tours: the contents ticked in the contents search while it picks stops for a
 * tour (`/search/contents?pick=tour`), keyed by the editor URL they go back to.
 * In sessionStorage so that filtering, paging, a reload or a detour to write a
 * content keep them. The editor removes the ones it added and, once the tour is
 * saved or cancelled, the whole entry (`useTourDraft` in `TourForm.tsx`).
 */

import { createSessionStore } from '@/lib/session-store'

export const stopSelection = createSessionStore<string[]>((stored) =>
  Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : [],
)
