import 'server-only'

import { AccessToken, RoomServiceClient, ServerError } from 'livekit-server-sdk'
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import {
  normalizeRoomCode,
  parseRoomMetadata,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type RoomMetadata,
} from './group'

/**
 * Server side of group tours (see `src/features/group-tours/lib/group.ts` for the overview).
 * LiveKit is the only store: a room's metadata holds the tour and a hash of
 * the host key, so no database table is needed and rooms disappear on their
 * own once everyone has left.
 */

/** Rooms survive a host's dropped phone or reload for this long after it empties. */
const DEPARTURE_TIMEOUT_S = 10 * 60
/** A room nobody joined yet (the host is on the waiting page) waits this long. */
const EMPTY_TIMEOUT_S = 30 * 60

function livekitConfig() {
  const url = process.env.LIVEKIT_URL
  const key = process.env.LIVEKIT_API_KEY
  const secret = process.env.LIVEKIT_API_SECRET
  if (!url || !key || !secret) throw new Error('LiveKit is not configured')
  return { url, key, secret }
}

let service: RoomServiceClient | undefined
/** One client per server process (it rewrites the `ws(s)://` URL to HTTP itself). */
function rooms() {
  if (!service) {
    const { url, key, secret } = livekitConfig()
    service = new RoomServiceClient(url, key, secret)
  }
  return service
}

const sha256 = (value: string) => createHash('sha256').update(value).digest()

function newRoomCode() {
  let code = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i++)
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]
  return code
}

/** Thrown by `createGroupRoom` when the chosen group name is an open room already. */
export class GroupNameTaken extends Error {}

/**
 * An open group: its metadata and the name of its LiveKit room. Each group
 * gets its own LiveKit room, `<code>-<random>`, so a token minted for a group
 * that has ended names a room that is gone: it can neither join a later group
 * with the same name (N54, N70) nor, by reviving its old room on LiveKit's
 * auto-create, hold the name (N55: that room has no metadata, and rooms
 * without our metadata are ignored here).
 */
export type GroupRoom = RoomMetadata & { livekitName: string }

/**
 * The open groups for a code, oldest first. LiveKit can only list rooms by
 * exact name, so this lists them all and matches the prefix: a handful of
 * rooms on this project's server.
 */
async function groupRoomsFor(code: string) {
  const all = await rooms().listRooms()
  return all
    .filter((room) => room.name.startsWith(`${code}-`))
    .flatMap((room) => {
      const metadata = parseRoomMetadata(room.metadata)
      return metadata ? [{ room, group: { ...metadata, livekitName: room.name } }] : []
    })
    .sort(
      (a, b) =>
        Number(a.room.creationTimeMs - b.room.creationTimeMs) ||
        a.room.name.localeCompare(b.room.name),
    )
    .map(({ group }) => group)
}

/** How long a new room may take to appear among LiveKit's rooms, and how often to look. */
const LISTING_TRIES = 12
const LISTING_EVERY_MS = 400

/**
 * The open groups for `code` once our new room is among them. LiveKit Cloud
 * lists a room some time after creating it (a local server, at once): read
 * straight away, the list missed it, and every group on the deployed site was
 * refused as "another group is using this name". Waiting here also means the
 * code already works when the host and the guests use it. After a few seconds
 * the list is returned as it is.
 */
async function groupRoomsOnceListed(code: string, livekitName: string) {
  for (let tries = 1; ; tries++) {
    const groups = await groupRoomsFor(code)
    if (tries >= LISTING_TRIES || groups.some((group) => group.livekitName === livekitName)) {
      return groups
    }
    await new Promise((resolve) => setTimeout(resolve, LISTING_EVERY_MS))
  }
}

/**
 * Opens a room for a tour. The host key is returned once and never stored in
 * clear. With a `groupName` the room's code is that name normalized, so the
 * group can type it; a name another open group uses is refused
 * (`GroupNameTaken`).
 */
export async function createGroupRoom(
  tourId: string,
  hostName: string,
  showResults: boolean,
  groupName = '',
) {
  const service = rooms()
  let code = normalizeRoomCode(groupName)
  if (code) {
    if ((await groupRoomsFor(code)).length) throw new GroupNameTaken(code)
  } else {
    // 32^6 ≈ 1 billion codes: a clash is very unlikely, but check anyway.
    code = newRoomCode()
    while ((await groupRoomsFor(code)).length) code = newRoomCode()
  }
  const hostKey = randomBytes(24).toString('base64url')
  const metadata: RoomMetadata = {
    tourId,
    hostKeyHash: sha256(hostKey).toString('hex'),
    hostName,
    groupName,
    showResults,
  }
  const livekitName = `${code}-${randomBytes(6).toString('hex')}`
  await service.createRoom({
    name: livekitName,
    metadata: JSON.stringify(metadata),
    emptyTimeout: EMPTY_TIMEOUT_S,
    departureTimeout: DEPARTURE_TIMEOUT_S,
  })
  // Two hosts who pick the same name at the same moment both pass the check
  // above and each create a room: the oldest one (the same for both, see
  // `groupRoomsFor`) keeps the code, the other is closed again. Only another
  // group's room says so: our own missing from the list doesn't.
  const [holder] = await groupRoomsOnceListed(code, livekitName)
  if (holder && holder.livekitName !== livekitName) {
    await service.deleteRoom(livekitName).catch(() => {})
    throw new GroupNameTaken(code)
  }
  return { code, hostKey }
}

/** The open group for a code, or null when it never existed or has ended. */
export async function findGroupRoom(code: string): Promise<GroupRoom | null> {
  return (await groupRoomsFor(code))[0] ?? null
}

/** Whether the request carries this room's host key (`X-Host-Key`, only the host's device has it). */
export function isHostKey(room: RoomMetadata, request: Request) {
  const hostKey = request.headers.get('X-Host-Key')
  if (!hostKey) return false
  return timingSafeEqual(sha256(hostKey), Buffer.from(room.hostKeyHash, 'hex'))
}

/**
 * A token for one group's room. Everyone may update their own attributes
 * (host: where the group is; guests: quiz progress) and send data messages
 * (guests: what only the host may see, `HOST_ONLY_KEYS`); nobody publishes
 * audio or video. Followers only trust attributes of the participant named
 * `HOST_IDENTITY`, which only a valid host key can obtain, and the host only
 * reads messages by their LiveKit-set sender.
 */
export async function groupToken(group: GroupRoom, who: { identity: string; name: string }) {
  const { url, key, secret } = livekitConfig()
  const token = new AccessToken(key, secret, { identity: who.identity, name: who.name, ttl: '6h' })
  token.addGrant({
    room: group.livekitName,
    roomJoin: true,
    canSubscribe: true,
    canPublish: false,
    canPublishData: true,
    canUpdateOwnMetadata: true,
  })
  return { serverUrl: url, token: await token.toJwt() }
}

/**
 * Ends the group for everyone: LiveKit disconnects all devices. Idempotent:
 * LiveKit answers not_found for a room that is already gone (a racing DELETE,
 * a double tap on "End the group tour", the room timing out in between), and
 * that is the state the caller asked for, so it is not an error. Any other
 * failure still throws.
 */
export async function endGroupRoom(group: GroupRoom) {
  try {
    await rooms().deleteRoom(group.livekitName)
  } catch (error) {
    if (error instanceof ServerError && (error.code === 'not_found' || error.status === 404)) return
    throw error
  }
}
