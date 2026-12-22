import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { Group, Title } from '@mantine/core'
import { expect, fn } from 'storybook/test'
import { GroupCountPill } from './GroupBadgePanel'

/** The group's head count beside the tour's title, without a LiveKit room. */
const meta = {
  title: 'Group/GroupCountPill',
  component: GroupCountPill,
  args: { count: 12, connected: true, warn: false, onClick: fn() },
} satisfies Meta<typeof GroupCountPill>
export default meta
type Story = StoryObj<typeof meta>

/**
 * Next to a long title on a phone (the row of `NavigationHeader`) the title
 * gives way, never the count: the pill used to shrink until its number was 0px
 * wide.
 */
export const KeepsItsCountBesideALongTitle: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 240 }}>
        <Group justify="center" gap="xs" wrap="nowrap">
          <Title size="h5" ta="center" lineClamp={1}>
            The Riace Bronzes and Magna Graecia
          </Title>
          <Story />
        </Group>
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const count = canvas.getByText('12')
    await expect(count.clientWidth).toBeGreaterThan(0)
    await expect(count.scrollWidth).toBeLessThanOrEqual(count.clientWidth)
  },
}
