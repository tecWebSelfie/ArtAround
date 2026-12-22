// @vitest-environment jsdom
import { AppShell, MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import type { Tour } from '@/payload-types'
import TourPage from '@/features/tours/components/TourPage'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('next/navigation', () => ({ useParams: () => ({ lng: 'it' }) }))
vi.mock('@/features/tours/components/TourPageParts', () => ({
  TourFigures: () => null,
  // Holds the author's "Manage", beside the title.
  TourHeading: ({ manage }: { manage: React.ReactNode }) => manage,
  TourStops: () => null,
}))
vi.mock('@/features/shell/components/BackButton', () => ({ BackButton: () => null }))
vi.mock('@/features/museums/components/MuseumModeOffer', () => ({ MuseumModeOffer: () => null }))
vi.mock('@/components/mantine/DetailCover', () => ({ DetailCover: () => null }))
vi.mock('@/features/checkout/hooks/use-checkout', () => ({ useCheckout: () => ({}) }))
vi.mock('@/components/mantine/ProgressLink', () => ({
  ProgressLink: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))
beforeAll(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as never
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never
})
afterEach(cleanup)

const tour = { id: 'tour1', title: 'A tour', museum: 'm1', contents: [] } as unknown as Tour
const show = (canEdit: boolean) =>
  render(
    <MantineProvider>
      <AppShell>
        <TourPage tour={tour} price={450} lockedContentIds={['c1']} isSignedIn canEdit={canEdit} />
      </AppShell>
    </MantineProvider>,
  )
// The actions are drawn twice: in the phone's footer and in the summary pane.
const href = (name: string) => screen.getAllByText(name)[0]?.closest('a')?.getAttribute('href')

/**
 * Regression: once a stop by another author had a price, the tour's author
 * found "Unlock" in the place of "Edit tour", and "Replace the paid contents"
 * opened a copy instead of their own tour. Editing is now under "Manage".
 */
it('lets the author edit a tour that holds a paid stop of someone else', async () => {
  show(true)
  fireEvent.click(screen.getAllByText('Manage')[0]!)
  await screen.findByText('Edit tour')
  expect(href('Edit tour')).toBe('/it/tour/tour1/edit')
  fireEvent.click(screen.getAllByText('Unlock for {{price}}')[0]!)
  await screen.findByText('Replace the paid contents')
  expect(href('Replace the paid contents')).toBe('/it/tour/tour1/edit')
})

it('still sends anyone else to their own copy', async () => {
  show(false)
  expect(screen.queryByText('Manage')).toBeNull()
  fireEvent.click(screen.getAllByText('Unlock for {{price}}')[0]!)
  await screen.findByText('Replace the paid contents')
  expect(href('Replace the paid contents')).toBe('/it/tour/new?from=tour1')
})
