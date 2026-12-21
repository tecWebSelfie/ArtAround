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

/** The surrounding form's submit, in the story that has one. */
const onSubmit = fn()

const meta = {
  title: 'Editing/Stop Picker',
  component: StopPicker,
  args: { candidates, onPick: fn(), onBrowse: fn(), onWrite: fn() },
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
    // The match, then the way to the full search.
    await expect(options).toHaveLength(2)
    await expect(options[0]).toHaveTextContent('The Salt Seller, in depth')
    // The paid stop carries its price in words, never color alone.
    await expect(options[0]).toHaveTextContent('€')
  },
}

export const CarriesTheSearchOn: Story = {
  name: 'Leaves for the full search with the text typed, by keyboard',
  args: {
    candidates: Array.from({ length: 8 }, (_, index) => ({
      ...candidates[0]!,
      id: `many-${index}`,
      title: `Venus, version ${index + 1}`,
    })),
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.type(input, 'venus')
    // Five quick matches, then the action.
    await expect(await within(document.body).findAllByRole('option')).toHaveLength(6)
    await userEvent.keyboard('{ArrowUp}')
    await expect(
      within(document.body).getByRole('option', { name: 'Search “venus” in all contents' }),
    ).toHaveAttribute('data-combobox-selected', 'true')
    await userEvent.keyboard('{Enter}')
    await expect(args.onBrowse).toHaveBeenCalledWith('venus')
    await expect(args.onPick).not.toHaveBeenCalled()
  },
}

export const NoMatch: Story = {
  name: 'Nothing matches: browse everything or write it',
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.type(input, 'guernica')
    const body = within(document.body)
    await body.findByText('No contents match “guernica”')
    // The full search would find nothing either: it opens without the text.
    await userEvent.click(body.getByRole('option', { name: 'Browse contents' }))
    await expect(args.onBrowse).toHaveBeenCalledWith('')
    await userEvent.click(body.getByRole('option', { name: 'Write a new content: “guernica”' }))
    await expect(args.onWrite).toHaveBeenCalledWith('guernica')
  },
}

export const NothingToAdd: Story = {
  name: 'A museum with no readable contents',
  args: { candidates: [] },
  play: async ({ canvas }) => {
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.click(input)
    await within(document.body).findByText('No contents available in this museum')
    await expect(within(document.body).getAllByRole('option')).toHaveLength(1)
  },
}

export const EnterKeepsTheForm: Story = {
  name: 'Enter on a search never submits the tour form',
  render: (args) => (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <StopPicker {...args} />
      <button type="submit">Save</button>
    </form>
  ),
  play: async ({ canvas }) => {
    onSubmit.mockClear()
    const input = canvas.getByRole('combobox', { name: 'Add a stop' })
    await userEvent.type(input, 'salt{Enter}')
    await expect(onSubmit).not.toHaveBeenCalled()
  },
}
