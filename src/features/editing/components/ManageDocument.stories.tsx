import { Text } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type { Route } from 'next'
import { expect, screen, userEvent, waitFor } from 'storybook/test'
import { EditableSection, EditableSectionProvider } from './EditableSection'
import { ManageDocument } from './ManageDocument'

/**
 * "Manage" on a content, object or tour page: the document's tools in one
 * panel, opened from the same place on every page.
 */
const meta = {
  title: 'Editing/Manage Document',
  component: ManageDocument,
  args: { collection: 'contents', id: 'content-1', name: 'Spot the armour', canEdit: true },
} satisfies Meta<typeof ManageDocument>
export default meta
type Story = StoryObj<typeof meta>

/** Edit swaps the read view for the form in place; Cancel brings it back. */
export const EditsInPlace: Story = {
  args: { deleteRedirect: '/en/navigator' as Route },
  render: (args) => (
    <EditableSectionProvider>
      <ManageDocument {...args} />
      <EditableSection title="Content" canEdit editFromManage form={<Text>The form</Text>}>
        <Text>The text</Text>
      </EditableSection>
    </EditableSectionProvider>
  ),
  play: async ({ canvas }) => {
    // Nothing above the page's own title until the form opens.
    await expect(canvas.queryByRole('heading', { name: 'Content' })).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Manage' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Edit content/ }))
    await expect(canvas.findByText('The form')).resolves.toBeVisible()
    const cancel = canvas.getByRole('button', { name: 'Cancel editing' })
    await waitFor(() => expect(cancel).toHaveFocus())
    await expect(canvas.queryByRole('button', { name: 'Manage' })).toBeNull()
    await userEvent.click(cancel)
    await expect(canvas.findByRole('button', { name: 'Manage' })).resolves.toBeVisible()
  },
}

/** A museum's director may delete a tour without editing it; deleting asks first. */
export const DeleteAsksFirst: Story = {
  args: { collection: 'tours', canEdit: false, deleteRedirect: '/en/navigator' as Route },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Manage' }))
    await expect(screen.findByRole('button', { name: /^Delete/ })).resolves.toBeVisible()
    await expect(screen.queryByText('Edit tour')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Delete/ }))
    await expect(
      screen.findByRole('dialog', { name: 'Delete “Spot the armour”?' }),
    ).resolves.toBeVisible()
  },
}

/** Nothing to do here: no button. */
export const Visitor: Story = {
  args: { canEdit: false },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('button', { name: 'Manage' })).toBeNull()
  },
}
