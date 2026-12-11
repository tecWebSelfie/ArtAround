import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, within } from 'storybook/test'
import { ShareButton } from './ShareButton'

/**
 * The share dialog of tour, object, content, museum and subject pages. Each
 * story opens it: the code is drawn on open, and the dialog is the part that
 * changes per kind (heading, the staff's printable downloads).
 */
const meta = {
  title: 'Components/ShareButton',
  component: ShareButton,
  parameters: { nextjs: { appDirectory: true, navigation: { segments: [['lng', 'en']] } } },
  args: { kind: 'tour', id: '6b0d9ee981281c14e021e9e3', title: 'Masterpieces of the gallery' },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Share' }))
  },
} satisfies Meta<typeof ShareButton>

export default meta
type Story = StoryObj<typeof meta>

/** A visitor on a tour page: the code and the link, nothing to print. */
export const Tour: Story = {}

/**
 * A museum's curator or director on its page: the museum's own code to print
 * (an entrance poster that opens the app in this museum).
 */
export const MuseumForStaff: Story = {
  args: {
    kind: 'museum',
    id: '6b0d9ee981281c14e021e9a9',
    title: 'Pinacoteca Nazionale di Bologna',
    printMuseumId: '6b0d9ee981281c14e021e9a9',
  },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Share' }))
    // The dialog is portalled out of the story's canvas.
    const dialog = await within(canvasElement.ownerDocument.body).findByRole('dialog', {
      name: 'Share',
    })
    await expect(within(dialog).getByText('Scan to open this museum')).toBeVisible()
    await expect(
      within(dialog).getByRole('link', { name: 'Download printable PDF' }),
    ).toHaveAttribute(
      'href',
      '/api/qr-sheet?kind=museum&id=6b0d9ee981281c14e021e9a9&lng=en&format=pdf',
    )
  },
}

/** A subject (artist, movement, event): shared, never printed. */
export const Subject: Story = {
  args: { kind: 'subject', id: 'a1b2c3d4e5f6a1b2c3d4e5f6', title: 'Guido Reni' },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Share' }))
    const dialog = await within(canvasElement.ownerDocument.body).findByRole('dialog', {
      name: 'Share',
    })
    await expect(within(dialog).getByText('Scan to open this page')).toBeVisible()
    await expect(within(dialog).queryByRole('link', { name: /Download/ })).toBeNull()
  },
}
