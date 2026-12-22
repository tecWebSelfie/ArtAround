// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/mocks/i18n'
import type { Tour } from '@/payload-types'
import { TourProgress } from '@/features/tour-navigation/components/TourProgress'

/**
 * The tour's timeline (`TourProgress`) scrolls sideways on a long tour
 * through Mantine's `Scroller`, whose two arrows carry hard-coded English
 * labels ("Scroll left", "Scroll right"). Regression: an Italian visitor's
 * screen reader announced them in English; they name the stops they reveal,
 * in the visitor's language. Below md a phone has the drop-down list of the
 * stops instead of the row.
 */

vi.mock('next/navigation', () => ({
  useParams: () => ({ lng: 'it', id: 'museum-1', tourId: 'tour-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

// jsdom lacks what the Scroller and the timeline's centring call on mount.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)
Element.prototype.scrollIntoView = () => {}

/** A screen from md up (every `min-width` query matches) or a phone (none does). */
const screenIs = (wide: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: wide && query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }) as unknown as MediaQueryList,
  )

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

const contents = [
  { id: 'c1', title: 'First stop', durationSeconds: 30 },
  { id: 'c2', title: 'Second stop', durationSeconds: 40 },
] as unknown as Tour['contents']

describe('TourProgress scroll arrows', () => {
  it('are labelled in the visitor’s language, not Mantine’s English', async () => {
    screenIs(true)
    await i18n.changeLanguage('it')
    render(
      <MantineProvider>
        <TourProgress contents={contents} step={0} />
      </MantineProvider>,
    )
    expect(screen.queryByRole('button', { name: 'Scroll left', hidden: true })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Scroll right', hidden: true })).toBeNull()
    expect(screen.getByRole('button', { name: 'Tappe precedenti', hidden: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tappe successive', hidden: true })).toBeTruthy()
  })
})

describe('TourProgress on a phone', () => {
  it('shows only the current stop and drops down the list of them all', async () => {
    screenIs(false)
    render(
      <MantineProvider env="test">
        <TourProgress contents={contents} step={1} />
      </MantineProvider>,
    )
    expect(screen.queryByText('First stop')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Second stop.*All the stops/ }))
    const list = within(await screen.findByRole('dialog'))
    // The bookends and both stops, in order, the current one marked.
    expect(list.getByText('Start')).toBeTruthy()
    expect(list.getByRole('button', { name: /First stop/ })).toBeTruthy()
    expect(list.getByText('Second stop').closest('[aria-current="step"]')).not.toBeNull()
    expect(list.getByText('End')).toBeTruthy()
  })
})
