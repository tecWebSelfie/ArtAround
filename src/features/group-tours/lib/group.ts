/**
 * Group tours: shared rules used by the browser (GroupProvider) and the
 * server (`/api/rooms`). A group is one LiveKit room, found by the code
 * people type or scan (`src/features/group-tours/lib/group-room.ts`). Nothing about the room is stored in
 * Payload: the host's device keeps a secret host key, every device keeps its
 * own membership in localStorage, and live state travels as LiveKit
 * participant attributes:
 *
 *   host  → `path`  where the group is (tour step, open modal, quiz)
 *         → `quiz`  'ended' once the host closes the group quiz
 *   guest → `quizAnswered` / `quizTotal` / `quizDone` (progress, then handed in)
 *
 * Attributes are delivered to people who join late too, so a latecomer
 * lands where the group is without extra messages. They reach every
 * participant, though, so what only the host may see — a guest's quiz result
 * token and "who asked what" (`HOST_ONLY_KEYS`) — goes to the host alone, as
 * a LiveKit data message on `HOST_ONLY_TOPIC` (`src/features/group-tours/lib/host-inbox.ts`).
 */

import { z } from 'zod'

/**
 * A group is entered by its code. The host may choose it as an easy name to
 * remember ("Fenice rossa", the course specification's mnemonic name: the
 * class joins by typing it); otherwise the server draws a random one.
 *
 * Random codes avoid 0/O and 1/I: they are read aloud and typed from a screen.
 */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 6
/** A chosen name, once normalized, is 3 to 30 letters and digits. */
export const ROOM_CODE_MIN_LENGTH = 3
export const ROOM_CODE_MAX_LENGTH = 30
/**
 * Any valid room code: a random one or a normalized chosen name. Letters and
 * digits of any alphabet, so a Greek or Bulgarian class can name its group too.
 */
export const ROOM_CODE_PATTERN = new RegExp(
  `^[\\p{L}\\p{N}]{${ROOM_CODE_MIN_LENGTH},${ROOM_CODE_MAX_LENGTH}}$`,
  'u',
)

/**
 * Codes and group names are typed in any case, with or without spaces,
 * accents and punctuation: "fenice rossa", "Fenice-Rossa" and "FENICEROSSA"
 * are the same room.
 */
export function normalizeRoomCode(input: string) {
  return (
    input
      // NFD splits accents off their letter; only letters and digits are kept.
      .normalize('NFD')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .toUpperCase()
  )
}

/**
 * The name a host gives the group, as typed ("Fenice rossa"). Optional; it
 * must leave at least `ROOM_CODE_MIN_LENGTH` letters or digits once normalized.
 */
export const GroupRoomName = z
  .string()
  .trim()
  .max(ROOM_CODE_MAX_LENGTH)
  .refine((name) => name === '' || ROOM_CODE_PATTERN.test(normalizeRoomCode(name)))

/** The name a visitor shows to the group; the forms and `/api/rooms` validate with the same schema. */
export const GroupName = z.string().trim().min(1).max(30)
export const GroupNameForm = z.object({ name: GroupName })

/**
 * A room's metadata, written by the server when the host opens it and read on
 * both sides: the server checks the host key against its hash, devices show
 * the host's name. `showResults`: the host chose to see each guest's quiz
 * score ("Start with a group").
 */
export const RoomMetadata = z.object({
  tourId: z.string(),
  hostKeyHash: z.string(),
  hostName: z.string().default(''),
  /** The name the host chose for the group, as typed; '' for a random code. */
  groupName: z.string().default(''),
  showResults: z.boolean().default(false),
})
export type RoomMetadata = z.infer<typeof RoomMetadata>

/** Parses a room's metadata; null when it is missing or not ours. */
export function parseRoomMetadata(metadata: string | undefined): RoomMetadata | null {
  try {
    return RoomMetadata.safeParse(JSON.parse(metadata ?? '')).data ?? null
  } catch {
    return null
  }
}

/**
 * A guest's values only the host receives: the quiz result token (the whole
 * credential of the guest's result page) and the reading requests. Every
 * other guest would get them as attributes (N32).
 */
export const HOST_ONLY_KEYS = ['quizToken', 'requests'] as const
/** The data message topic that carries them, guest → host. */
export const HOST_ONLY_TOPIC = 'aa-host-only'

/** Splits saved attributes into the ones for everyone and the ones for the host only. */
export function splitHostOnly(attributes: Record<string, string> | undefined) {
  const shared: Record<string, string> = {}
  const hostOnly: Record<string, string> = {}
  for (const [key, value] of Object.entries(attributes ?? {})) {
    if ((HOST_ONLY_KEYS as readonly string[]).includes(key)) hostOnly[key] = value
    else shared[key] = value
  }
  return { shared, hostOnly }
}

/** A guest handed the group quiz in: with a result token, or just "done". */
export const isQuizHandedIn = (attributes: Record<string, string> | undefined) =>
  Boolean(attributes?.quizToken || attributes?.quizDone)

/**
 * A guest's reported quiz progress, as the host's board may show it. Guests
 * write their own LiveKit attributes (`canUpdateOwnMetadata`), so the value
 * is untrusted: anything that is not a whole number is 0, and the result is
 * clamped to 0..questionCount.
 */
export const readQuizAnswered = (
  attributes: Record<string, string> | undefined,
  questionCount: number,
) => {
  const n = Number.parseInt(attributes?.quizAnswered ?? '', 10)
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), Math.max(questionCount, 0)) : 0
}

/** The host always joins with this identity, so guests can't pose as the host. */
export const HOST_IDENTITY = 'host'

export const roomPath = (lng: string, code: string) => `/${lng}/room/${code}`

/**
 * The invite link and QR: language-free, so each guest joins (and then follows
 * the host) in their own language; the i18n proxy picks it on arrival.
 */
export const roomSharePath = (code: string) => `/room/${code}`

/**
 * URL params the whole group shares: where everyone is and where they are going.
 * Everything else (wheelchair routing, reading options, "Tell me more", quiz
 * question) stays personal.
 */
const SHARED_PARAMS = ['at', 'to', 'service', 'exit'] as const
/** Personal params that stay valid on any page of the tour. */
const PERSONAL_PARAMS = ['mobility', 'audience', 'age'] as const
/** Personal reading choices of the open modal; dropped when the modal changes. */
const MODAL_PARAMS = ['level', 'seconds', 'minutes', 'more'] as const

/** Strips the `/{lng}` prefix: guests may read the tour in another language. */
function withoutLanguage(pathname: string) {
  return pathname.replace(/^\/[^/]+/, '')
}

/**
 * The part of a URL the group shares, e.g.
 * `/museum/5/navigation/tour/42/3/content/7?at=9`.
 * The host publishes it; a guest compares it with its own to know whether to follow.
 */
export function groupLocation(pathname: string, search: URLSearchParams) {
  const shared = new URLSearchParams()
  for (const key of SHARED_PARAMS) {
    const value = search.get(key)
    if (value) shared.set(key, value)
  }
  const path = withoutLanguage(pathname)
  return shared.size ? `${path}?${shared}` : path
}

/**
 * True while a location belongs to the group's tour, so the host publishes it:
 * the tour's map inside its museum navigation (`/museum/M/navigation/tour/T…`)
 * and the pages beside it (`/tour/T/quiz`, and the pre-phase-2 `/tour/T/navigation…`
 * shape, which redirects to the museum one). Other pages don't move the group.
 */
export function isTourLocation(location: string, tourId: string) {
  const path = location.split('?')[0] ?? ''
  // Guests follow the host's published path (GroupSync), so a hostile host
  // must not smuggle another page past the prefix check below: refuse dot
  // segments (`/tour/T/../../account`, also percent-encoded), backslashes and
  // empty segments (`//`), the trailing slash excepted.
  // The last segment counts too (`/tour/T/..`), unless it is the empty one a
  // trailing slash leaves.
  const segments = path.split('/').slice(1)
  if (segments.at(-1) === '') segments.pop()
  if (/%2e|%2f|%5c|\\/i.test(path) || segments.some((s) => s === '' || s === '.' || s === '..')) {
    return false
  }
  if (path.startsWith(`/tour/${tourId}/`)) return true
  // `/museum/{museumId}/navigation/tour/{tourId}[/...]`. Parsed here rather
  // than with parseNavigationPathname: tour-navigation pulls in the Pascal
  // core, which the server-side group APIs importing this file must not load.
  const [, museum, , navigation, tour, id] = path.split('/')
  return museum === 'museum' && navigation === 'navigation' && tour === 'tour' && id === tourId
}

/** True while the host's location is the group quiz (guests then move freely inside it). */
export function isQuizLocation(location: string, tourId: string) {
  return location.startsWith(`/tour/${tourId}/quiz`)
}

/** Longest value of a shared param a guest accepts from the host. */
const MAX_SHARED_PARAM_LENGTH = 200

/**
 * Where a guest goes to follow the host: the host's location in the guest's
 * own language, plus the guest's personal params (reading choices only when
 * still on the same page).
 */
export function followHref(
  hostLocation: string,
  lng: string,
  pathname: string,
  search: URLSearchParams,
) {
  const [hostPath, hostQuery = ''] = hostLocation.split('?')
  // Only the params groupLocation publishes are taken from the host: its
  // client is untrusted, and e.g. `?museum=` on a tour path would make the
  // proxy plant the museum-mode cookie on the guest's device.
  const hostParams = new URLSearchParams(hostQuery)
  const params = new URLSearchParams()
  for (const key of SHARED_PARAMS) {
    const value = hostParams.get(key)
    // Bounded: a hostile host must not hand guests an oversized URL.
    if (value && value.length <= MAX_SHARED_PARAM_LENGTH) params.set(key, value)
  }
  const samePage = withoutLanguage(pathname) === hostPath
  for (const key of [...PERSONAL_PARAMS, ...(samePage ? MODAL_PARAMS : [])]) {
    const value = search.get(key)
    if (value) params.set(key, value)
  }
  return `/${lng}${hostPath}${params.size ? `?${params}` : ''}`
}

/** Commands a group guest keeps besides `more:` and `version:` ones. */
const GUEST_COMMANDS = new Set(['wheelchair', 'standard-route', 'what-is-this', 'author', 'style'])

/**
 * The navigation commands (buttons, Spotlight, voice) a group guest keeps. In
 * a group the host decides where everyone goes: a guest keeps only what
 * changes their own reading and route (Tell me more, reading options,
 * wheelchair) and questions about the work in front of them (what is it, its
 * author and style), never a step or destination.
 */
export function guestCommands<T extends { id: string }>(commands: T[]) {
  return commands.filter(({ id }) => /^(more|version):/.test(id) || GUEST_COMMANDS.has(id))
}

/**
 * Whether a failed group token request is worth retrying. LiveKit's endpoint
 * token source throws `… received <status> / <body>` for an HTTP answer:
 * server errors (5xx) and the rate limiter (429) pass, other 4xx answers
 * (bad code, rejected device, a tour this visitor may not read) never will.
 * Errors without a status are network failures, also worth retrying.
 */
export function isRetryableTokenError(error: unknown) {
  const status = /received (\d{3}) \//.exec(error instanceof Error ? error.message : '')?.[1]
  if (!status) return true
  const code = Number(status)
  return code >= 500 || code === 429
}
