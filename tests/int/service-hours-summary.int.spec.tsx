// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { ServiceOpeningHoursField } from '@/features/map-editor/museum-plugin/components/ServiceOpeningHoursField'
import {
  type ServiceNode,
  type ServiceOpeningHours,
  WEEK_DAYS,
} from '@/features/map-editor/museum-plugin/service-node'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
beforeAll(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
})
afterEach(cleanup)

const nineToSix = [{ opening: '09:00', closing: '18:00' }]

/**
 * Regression: toilets open on Mondays only were summed up as "09:00–18:00",
 * as if they were open every day.
 */
it.each<[string, ServiceOpeningHours, string]>([
  ['one day', { monday: nineToSix }, 'Monday 09:00–18:00'],
  ['some days', { tuesday: nineToSix, friday: nineToSix }, 'Tuesday 09:00–18:00…'],
  [
    'the same hours all week',
    Object.fromEntries(WEEK_DAYS.map((day) => [day, nineToSix])),
    '09:00–18:00',
  ],
  ['no hours', {}, 'Set opening hours'],
])('sums up %s', (_name, openingHours, summary) => {
  const { getByRole } = render(
    <MantineProvider>
      <ServiceOpeningHoursField
        node={{ openingHours } as unknown as ReturnType<typeof ServiceNode.parse>}
        onUpdate={() => {}}
      />
    </MantineProvider>,
  )
  expect(getByRole('button').textContent).toBe(summary)
})
