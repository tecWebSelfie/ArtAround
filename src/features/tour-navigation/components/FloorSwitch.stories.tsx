import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test'
import { FloorSwitch } from './FloorSwitch'

// The floor switch over the map: a menu button naming the floor shown, the
// visitor's floor marked; choosing another floor only shows it (the parent's
// `useShownFloor` keeps the choice). The list opens in a portal: query
// `screen`, not the canvas.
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
    const button = canvas.getByRole('button', { name: 'Floors: Ground floor, your floor' })
    await expect(button).toHaveTextContent('0 · Ground floor')
    await userEvent.click(button)
    await expect(await screen.findByRole('menuitemradio', { name: /Ground floor/ })).toBeChecked()
    await expect(screen.getByText('You are here')).toBeVisible()
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Piano nobile/ }))
    await expect(args.onChange).toHaveBeenCalledWith('level_second')
  },
}

/** Looking at another floor: the visitor's own stays marked in the list. */
export const LookingAtAnotherFloor: Story = {
  args: { shownId: 'level_second' },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Floors: Piano nobile' }))
    await expect(await screen.findByRole('menuitemradio', { name: /Piano nobile/ })).toBeChecked()
    await expect(screen.getByRole('menuitemradio', { name: /Ground floor/ })).not.toBeChecked()
    await expect(screen.getByText('You are here')).toBeVisible()
  },
}

/** A one-floor museum shows no switch. */
export const OneFloor: Story = {
  args: { floors: FLOORS.slice(0, 1) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('button')).toBeNull()
  },
}

/**
 * More floors than fit below the button (a phone held sideways has room for
 * three): the list stays on screen and scrolls, so every floor can be tapped.
 */
export const MoreFloorsThanRoom: Story = {
  args: {
    floors: Array.from({ length: 40 }, (_, i) => ({
      id: `f${i}`,
      name: `Floor ${i}`,
      ordinal: i,
      baseY: i * 4,
    })),
    shownId: 'f0',
    visitorId: 'f0',
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Floors:/ }))
    const menu = await screen.findByRole('menu')
    await waitFor(async () => {
      const { top, bottom } = menu.getBoundingClientRect()
      await expect(top).toBeGreaterThanOrEqual(0)
      await expect(bottom).toBeLessThanOrEqual(window.innerHeight)
    })
    await expect(getComputedStyle(menu).overflowY).toBe('auto')
  },
}
