import { expect, it, vi } from 'vitest'
import { assistantContext } from '@/features/tour-navigation/hooks/use-tour-navigation'

vi.mock('@pascal-app/viewer', () => ({}))
vi.mock('@pascal-app/editor', () => ({}))

const contextAt = (step: number) =>
  assistantContext({
    museum: { name: 'Pinacoteca' } as never,
    tour: { title: 'Masterpieces', contents: ['a', 'b', 'c', 'd'] } as never,
    step,
    destination: null,
    direction: null,
    notes: [],
  })

/** Regression: after the last stop the voice assistant was told "stop 5 of 4". */
it('tells the assistant where the visitor is on the tour, end included', () => {
  expect(contextAt(3)).toContain('Tour: Masterpieces, stop 4 of 4.')
  expect(contextAt(4)).toContain('Tour: Masterpieces, completed: all 4 stops visited.')
})
