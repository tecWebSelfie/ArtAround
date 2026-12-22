// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { StopPicker } from '@/features/editing/components/StopPicker'

/**
 * Regression: the lists filtered in the browser (the tour editor's stops, the
 * museum and language switchers) looked for the typed text as it is: "caffe"
 * did not find "Caffè", nor "cecilia raphael" the content titled with both
 * words. They now match word by word, accents aside (`matchesWords`).
 */
beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(cleanup)

const candidates = [
  { id: 'a', title: 'Saint Cecilia listens', objectName: 'Ecstasy, by Raphaël' },
  { id: 'b', title: 'Caffè Greco', objectName: 'A view of Rome' },
] as Parameters<typeof StopPicker>[0]['candidates']

it.each([
  ['raphael cecilia', 'Saint Cecilia listens', 'Caffè Greco'],
  ['caffe', 'Caffè Greco', 'Saint Cecilia listens'],
])('finds a stop typed as "%s"', async (typed, found, hidden) => {
  render(
    <MantineProvider env="test">
      <StopPicker candidates={candidates} onPick={vi.fn()} />
    </MantineProvider>,
  )
  const field = screen.getByRole('combobox', { hidden: true })
  fireEvent.click(field)
  fireEvent.change(field, { target: { value: typed } })
  expect(await screen.findByText(found)).toBeTruthy()
  expect(screen.queryByText(hidden)).toBeNull()
})
