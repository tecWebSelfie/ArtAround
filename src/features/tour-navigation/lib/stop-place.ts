import { roomAt, type Floor, type MuseumRooms } from '@/features/museums/lib/museum-rooms'

/**
 * Where the work of the stop ahead hangs, for the navigation header: its
 * room, and its floor on a multi-floor map (on one floor it says nothing).
 */
export function stopPlace(
  rooms: MuseumRooms,
  objectId: string | null | undefined,
): { room: string | null; floor: Floor | null } {
  const object = rooms.objects.find((placed) => placed.objectId === objectId)
  if (!object) return { room: null, floor: null }
  // The work's own floor: on stacked floors its plan point lies in a room of
  // each, and the header named the ground floor's for an upstairs work.
  const floor =
    rooms.floors && rooms.floors.length > 1
      ? (rooms.floors.find(({ id }) => id === object.levelId) ?? null)
      : null
  return { room: roomAt(rooms.rooms, object.point, object.levelId)?.name ?? null, floor }
}
