/**
 * Where the navigation map's route starts, and whether that start is the
 * visitor's confirmed position or only a guess (docs/tour-navigation.md →
 * Two positions; DESIGN.md → Guessed start).
 *
 * - `at` is the confirmed position: a work (its point on the map), a service
 *   or exit the visitor reached, or one of the museum's entrances (its
 *   marker's node id), so a visitor at a museum with several entrances can
 *   say which one.
 * - Without it, a route to a destination is previewed from an entrance: a
 *   guess, drawn as such, never written back to the URL. At the start of a
 *   tour that is the tour's own entrance (`preferredEntranceId`, the one its
 *   progress bar starts from); otherwise the entrance nearest the destination
 *   (a visitor mid-tour or heading elsewhere is likelier near it).
 * - Without it and without a destination (a free visit) there is no basis
 *   for a guess, so there is no start: the map draws no avatar until the
 *   visitor says where they are.
 *
 * Pure (points in, start out), so the rule is tested apart from the 3D
 * scene that resolves the points (`MuseumMap`).
 */

export type RouteStart<P> = {
  start: P | null
  /** `start` is the visitor's confirmed position, not a guessed entrance. */
  confirmed: boolean
  /**
   * The guessed entrance's id, when `start` is a guess: the map's ghost and
   * "Start from …" name the same entrance.
   */
  entranceId?: string
}

export function routeStart<P>({
  at,
  workPoint,
  entrances,
  end,
  distance,
  preferredEntranceId,
}: {
  /** The URL's `at`: a work's id or a marker's node id. */
  at: string | null | undefined
  /** The point of the work (or service, or exit) `at` names, if placed on the map. */
  workPoint: P | null
  /** The placed entrances with their points (null when not resolvable). */
  entrances: readonly { id: string; point: P | null }[]
  /** Where the route goes, if anywhere. */
  end: P | null
  distance: (from: P, to: P) => number
  /** The entrance to preview from instead of the nearest one, when resolvable. */
  preferredEntranceId?: string | null
}): RouteStart<P> {
  if (workPoint) return { start: workPoint, confirmed: true }
  const confirmed = entrances.find((entrance) => entrance.id === at && entrance.point)
  if (confirmed?.point) {
    return { start: confirmed.point, confirmed: true }
  }
  if (!end) return { start: null, confirmed: false }
  const preferred = entrances.find((entrance) => entrance.id === preferredEntranceId)
  if (preferred?.point) {
    return { start: preferred.point, confirmed: false, entranceId: preferred.id }
  }
  const nearest = nearestEntrance(entrances, end, distance)
  return nearest
    ? { start: nearest.point, confirmed: false, entranceId: nearest.id }
    : { start: null, confirmed: false }
}

/**
 * The item `distance` says is closest, or null when there is none. When none
 * is reachable (every distance Infinity), the first: a route from a real
 * entrance, or a service button, still leads somewhere and the route then
 * shows as unavailable. The one "nearest" rule of routes (entrances,
 * services, exits).
 */
export function nearestBy<T>(items: readonly T[], distance: (item: T) => number): T | null {
  let nearest: T | null = items[0] ?? null
  let best = Number.POSITIVE_INFINITY
  for (const item of items) {
    const current = distance(item)
    if (current < best) {
      best = current
      nearest = item
    }
  }
  return nearest
}

/**
 * The resolvable entrance nearest `end`, the guess when nothing else says
 * where a route starts; also the tour's default start entrance
 * (`tourStartEntrance`), so both pick by the same rule.
 */
export function nearestEntrance<P>(
  entrances: readonly { id: string; point: P | null }[],
  end: P,
  distance: (from: P, to: P) => number,
): { id: string; point: P } | null {
  const resolvable = entrances.flatMap(({ id, point }) => (point ? [{ id, point }] : []))
  return nearestBy(resolvable, ({ point }) => distance(point, end))
}
