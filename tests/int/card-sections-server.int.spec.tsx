// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, render } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import {
  MarketplaceCard,
  type MarketplaceItem,
} from '@/features/marketplace/components/MarketplaceCard'

/**
 * In a Server Component `CardSection` is a client reference, so Mantine's
 * `Card` doesn't recognise it and leaves out the orientation its styles key
 * on: a wrapper stands in for that reference here.
 */
vi.mock('@mantine/core', async (original) => {
  const core = await original<typeof import('@mantine/core')>()
  return {
    ...core,
    CardSection: (props: ComponentProps<typeof core.CardSection>) => (
      <core.CardSection {...props} />
    ),
  }
})
vi.mock('@/components/mantine/ProgressLink', () => ({
  ProgressLink: ({ children }: { children: React.ReactNode }) => <a href="#card">{children}</a>,
}))
window.matchMedia ??= (() => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
})) as never
afterEach(cleanup)

// Regression: a white strip showed above every picture of the marketplace.
it('gives its sections the orientation that makes the picture reach the card edge', () => {
  const item = {
    kind: 'user',
    key: 'user:u',
    id: 'u',
    title: 'Giulia',
    username: 'giulia',
    createdAt: '2026-11-17T00:00:00.000Z',
  } satisfies MarketplaceItem
  const labels = { user: 'Person', viewProfile: 'View profile', cardLabel: () => 'Person: Giulia' }
  const { container } = render(
    <MantineProvider>
      <MarketplaceCard item={item} locale="en" labels={labels as never} />
    </MantineProvider>,
  )
  const sections = [...container.querySelectorAll('.mantine-Card-section')]
  expect(sections).toHaveLength(2)
  for (const section of sections) expect(section).toHaveProperty('dataset.orientation', 'vertical')
})
