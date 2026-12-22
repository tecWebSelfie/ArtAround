import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { expect } from 'storybook/test'

import { createContent, mockContentSecond, mockContentThird } from '@/mocks/content.mock'
import { mockMuseumMinimal } from '@/mocks/museum.mock'
import { mockObjectFull, mockObjectNoMedia } from '@/mocks/object.mock'
import { serverComponentStory } from '@/mocks/server-component'
import { mockTourMinimal, mockTourNoThumbnail, mockTourSecond } from '@/mocks/tour.mock'
import { mockUserAuthor } from '@/mocks/user.mock'

import { FactList } from '@/components/mantine/FactList'
import { Stack } from '@mantine/core'
import { ContentDetails, ContentGlance, type ContentDetailsProps } from './ContentDetails'

// Async Server Components: resolved in a Storybook loader before render (see
// serverComponentStory). The page shows the glance facts under the title and
// the details below the text; the story stacks both.
const ContentDetailsStory = serverComponentStory(async (props: ContentDetailsProps) => (
  <Stack gap="xl">
    <FactList>
      <ContentGlance content={props.content} categories={props.categories} />
    </FactList>
    <ContentDetails {...props} />
  </Stack>
))

const meta = {
  title: 'Frontend/Content/ContentDetails',
  ...ContentDetailsStory,
  // The page's Container padding: link rows bleed 8px into it on hover.
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
} satisfies Meta<typeof ContentDetailsStory.component>

export default meta
type Story = StoryObj<typeof meta>

/** Every section: badges, pictures, sources, object + museum, author, tours, siblings. */
export const Full: Story = {
  args: {
    content: createContent({
      audience: 'children',
      price: 450,
      lfrs: { ratingsAverage: 4.4, ratingsCount: 12 },
      sources: [
        { id: 's1', label: 'Beazley, Attic Red-Figure Vase-Painters', url: null },
        { id: 's2', label: 'Beazley Archive Pottery Database', url: 'https://www.carc.ox.ac.uk/' },
      ],
    }),
    object: { ...mockObjectFull, artist: 'Pittore di Berlino', dating: 'c. 490 a.C.' },
    museum: mockMuseumMinimal,
    author: mockUserAuthor,
    categories: [
      { id: 'cat-1', name: 'Archeologia' },
      { id: 'cat-2', name: 'Ceramica' },
    ],
    images: [
      {
        id: 'img-1',
        url: '/icons/collection.webp',
        alt: 'Dettaglio della scena di banchetto',
      },
      {
        id: 'img-2',
        url: '/icons/collection.webp',
        alt: 'Retro del vaso',
      },
    ],
    tours: [mockTourMinimal, mockTourSecond],
    related: [mockContentSecond, mockContentThird],
  },
  play: async ({ canvas }) => {
    // The object section links to the object page and names its museum.
    const objectLink = await canvas.findByRole('link', { name: mockObjectFull.name })
    await expect(objectLink.getAttribute('href')).toMatch(/\/object\/object-full-001$/)
    await expect(canvas.findByRole('link', { name: mockMuseumMinimal.name })).resolves.toBeTruthy()
    // Paid but readable here (body present): "Unlocked", not a price.
    await expect(canvas.findByText('Unlocked')).resolves.toBeTruthy()
  },
}

/**
 * A content about an artist, not a work: the page names the artist and links
 * to them. It said nothing before, so a reader never learnt whom it was about.
 */
export const AboutAnArtist: Story = {
  args: {
    content: createContent({}),
    author: mockUserAuthor,
    subjects: [{ id: 'subject-1', name: 'Titian', description: 'Italian painter' }],
  },
  play: async ({ canvas }) => {
    const link = await canvas.findByRole('link', { name: /Titian/ })
    await expect(link.getAttribute('href')).toMatch(/\/subject\/subject-1$/)
    await expect(canvas.queryByText('About the object')).toBeNull()
  },
}

/** A free content whose object has no picture and nothing else around it. */
export const Minimal: Story = {
  args: {
    content: createContent({ license: 'cc-by-sa' }),
    rightsHolder: 'Giulia Fontana',
    object: mockObjectNoMedia,
  },
  play: async ({ canvas }) => {
    // Credit line: the holder and the licence linked to its Creative Commons deed.
    await expect(canvas.findByText(/© Giulia Fontana/)).resolves.toBeTruthy()
    const license = await canvas.findByRole('link', { name: 'CC BY-SA 4.0' })
    await expect(license.getAttribute('href')).toBe(
      'https://creativecommons.org/licenses/by-sa/4.0/',
    )
    // Told apart from the dimmed credit text by more than its color.
    await expect(getComputedStyle(license).textDecorationLine).toBe('underline')
    await expect(canvas.findByText('About the object')).resolves.toBeTruthy()
    await expect(canvas.queryByText('In these tours')).toBeNull()
  },
}

/** Paid and not bought: the body is withheld, so the price badge shows. */
export const Locked: Story = {
  args: {
    content: { ...createContent({ price: 299 }), body: undefined as never },
    object: mockObjectFull,
    museum: mockMuseumMinimal,
  },
}

/** A private content (src/features/permissions/lib/visibility.ts): its author sees the badge. */
export const Private: Story = {
  args: {
    content: createContent({ visibility: 'private' }),
    object: mockObjectNoMedia,
  },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('Private')).resolves.toBeTruthy()
  },
}

/**
 * Every row shows its element's own picture: the tour's thumbnail, else the
 * first stop's picture (as on the tour page); the icon only without either.
 */
export const TourPictures: Story = {
  args: {
    content: createContent(),
    tours: [
      mockTourSecond,
      {
        ...mockTourNoThumbnail,
        title: 'Borrows a stop',
        stopPicture: { url: '/icons/building.webp' },
      },
      { ...mockTourNoThumbnail, id: 'tour-bare-002', title: 'No picture at all' },
    ],
  },
  play: async ({ canvas }) => {
    const row = async (name: string) =>
      (await canvas.findByRole('link', { name: new RegExp(name) })).querySelector('img')
    await expect((await row(mockTourSecond.title))?.getAttribute('src')).toBe(
      '/icons/collection.webp',
    )
    await expect((await row('Borrows a stop'))?.getAttribute('src')).toBe('/icons/building.webp')
    await expect(await row('No picture at all')).toBeNull()
  },
}
