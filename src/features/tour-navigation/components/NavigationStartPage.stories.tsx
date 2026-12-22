import { mockTourFull } from '@/mocks/tour.mock'
import { Meta, StoryObj } from '@storybook/nextjs-vite'
import NavigationPage from './NavigationStartPage'
import { expect } from 'storybook/test'
import { serverComponentStory } from '@/mocks/server-component'

// Async Server Component: resolved in a Storybook loader before render (see serverComponentStory).
const NavigationPageStory = serverComponentStory(NavigationPage)

const meta = {
  title: 'Frontend/Navigator/TourNavigatorHome',
  ...NavigationPageStory,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof NavigationPageStory.component>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    tour: mockTourFull,
    lng: 'en',
  },
  // A page of its own: one main landmark, headed by the tour's name.
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('main')).toContainElement(
      canvas.getByRole('heading', { level: 1, name: mockTourFull.title }),
    )
  },
}
