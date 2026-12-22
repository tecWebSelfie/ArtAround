// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useDestinationName } from '@/features/tour-navigation/hooks/use-tour-navigation'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@pascal-app/viewer', () => ({}))
vi.mock('@pascal-app/editor', () => ({}))

const toilets = (id: string, name: string, placed = true) =>
  ({ id, name, placed, service: 'bathrooms' }) as never
const nameOf = (services: never[], routedMarkerId?: string | null) =>
  renderHook(() =>
    useDestinationName(
      { kind: 'service', target: 'bathrooms' },
      [],
      { services, exitEntrances: [] },
      { routedMarkerId },
    ),
  ).result.current

/**
 * Regression: the "Toilets" button routes to the closest ones, while the
 * directions and the flag named the first toilets of the map.
 */
it('names the service the route leads to, not the first of its kind', () => {
  const services = [toilets('a', 'Ground floor toilets'), toilets('b', 'First floor toilets')]
  expect(nameOf(services, 'b')).toBe('First floor toilets')
  // Not routed yet: no name is better than the wrong one.
  expect(nameOf(services)).toBe('the service')
})

it('names the only service of its kind at once, and never one off the map', () => {
  expect(nameOf([toilets('a', 'Old toilets', false), toilets('b', 'Toilets')])).toBe('Toilets')
})
