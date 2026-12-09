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
 * Server side of group tours (see `src/lib/group.ts` for the overview).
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
    if ((await service.listRooms([code])).length) throw new GroupNameTaken(code)
  } else {
    // 32^6 ≈ 1 billion codes: a clash is very unlikely, but check anyway.
    code = newRoomCode()
    while ((await service.listRooms([code])).length) code = newRoomCode()
  }
  const hostKey = randomBytes(24).toString('base64url')
  const metadata: RoomMetadata = {
    tourId,
    hostKeyHash: sha256(hostKey).toString('hex'),
    hostName,
    groupName,
    showResults,
  }
  const room = await service.createRoom({
    name: code,
    metadata: JSON.stringify(metadata),
    emptyTimeout: EMPTY_TIMEOUT_S,
    departureTimeout: DEPARTURE_TIMEOUT_S,
  })
  // LiveKit answers `createRoom` for an open room with that room, unchanged:
  // when two hosts pick the same name at the same moment, both pass the check
  // above, and the one whose key is not in the room's metadata lost.
  if (parseRoomMetadata(room.metadata)?.hostKeyHash !== metadata.hostKeyHash) {
    throw new GroupNameTaken(code)
  }
  return { code, hostKey }
}

/** The open room for a code, or null when it never existed or has ended. */
export async function findGroupRoom(code: string) {
  const [room] = await rooms().listRooms([code])
  return room ? parseRoomMetadata(room.metadata) : null
}

/** Whether the request carries this room's host key (`X-Host-Key`, only the host's device has it). */
export function isHostKey(room: RoomMetadata, request: Request) {
  const hostKey = request.headers.get('X-Host-Key')
  if (!hostKey) return false
  return timingSafeEqual(sha256(hostKey), Buffer.from(room.hostKeyHash, 'hex'))
}

/**
 * A token for one room. Everyone may update their own attributes (host:
 * where the group is; guests: quiz progress), nobody publishes audio or video.
 * Followers only trust attributes of the participant named `HOST_IDENTITY`,
 * which only a valid host key can obtain.
 */
export async function groupToken(code: string, who: { identity: string; name: string }) {
  const { url, key, secret } = livekitConfig()
  const token = new AccessToken(key, secret, { identity: who.identity, name: who.name, ttl: '6h' })
  token.addGrant({
    room: code,
    roomJoin: true,
    canSubscribe: true,
    canPublish: false,
    canPublishData: false,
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
export async function endGroupRoom(code: string) {
  try {
    await rooms().deleteRoom(code)
  } catch (error) {
    if (error instanceof ServerError && (error.code === 'not_found' || error.status === 404)) return
    throw error
  }
}
