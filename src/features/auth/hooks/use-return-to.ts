'use client'

/**
 * Auth: where to send the visitor after sign-in (`?next=`, same-site paths only, no
 * open redirect). Used by `LoginForm` and `SignupForm`.
 */

import type { Route } from 'next'
import { useParams, useSearchParams } from 'next/navigation'
import { sameSitePath } from '@/lib/same-site-path'

/**
 * Where the auth forms send the visitor once signed in. Pages that need a
 * session (`requireUser`) and the NavBar's "Sign in" link pass the page they
 * came from as `?next=`; the forms forward it on their cross-links so it
 * survives a detour from sign-in to sign-up.
 *
 * Only same-site paths are honoured (`sameSitePath`, which also sees through
 * the tabs and line breaks browsers drop), so `?next=` can't be used as an
 * open redirect; anything else falls back to the navigator.
 */
export function useReturnTo() {
  const { lng } = useParams<{ lng: string }>()
  const next = sameSitePath(useSearchParams().get('next'))
  return {
    /** Destination after a successful sign-in or sign-up. */
    returnTo: (next ?? `/${lng}/navigator`) as Route,
    /** Query string to append to the other auth page, keeping the destination. */
    nextQuery: next ? `?next=${encodeURIComponent(next)}` : '',
  }
}
