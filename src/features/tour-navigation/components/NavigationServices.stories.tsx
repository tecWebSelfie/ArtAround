import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { Accessibility, DoorOpen, Info, ShoppingBag, Toilet, Utensils } from 'lucide-react'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { NavigationServices, NavigationServicesMenu } from './NavigationServices'

// The services rail over the map: every shortcut in sight, one tap each, its
// state on `aria-pressed`; on a phone-wide strip the rail scrolls sideways
// instead of wrapping onto more map height.
const meta = {
  title: 'Tour Navigation/Services',
  component: NavigationServices,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <div className="p-4">
          <Story />
        </div>
      </ModelGenerationProviders>
    ),
  ],
  args: {
    actions: [
      {
        id: 'exit',
        label: 'Nearest exit',
        Icon: DoorOpen,
        color: 'red',
        active: false,
        onSelect: fn(),
      },
      {
        id: 'wheelchair',
        label: 'Wheelchair route',
        Icon: Accessibility,
        color: 'blue',
        active: true,
        onSelect: fn(),
      },
    ],
  },
} satisfies Meta<typeof NavigationServices>
export default meta
type Story = StoryObj<typeof meta>

/** No trigger to open first: each service is a button on the overlay. */
export const ChooseService: Story = {
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('group', { name: 'Services' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Wheelchair route' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const exit = canvas.getByRole('button', { name: 'Nearest exit' })
    await expect(exit).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(exit)
    await expect(args.actions[0]!.onSelect).toHaveBeenCalledOnce()
    // Regression: the button clipped the ring that says a service is active,
    // so the wheelchair route looked the same on and off.
    await expect(canvas.getByRole('button', { name: 'Wheelchair route' })).toHaveStyle({
      overflow: 'visible',
    })
    // The rail stays: choosing a destination doesn't hide the others.
    await expect(canvas.getByRole('button', { name: 'Wheelchair route' })).toBeVisible()
  },
}

/** Tapping the active service again (here from the keyboard) asks to return to the tour. */
export const ToggleActiveWithKeyboard: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.tab()
    await userEvent.tab()
    await expect(canvas.getByRole('button', { name: 'Wheelchair route' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(args.actions[1]!.onSelect).toHaveBeenCalledOnce()
  },
}

/**
 * Every shortcut a museum can have, on a phone-wide strip: below md one line
 * that scrolls sideways (labels never wrap), not a block of rows over the
 * map; from md the pills wrap instead.
 */
export const PhoneRailScrolls: Story = {
  decorators: [
    (Story) => (
      <div className="w-[22rem] overflow-hidden">
        <Story />
      </div>
    ),
  ],
  args: {
    actions: [
      {
        id: 'bathrooms',
        label: 'Toilets',
        Icon: Toilet,
        color: 'blue',
        active: false,
        onSelect: fn(),
      },
      { id: 'food', label: 'Food', Icon: Utensils, color: 'green', active: true, onSelect: fn() },
      {
        id: 'infoPoint',
        label: 'Info point',
        Icon: Info,
        color: 'orange',
        active: false,
        onSelect: fn(),
      },
      { id: 'shop', label: 'Shop', Icon: ShoppingBag, color: 'red', active: false, onSelect: fn() },
      {
        id: 'exit',
        label: 'Nearest exit',
        Icon: DoorOpen,
        color: 'red',
        active: false,
        onSelect: fn(),
      },
      {
        id: 'wheelchair',
        label: 'Wheelchair route',
        Icon: Accessibility,
        color: 'blue',
        active: false,
        onSelect: fn(),
      },
    ],
  },
  play: async ({ canvas, args }) => {
    const rail = canvas.getByRole('group', { name: 'Services' })
    const buttons = canvas.getAllByRole('button')
    const tops = new Set(buttons.map((button) => button.getBoundingClientRect().top))
    if (window.matchMedia('(min-width: 62em)').matches) {
      // From md (a mouse can't swipe a rail) the pills wrap within the strip.
      await expect(tops.size).toBeGreaterThan(1)
      await expect(rail.scrollWidth).toBeLessThanOrEqual(rail.clientWidth)
    } else {
      // Below md: one line, the rest reached by scrolling the rail sideways.
      await expect(tops.size).toBe(1)
      await expect(rail.scrollWidth).toBeGreaterThan(rail.clientWidth)
    }
    const last = canvas.getByRole('button', { name: 'Wheelchair route' })
    last.scrollIntoView({ inline: 'end' })
    await userEvent.click(last)
    await expect(args.actions[5]!.onSelect).toHaveBeenCalledOnce()
  },
}

export const NoServices: Story = {
  args: { actions: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('group', { name: 'Services' })).not.toBeInTheDocument()
  },
}

/**
 * On a map squeezed to a strip the overlay swaps the rail for one Services
 * tool in the dock (`NavigationServicesMenu`): same actions, closed on
 * selection or Escape, focus back on the tool.
 */
export const SqueezedMapMenu: Story = {
  render: (args) => <NavigationServicesMenu {...args} />,
  play: async ({ canvas, canvasElement, args }) => {
    const trigger = canvas.getByRole('button', { name: /^Services$/ })
    await userEvent.click(trigger)
    const body = within(canvasElement.ownerDocument.body)
    await expect(body.getByRole('button', { name: 'Wheelchair route' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(body.getByRole('button', { name: 'Nearest exit' }))
    await expect(args.actions[0]!.onSelect).toHaveBeenCalledOnce()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(trigger)
    await userEvent.keyboard('{Escape}')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(trigger).toHaveFocus()
  },
}
