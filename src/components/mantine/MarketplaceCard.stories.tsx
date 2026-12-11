import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect } from 'storybook/test'

import {
  MarketplaceCard,
  type MarketplaceCardLabels,
} from '@/features/marketplace/components/MarketplaceCard'

const labels: MarketplaceCardLabels = {
  free: 'Free',
  tour: 'Tour',
  content: 'Content',
  user: 'Person',
  object: 'Object',
  viewProfile: 'View profile',
  viewObject: 'View object',
  min: 'min',
  difficulty: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  atMuseum: (name) => `Museum: ${name}`,
  byAuthor: (name) => `By ${name}`,
  cardLabel: ({ kind, title, price }) => [`${kind}: ${title}`, price].filter(Boolean).join(', '),
}

const meta = {
  title: 'Marketplace/Card',
  component: MarketplaceCard,
  args: {
    locale: 'en',
    labels,
    item: {
      kind: 'tour',
      key: 'tour:t1',
      id: 't1',
      title: 'Little explorers',
      description: 'A family visit: dragons, angels and a knight turned monk.',
      createdAt: '2026-11-17T00:00:00.000Z',
      museumName: 'Pinacoteca Nazionale di Bologna',
      authorName: 'Giulia Fontana',
      priceCents: 0,
      currency: 'eur',
      durationMinutes: 35,
    },
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 320 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MarketplaceCard>

export default meta
type Story = StoryObj<typeof meta>

/** WCAG relative luminance of a computed `rgb()` or `color(srgb …)` color. */
function luminance(color: string) {
  // `color-mix()` computes to `color(srgb r g b)`, channels from 0 to 1.
  const scale = color.startsWith('color(') ? 1 : 255
  const [r, g, b] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((value) => {
    const channel = Number(value) / scale
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/**
 * A free tour, light theme: the "Free" label keeps AA contrast on the white
 * card. Mantine's green.8 measured 3.4:1 on the deployed marketplace.
 */
export const FreeTour: Story = {
  globals: { theme: 'light' },
  play: async ({ canvas }) => {
    const free = canvas.getByText('Free')
    const color = getComputedStyle(free).color
    await expect(color).toMatch(/^(rgb|color\(srgb)/)
    const text = luminance(color)
    const ratio = (1 + 0.05) / (text + 0.05)
    await expect(ratio).toBeGreaterThanOrEqual(4.5)
  },
}
