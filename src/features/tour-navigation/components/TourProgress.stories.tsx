import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type { Tour } from '@/payload-types'
import { expect } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { TourProgress } from './TourProgress'

// The tour's timeline in the navigation header: Start, the stops, then the
// quiz. The first stop is behind the visitor, the second is the current one.
const stop = (id: string, title: string, durationSeconds: number) => ({
  id,
  title,
  durationSeconds,
})
const meta = {
  title: 'Tour Navigation/Tour Progress',
  component: TourProgress,
  parameters: {
    nextjs: {
      navigation: {
        segments: [
          ['lng', 'en'],
          ['id', 'museum'],
          ['tourId', 'tour'],
        ],
      },
    },
  },
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <Story />
      </ModelGenerationProviders>
    ),
  ],
  args: {
    contents: [
      stop('one', 'The Dioscuri of Locri', 28),
      stop('two', 'Riace Bronze A', 30),
      stop('three', 'Riace Bronze B', 27),
    ] as unknown as Tour['contents'],
    step: 1,
    entranceLabel: 'Main entrance',
    hasQuiz: true,
  },
} satisfies Meta<typeof TourProgress>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Done stops step back by color, never by fading: they can still be opened,
 * and at 65% opacity their dimmed detail read at 3.3:1, below AA.
 */
export const DoneStopsStayReadable: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('Main entrance')).toBeVisible()
    const done = canvasElement.querySelectorAll('[data-state="done"]')
    await expect(done).toHaveLength(2)
    for (const item of done)
      for (const element of [item, ...item.querySelectorAll('*')])
        await expect(getComputedStyle(element).opacity).toBe('1')
  },
}
