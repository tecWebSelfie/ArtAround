// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useNearbySuggestions } from '@/features/tour-navigation/hooks/use-nearby-suggestions'
import { useGuidance } from '@/features/tour-navigation/hooks/use-tour-navigation'

const guidance = vi.hoisted(() => ({ current: {} as object }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@pascal-app/viewer', () => ({}))
vi.mock('@pascal-app/editor', () => ({}))
vi.mock('@/features/tour-navigation/hooks/use-route-guidance', () => ({
  useRouteGuidance: () => guidance.current,
}))

// Two rooms one above the other: a point of the plan lies in both.
const square = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
] as [number, number][]
const rooms = {
  rooms: [
    { id: 'r0', name: 'Room below', polygon: square, levelId: 'l0' },
    { id: 'r1', name: 'Room above', polygon: square, levelId: 'l1' },
  ],
  doors: [],
  objects: [
    { objectId: 'below', point: [2, 2] as [number, number], levelId: 'l0' },
    { objectId: 'above', point: [2, 2] as [number, number], levelId: 'l1' },
  ],
  floors: [
    { id: 'l0', name: null, ordinal: 0, baseY: 0 },
    { id: 'l1', name: null, ordinal: 1, baseY: 4 },
  ],
}
const work = (id: string) => ({
  id,
  name: id,
  thumbnail: null,
  creators: [],
  movements: [],
  contents: [{ id: `about-${id}`, title: `About ${id}`, price: null, locked: false }],
})
const tourContentIds = new Set<string>()
const catalog = [work('below'), work('above')]

/**
 * Regression: the suggestions took no floor, so on the first floor a visitor
 * was offered the contents of the room below them.
 */
it("suggests the contents of the visitor's own floor", () => {
  const { result } = renderHook(() =>
    useNearbySuggestions({
      enabled: true,
      rooms,
      point: [5, 5],
      levelId: 'l1',
      catalog,
      tourContentIds,
      onOpen: () => {},
      onGo: () => {},
    }),
  )
  expect(result.current.map(({ content }) => content.id)).toEqual(['about-above'])
})

describe('where the visitor is, for the suggestions', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: () => {} })) as never
  })
  const guide = (route: object | null) =>
    renderHook(() =>
      useGuidance({
        museumId: 'm1',
        currentObjectId: 'below',
        rooms,
        route: route as never,
        navMesh: null,
      }),
    ).result.current

  it('follows them upstairs once they confirm the ride', () => {
    guidance.current = { estimate: null, position: [7, 4, 7] }
    const { here, hereLevelId } = guide({ position: [2, 0, 2], start: [2, 0, 2] })
    expect(here).toEqual([7, 7])
    expect(hereLevelId).toBe('l1')
  })

  it('knows nothing of a visitor whose start is only guessed', () => {
    guidance.current = { estimate: null, position: [2, 0, 2] }
    const { here, hereLevelId } = guide({ position: null, start: [2, 0, 2] })
    expect(here).toBeNull()
    expect(hereLevelId).toBeNull()
  })
})
