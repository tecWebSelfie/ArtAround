import { Meta, StoryObj } from '@storybook/nextjs-vite'
import { toCanvas } from 'qrcode'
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

export const Default: Story = {
  // The page's h1, visually hidden over the camera (there was none).
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('heading', { level: 1, name: 'Scan a QR code' }),
    ).toBeInTheDocument()
  },
}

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

/**
 * A camera that films a QR code: a canvas stream, so the real scanner reads
 * it. `value` is what the code holds.
 */
function fakeCameraFilming(value: string) {
  const original = navigator.mediaDevices.getUserMedia
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const code = document.createElement('canvas')
    await toCanvas(code, value, { width: 320, margin: 4 })
    const context = canvas.getContext('2d')!
    const draw = () => {
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(code, 160, 80)
    }
    draw()
    // A stream only sends frames while the canvas is repainted.
    const timer = setInterval(draw, 100)
    const stream = canvas.captureStream(10)
    stream.getVideoTracks()[0]!.addEventListener('ended', () => clearInterval(timer))
    return stream
  }
  return () => {
    navigator.mediaDevices.getUserMedia = original
  }
}

/**
 * A code that isn't an Artaround link (a shop's, a Wi-Fi one). Regression:
 * the scanner ignored it without a word (only a console error), so the
 * visitor kept pointing the phone, waiting for something to happen.
 */
export const ForeignCode: Story = {
  beforeEach: () => fakeCameraFilming('https://example.com/menu'),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText("This code isn't an Artaround link", {}, { timeout: 30_000 }),
    ).toBeVisible()
  },
}
