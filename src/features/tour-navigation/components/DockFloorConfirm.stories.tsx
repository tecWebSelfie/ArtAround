import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { DockFloorConfirm } from './NavigationDock'

// The floor step's "I'm on floor N": the floor switch's stack with a badge
// pointing the way the ride goes. Tapping it is the only thing that moves the
// visitor to another floor (GPS can't tell floors apart).
const meta = {
  title: 'Tour Navigation/Dock Floor Confirm',
  component: DockFloorConfirm,
  decorators: [
    (Story) => (
      <div className="p-8">
        <Story />
      </div>
    ),
  ],
  args: { floor: 'Livello C', direction: 'up', onConfirm: fn() },
} satisfies Meta<typeof DockFloorConfirm>
export default meta
type Story = StoryObj<typeof meta>

/** Going up: the badge points up; a tap confirms the new floor. */
export const Up: Story = {
  play: async ({ canvas, args }) => {
    const button = canvas.getByRole('button', { name: "I'm on Livello C" })
    await expect(button.querySelector('.lucide-arrow-up')).not.toBeNull()
    await userEvent.click(button)
    await expect(args.onConfirm).toHaveBeenCalledOnce()
  },
}

/** Going down: the badge points down. */
export const Down: Story = {
  args: { floor: 'Livello D', direction: 'down' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: "I'm on Livello D" })
    await expect(button.querySelector('.lucide-arrow-down')).not.toBeNull()
  },
}
