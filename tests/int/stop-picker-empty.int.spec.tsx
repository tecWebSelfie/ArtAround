// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { StopPicker } from '@/features/editing/components/StopPicker'
import type { TourCandidate } from '@/features/tours/lib/tour-form-values'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values: Record<string, string> = {}) =>
      key.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? ''),
    i18n: { language: 'en' },
  }),
}))
vi.stubGlobal('matchMedia', () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
}))
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)
afterEach(cleanup)

const venus = { id: 'c1', title: 'Venus', objectName: 'The Birth of Venus', difficulty: 'easy' }

/**
 * Regression: a search with no match in the tour editor's "Add a stop" said
 * that the museum had no contents at all.
 */
it('tells a search without matches from a museum without contents', () => {
  const { rerender } = render(
    <StopPicker
      candidates={[venus as TourCandidate]}
      onPick={() => {}}
      onBrowse={() => {}}
      onWrite={() => {}}
    />,
    { wrapper: MantineProvider },
  )
  fireEvent.change(screen.getByLabelText('Add a stop'), { target: { value: 'qzx' } })
  expect(screen.getByText('No contents match “qzx”')).toBeDefined()
  rerender(<StopPicker candidates={[]} onPick={() => {}} onBrowse={() => {}} onWrite={() => {}} />)
  expect(screen.getByText('No contents available in this museum')).toBeDefined()
})
