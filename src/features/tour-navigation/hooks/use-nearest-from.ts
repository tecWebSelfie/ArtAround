'use client'

import type { Vec3 } from 'navcat'
import { useState } from 'react'

/**
 * Where "nearest" is measured from (the toilets, the shop, the exit): the
 * visitor's live position (`useRouteGuidance`) as it was when they chose
 * the journey (`journey`: the confirmed position and the destination), not
 * only their confirmed position, which they may have walked far from. Held
 * while the journey lasts, so walking towards one exit never swaps it for
 * another (and the map doesn't search the routes again on every fix). Null
 * until there is a position: then the map measures from the confirmed one.
 */
export function useNearestFrom(journey: string, position: Vec3 | null) {
  const [held, setHeld] = useState({ journey, from: position })
  // Adjusted during render (React's pattern for state derived from changing
  // inputs): a new journey takes the position at once; one still without a
  // position takes the first that comes.
  if (held.journey !== journey || (!held.from && position)) {
    setHeld({ journey, from: position })
    return position
  }
  return held.from
}
