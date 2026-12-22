import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { ModelGenerationProviders } from '@/../.storybook/model-generation-providers'
import { contrastRatio } from '@/mocks/contrast'
import { CoverImageInput } from './CoverImageInput'

/**
 * The cover picture field as the editing forms show it: an empty, dashed,
 * cover-shaped slot; the stored picture with its overlay "Remove"; a picked
 * file previewed from the browser before any upload happens.
 */

const current = { id: 'p1', url: 'https://placehold.co/640x360?text=Cover' }

const meta = {
  title: 'Editing/Cover Image Input',
  component: CoverImageInput,
  args: { change: null, onChange: fn() },
  decorators: [
    (Story) => (
      <ModelGenerationProviders>
        <div style={{ width: 360 }}>
          <Story />
        </div>
      </ModelGenerationProviders>
    ),
  ],
} satisfies Meta<typeof CoverImageInput>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {
  name: 'Empty: a slot waiting to be filled',
  play: async ({ canvas, args }) => {
    // The whole slot is the picker: its visible text (plus the hint under
    // it) names it.
    const picker = canvas.getByRole('button', { name: /Choose an image/ })
    await expect(picker).toBeVisible()
    // Nothing to remove yet: no overlay control.
    await expect(canvas.queryByRole('button', { name: 'Remove image' })).toBeNull()
    await expect(args.onChange).not.toHaveBeenCalled()
  },
}

export const WithStoredPicture: Story = {
  args: { current },
  play: async ({ canvasElement, canvas, args }) => {
    // The stored picture, at the input's cover shape (alt is empty: the
    // picker button beside it carries the name).
    const img = canvasElement.querySelector('img')
    await expect(img).not.toBeNull()
    await expect(img).toHaveAttribute('src', expect.stringContaining('placehold.co'))
    // The removal sits in the card, like the detail pages' media controls.
    const remove = canvas.getByRole('button', { name: 'Remove image' })
    // Red on white: it was red.6, 3.3:1 (WCAG AA asks for 4.5:1).
    await expect(contrastRatio(remove)).toBeGreaterThanOrEqual(4.5)
    await userEvent.click(remove)
    await expect(args.onChange).toHaveBeenCalledWith('remove')
  },
}

export const WithPickedFile: Story = {
  args: {
    change: new File(['# a small cover'], 'cover.png', { type: 'image/png' }),
  },
  play: async ({ canvasElement, canvas, args }) => {
    // A picked file previews from a blob URL, before any upload.
    const img = canvasElement.querySelector('img')
    await expect(img).not.toBeNull()
    await expect(img).toHaveAttribute('src', expect.stringMatching(/^blob:/))
    // Removing a file the server never saw clears it, not "remove".
    await userEvent.click(canvas.getByRole('button', { name: 'Remove image' }))
    await expect(args.onChange).toHaveBeenCalledWith(null)
  },
}

export const Replacing: Story = {
  args: { current },
  play: async ({ canvas }) => {
    // The whole picture is the picker; while a picture is there it is
    // named for what a click does (the file chooser itself is native and
    // not driven here).
    await expect(canvas.getByRole('button', { name: 'Change image' })).toBeVisible()
  },
}
