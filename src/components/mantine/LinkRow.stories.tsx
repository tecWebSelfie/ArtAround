import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { Stack } from '@mantine/core'
import { Landmark } from 'lucide-react'
import type { Route } from 'next'
import { expect } from 'storybook/test'

import { mockContentMinimal } from '@/mocks/content.mock'
import { serverComponentStory } from '@/mocks/server-component'
import { mockTourNoThumbnail, mockTourSecond } from '@/mocks/tour.mock'
import { ContentLinkRow, LinkRow, TourLinkRow } from './LinkRow'

// The rows of the detail pages, side by side: a museum, a tour with its own
// thumbnail, one that borrows a stop's picture, one with neither (the grape
// icon) and a content with its badges. Async Server Component (`ContentLinkRow`
// reads translations): resolved in a Storybook loader (serverComponentStory).
const LinkRowsStory = serverComponentStory(async (_props: object) => (
  <Stack gap="xs" maw={480}>
    <LinkRow
      href={'/en/museum/museum-001' as Route}
      fallbackIcon={<Landmark size={22} aria-hidden />}
      fallbackColor="museum"
      title="Museo Archeologico"
      subtitle="Napoli"
    />
    <TourLinkRow lng="en" tour={mockTourSecond} subtitle="6 stops" />
    <TourLinkRow
      lng="en"
      tour={{
        ...mockTourNoThumbnail,
        title: 'Borrows a stop',
        stopPicture: { url: '/icons/building.webp' },
      }}
      subtitle="4 stops"
    />
    <TourLinkRow lng="en" tour={{ ...mockTourNoThumbnail, title: 'No picture at all' }} />
    <ContentLinkRow lng="en" content={mockContentMinimal} />
  </Stack>
))

const meta = {
  title: 'Mantine/LinkRow',
  ...LinkRowsStory,
  // Rows bleed 8px into the page padding on hover.
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
} satisfies Meta<typeof LinkRowsStory.component>

export default meta
type Story = StoryObj<typeof meta>

export const Rows: Story = {
  play: async ({ canvas }) => {
    const picture = async (name: RegExp) =>
      (await canvas.findByRole('link', { name })).querySelector('img')?.getAttribute('src')
    await expect(picture(/Borrows a stop/)).resolves.toBe('/icons/building.webp')
    await expect(picture(/No picture at all/)).resolves.toBeUndefined()
    const content = await canvas.findByRole('link', { name: new RegExp(mockContentMinimal.title) })
    await expect(content.getAttribute('href')).toMatch(/\/en\/content\//)
    // Its difficulty badge (the label follows the story's language).
    await expect(content.querySelector('.mantine-Badge-root')).not.toBeNull()
  },
}
