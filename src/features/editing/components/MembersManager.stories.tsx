import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fireEvent, screen, spyOn, userEvent, waitFor } from 'storybook/test'
import { payloadSdk } from '@/payload-sdk'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MembersManager } from './MembersManager'

/** A museum's staff page (`museum/[id]/members`), as a super admin sees it. */
const meta = {
  title: 'Editing/MembersManager',
  component: MembersManager,
  decorators: [
    (Story) => (
      <QueryClientProvider client={new QueryClient()}>
        <Story />
      </QueryClientProvider>
    ),
  ],
  parameters: { nextjs: { navigation: { segments: [['lng', 'en']] } } },
  args: {
    museumId: 'museum-1',
    viewerId: 'admin',
    grantable: ['director', 'curator', 'verified'],
    members: [
      { membershipId: 'm1', userId: 'u1', name: 'Ada Rossi', username: 'ada', role: 'director' },
      { membershipId: 'm2', userId: 'u2', name: 'Luca Verdi', username: 'luca', role: 'curator' },
    ],
  },
} satisfies Meta<typeof MembersManager>

export default meta
type Story = StoryObj<typeof meta>

/** The SDK's writes, faked before each story and read by its checks. */
const fakeRemove = () => spyOn(payloadSdk, 'delete').mockResolvedValue({} as never)
const fakeUpdate = () => spyOn(payloadSdk, 'update').mockResolvedValue({} as never)
let remove: ReturnType<typeof fakeRemove>
let update: ReturnType<typeof fakeUpdate>

/** The bin beside a person asks before taking their role away. */
export const RemovalAsksFirst: Story = {
  beforeEach: () => {
    remove = fakeRemove()
  },
  play: async ({ canvas }) => {
    await fireEvent.click(canvas.getByRole('button', { name: 'Remove Luca Verdi from the staff' }))
    const dialog = await screen.findByRole('dialog')
    await expect(remove).not.toHaveBeenCalled()
    await expect(dialog).toHaveTextContent('They lose their role in this museum.')
    await fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith(expect.objectContaining({ id: 'm2' })))
  },
}

/**
 * Appointing a director drops the current one from the staff: the page says so
 * and waits for a yes. Any other role is saved right away.
 */
export const NewDirectorAsksFirst: Story = {
  beforeEach: () => {
    update = fakeUpdate()
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('combobox', { name: 'Role of Luca Verdi' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Director' }))
    const dialog = await screen.findByRole('dialog')
    await expect(update).not.toHaveBeenCalled()
    await expect(dialog).toHaveTextContent('Ada Rossi leaves the staff')
    await fireEvent.click(await screen.findByRole('button', { name: 'Change director' }))
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'm2', data: { role: 'director' } }),
      ),
    )
  },
}
