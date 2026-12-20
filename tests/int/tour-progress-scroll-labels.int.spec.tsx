// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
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
 * in the visitor's language.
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

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

const contents = [
  { id: 'c1', title: 'First stop', durationSeconds: 30 },
  { id: 'c2', title: 'Second stop', durationSeconds: 40 },
] as unknown as Tour['contents']

describe('TourProgress scroll arrows', () => {
  it('are labelled in the visitor’s language, not Mantine’s English', async () => {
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
