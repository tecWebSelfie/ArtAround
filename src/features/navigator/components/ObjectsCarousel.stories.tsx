import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { expect } from 'storybook/test'

import { mockObjectAmphora, mockObjectsList } from '@/mocks/object.mock'

import { ObjectsCarousel } from './ObjectsCarousel'
import { serverComponentStory } from '@/mocks/server-component'

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
const ObjectsCarouselStory = serverComponentStory(ObjectsCarousel)

const meta = {
  title: 'Objects Carousel',
  ...ObjectsCarouselStory,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ObjectsCarouselStory.component>

type Story = StoryObj<typeof meta>

export default meta

export const Default: Story = {
  args: {
    objects: mockObjectsList,
  },
  play: async ({ canvas, canvasElement }) => {
    // Regression guard: populated objects must render as carousel slides
    await expect(canvas.findByText('Anfora a figure rosse')).resolves.toBeTruthy()
    await expect(canvas.findByText('Mosaico pavimentale')).resolves.toBeTruthy()
    // The slide position is announced once, through i18next: Mantine's own
    // English region ("Slide 1 of 3" on every Italian page) is hidden.
    const mantineRegion = canvasElement.querySelector(
      '[aria-roledescription="carousel"] > [role="status"]',
    )
    await expect(mantineRegion && getComputedStyle(mantineRegion).display).toBe('none')
    const announced = canvas
      .getAllByRole('status')
      .filter((node) => /Slide/.test(node.textContent ?? ''))
    await expect(canvas.getByRole('region', { name: 'Objects' })).toBeTruthy()
    // Each slide is named by its card, not Mantine's English "Carousel slide".
    await expect(canvas.getByRole('group', { name: 'Anfora a figure rosse' })).toBeTruthy()
    await expect(canvas.queryByRole('group', { name: 'Carousel slide' })).toBeNull()
    await expect(announced.map((node) => node.textContent)).toEqual([
      `Slide 1 of ${mockObjectsList.length}`,
    ])
  },
}

export const Single: Story = {
  args: {
    objects: [mockObjectAmphora],
  },
}

export const Empty: Story = {
  args: {
    objects: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.findByText('No objects available')).resolves.toBeTruthy()
  },
}

export const Unpopulated: Story = {
  args: {
    objects: ['object-1', 'object-2'],
  },
  play: async ({ canvas }) => {
    // String IDs are un-populated relations: nothing to show, empty state instead of a crash
    await expect(canvas.findByText('No objects available')).resolves.toBeTruthy()
  },
}
