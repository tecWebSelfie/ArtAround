'use client'

import { sceneRegistry } from '@pascal-app/core'
import { useEffect, useState } from 'react'
import type { Mesh, Object3D } from 'three'

/** How often a route still missing an end looks for new scene objects, in ms. */
const POLL_MS = 250

/**
 * What a route can be resolved from: the registered objects, and how many of
 * them have a mesh. An object registers when it mounts and may get its mesh
 * later (Pascal builds geometry frame by frame, models load); until then it
 * has no bounds, so no point on the map, and no further registration would
 * say when it does.
 */
function sceneRevision() {
  let drawn = 0
  for (const object of sceneRegistry.nodes.values()) {
    if (hasMesh(object)) drawn += 1
  }
  return `${sceneRegistry.revision}:${drawn}`
}

/** Stops at the first mesh found: most objects have one near the top. */
const hasMesh = (object: Object3D): boolean =>
  Boolean((object as Partial<Mesh>).geometry?.attributes.position?.count) ||
  object.children.some(hasMesh)

/**
 * A value that moves when Pascal's scene registry changes or one of its
 * objects gets its mesh, while `watching`: the museum map resolves its route
 * again then (`MuseumMap`).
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
  const [revision, setRevision] = useState(sceneRevision)
  useEffect(() => {
    if (!watching) return
    const check = () => setRevision(sceneRevision())
    check()
    const timer = window.setInterval(check, POLL_MS)
    return () => window.clearInterval(timer)
  }, [watching])
  return revision
}
