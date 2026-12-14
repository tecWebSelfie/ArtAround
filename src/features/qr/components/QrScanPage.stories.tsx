import { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect } from 'storybook/test'
import { QrScanPage } from './QrScanPage'

const meta = {
  title: 'Tour/Navigation/Scan/QrScanPage',
  // A live camera feed can't be screenshotted deterministically.
  parameters: { visual: { disable: true } },
  component: QrScanPage,
} satisfies Meta<typeof QrScanPage>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

/**
 * The camera refused (the visitor or the browser blocked it). Regression:
 * the page showed only the empty viewfinder, with nothing saying why no
 * code would ever be read.
 */
export const CameraBlocked: Story = {
  beforeEach: () => {
    const original = navigator.mediaDevices.getUserMedia
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'))
    return () => {
      navigator.mediaDevices.getUserMedia = original
    }
  },
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('heading', { name: 'The camera is blocked' }, { timeout: 20_000 }),
    ).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Close the scanner' })).toBeVisible()
  },
}
