'use client'

/**
 * Hook that makes the browser/phone Back button close an open Mantine overlay
 * instead of leaving the page (app shell). Used by `ShareButton` in the QR
 * feature. Relies on a marker pushed in the history state: see the body for why
 * the URL is never changed.
 */

import { useEffect, useRef } from 'react'

/** Key of the history state that marks an entry pushed by an open overlay. */
const STATE_KEY = '__closeOnBack'

/**
 * Per-page-load random part of the entry markers: a reload resets `opens`, so
 * the random part keeps a new load's markers apart from the ones a previous
 * load left in the history. (`crypto.randomUUID()` is not used: it is missing
 * outside secure contexts, e.g. `pnpm dev` over http on a LAN address.)
 */
const LOAD = Math.random().toString(36).slice(2)
let opens = 0

/**
 * Back closes an open overlay (a Mantine `Modal` or `Drawer`) instead of
 * leaving the page: the gesture visitors reach for first on phones (Android's
 * Back, iOS's edge swipe, the browser's button).
 *
 * While `opened`, the overlay owns one history entry, pushed on open at the
 * same URL (no `url` argument: Next's patched `pushState` copies its router
 * state into it, so the router sees no navigation). Back pops that entry and
 * `close` runs; the page is still the one below, and the next Back leaves as
 * usual. Closed any other way (its X, Escape, the overlay, a button), the
 * entry is taken back with `history.back()`, so no dead step is left in the
 * history. If something navigated meanwhile (a link inside the overlay,
 * `router.push`), the current entry is no longer the overlay's and history is
 * left alone.
 *
 * The entry's marker is a fresh nonce per push (load id + counter), not something stable like
 * `useId()` (identical on every page load): a reload keeps the old entry's
 * state, so with a stable marker Back after "open, reload, open again" would
 * land on that stale entry, take it for the overlay's own and not close.
 */
export function useCloseOnBack(opened: boolean, close: () => void) {
  // The latest `close`, without re-pushing an entry when its identity changes.
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })

  useEffect(() => {
    if (!opened) return
    // Unique to this open, so an entry left over from before a reload never matches.
    const marker = `${LOAD}:${++opens}`
    const isOurs = () =>
      (window.history.state as Record<string, unknown> | null)?.[STATE_KEY] === marker
    window.history.pushState({ [STATE_KEY]: marker }, '')
    let poppedByBack = false
    const onPopState = () => {
      if (isOurs()) return
      poppedByBack = true
      closeRef.current()
    }
    window.addEventListener('popstate', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      // Closed by other means while still on the overlay's entry: drop it.
      if (!poppedByBack && isOurs()) window.history.back()
    }
  }, [opened])
}
