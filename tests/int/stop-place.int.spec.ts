import { describe, expect, it } from 'vitest'
import { museumRooms, type MuseumRooms } from '@/features/museums/lib/museum-rooms'
import { createTwoFloorMuseumMap } from '@/mocks/two-floor-museum.mock'
import { stopPlace } from '@/features/tour-navigation/lib/stop-place'

// The navigation header names the room (and floor) of the stop ahead. On
// stacked floors one plan point lies in a room of each: the work's own floor
// decides, or an upstairs work was announced in the ground floor's room.
describe('stopPlace', () => {
  const map = createTwoFloorMuseumMap()
  const rooms: MuseumRooms = {
    ...museumRooms(map.nodes),
    objects: [
      { objectId: 'downstairs', point: [8, 2], levelId: 'level_two_floor' },
      { objectId: 'upstairs', point: [8, 2], levelId: 'level_two_floor_upper' },
    ],
  }

  it('names the room and floor of the work, on its own floor', () => {
    expect(stopPlace(rooms, 'upstairs')).toMatchObject({
      room: 'Upper gallery',
      floor: { name: 'First floor' },
    })
    expect(stopPlace(rooms, 'downstairs')).toMatchObject({
      room: 'Entrance hall',
      floor: { name: 'Ground floor' },
    })
  })

  it('leaves the floor out on a single-floor map, and a work not on the map', () => {
    const single: MuseumRooms = { ...rooms, floors: undefined }
    expect(stopPlace(single, 'downstairs')).toEqual({ room: 'Entrance hall', floor: null })
    expect(stopPlace(rooms, 'elsewhere')).toEqual({ room: null, floor: null })
  })
})
