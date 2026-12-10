import { RoomServiceClient } from 'livekit-server-sdk'
import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-11-30, group tours (C1c): a guest token minted for a group
 * is valid for 6 h and names only the room (the code), not the group
 * instance. Flow: host A opens group "qa reuse xxxx" for tour 1, guest G gets
 * a token, A ends the group; host B opens a NEW group with the same name for
 * another tour; G's old token is used on LiveKit's signal endpoint.
 *
 * Expected behavior: G's old token cannot join B's group (G would see B's
 * participants and attributes, i.e. where B's group is, without ever going
 * through `POST /api/rooms/token`, which is where the group cookie and the
 * room check live).
 * Actual: G joins B's room as a participant.
 *
 * Fixed (2026-12-10, maintainer's choice): each group has its own LiveKit
 * room, `<code>-<random>`, so G's token names A's room, not B's.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

const lk = new RoomServiceClient(
  process.env.LIVEKIT_URL ?? 'ws://localhost:7880',
  process.env.LIVEKIT_API_KEY ?? 'devkey',
  process.env.LIVEKIT_API_SECRET ?? 'secret',
)

describe('an old guest token and a later group with the same name', () => {
  it('does not join the later group', async () => {
    const ip = { 'x-forwarded-for': `10.83.${Math.floor(Math.random() * 250)}.5` }
    const [authorA, authorB, { museum, object }] = await Promise.all([
      sandbox.user('authora'),
      sandbox.user('authorb'),
      sandbox.placedAnchors(),
    ])
    const stopA = await sandbox.content(authorA, object, { priv: true })
    const tourA = await sandbox.tour(authorA, museum, [stopA.id, stopA.id], {
      visibility: 'private',
    })
    const stopB = await sandbox.content(authorB, object, { priv: true })
    const tourB = await sandbox.tour(authorB, museum, [stopB.id, stopB.id], {
      visibility: 'private',
    })
    expect([tourA.status, tourB.status]).toEqual([201, 201])
    const name = `qa reuse ${Math.random().toString(36).slice(2, 8)}`

    const roomA = await call('POST', '/api/rooms', {
      token: authorA.token,
      headers: ip,
      body: { tourId: tourA.json.doc.id, name: 'Host A', groupName: name },
    })
    expect(roomA.status).toBe(200)
    const code = roomA.json.code as string
    const join = await call('POST', '/api/rooms/token', {
      headers: { ...ip, 'X-Guest-Id': 'nightly-reuse-guest-01' },
      body: { room_name: code, participant_name: 'Old guest' },
    })
    const jwt = join.json.participant_token as string
    await call('DELETE', `/api/rooms/${code}`, {
      headers: { ...ip, 'X-Host-Key': roomA.json.hostKey },
    })

    const roomB = await call('POST', '/api/rooms', {
      token: authorB.token,
      headers: ip,
      body: { tourId: tourB.json.doc.id, name: 'Host B', groupName: name },
    })
    expect(roomB.status).toBe(200)
    expect(roomB.json.code).toBe(code)

    const socket = new WebSocket(
      `ws://localhost:7880/rtc?access_token=${jwt}&auto_subscribe=1&sdk=js&version=2.15.0&protocol=15`,
    )
    try {
      await new Promise((resolve) => {
        socket.onmessage = resolve
        socket.onerror = resolve
        socket.onclose = resolve
        setTimeout(resolve, 3000)
      })
      // B's group, under whatever LiveKit name it has, has no guest yet.
      const [roomOfB] = (await lk.listRooms()).filter(
        (r) => r.name.startsWith(`${code}-`) && r.metadata.includes('Host B'),
      )
      expect(roomOfB).toBeDefined()
      const people = (await lk.listParticipants(roomOfB!.name)).map((p) => p.identity)
      expect(people.filter((id) => id.startsWith('guest-'))).toEqual([])
    } finally {
      socket.close()
      await call('DELETE', `/api/rooms/${code}`, {
        headers: { ...ip, 'X-Host-Key': roomB.json.hostKey },
      })
      const ghosts = (await lk.listRooms()).filter((r) => r.name.startsWith(`${code}-`))
      for (const ghost of ghosts) await lk.deleteRoom(ghost.name).catch(() => {})
    }
    // Two authors, two private tours and a 3 s wait on the signal socket.
  }, 30_000)
})
