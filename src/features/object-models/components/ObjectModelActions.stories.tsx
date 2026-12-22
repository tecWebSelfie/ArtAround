import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, screen, userEvent, waitFor, within } from 'storybook/test'
import { ModelGenerationProviders } from '../../../../.storybook/model-generation-providers'
import { modelGenerationHandlers } from '@/mocks/model-generation.mock'
import { ObjectModelActions } from './ObjectModelActions'

/**
 * The object page's 3D model action for those who manage the object: it
 * opens the generation modal (preview, review, approval) without the map
 * editor's "Position".
 */
const meta = {
  title: 'Museum Map/Object Model Actions',
  component: ObjectModelActions,
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <Story />
      </ModelGenerationProviders>
    ),
  ],
  args: {
    objectId: 'catalog-object',
    name: 'Anfora',
    viewer: { id: 'user-001', isSuperAdmin: true },
  },
} satisfies Meta<typeof ObjectModelActions>
export default meta
type Story = StoryObj<typeof meta>

export const RegenerateGeneratedModel: Story = {
  args: { hasModel: true },
  parameters: { msw: { handlers: modelGenerationHandlers('ready') } },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Manage' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Regenerate 3D model/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Anfora' })).toBeNull())
    // Straight to the form that replaces the model.
    const dialog = await within(document.body).findByRole('dialog')
    await expect(
      within(dialog).findByRole('textbox', { name: /Describe the object/ }),
    ).resolves.toBeVisible()
    await expect(within(dialog).getByText('Current model')).toBeVisible()
    await expect(within(dialog).queryByRole('button', { name: 'Position' })).not.toBeInTheDocument()
  },
}

// The automatic generation failed or stood down: its managers start one.
export const GenerateMissingModel: Story = {
  args: { hasModel: false },
  parameters: { msw: { handlers: modelGenerationHandlers() } },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Manage' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Generate 3D model/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Anfora' })).toBeNull())
    const dialog = await within(document.body).findByRole('dialog')
    await expect(
      within(dialog).findByRole('button', { name: 'Generate preview' }),
    ).resolves.toBeVisible()
  },
}
