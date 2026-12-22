import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { Group } from '@mantine/core'
import { expect, userEvent } from 'storybook/test'
import { stopSelection } from '@/features/tours/lib/stop-selection'
import { StopSelectionBar, StopToggle } from './StopSelection'

const returnTo = '/en/tour/tour-1/edit'

/** Several stops ticked in the contents search, then added to the tour in one go. */
const meta = {
  title: 'Search/Stop Selection',
  component: StopSelectionBar,
  args: { returnTo, have: ['c'] },
  beforeEach: () => stopSelection.save(returnTo, null),
  render: (args) => (
    <>
      <Group mb="md">
        <StopToggle returnTo={returnTo} id="a" title="Venus" />
        <StopToggle returnTo={returnTo} id="b" title="Salt" />
      </Group>
      <StopSelectionBar {...args} />
    </>
  ),
} satisfies Meta<typeof StopSelectionBar>
export default meta
type Story = StoryObj<typeof meta>

export const AddsSeveral: Story = {
  name: 'Adds the ticked stops in the order chosen',
  play: async ({ canvas }) => {
    // Nothing chosen: no bar.
    await expect(canvas.queryByRole('button', { name: 'Clear selection' })).toBeNull()
    const venus = canvas.getByRole('checkbox', { name: 'Add to tour: Venus' })
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Add to tour: Salt' }))
    await expect(canvas.getByRole('link', { name: 'Add 1 stop' })).toBeVisible()
    await userEvent.click(venus)
    await expect(canvas.getByRole('link', { name: 'Add 2 stops' })).toHaveAttribute(
      'href',
      `${returnTo}?draft=1&add=b%2Ca`,
    )
    // Ticking again takes it back.
    await userEvent.click(venus)
    await expect(venus).not.toBeChecked()
    await userEvent.click(canvas.getByRole('button', { name: 'Clear selection' }))
    await expect(canvas.queryByRole('button', { name: 'Clear selection' })).toBeNull()
  },
}

export const AlreadyInTheTour: Story = {
  name: 'Leaves out a stop the tour already has',
  beforeEach: () => stopSelection.save(returnTo, ['a', 'c']),
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'Add 1 stop' })).toBeVisible()
  },
}
