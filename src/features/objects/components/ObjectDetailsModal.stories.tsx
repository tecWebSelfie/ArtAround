import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { Modal } from '@mantine/core'
import { expect, within } from 'storybook/test'

import { mockContentMinimal, mockContentSecond } from '@/mocks/content.mock'
import { mockTourNoThumbnail, mockTourSecond } from '@/mocks/tour.mock'
import type { ObjectRelated } from '@/features/objects/lib/object-related'
import {
  createObject,
  mockObjectMosaicNoThumbnail,
  mockObjectNoDescription,
  mockObjectNoContents,
} from '@/mocks/object.mock'

import type { WorkSubjects } from '@/features/subjects/lib/subjects'
import { ObjectDetailsContent } from './ObjectDetailsModal'
import { serverComponentStory } from '@/mocks/server-component'

const mockObjectWithContents = createObject({
  contents: [mockContentMinimal, mockContentSecond],
})

/** What `loadObjectRelated` reads around a work: its contents, tours and museum. */
const mockRelated: ObjectRelated = {
  contents: [mockContentMinimal, mockContentSecond],
  tours: [
    { ...mockTourSecond, stops: 6 },
    // No thumbnail of its own: it borrows a stop's picture.
    {
      ...mockTourNoThumbnail,
      title: 'Ceramiche e bronzi',
      stopPicture: { url: '/icons/building.webp' },
      stops: 4,
    },
  ],
  museum: { id: 'museum-001', name: 'Museo Archeologico', city: 'Napoli', picture: null },
}

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
const ObjectDetailsModalStory = serverComponentStory(
  async ({
    object,
    subjects,
    related,
  }: {
    object: typeof mockObjectWithContents
    subjects?: WorkSubjects
    related?: Partial<ObjectRelated>
  }) => (
    <Modal
      opened
      title={object.name}
      onClose={() => {}}
      closeButtonProps={{ 'aria-label': 'Close' }}
    >
      <ObjectDetailsContent object={object} subjects={subjects} related={related} />
    </Modal>
  ),
)

const meta = {
  title: 'Object Details Modal',
  ...ObjectDetailsModalStory,
  parameters: {
    layout: 'fullscreen',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof ObjectDetailsModalStory.component>

export default meta

type Story = StoryObj<typeof meta>

/** The work with its contents, tours and museum as the shared rows. */
export const Default: Story = {
  args: {
    object: mockObjectWithContents,
    related: mockRelated,
  },
  play: async () => {
    const body = within(document.body)
    // The object name renders twice: modal header title + content Title
    await expect(body.findAllByText('Anfora a figure rosse')).resolves.toHaveLength(2)
    await expect(
      body.findByText(
        'Anfora attica a figure rosse con scena di banchetto, databile al V secolo a.C.',
      ),
    ).resolves.toBeTruthy()
    await expect(body.findByRole('heading', { name: 'Contents about it' })).resolves.toBeTruthy()
    await expect(body.findByText('Storia della ceramica attica')).resolves.toBeTruthy()
    await expect(body.findByText('Il restauro del bronzo')).resolves.toBeTruthy()
    // Tours: each row links to its tour, with its own or a stop's picture.
    await expect(body.findByRole('heading', { name: 'Tours that stop here' })).resolves.toBeTruthy()
    const borrowed = await body.findByRole('link', { name: /Ceramiche e bronzi/ })
    await expect(borrowed.querySelector('img')?.getAttribute('src')).toBe('/icons/building.webp')
    await expect(body.findByText('6 stops')).resolves.toBeTruthy()
    // The museum row links to its page.
    const museum = await body.findByRole('link', { name: /Museo Archeologico/ })
    await expect(museum.getAttribute('href')).toMatch(/\/museum\/museum-001$/)
  },
}

export const WithoutThumbnail: Story = {
  args: {
    object: mockObjectMosaicNoThumbnail,
  },
  play: async () => {
    const body = within(document.body)
    await expect(body.findAllByText('Mosaico pavimentale')).resolves.toHaveLength(2)
    // A null thumbnail falls back to the placeholder picture (DetailCover). It is
    // decorative (empty alt, so role "presentation"): the name is the title.
    await expect(body.getByRole('presentation')).toBeInTheDocument()
  },
}

/** Regression: the paragraphs typed in the description ran into one another. */
export const DescriptionInParagraphs: Story = {
  args: { object: { ...mockObjectWithContents, description: 'First line.\n\nSecond line.' } },
  play: async () => {
    const description = await within(document.body).findByText(/First line\./)
    await expect(getComputedStyle(description).whiteSpace).toBe('pre-line')
  },
}

export const WithoutDescription: Story = {
  args: {
    object: mockObjectNoDescription,
  },
  play: async () => {
    const body = within(document.body)
    await expect(body.findAllByText('Anfora a figure rosse')).resolves.toHaveLength(2)
  },
}

export const WithoutRelatedContents: Story = {
  args: {
    object: mockObjectNoContents,
  },
  play: async () => {
    const body = within(document.body)
    await expect(body.findAllByText('Anfora a figure rosse')).resolves.toHaveLength(2)
    await expect(body.queryByText('Related contents')).not.toBeInTheDocument()
  },
}

/** A work linked to its Wikidata subjects: author and style link to their pages. */
export const WithSubjects: Story = {
  args: {
    object: createObject({ name: 'Ecstasy of Saint Cecilia', dating: 'c. 1514–1516' }),
    subjects: {
      creators: [{ id: 'subject-raphael', name: 'Raphael', kind: 'person' }],
      movements: [{ id: 'subject-high-renaissance', name: 'High Renaissance', kind: 'movement' }],
      events: [],
    },
  },
  play: async () => {
    const body = within(document.body)
    const author = await body.findByRole('link', { name: 'Raphael' })
    await expect(author.getAttribute('href')).toMatch(/\/subject\/subject-raphael$/)
    await expect(body.findByRole('link', { name: 'High Renaissance' })).resolves.toBeTruthy()
    await expect(body.findByText(/c\. 1514–1516/)).resolves.toBeTruthy()
  },
}
