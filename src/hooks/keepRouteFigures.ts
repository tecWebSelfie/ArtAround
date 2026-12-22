import type { CollectionBeforeChangeHook } from 'payload'
import { asId } from '@/access/museumRoles'
import type { Tour } from '@/payload-types'

/**
 * Tours: keeps the route figures (`durationMinutes`, `distanceMeters`,
 * `wheelchairAccessible`) true to the stops they were measured on. The tour
 * editor doesn't show them, so nothing else updates them when stops change.
 *
 * - Changed stops drop the figures the same save doesn't set anew: a tour cut
 *   to three stops kept the time and metres of the eleven it had. The tour
 *   page then shows the reading time, and no distance. A stop the tour didn't
 *   have also drops the step-free badge: nobody checked the way to it.
 * - A visit copy (`visitCopyOf`) made of the original's stops stays step-free
 *   like the original, so it too opens on the wheelchair route
 *   (`tourFirstStopPath`); with the whole route it keeps its figures as well.
 */
export const keepRouteFigures: CollectionBeforeChangeHook<Tour> = async ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  if (!data.contents) return data
  const stops = data.contents.map(asId)
  if (operation === 'create') {
    const copyOf = data.visitCopyOf && asId(data.visitCopyOf)
    if (!copyOf) return data
    const source = await req.payload
      .findByID({
        collection: 'tours',
        id: copyOf,
        select: {
          contents: true,
          durationMinutes: true,
          distanceMeters: true,
          wheelchairAccessible: true,
        },
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)
    const before = (source?.contents ?? []).map(asId)
    if (!source || !stops.every((stop) => before.includes(stop))) return data
    if (source.wheelchairAccessible) data.wheelchairAccessible = true
    if (stops.join() === before.join()) {
      data.durationMinutes ??= source.durationMinutes
      data.distanceMeters ??= source.distanceMeters
    }
    return data
  }

  const before = (originalDoc?.contents ?? []).map(asId)
  if (stops.join() === before.join()) return data
  // A form that sends every field sends the old figure back: same as not set.
  // The seed (no user) means the figure it writes.
  const stale = (key: 'durationMinutes' | 'distanceMeters' | 'wheelchairAccessible') =>
    data[key] === undefined || (req.user && data[key] === originalDoc?.[key])
  // The order changes the walk, not the time spent in front of the works.
  const sorted = (ids: (string | null)[]) =>
    ids
      .map(String)
      .toSorted((a, b) => a.localeCompare(b))
      .join()
  const sameStops = sorted(stops) === sorted(before)
  if (stale('distanceMeters')) data.distanceMeters = null
  if (!sameStops && stale('durationMinutes')) data.durationMinutes = null
  if (stops.some((stop) => !before.includes(stop)) && stale('wheelchairAccessible')) {
    data.wheelchairAccessible = false
  }
  return data
}
