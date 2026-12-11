import { describe, expect, it } from 'vitest'
import { call } from './helpers'

/**
 * Nightly QA 2026-12-04, group tours (C4): `DELETE /api/rooms/{code}` is
 * documented idempotent for an ended room (it answers 204 when the room is
 * already gone), but the check and the delete are two LiveKit calls
 * (`findGroupRoom`, then `endGroupRoom` -> `RoomServiceClient.deleteRoom`,
 * src/app/api/rooms/[code]/route.ts + src/features/group-tours/lib/group-room.ts). When the host's
 * device sends the request twice at once (a double tap on "End the group
 * tour", the end button in two tabs, a retry racing a slow first answer), all
 * the requests that passed `findGroupRoom` before the first delete finished
 * call `deleteRoom` on a room that no longer exists; LiveKit answers not_found,
 * the handler does not catch it and the route answers 500. The client
 * (GroupProvider) treats a non-2xx DELETE as "could not end" and keeps the
 * host in the group with a retry message although the group is already over.
 *
 * Expected: every one of the concurrent DELETEs with the right host key ends
 * in 204. Actual: some of the 20 answer 500 (a race: 1 to 4 of 5, nearly all of 20).
 */
const ip = () => ({
  'x-forwarded-for': `10.99.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
})

describe('ending a group', () => {
  it('answers 204 to concurrent DELETEs with the host key', async () => {
    const tour = (
      await call('GET', '/api/tours?where[visitableStops][greater_than]=1&limit=1&depth=0')
    ).json.docs[0].id as string
    const room = await call('POST', '/api/rooms', {
      headers: ip(),
      body: { tourId: tour, name: 'Host' },
    })
    expect(room.status).toBe(200)
    const statuses = await Promise.all(
      Array.from({ length: 20 }).map(() =>
        call('DELETE', `/api/rooms/${room.json.code}`, {
          headers: { ...ip(), 'X-Host-Key': room.json.hostKey },
        }).then((reply) => reply.status),
      ),
    )
    expect(statuses.filter((status) => status !== 204)).toEqual([])
  })
})
