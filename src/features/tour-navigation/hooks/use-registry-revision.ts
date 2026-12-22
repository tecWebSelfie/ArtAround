'use client'

import { sceneRegistry } from '@pascal-app/core'
import { useEffect, useState } from 'react'

/** How often a route still missing an end looks for new scene objects, in ms. */
const POLL_MS = 250

/**
 * A counter that moves when Pascal's scene registry changes, while
 * `watching`: the museum map resolves its route again then (`MuseumMap`).
 *
 * The entrance and service markers draw through renderers Pascal loads
 * lazily, and they don't hold the scene's "ready" back (they leave no build
 * work), so on a slow load the map was ready, and resolved its route, before
 * the entrance named by `at` had registered: the route had no start, the
 * strip asked "Where are you starting from?" and picking that same entrance
 * changed nothing (more often with the 2D plan, which pauses the 3D map once
 * ready). The registry has no subscription, only a revision number, so it is
 * read on a short interval, and only while the route is still missing an end.
 */
export function useRegistryRevision(watching: boolean) {
  const [revision, setRevision] = useState(() => sceneRegistry.revision)
  useEffect(() => {
    if (!watching) return
    const check = () => setRevision(sceneRegistry.revision)
    check()
    const timer = window.setInterval(check, POLL_MS)
    return () => window.clearInterval(timer)
  }, [watching])
  return revision
}
