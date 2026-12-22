// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { MuseumModeOffer } from '@/features/museums/components/MuseumModeOffer'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
beforeAll(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})

const TOUR = '/it/tour/0123456789abcdef01234567'

/** The visitor loaded `landing` from outside, then browsed to `now`. */
function offered(landing: string, now: string) {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    { name: new URL(landing, location.origin).href } as PerformanceNavigationTiming,
  ])
  history.replaceState(null, '', now)
  const { queryByRole } = render(
    <MantineProvider>
      <MuseumModeOffer museum={{ id: 'm1', name: 'Pinacoteca' }} />
    </MantineProvider>,
  )
  return queryByRole('status') !== null
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('asks who arrives from outside on a page of the museum', () => {
  expect(offered(TOUR, TOUR)).toBe(true)
  cleanup()
  // The same page, read in another language.
  expect(offered(TOUR, TOUR.replace('/it/', '/en/'))).toBe(true)
})

/**
 * Regression: the referrer stays the landing page's while the app navigates,
 * so whoever had opened the home was asked "Are you at …?" by every tour,
 * content and object page they browsed to.
 */
it('leaves alone who browsed here inside the app', () => {
  expect(offered('/it/navigator', TOUR)).toBe(false)
})
