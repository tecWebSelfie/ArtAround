import { describe, expect, it } from 'vitest'
import { ambiguousRoomFloor, museumRooms, roomAt } from '@/features/museums/lib/museum-rooms'
import { createTwoFloorMuseumMap } from '@/mocks/two-floor-museum.mock'

// The planned visit names each stop's room; when two floors have a room of
// the same name, the floor tells them apart (and only then).
describe('ambiguousRoomFloor', () => {
  const map = museumRooms(createTwoFloorMuseumMap().nodes)
  const upper = roomAt(map.rooms, [8, 2], 'level_two_floor_upper')!
  const ground = roomAt(map.rooms, [8, 2], 'level_two_floor')!

  it('names no floor for rooms with their own names', () => {
    expect(ambiguousRoomFloor(map, upper)).toBeNull()
  })

  it('names the floor of rooms that share a name across floors', () => {
    const twins = { ...map, rooms: map.rooms.map((room) => ({ ...room, name: 'Room 1' })) }
    expect(ambiguousRoomFloor(twins, { ...upper, name: 'Room 1' })?.name).toBe('First floor')
    expect(ambiguousRoomFloor(twins, { ...ground, name: 'Room 1' })?.name).toBe('Ground floor')
  })
})
