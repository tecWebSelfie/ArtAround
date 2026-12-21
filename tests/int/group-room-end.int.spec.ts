import { ServerError } from 'livekit-server-sdk'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `endGroupRoom` must stay idempotent under concurrent DELETEs (CI on PR #62,
 * nightly spec group-room-delete-concurrent-500). Besides not_found, LiveKit
 * 1.14 answers some of the racing deleteRoom calls with
 * `unavailable` (503, "no response from servers") although the room is gone
 * right after: reproduced against the local server, where every room that
 * produced a 503 was already deleted. The route then answered 500 and the
 * host stayed in an ended group. Only a room that still exists is a failure.
 */
const service = { deleteRoom: vi.fn(), listRooms: vi.fn() }
vi.mock('server-only', () => ({}))
vi.mock('@/lib/livekit', () => ({
  livekitConfig: () => ({ url: 'ws://livekit.test', key: 'k', secret: 's' }),
  roomService: () => service,
}))

const { endGroupRoom } = await import('@/features/group-tours/lib/group-room')
const group = { livekitName: 'ABCD-0123abcd' } as Parameters<typeof endGroupRoom>[0]
const unavailable = () =>
  new ServerError('Unavailable', 'no response from servers', 503, 'unavailable')

describe('endGroupRoom', () => {
  beforeEach(() => {
    service.deleteRoom.mockReset()
    service.listRooms.mockReset()
  })

  it('ends the group when LiveKit loses the answer of a delete that went through', async () => {
    service.deleteRoom.mockRejectedValue(unavailable())
    service.listRooms.mockResolvedValue([])
    await expect(endGroupRoom(group)).resolves.toBeUndefined()
    expect(service.listRooms).toHaveBeenCalledWith(['ABCD-0123abcd'])
  })

  it('still fails when the room is still there', async () => {
    service.deleteRoom.mockRejectedValue(unavailable())
    service.listRooms.mockResolvedValue([{ name: 'ABCD-0123abcd' }])
    await expect(endGroupRoom(group)).rejects.toBeInstanceOf(ServerError)
  })

  it('treats a room that is already gone as ended', async () => {
    service.deleteRoom.mockRejectedValue(
      new ServerError('Not Found', 'requested room does not exist', 404, 'not_found'),
    )
    await expect(endGroupRoom(group)).resolves.toBeUndefined()
    expect(service.listRooms).not.toHaveBeenCalled()
  })
})
