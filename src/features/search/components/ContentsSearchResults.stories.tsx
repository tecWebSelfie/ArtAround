import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { expect, userEvent } from 'storybook/test'

import { mockContentMinimal, mockContentsList } from '@/mocks/content.mock'

import { stopSelection } from '@/features/tours/lib/stop-selection'

import { ContentsSearchResults } from './ContentsSearchResults'
import { serverComponentStory } from '@/mocks/server-component'

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
const ContentsSearchResultsStory = serverComponentStory(ContentsSearchResults)

const meta = {
  title: 'Search/Contents Results',
  ...ContentsSearchResultsStory,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ContentsSearchResultsStory.component>

type Story = StoryObj<typeof meta>

export default meta

export const Default: Story = {
  args: {
    contents: mockContentsList,
  },
  play: async ({ canvas }) => {
    // Regression guard: populated contents must render as result cards,
    // with difficulty and reading time alongside the title.
    await expect(canvas.findByText('Storia della ceramica attica')).resolves.toBeTruthy()
    await expect(canvas.findByText('Easy')).resolves.toBeTruthy()
    // Exact lengths in seconds, in localized units (src/lib/duration.ts).
    await expect(canvas.findByText('45 sec')).resolves.toBeTruthy()
    await expect(canvas.findByText('2 min 30 sec')).resolves.toBeTruthy()
  },
}

export const Single: Story = {
  args: {
    contents: [mockContentMinimal],
  },
}

export const Empty: Story = {
  args: {
    contents: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('No contents found')).resolves.toBeTruthy()
  },
}

export const Unpopulated: Story = {
  args: {
    contents: ['content-1', 'content-2'],
  },
  play: async ({ canvas }) => {
    // String IDs are un-populated relations: nothing to show, empty state instead of a crash
    await expect(canvas.findByText('No contents found')).resolves.toBeTruthy()
  },
}

// Tour picker (the tour editor's "Browse contents"): the first content is
// already a stop, the second is paid and locked, the rest can be added.
export const TourPicker: Story = {
  args: {
    contents: mockContentsList,
    picker: {
      museumId: 'museum-1',
      returnTo: '/en/tour/tour-1/edit',
      have: [mockContentsList[0]!.id],
    },
    objectNames: new Map([[mockContentsList[1]!.id, 'The Salt Seller']]),
    lockedPrices: new Map([[mockContentsList[1]!.id, 499]]),
  },
  beforeEach: () => stopSelection.save('/en/tour/tour-1/edit', null),
  play: async ({ canvas }) => {
    await expect(canvas.findByText('In the tour')).resolves.toBeTruthy()
    const adds = await canvas.findAllByRole('checkbox', { name: /^Add to tour: / })
    await expect(adds).toHaveLength(mockContentsList.length - 1)
    // A toggle: chosen here, added to the tour by the bar (`StopSelection.stories`).
    await userEvent.click(adds[0]!)
    await expect(adds[0]!).toBeChecked()
    await expect(canvas.getByText('The Salt Seller')).toBeVisible()
    await expect(canvas.findByText(/4[.,]99/)).resolves.toBeTruthy()
  },
}
