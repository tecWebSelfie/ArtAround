'use client'

/**
 * Starts a detail page (tour, content, museum, work) at its top when the
 * visitor arrives by a link (feature: app shell). Mounted by those pages'
 * layouts, so it runs once per arrival, not when a modal opens over the page
 * (the museum page's `@object` slot keeps the museum layout mounted).
 *
 * Why: Next.js keeps the scroll position on a link navigation while the new
 * page is visible in the viewport (`<Link scroll>`: "maintain scroll
 * position"). A detail page starts right under the header, so it always
 * counts as visible: from a navigator scrolled by 180px, the tour page opened
 * 180px down, its Back link and first stop hidden under the header.
 *
 * Only a push (a link, `router.push`) scrolls. Back/forward ("traverse"), a
 * reload and the first load keep the browser's own restoration, and so does
 * a `replace` (Next.js replaces the history entry after a traverse too). The
 * kind of navigation comes from the Navigation API; a browser without it
 * keeps Next.js's default, as before this component.
 */

import { useLayoutEffect } from 'react'

type NavigationKind = 'push' | 'replace' | 'reload' | 'traverse'

/** The latest same-document navigation's kind, `null` until one happens. */
let lastNavigation: NavigationKind | null = null

type NavigateEventLike = Event & { navigationType?: NavigationKind }

// Registered once per page load, at import time, so the very first link
// navigation after load is already seen.
if (typeof window !== 'undefined' && 'navigation' in window) {
  const navigation = (window as Window & { navigation: EventTarget }).navigation
  navigation.addEventListener('navigate', (event) => {
    lastNavigation = (event as NavigateEventLike).navigationType ?? null
  })
}

export function ScrollToTopOnArrival() {
  useLayoutEffect(() => {
    if (lastNavigation !== 'push') return
    // A link to an anchor (`#stops`) scrolls there instead.
    if (window.location.hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [])
  return null
}
