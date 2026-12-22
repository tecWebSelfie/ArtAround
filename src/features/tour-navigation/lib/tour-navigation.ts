/**
 * Tour navigation: catalog types, cursor parsing and `NavigationScope`, the shared
 * vocabulary of the museum navigation route tree (pathnames, modal and scanner
 * URLs). Imports Pascal types: client code that only needs URLs uses `tour-routes.ts`.
 */

import type { Content, Museum, Object as MuseumObject, Tour } from '@/payload-types'
import { ItemNode, validateBuildJson } from '@pascal-app/core'
import type { Route } from 'next'
import { readingAge } from '@/features/plan-visit/lib/reading-profile'
import { museumNavigationPath, tourNavigationPath } from './tour-routes'

/** URL and Payload/Pascal adapters shared across the tour navigation route tree. */
export type NavigationCatalogObject = Pick<MuseumObject, 'id' | 'name'> & {
  contents: NavigationCatalogContent[]
  /** Small upload derivative for the nearby-work recognition chooser. */
  thumbnail?: string | null
  /**
   * The work's author and movement (`subjects`, from Wikidata), for the
   * "who's the author?" and "what style is it?" commands. Optional: catalogs
   * built before them, and stories, have none.
   */
  creators?: { id: string; name: string }[]
  movements?: { id: string; name: string }[]
}

/**
 * Content summary for navigation search and nearby suggestions. `locked` is
 * decided on the server (paid and the body withheld from this visitor, see
 * `isLocked`); the body itself never reaches the client. Both fields are
 * optional so summaries built without viewer access read as free.
 */
export type NavigationCatalogContent = Pick<Content, 'id' | 'title'> & {
  price?: number | null
  locked?: boolean
}

/** The cursor counts completed contents; count itself represents a finished tour. */
export function tourStepIndex(value: string, count: number): number | null {
  if (!/^\d+$/.test(value)) return null
  const step = Number(value)
  return Number.isSafeInteger(step) && step <= count ? step : null
}

// The pure URL builders live in `tour-routes` (no Pascal import); re-exported
// here so the navigation tree keeps one import site.
export {
  museumNavigationPath,
  tourCopyPath,
  tourEditPath,
  tourNavigationPath,
  tourStartPath,
} from './tour-routes'

/** A tour's museum id, whether its `museum` relationship is populated or not. */
export function tourMuseumId(tour: Pick<Tour, 'museum'>) {
  return typeof tour.museum === 'string' ? tour.museum : tour.museum.id
}

/**
 * The tour map at its first stop, as Start Tour opens it. A tour that shows
 * the "Step-free route" badge (`wheelchairAccessible`) starts on the
 * wheelchair route (`mobility=wheelchair`: lifts, never stairs), so the route
 * matches what the tour promised; the visitor can switch it off from the
 * map's wheelchair toggle. A museum without a wheelchair mesh keeps the
 * walking mesh anyway (`use-navigation-page.ts`), so the flag is safe.
 */
export function tourFirstStopPath(
  lng: string,
  tour: Pick<Tour, 'id' | 'museum' | 'wheelchairAccessible'>,
) {
  const path = tourNavigationPath(lng, tourMuseumId(tour), tour.id, 0)
  return tour.wheelchairAccessible ? withNavigationPosition(path, { mobility: 'wheelchair' }) : path
}

/**
 * Where a navigation pathname stands: the museum, and the tour and raw cursor
 * when it is a tour URL (the cursor is validated by `tourStepIndex` against the
 * tour). `null` outside the museum navigation tree. Interceptors use it on the
 * `Next-Url` header to send a canonical object/content URL into the map the
 * visitor came from.
 */
export function parseNavigationPathname(pathname: string) {
  const match =
    /^\/([^/]+)\/museum\/([^/]+)\/navigation(?:\/tour\/([^/]+)(?:\/([^/]+))?)?(?:\/|$)/.exec(
      pathname,
    )
  if (!match) return null
  const [, lng, museumId, tourId, step] = match
  // Both are mandatory groups of the pattern; the check narrows their type.
  if (!lng || !museumId) return null
  return { lng, museumId, tourId: tourId ?? null, step: step ?? null }
}

/**
 * Which navigation the map is showing. A tour carries its ordered contents and
 * the cursor; free navigation only knows its museum. Every "where am I" path
 * (modal close, commands, scanner, object actions) derives from this.
 */
export type NavigationScope =
  | { kind: 'tour'; tour: Pick<Tour, 'id' | 'contents' | 'museum'>; step: number }
  | { kind: 'free'; museumId: string }

/** The map URL of the current navigation, without modal or search state. */
export function navigationBasePath(lng: string, scope: NavigationScope) {
  return scope.kind === 'tour'
    ? tourNavigationPath(lng, tourMuseumId(scope.tour), scope.tour.id, scope.step)
    : museumNavigationPath(lng, scope.museumId)
}

/** Where a content opens over the current map (the tour's next stop opens `/open`). */
export function navigationContentPath(lng: string, scope: NavigationScope, contentId: string) {
  return scope.kind === 'tour'
    ? tourContentPath(lng, scope.tour, scope.step, contentId)
    : (`${museumNavigationPath(lng, scope.museumId)}/content/${contentId}` as const)
}

/**
 * The one rule for "this object/content over the current map": interceptors
 * (`intercept.ts`), the scanner and in-text links all build their in-map URL
 * here, never the canonical `/[lng]/{kind}/ID` (see docs/tour-navigation.md
 * on the museum details `@object` interceptor).
 */
export function navigationDetailPath(
  lng: string,
  scope: NavigationScope,
  kind: 'content' | 'object',
  id: string,
) {
  return kind === 'content'
    ? navigationContentPath(lng, scope, id)
    : (`${navigationBasePath(lng, scope)}/object/${id}` as const)
}

/**
 * Keys that describe where the visitor stands or where they are heading, plus
 * `audience=children` (a family visit): carried across every navigation URL
 * so each content opens in its children's version (`ContentVersion`).
 */
export type NavigationKey = 'at' | 'to' | 'mobility' | 'service' | 'exit' | 'audience' | 'age'

type NavigationSearch = Partial<Record<NavigationKey, string | string[]>>

/**
 * Destination keys are mutually exclusive: the URL carries at most one target,
 * so choosing a service or an exit replaces an object `to` (and vice versa).
 */
export const DESTINATION_KEYS: NavigationKey[] = ['to', 'service', 'exit']

const NAVIGATION_KEYS: NavigationKey[] = [
  'at',
  'to',
  'mobility',
  'service',
  'exit',
  'audience',
  'age',
]

/** Whether a navigation parameter holds a value its route can use. */
function isValidNavigationValue(key: NavigationKey, value: string) {
  if (key === 'mobility') return value === 'wheelchair'
  if (key === 'audience') return value === 'children'
  if (key === 'age') return readingAge(value) !== undefined
  return true
}

/** Carry shareable navigation state between canonical and contextual routes. */
export function withNavigationPosition(path: string, search: string | NavigationSearch) {
  const input = typeof search === 'string' ? new URLSearchParams(search) : search
  const output = new URLSearchParams()
  for (const key of NAVIGATION_KEYS) {
    const value = input instanceof URLSearchParams ? input.get(key) : input[key]
    if (typeof value === 'string' && value && isValidNavigationValue(key, value)) {
      output.set(key, value)
    }
  }
  return `${path}${output.size ? `?${output}` : ''}` as Route
}

/** Change one shareable position field while preserving the other URL state. */
export function withNavigationValue(
  path: string,
  search: string,
  key: NavigationKey,
  value: string | null,
) {
  const params = new URLSearchParams(search)
  if (value) params.set(key, value)
  else params.delete(key)
  if (DESTINATION_KEYS.includes(key)) {
    for (const other of DESTINATION_KEYS) if (other !== key) params.delete(other)
  }
  return withNavigationPosition(path, params.toString())
}

/**
 * Where the visitor asked to go. Objects come from the map's Payload IDs;
 * `service` / `exit` accept either a marker node id or a service type / the
 * literal `nearest`, which the map resolves to the closest placed marker.
 */
export type NavigationDestination =
  | { kind: 'object'; id: string }
  | { kind: 'service'; target: string }
  | { kind: 'exit'; target: string }

/** The single destination encoded in the URL, if the visitor chose one. */
export function navigationDestination(search: URLSearchParams): NavigationDestination | null {
  const to = search.get('to')
  if (to) return { kind: 'object', id: to }
  const service = search.get('service')
  if (service) return { kind: 'service', target: service }
  const exit = search.get('exit')
  if (exit) return { kind: 'exit', target: exit }
  return null
}

/** Shared by content links and intercepted canonical content routes. */
export function tourContentPath(
  lng: string,
  tour: Pick<Tour, 'id' | 'contents' | 'museum'>,
  step: number,
  contentId: string,
) {
  const next = tour.contents[step]
  const nextId = typeof next === 'string' ? next : next?.id
  const base = tourNavigationPath(lng, tourMuseumId(tour), tour.id, step)
  return nextId === contentId
    ? (`${base}/open` as const)
    : (`${base}/content/${contentId}` as const)
}

/** Catalog placement preserves the Payload object ID in the asset. */
export function museumObjectId(node: unknown): string | null {
  const result = ItemNode.safeParse(node)
  return result.success && result.data.asset.category === 'museum-objects'
    ? result.data.asset.id
    : null
}

/**
 * Payload object IDs placed on a parsed museum map: the single rule for which
 * objects visitors can reach (catalog, Locate action, unavailable stops).
 */
export function placedObjectIds(map: { nodes: Record<string, unknown> } | null | undefined) {
  const ids = new Set<string>()
  for (const node of Object.values(map?.nodes ?? {})) {
    const id = museumObjectId(node)
    if (id) ids.add(id)
  }
  return ids
}

/**
 * The placed object ids of the museum's map, or `null` when it has no usable
 * map (then nothing counts as unavailable: see `visitableTour`). Shared by the
 * navigation reads and by the stored visitable-stop count
 * (`src/features/tour-navigation/lib/visitable-stops.ts`), so both judge placement the same way.
 */
export function museumPlacedObjects(museum: Pick<Museum, 'map'>) {
  const parsed = validateBuildJson(museum.map).parsed
  return parsed ? placedObjectIds(parsed) : null
}

export function contentObjectId(content: Pick<Content, 'objects'>): string | null {
  const object = content.objects?.docs?.[0]
  return typeof object === 'string' ? object : (object?.id ?? null)
}

/**
 * The object a tour stop leads to: the catalog object that lists the content
 * (`objects.contents`, the authored relation), else the content's own first
 * object. `null` for a stop that arrived unpopulated (deleted or unreadable).
 */
export function stopObjectId(
  content: Tour['contents'][number] | undefined,
  catalog: readonly NavigationCatalogObject[],
): string | null {
  if (!content || typeof content === 'string') return null
  return (
    catalog.find((object) => object.contents.some((entry) => entry.id === content.id))?.id ??
    contentObjectId(content)
  )
}

/**
 * Stops the visitor can no longer visit: the content is gone (unpopulated),
 * is about no object, or its object is not placed on the museum map any more.
 * The tour keeps them (its author decides, and the editor flags them);
 * navigation never shows them: `visitableTour` drops them where its data is
 * built. Returned as indexes into `contents`.
 */
export function unavailableStops(
  contents: Tour['contents'],
  catalog: readonly NavigationCatalogObject[],
  placedObjectIds: ReadonlySet<string>,
): Set<number> {
  const skipped = new Set<number>()
  contents.forEach((content, index) => {
    const objectId = stopObjectId(content, catalog)
    if (!objectId || !placedObjectIds.has(objectId)) skipped.add(index)
  })
  return skipped
}

/**
 * The tour as a visitor navigates it: only the stops that can be visited, in
 * their order. This is the ONE place the product rule "an unavailable stop is
 * never shown during navigation" is applied, where the navigation data is
 * built (`src/features/tour-navigation/lib/navigation-tour.server.ts`): the cursor in the URL, the
 * session's quiz hand-off, group sync and every count then index the same
 * filtered list, so a host and a guest (who read the same stops) agree on
 * what "step 3" is, and nothing downstream needs skip logic.
 *
 * `placed` is `null` when the museum has no usable map at all: that is its
 * own state ("Map not available"), so placement can't be judged and only the
 * stops whose content is gone (unpopulated) are dropped. Paid locked stops are
 * visitable (only their body is withheld), so they stay.
 */
export function visitableTour<T extends { contents: Tour['contents'] }>(
  tour: T,
  catalog: readonly NavigationCatalogObject[],
  placed: ReadonlySet<string> | null,
): T {
  const unavailable = placed
    ? unavailableStops(tour.contents, catalog, placed)
    : new Set(
        tour.contents.flatMap((content, index) => (typeof content === 'string' ? [index] : [])),
      )
  return unavailable.size === 0
    ? tour
    : { ...tour, contents: tour.contents.filter((_, index) => !unavailable.has(index)) }
}

/**
 * Quiz routes live beside, not inside, the navigation tree (no map). `from` is
 * the tour cursor the visitor left, so the quiz can warn about unvisited stops
 * and "back to the map" returns to the same step; `at`/`mobility` ride along.
 * The alternative destination (`to`) is dropped: the quiz ends that excursion.
 */
export function tourQuizPath(lng: string, tourId: string, from: number, search: string) {
  const params = new URLSearchParams(search)
  params.delete('to')
  const path = withNavigationPosition(`/${lng}/tour/${tourId}/quiz`, params.toString())
  return `${path}${path.includes('?') ? '&' : '?'}from=${from}` as Route
}

export function tourQuizResultPath(lng: string, tourId: string, token: string) {
  return `/${lng}/tour/${tourId}/quiz/result/${encodeURIComponent(token)}` as Route
}

/** Quiz question IDs are never populated on tours (`maxDepth: 0`), so a count is all we read. */
export function tourHasQuiz(tour: Pick<Tour, 'quiz'>) {
  return Boolean(tour.quiz?.questions?.length)
}

/**
 * The QR scanner's own page for a navigation map: `/[lng]/scan` remembers in
 * `from` the map URL to come back to (position kept), where a scanned
 * object or content opens as the map's modal (see `QrScanPage`).
 */
export function navigationScanPath(lng: string, mapHref: string) {
  return `/${lng}/scan?${new URLSearchParams({ from: mapHref })}` as Route
}
