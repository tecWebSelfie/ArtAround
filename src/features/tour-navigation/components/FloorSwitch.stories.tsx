import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn } from 'storybook/test'
import { FloorSwitch } from './FloorSwitch'

// The floor switch over the map: the visitor's floor is marked, choosing
// another floor only shows it (the parent's `useShownFloor` keeps the choice).
const FLOORS = [
  { id: 'level_ground', name: null, ordinal: 0, baseY: 0 },
  { id: 'level_first', name: null, ordinal: 1, baseY: 4 },
  { id: 'level_second', name: 'Piano nobile', ordinal: 2, baseY: 8 },
]

const meta = {
  title: 'Tour Navigation/Floor Switch',
  component: FloorSwitch,
  decorators: [
    (Story) => (
      <div className="p-8">
        <Story />
      </div>
    ),
  ],
  args: {
    floors: FLOORS,
    shownId: 'level_ground',
    visitorId: 'level_ground',
    onChange: fn(),
  },
} satisfies Meta<typeof FloorSwitch>
export default meta
type Story = StoryObj<typeof meta>

/** On the visitor's floor; picking another floor asks to show it. */
export const OnYourFloor: Story = {
  play: async ({ canvas, args }) => {
    const group = canvas.getByRole('radiogroup', { name: 'Floor shown' })
    await expect(group).toBeVisible()
    await expect(canvas.getByRole('radio', { name: 'Ground floor, your floor' })).toBeChecked()
    await canvas.getByText('Piano nobile').click()
    await expect(args.onChange).toHaveBeenCalledWith('level_second')
  },
}

/** Looking at another floor: the visitor's own stays marked. */
export const LookingAtAnotherFloor: Story = {
  args: { shownId: 'level_second' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: 'Piano nobile' })).toBeChecked()
    await expect(canvas.getByRole('radio', { name: 'Ground floor, your floor' })).not.toBeChecked()
  },
}

/** A one-floor museum shows no switch. */
export const OneFloor: Story = {
  args: { floors: FLOORS.slice(0, 1) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[role="radiogroup"]')).toBeNull()
  },
}
