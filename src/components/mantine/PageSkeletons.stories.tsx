import { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect } from 'storybook/test'
import { DetailPageSkeleton, ResultsPageSkeleton } from './PageSkeletons'

/** Loading states of the slow dynamic pages (their `loading.tsx`). */
const meta = {
  component: DetailPageSkeleton,
  args: { label: 'Loading page' },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DetailPageSkeleton>

export default meta
type Story = StoryObj<typeof meta>

/** Object, tour, content and museum pages: cover over text, two panes from md. */
export const Detail: Story = {
  play: async ({ canvas }) => {
    // A busy landmark with a spoken status, not a silent grey page.
    await expect(canvas.getByRole('main')).toHaveAttribute('aria-busy', 'true')
    await expect(canvas.getByRole('status')).toHaveTextContent('Loading page')
  },
}

/** Searches and the marketplace: title, search field and the results grid. */
export const Results: Story = {
  render: (args) => <ResultsPageSkeleton {...args} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('main')).toHaveAttribute('aria-busy', 'true')
    await expect(canvas.getByRole('status')).toHaveTextContent('Loading page')
  },
}
