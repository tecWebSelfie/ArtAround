// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useNearestFrom } from '@/features/tour-navigation/hooks/use-nearest-from'

/**
 * Where "nearest" (toilets, exit) is measured from (`useNearestFrom`).
 * Regression: always from the confirmed position, never from where the
 * visitor had walked since: at the Pinacoteca, a visitor pinned at the
 * accessible entrance who walked to the toilets in the basement and asked
 * for the nearest exit was sent back to that entrance, the farthest one,
 * because it is no distance at all from the pin.
 */
describe('useNearestFrom', () => {
  const entrance: [number, number, number] = [-1, 3.05, 12]
  const toilets: [number, number, number] = [13, 0.05, 19.5]
  const corridor: [number, number, number] = [22, 0.05, 13]

  it('is the live position when the journey is chosen, and stays put while it lasts', () => {
    const { result, rerender } = renderHook(
      ({ journey, position }) => useNearestFrom(journey, position),
      { initialProps: { journey: 'entrance>', position: entrance } },
    )
    expect(result.current).toEqual(entrance)
    // Walked to the toilets, then asked for the nearest exit.
    rerender({ journey: 'entrance>', position: toilets })
    rerender({ journey: 'entrance>nearest', position: toilets })
    expect(result.current).toEqual(toilets)
    // Walking on towards it doesn't pick another exit on the way.
    rerender({ journey: 'entrance>nearest', position: corridor })
    expect(result.current).toEqual(toilets)
  })
})
