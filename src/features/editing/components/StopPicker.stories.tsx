import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import type { TourCandidate } from '@/features/tours/lib/tour-form-values'
import { StopPicker } from './StopPicker'

/**
 * The tour editor's "add a stop" field: option rows that mirror the
 * navigator search's result rows (thumb, title, the work, duration,
 * difficulty, locked price), picked by click or keyboard, and the empty
 * museum's honest message.
 */

// The fixture mirrors what `getTourEditorData` sends: a picture at card
// size (or null, drawn as the teal book mark), the work it is about, and
// the facts that weigh on the choice.
const candidates: TourCandidate[] = [
  {
    id: 'c1',
    title: 'The Birth of Venus, told simply',
    objectName: 'The Birth of Venus',
    price: 0,
    locked: false,
    imageUrl: 'https://placehold.co/96x96?text=Venus',
    difficulty: 'easy',
    durationSeconds: 90,
  },
  {
    id: 'c2',
    title: 'The Salt Seller, in depth',
    objectName: 'The Salt Seller',
    price: 450,
    locked: true,
    imageUrl: null,
    difficulty: 'hard',
    durationSeconds: 240,
  },
]

const meta = {
  title: 'Editing/Stop Picker',
  component: StopPicker,
  args: { candidates, onPick: fn() },
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <div style={{ width: 420 }}>
          <Story />
        </div>
      </ModelGenerationProviders>
    ),
  ],
} satisfies Meta<typeof StopPicker>
export default meta
type Story = StoryObj<typeof meta>

export const PicksAStop: Story = {
  name: 'Picks a stop from rich option rows',
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.click(input)
    // Rendered in a portal, outside the canvas.
    const option = await within(document.body).findByRole('option', {
      name: /The Birth of Venus, told simply/,
    })
    await userEvent.click(option)
    await expect(args.onPick).toHaveBeenCalledWith('c1')
  },
}

export const FiltersByTheWork: Story = {
  name: 'Filters by the work it is about',
  play: async ({ canvas }) => {
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.type(input, 'salt')
    const options = await within(document.body).findAllByRole('option')
    await expect(options).toHaveLength(1)
    await expect(options[0]).toHaveTextContent('The Salt Seller, in depth')
    // The paid stop carries its price in words, never color alone.
    await expect(options[0]).toHaveTextContent('€')
  },
}

export const NothingToAdd: Story = {
  name: 'A museum with no readable contents',
  args: { candidates: [] },
  play: async ({ canvas }) => {
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.click(input)
    await within(document.body).findByText('No contents available in this museum')
  },
}
