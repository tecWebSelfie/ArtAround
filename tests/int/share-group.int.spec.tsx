// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/mocks/i18n'
import { ShareGroup } from '@/features/group-tours/components/ShareGroup'

/**
 * "Share link" of a group tour. Regression: a refused share sheet did nothing
 * and said nothing, and a refused clipboard still answered "Link copied", so
 * the host waited for guests who never got the link.
 */

vi.mock('@gfazioli/mantine-qr-code', () => ({ QRCode: () => null }))
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }))

const show = vi.mocked(notifications.show)
const stub = (name: 'share' | 'clipboard', value: unknown) =>
  Object.defineProperty(window.navigator, name, { value, configurable: true })
const tapShare = () => {
  render(
    <MantineProvider>
      <ShareGroup code="ABC234" />
    </MantineProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Share link' }))
}
const failed = expect.objectContaining({
  color: 'red',
  message: 'The link could not be shared. Tell them the code: ABC234',
})

beforeEach(() => show.mockClear())
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window.navigator, 'share')
  Reflect.deleteProperty(window.navigator, 'clipboard')
})

describe('sharing a group tour', () => {
  it('gives the code when the share sheet is refused', async () => {
    stub('share', vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')))
    tapShare()
    await waitFor(() => expect(show).toHaveBeenCalledWith(failed))
  })

  it('gives the code when the link cannot be copied', async () => {
    stub('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    tapShare()
    await waitFor(() => expect(show).toHaveBeenCalledWith(failed))
  })

  it('stays quiet when the visitor closes the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'))
    stub('share', share)
    tapShare()
    await waitFor(() => expect(share).toHaveBeenCalled())
    await Promise.resolve()
    expect(show).not.toHaveBeenCalled()
  })

  it('says the link is copied once it is', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stub('clipboard', { writeText })
    tapShare()
    await waitFor(() =>
      expect(show).toHaveBeenCalledWith(expect.objectContaining({ title: 'Link copied' })),
    )
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('ABC234'))
  })
})
