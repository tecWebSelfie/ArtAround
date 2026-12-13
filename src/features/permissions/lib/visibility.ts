/**
 * Permissions: public/private visibility of tours and contents. Defines the
 * `visibility` options, the group-visit cookie token (signed with the LiveKit
 * secret), and the `read` access functions and `LISTED_TOURS` filter used by the
 * `Tours`/`Contents` collections and every list. Guide: docs/permissions-and-editing.md.
 */
import { asId, isSuperAdmin } from '@/access/museumRoles'
import { jwtVerify, SignJWT } from 'jose'
import { createSecretKey } from 'node:crypto'
import type { Access, PayloadRequest, Where } from 'payload'
import { parseCookies } from 'payload/shared'
import { cache } from 'react'

/**
 * Public and private contents and tours (requirement 8 of
 * `docs/plan/requisiti-18-33.md`). A teacher prepares a class visit with
 * contents nobody else should find: private documents are left out of every
 * read — search, marketplace, object lists, the planner — except for
 *
 * - their author (and super admins);
 * - the guests of a group visit of a tour, who hold the group cookie: a
 *   short-lived token, signed by the server with the LiveKit secret when they
 *   joined the room (`/api/rooms/token`), naming the room's tour. It lets them
 *   read that tour and the contents the tour's author may share: public ones
 *   and the author's own private ones. A private content of someone else that
 *   the tour merely lists stays locked, whatever the tour says.
 *
 * The access functions return query constraints, so every Local API, REST
 * and page read applies the same rule.
 */

export const VISIBILITY_OPTIONS = [
  { label: 'Public', value: 'public' },
  { label: 'Private', value: 'private' },
] as const

export type Visibility = (typeof VISIBILITY_OPTIONS)[number]['value']

/** Cookie with the signed group-visit token (`signGroupTourToken`). */
export const GROUP_TOUR_COOKIE = 'aa-group-tour'
/** A class visit lasts a morning: the token ends with it. */
export const GROUP_TOUR_TOKEN_HOURS = 4

const secret = () => {
  const value = process.env.LIVEKIT_API_SECRET
  return value ? createSecretKey(Buffer.from(value, 'utf8')) : null
}

/** The token a group guest receives on joining a room of `tourId`. */
export async function signGroupTourToken(tourId: string, room: string) {
  const key = secret()
  if (!key) return null
  return new SignJWT({ tourId, room })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${GROUP_TOUR_TOKEN_HOURS}h`)
    .setSubject('group-tour')
    .sign(key)
}

/** The tour a valid, unexpired group token names; null otherwise. */
export async function verifyGroupTourToken(token: string | undefined | null) {
  const key = secret()
  if (!token || !key) return null
  try {
    const { payload } = await jwtVerify(token, key, { subject: 'group-tour' })
    return typeof payload.tourId === 'string' ? payload.tourId : null
  } catch {
    return null
  }
}

const COOKIE_CACHE = 'groupTourId'
const CONTENTS_CACHE = 'groupTourContentIds'

/**
 * Local API `context` flag: read as the visitor's own session, ignoring the
 * group cookie. The cookie only lets guests FOLLOW a room's tour; actions that
 * would let the cookie holder lead (opening a room: `POST /api/rooms`) set it,
 * so the cookie alone never grants them anything.
 */
export const IGNORE_GROUP_COOKIE = 'ignoreGroupCookie'

/**
 * The group cookie of the request. REST requests carry it in `req.headers`;
 * Local API reads made by a page or route handler for its visitor
 * (`asViewer`, `resolveLocalized`) get a request with empty headers, so the
 * cookie comes from the Next request being rendered. Outside one (scripts,
 * jobs) `cookies()` throws: no visitor, no cookie.
 */
async function groupCookie(req: PayloadRequest): Promise<string | null> {
  const fromHeaders = req.headers ? parseCookies(req.headers).get(GROUP_TOUR_COOKIE) : undefined
  // A REST or GraphQL request's own headers are the whole truth.
  if (fromHeaders || req.payloadAPI !== 'local') return fromHeaders ?? null
  try {
    const { cookies } = await import('next/headers')
    return (await cookies()).get(GROUP_TOUR_COOKIE)?.value ?? null
  } catch (error) {
    // Next's own signals (a static prerender bailing out to dynamic) must go through.
    const { unstable_rethrow } = await import('next/navigation')
    unstable_rethrow(error)
    return null
  }
}

/**
 * The token's signature checked once per page render: every Local API read of
 * a page builds its own request, so `req.context` alone would verify it again
 * for each one. Outside a React render `cache` simply doesn't memoize.
 */
const verifyOnce = cache(verifyGroupTourToken)

/** The tour of the request's group cookie, verified once per request. */
function groupTourOf(req: PayloadRequest): Promise<string | null> {
  if (req.context[IGNORE_GROUP_COOKIE]) return Promise.resolve(null)
  const cached = req.context[COOKIE_CACHE] as Promise<string | null> | undefined
  if (cached) return cached
  const pending = groupCookie(req).then(verifyOnce)
  req.context[COOKIE_CACHE] = pending
  return pending
}

/**
 * The contents the group cookie's tour may unlock, read once per request: a
 * page runs `contents.read` for every find, count and join it makes. Only
 * what the tour's author may share: contents that are public or authored by
 * the tour's author. A tour can list another user's private content (the
 * save guard only refuses private stops in public tours), so unlocking every
 * listed id would let anyone with the cookie read it.
 */
function groupTourContentIds(req: PayloadRequest, tourId: string): Promise<string[]> {
  const cached = req.context[CONTENTS_CACHE] as Promise<string[]> | undefined
  if (cached) return cached
  const pending = req.payload
    .findByID({
      collection: 'tours',
      id: tourId,
      depth: 0,
      select: { contents: true, author: true },
      overrideAccess: true,
      req,
    })
    .then(async (tour) => {
      const listed = (tour.contents ?? []).map(asId).filter((id): id is string => Boolean(id))
      const author = asId(tour.author)
      if (!listed.length || !author) return []
      const { docs } = await req.payload.find({
        collection: 'contents',
        where: {
          and: [
            { id: { in: listed } },
            { or: [{ visibility: { not_equals: 'private' } }, { author: { equals: author } }] },
          ],
        },
        depth: 0,
        select: {},
        pagination: false,
        overrideAccess: true,
        req,
      })
      return docs.map((doc) => String(doc.id))
    })
    .catch(() => [])
  req.context[CONTENTS_CACHE] = pending
  return pending
}

/**
 * Read access for a collection with `visibility`: public documents, the
 * caller's own, and what the group cookie unlocks (`groupWhere`).
 */
const readVisible =
  (groupWhere: (req: PayloadRequest, tourId: string) => Promise<Where | null>): Access =>
  async ({ req }) => {
    if (isSuperAdmin(req)) return true
    const or: Where[] = [{ visibility: { not_equals: 'private' } }]
    if (req.user) or.push({ author: { equals: req.user.id } })
    const tourId = await groupTourOf(req)
    const group = tourId ? await groupWhere(req, tourId) : null
    if (group) or.push(group)
    return { or }
  }

/** `tours.read`: public tours, own tours, and the tour of the group cookie. */
export const readTours = readVisible(async (_req, tourId) => ({ id: { equals: tourId } }))

/** `contents.read`: public contents, own contents, and the contents of the group cookie's tour. */
export const readContents = readVisible(async (req, tourId) => {
  const ids = await groupTourContentIds(req, tourId)
  return ids.length ? { id: { in: ids } } : null
})

/**
 * Tours that lists show. Tours with no visitable stop are left out (below). Two kinds of tour belong to one visitor and are saved
 * as tours only so that a group can follow them by link: a visit planned for
 * them ("Plan my visit", `generation.generated`) and their own copy of a tour
 * for a visit (`visitCopyOf`, "Edit" on a start page). Every list of tours (the
 * museum page, a work's or a content's tours, search, the map's Spotlight)
 * leaves them out with this one rule, as a query and as a predicate. Page
 * queries apply it through `findListedTours` (`src/features/tours/lib/listed-tours.ts`).
 */
export const LISTED_TOURS: Where = {
  'generation.generated': { not_equals: true },
  // Payload's `exists: false` on a relationship also matches a stored null.
  visitCopyOf: { exists: false },
  // A tour with no visitable stop is never offered (`visitableStops`, kept by
  // src/features/tour-navigation/lib/visitable-stops.ts). A tour that has no stored count yet (saved
  // before the field, not backfilled) stays listed: failing open keeps a
  // database that has not run the backfill from emptying every list.
  or: [{ visitableStops: { exists: false } }, { visitableStops: { greater_than: 0 } }],
}
// The same rule as a predicate, defined with the stop minimum it also
// drives (`src/features/tour-navigation/lib/tour-stops.ts`, client-safe, unlike this module).
export { isPersonalTour } from '@/features/tour-navigation/lib/tour-stops'
