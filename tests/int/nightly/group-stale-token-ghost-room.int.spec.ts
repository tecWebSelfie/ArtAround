import { RoomServiceClient } from 'livekit-server-sdk'
import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-11-30, group tours (C1): a guest's LiveKit token outlives
 * the room. Flow: the host opens a group named "qa stale room", a guest gets a
 * token from `POST /api/rooms/token` (valid 6 h), the host ends the group
 * (`DELETE /api/rooms/{code}`), then the old token is used on LiveKit's signal
 * endpoint (what `Room.connect` does). LiveKit auto-creates a missing room for
 * a valid `roomJoin` token, so a room with NO metadata appears under the
 * ended group's code.
 *
 * Expected behavior: an ended group's token cannot revive it, and the name
 * stays free: `POST /api/rooms` with the same name answers 200 again.
 * Actual: the metadata-less ghost room blocks the name (409 "taken") while
 * `GET /api/rooms/{code}` says 404, until the ghost empties (minutes).
 *
 * Fixed (2026-12-10, maintainer's choice): each group has its own LiveKit
 * room, `<code>-<random>` (`src/features/group-tours/lib/group-room.ts`). The old token can still
 * revive its own room, but without metadata it holds no group and no name.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

const lk = new RoomServiceClient(
  process.env.LIVEKIT_URL ?? 'ws://localhost:7880',
  process.env.LIVEKIT_API_KEY ?? 'devkey',
  process.env.LIVEKIT_API_SECRET ?? 'secret',
)

describe('an ended group and its old guest token', () => {
  it('cannot squat the group name', async () => {
    const ip = { 'x-forwarded-for': `10.83.${Math.floor(Math.random() * 250)}.4` }
    const [author, { museum, object }] = await Promise.all([
      sandbox.user('author'),
      sandbox.placedAnchors(),
    ])
    const stop = await sandbox.content(author, object)
    const tour = await sandbox.tour(author, museum, [stop.id, stop.id])
    expect(tour.status).toBe(201)
    const tourId = tour.json.doc.id as string
    const name = `qa stale ${Math.random().toString(36).slice(2, 8)}`
    const room = await call('POST', '/api/rooms', {
      token: author.token,
      headers: ip,
      body: { tourId, name: 'Author', groupName: name },
    })
    expect(room.status).toBe(200)
    const code = room.json.code as string

    const join = await call('POST', '/api/rooms/token', {
      headers: { ...ip, 'X-Guest-Id': 'nightly-stale-guest-01' },
      body: { room_name: code, participant_name: 'Guest' },
    })
    const jwt = join.json.participant_token as string
    expect(
      (
        await call('DELETE', `/api/rooms/${code}`, {
          headers: { ...ip, 'X-Host-Key': room.json.hostKey },
        })
      ).status,
    ).toBe(204)
    expect((await call('GET', `/api/rooms/${code}`)).status).toBe(404)

    // The old guest's device reconnects with its token (LiveKit signal URL).
    const socket = new WebSocket(
      `ws://localhost:7880/rtc?access_token=${jwt}&auto_subscribe=1&sdk=js&version=2.15.0&protocol=15`,
    )
    await new Promise((resolve) => {
      socket.onmessage = resolve
      socket.onerror = resolve
      socket.onclose = resolve
      setTimeout(resolve, 3000)
    })
    // Rooms under the code that carry no group: what the old token revived.
    const ghosts = (await lk.listRooms()).filter((r) => r.name.startsWith(`${code}-`))
    socket.close()
    try {
      const again = await call('POST', '/api/rooms', {
        token: author.token,
        headers: ip,
        body: { tourId, name: 'Author', groupName: name },
      })
      // The group name must be free again, and the ended group stays ended.
      expect((await call('GET', `/api/rooms/${code}`)).status).toBe(
        again.status === 200 ? 200 : 404,
      )
      expect(again.status).toBe(200)
      if (again.status === 200) {
        await call('DELETE', `/api/rooms/${again.json.code}`, {
          headers: { ...ip, 'X-Host-Key': again.json.hostKey },
        })
      }
    } finally {
      for (const ghost of ghosts) await lk.deleteRoom(ghost.name).catch(() => {})
    }
  })
})
