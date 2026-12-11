'use client'

/**
 * "Up" navigation for deep pages that never re-enters a museum map. Shared by
 * the shell's `BackButton` and the map's own X in `NavigationHeader`
 * (tour-navigation); depends on `parseNavigationPathname` to recognise map URLs.
 */

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import type { MouseEvent } from 'react'
import { parseNavigationPathname } from '@/features/tour-navigation/lib/tour-navigation'

/**
 * "Up" navigation that follows the tab's history without ever re-entering a
 * museum map: shared by `BackButton` (a deep page's Back) and the map's own X
 * (`NavigationHeader`).
 *
 * A map is left on purpose, with its X. Its URLs pile up in the history (one
 * per stop, modal or position), so a plain `history.back()` from the page the
 * X opened went straight into the map again, and X and Back looped with no
 * way to reach the navigator or the marketplace. Instead, both walk back to
 * the nearest earlier page of the app that is neither a map nor the current
 * page (where the visitor really came from, keeping its scroll and state).
 */

type HistoryEntry = { key: string; index: number; url: string | null }
type NavigationApi = {
  currentEntry: HistoryEntry | null
  entries(): HistoryEntry[]
  traverseTo(key: string): { committed?: Promise<unknown>; finished?: Promise<unknown> }
}

/**
 * The Navigation API, where the browser has it. It lists only this app's
 * (same-origin) entries, so a visitor who arrived from a QR code, a shared
 * link or another site has none before the landing page.
 */
function navigationApi() {
  const navigation = (window as { navigation?: Partial<NavigationApi> }).navigation
  return navigation?.entries && navigation.traverseTo ? (navigation as NavigationApi) : null
}

/** A museum map (free visit or a tour stop, modals included), not a tour's start page. */
function isMapUrl(url: string) {
  const place = parseNavigationPathname(new URL(url).pathname)
  return place !== null && (place.tourId === null || place.step !== null)
}

type UpStep =
  /** Back to that earlier entry of the app. */
  | { kind: 'traverse'; key: string; navigation: NavigationApi }
  /**
   * Follow the link. `replace` when earlier entries exist but are all maps
   * (or this page): pushing would leave the map right behind the new page,
   * whose own Back would then return to it.
   */
  | { kind: 'link'; replace: boolean }

function upStep(): UpStep {
  const navigation = navigationApi()
  const current = navigation?.currentEntry
  if (!navigation || !current) return { kind: 'link', replace: false }
  const earlier = navigation.entries().slice(0, current.index).reverse()
  const target = earlier.find(({ url }) => url && url !== current.url && !isMapUrl(url))
  if (target) return { kind: 'traverse', key: target.key, navigation }
  return { kind: 'link', replace: earlier.length > 0 }
}

/**
 * The `onClick` for a real link to `href` (the page's parent, which a new
 * tab, a crawler or a browser without the Navigation API still follow): a
 * plain click walks back as described above, else opens `href`.
 */
export function useUpNavigation(href: Route) {
  const router = useRouter()
  return (event: MouseEvent<HTMLAnchorElement>) => {
    // Modified clicks keep the link's own behavior (new tab, new window).
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return
    const step = upStep()
    if (step.kind === 'link') {
      if (!step.replace) return
      event.preventDefault()
      router.replace(href)
      return
    }
    event.preventDefault()
    // Next's router restores the entry on the resulting popstate, as for the
    // browser's Back. An interrupted traversal (another click) only rejects.
    const { committed, finished } = step.navigation.traverseTo(step.key)
    committed?.catch(() => {})
    finished?.catch(() => {})
  }
}
