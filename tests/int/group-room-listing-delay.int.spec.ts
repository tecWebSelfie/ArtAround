import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/**
 * Regression: on LiveKit Cloud a new room is missing from the list of rooms
 * for a moment. The check that no other host took the same name read that as
 * "taken" and closed the room, so no group could be opened on the deployed
 * site, with or without a name.
 */

type FakeRoom = { name: string; metadata: string; creationTimeMs: bigint }
const livekit = vi.hoisted(() => ({
  rooms: [] as { name: string; metadata: string; creationTimeMs: bigint }[],
  /** How many lists a new room stays out of. */
  delay: 0,
}))
vi.mock('server-only', () => ({}))
vi.mock('livekit-server-sdk', () => ({
  AccessToken: class {},
  ServerError: class extends Error {},
  RoomServiceClient: class {
    pending: [number, FakeRoom][] = []
    async createRoom({ name, metadata }: { name: string; metadata: string }) {
      this.pending.push([livekit.delay, { name, metadata, creationTimeMs: 100n }])
    }
    async listRooms() {
      this.pending = this.pending.flatMap(([left, room]) => {
        if (left > 0) return [[left - 1, room] as [number, FakeRoom]]
        livekit.rooms.push(room)
        return []
      })
      return livekit.rooms
    }
    async deleteRoom(name: string) {
      livekit.rooms = livekit.rooms.filter((room) => room.name !== name)
    }
  },
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('LIVEKIT_URL', 'ws://livekit')
  vi.stubEnv('LIVEKIT_API_KEY', 'key')
  vi.stubEnv('LIVEKIT_API_SECRET', 'secret')
  livekit.rooms = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const { createGroupRoom, findGroupRoom, GroupNameTaken } =
  await import('@/features/group-tours/lib/group-room')

it.each([
  ['a random code', ''],
  ['a chosen name', 'Red Phoenix'],
])('opens a group with %s although LiveKit lists it late', async (_, groupName) => {
  livekit.delay = 3
  const opening = createGroupRoom('tour-1', 'Anna', false, groupName)
  await vi.runAllTimersAsync()
  const { code } = await opening
  // The code works as soon as the host has it.
  expect(await findGroupRoom(code)).toMatchObject({ tourId: 'tour-1', hostName: 'Anna' })
})

it('still refuses the name of an open group', async () => {
  livekit.delay = 0
  const first = createGroupRoom('tour-1', 'Anna', false, 'Red Phoenix')
  await vi.runAllTimersAsync()
  await first
  const second = createGroupRoom('tour-1', 'Marco', false, 'red phoenix')
  await expect(second).rejects.toBeInstanceOf(GroupNameTaken)
})

it('gives the name to the older of two groups opened together', async () => {
  livekit.delay = 1
  const opening = createGroupRoom('tour-1', 'Marco', false, 'Red Phoenix')
  // Another host's room, created just before ours, listed after our first check.
  await Promise.resolve()
  const refusal = opening.catch((error: unknown) => error)
  livekit.rooms.push({
    name: 'REDPHOENIX-other',
    metadata: JSON.stringify({
      tourId: 't',
      hostKeyHash: 'x',
      hostName: 'Anna',
      groupName: '',
      showResults: false,
    }),
    creationTimeMs: 50n,
  })
  await vi.runAllTimersAsync()
  expect(await refusal).toBeInstanceOf(GroupNameTaken)
})
