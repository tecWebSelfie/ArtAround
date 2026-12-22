import { describe, expect, it } from 'vitest'
import { rankMuseums, reachableMuseumIds } from '@/features/plan-visit/lib/nearby-museums'
import { PlanRequest } from '@/features/plan-visit/lib/tour-plan'

/** The planner's museums around the visitor: list order, and which it may choose by itself. */
const BOLOGNA = { latitude: 44.4949, longitude: 11.3426 }
const museums = [
  { id: 'rome', name: 'Borghese', point: [12.4922, 41.9142] as [number, number] },
  { id: 'unplaced-1', name: 'C', point: null },
  { id: 'unplaced-2', name: 'D' },
  { id: 'bologna', name: 'Pinacoteca', point: [11.3536, 44.4988] as [number, number] },
]
const ids = (list: { id: string }[]) => list.map(({ id }) => id)

describe('museums around the visitor', () => {
  it('keeps the given order without a position', () => {
    const ranked = rankMuseums(museums, null)
    expect(ids(ranked)).toEqual(ids(museums))
    expect(reachableMuseumIds(ranked)).toEqual([])
  })

  it('puts the nearest first and museums without coordinates last, in order', () => {
    const ranked = rankMuseums(museums, BOLOGNA)
    expect(ids(ranked)).toEqual(['bologna', 'rome', 'unplaced-1', 'unplaced-2'])
    expect(reachableMuseumIds(ranked)).toEqual(['bologna'])
  })
})

describe('the planner request', () => {
  const answers = {
    museumId: null,
    minutes: 60,
    returning: false,
    adults: 1,
    childrenAges: [],
    interests: '',
    lng: 'en',
  }
  it('takes nearby museums as document ids only, and works without them', () => {
    const near = (nearMuseumIds: string[]) =>
      PlanRequest.safeParse({ ...answers, nearMuseumIds }).success
    expect(PlanRequest.safeParse(answers).success).toBe(true)
    expect(near(['6af85f36157f25f9b01ffff0'])).toBe(true)
    expect(near(['zzz'])).toBe(false)
    expect(near(Array(6).fill('6af85f36157f25f9b01ffff0'))).toBe(false)
  })
})
