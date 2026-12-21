// @vitest-environment jsdom
// Regressions from the PR #60 review on confirming a floor ("I'm on floor N"):
//  - the confirmed floor held only while the route stayed the same object, so
//    a page refresh (TranslationPending, every 16 s while translations wait)
//    rebuilt an equal route and put the visitor back downstairs;
//  - reading ahead to a later floor step showed its "I'm on floor N" button,
//    which moved the visitor to the end of the first ride, another floor.
import { act, renderHook } from '@testing-library/react'
import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import type { Floor, MuseumRooms } from '@/features/museums/lib/museum-rooms'
import { useRouteGuidance } from '@/features/tour-navigation/hooks/use-route-guidance'
import type { MuseumRoute } from '@/features/tour-navigation/components/MuseumMap'

const floors: Floor[] = [
  { id: 'f0', name: null, ordinal: 0, baseY: 0 },
  { id: 'f1', name: null, ordinal: 1, baseY: 4 },
  { id: 'f2', name: null, ordinal: 2, baseY: 8 },
]
const rooms: MuseumRooms = { rooms: [], doors: [], objects: [], floors }
// Stairs from floor 0 to 1, then a lift from 1 to 2.
const path: Vec3[] = [
  [0, 0, 0],
  [2, 0, 0],
  [2, 4, 0],
  [5, 4, 0],
  [5, 8, 0],
  [8, 8, 0],
]
const route = (): MuseumRoute => ({
  path: path.map((point) => [...point] as Vec3),
  start: [0, 0, 0],
  end: [8, 8, 0],
  target: null,
  confirmed: true,
  position: [0, 0, 0],
})

describe('confirming a floor', () => {
  it('keeps the confirmed floor when an equal route is rebuilt', () => {
    const { result, rerender } = renderHook(
      ({ current }) => useRouteGuidance({ route: current, rooms, fix: null }),
      { initialProps: { current: route() } },
    )
    act(() => result.current.confirmFloor())
    expect(result.current.position).toEqual([2, 4, 0])
    // The page refreshed: same route, new objects.
    rerender({ current: route() })
    expect(result.current.position).toEqual([2, 4, 0])
  })

  it('offers the button only on the floor step of the ride ahead', () => {
    const current = route()
    const { result } = renderHook(() => useRouteGuidance({ route: current, rooms, fix: null }))
    const floorSteps = result.current.steps.filter((step) => step.kind === 'floor')
    expect(floorSteps).toHaveLength(2)
    expect(floorSteps.map((step) => result.current.confirms(step))).toEqual([true, false])
  })
})
